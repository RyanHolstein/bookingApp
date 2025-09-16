import { NextRequest } from 'next/server'
import { prisma } from '@/lib/db'
import { 
  requireAuth, 
  errorResponse, 
  successResponse, 
  validateRequest,
  createAuditLog,
  UpdateAppointmentSchema
} from '@/lib/api-utils'
import { scheduleCalendarSyncJob, cancelAppointmentJobs } from '@/lib/queue'
import { UserRole, AppointmentStatus } from '@prisma/client'

// GET /api/appointments/[id] - Get appointment details
export async function GET(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const authResult = await requireAuth(request)
    if ('error' in authResult) {
      return errorResponse(authResult.error, authResult.status)
    }

    const { session } = authResult
    const appointmentId = params.id

    // Build where clause based on role
    const where: any = { id: appointmentId }
    if (session.user.role === UserRole.CLIENT && session.user.client) {
      where.clientId = session.user.client.id
    }

    const appointment = await prisma.appointment.findUnique({
      where,
      include: {
        client: true,
        service: true,
        invoices: {
          orderBy: { createdAt: 'desc' },
        },
        reminders: {
          orderBy: { scheduledFor: 'desc' },
        },
        payments: {
          orderBy: { createdAt: 'desc' },
        },
        auditLogs: {
          orderBy: { createdAt: 'desc' },
          take: 10, // Limit audit logs
        },
      },
    })

    if (!appointment) {
      return errorResponse('Appointment not found', 404)
    }

    return successResponse(appointment)

  } catch (error) {
    console.error('Error fetching appointment:', error)
    return errorResponse('Failed to fetch appointment', 500)
  }
}

// PATCH /api/appointments/[id] - Update appointment
export async function PATCH(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const authResult = await requireAuth(request, [UserRole.ADMIN, UserRole.STAFF])
    if ('error' in authResult) {
      return errorResponse(authResult.error, authResult.status)
    }

    const { session } = authResult
    const appointmentId = params.id

    const body = await request.json()
    const validation = validateRequest(UpdateAppointmentSchema, body)
    
    if (!validation.success) {
      return errorResponse(validation.error)
    }

    const updateData = validation.data

    // Get existing appointment
    const existingAppointment = await prisma.appointment.findUnique({
      where: { id: appointmentId },
      include: {
        client: true,
        service: true,
      },
    })

    if (!existingAppointment) {
      return errorResponse('Appointment not found', 404)
    }

    // Validate time changes
    if (updateData.startAt || updateData.endAt) {
      const newStartAt = updateData.startAt ? new Date(updateData.startAt) : existingAppointment.startAt
      const newEndAt = updateData.endAt ? new Date(updateData.endAt) : existingAppointment.endAt

      if (newStartAt <= new Date()) {
        return errorResponse('Appointment cannot be scheduled in the past')
      }

      if (newEndAt <= newStartAt) {
        return errorResponse('End time must be after start time')
      }

      // Check for conflicts (excluding current appointment)
      const conflictingAppointment = await prisma.appointment.findFirst({
        where: {
          id: { not: appointmentId },
          status: { not: AppointmentStatus.CANCELLED },
          OR: [
            {
              AND: [
                { startAt: { lte: newStartAt } },
                { endAt: { gt: newStartAt } },
              ],
            },
            {
              AND: [
                { startAt: { lt: newEndAt } },
                { endAt: { gte: newEndAt } },
              ],
            },
            {
              AND: [
                { startAt: { gte: newStartAt } },
                { endAt: { lte: newEndAt } },
              ],
            },
          ],
        },
      })

      if (conflictingAppointment) {
        return errorResponse('Time slot is already booked')
      }
    }

    // Update appointment
    const updatedAppointment = await prisma.appointment.update({
      where: { id: appointmentId },
      data: {
        ...updateData,
        startAt: updateData.startAt ? new Date(updateData.startAt) : undefined,
        endAt: updateData.endAt ? new Date(updateData.endAt) : undefined,
      },
      include: {
        client: true,
        service: true,
        invoices: {
          orderBy: { createdAt: 'desc' },
        },
      },
    })

    // Schedule calendar update if time/location changed
    if (updateData.startAt || updateData.endAt || updateData.location || updateData.meetingLink) {
      await scheduleCalendarSyncJob(appointmentId, 'update', 1000)
    }

    // Create audit log
    await createAuditLog({
      actor: session.user.id,
      action: 'appointment_updated',
      entity: 'appointment',
      entityId: appointmentId,
      appointmentId,
      data: {
        changes: updateData,
        previousValues: {
          startAt: existingAppointment.startAt,
          endAt: existingAppointment.endAt,
          location: existingAppointment.location,
          meetingLink: existingAppointment.meetingLink,
          notes: existingAppointment.notes,
          status: existingAppointment.status,
        },
      },
      request,
    })

    return successResponse(updatedAppointment, 'Appointment updated successfully')

  } catch (error) {
    console.error('Error updating appointment:', error)
    return errorResponse('Failed to update appointment', 500)
  }
}

// DELETE /api/appointments/[id] - Cancel appointment
export async function DELETE(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const authResult = await requireAuth(request, [UserRole.ADMIN, UserRole.STAFF])
    if ('error' in authResult) {
      return errorResponse(authResult.error, authResult.status)
    }

    const { session } = authResult
    const appointmentId = params.id

    const appointment = await prisma.appointment.findUnique({
      where: { id: appointmentId },
      include: {
        client: true,
        service: true,
        invoices: {
          where: {
            status: { in: ['OPEN', 'PAID'] }
          },
        },
      },
    })

    if (!appointment) {
      return errorResponse('Appointment not found', 404)
    }

    if (appointment.status === AppointmentStatus.CANCELLED) {
      return errorResponse('Appointment is already cancelled')
    }

    // Cancel the appointment
    const cancelledAppointment = await prisma.appointment.update({
      where: { id: appointmentId },
      data: { status: AppointmentStatus.CANCELLED },
      include: {
        client: true,
        service: true,
      },
    })

    // Cancel all pending jobs
    await cancelAppointmentJobs(appointmentId)

    // Handle Stripe invoice cancellation
    for (const invoice of appointment.invoices) {
      if (invoice.status === 'OPEN') {
        try {
          const { stripe } = await import('@/lib/stripe')
          await stripe.invoices.voidInvoice(invoice.stripeInvoiceId)
          
          await prisma.invoice.update({
            where: { id: invoice.id },
            data: { status: 'VOID' },
          })
        } catch (error) {
          console.error(`Error voiding invoice ${invoice.id}:`, error)
        }
      }
    }

    // Schedule calendar deletion
    if (appointment.externalCalendarEventId) {
      await scheduleCalendarSyncJob(appointmentId, 'delete', 1000)
    }

    // Create audit log
    await createAuditLog({
      actor: session.user.id,
      action: 'appointment_cancelled',
      entity: 'appointment',
      entityId: appointmentId,
      appointmentId,
      data: {
        reason: 'manual_cancellation',
        cancelledBy: session.user.id,
        previousStatus: appointment.status,
      },
      request,
    })

    return successResponse(cancelledAppointment, 'Appointment cancelled successfully')

  } catch (error) {
    console.error('Error cancelling appointment:', error)
    return errorResponse('Failed to cancel appointment', 500)
  }
}
