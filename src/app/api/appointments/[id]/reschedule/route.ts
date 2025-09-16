import { NextRequest } from 'next/server'
import { prisma } from '@/lib/db'
import { 
  requireAuth, 
  errorResponse, 
  successResponse, 
  validateRequest,
  createAuditLog,
} from '@/lib/api-utils'
import { scheduleCalendarSyncJob } from '@/lib/queue'
import { UserRole, AppointmentStatus } from '@prisma/client'
import { differenceInHours } from 'date-fns'
import { z } from 'zod'

const RescheduleSchema = z.object({
  newStartAt: z.string().datetime(),
  newEndAt: z.string().datetime(),
  reason: z.string().optional(),
})

// POST /api/appointments/[id]/reschedule - Reschedule appointment
export async function POST(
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

    const body = await request.json()
    const validation = validateRequest(RescheduleSchema, body)
    
    if (!validation.success) {
      return errorResponse(validation.error)
    }

    const { newStartAt, newEndAt, reason } = validation.data

    // Get appointment with related data
    const appointment = await prisma.appointment.findUnique({
      where: { id: appointmentId },
      include: {
        client: true,
        service: true,
      },
    })

    if (!appointment) {
      return errorResponse('Appointment not found', 404)
    }

    // Check permissions - clients can only reschedule their own appointments
    if (session.user.role === UserRole.CLIENT) {
      if (!session.user.client || session.user.client.id !== appointment.clientId) {
        return errorResponse('You can only reschedule your own appointments', 403)
      }
    }

    // Check if appointment can be rescheduled
    if (appointment.status === AppointmentStatus.CANCELLED) {
      return errorResponse('Cannot reschedule a cancelled appointment')
    }

    if (appointment.status === AppointmentStatus.NO_SHOW) {
      return errorResponse('Cannot reschedule a no-show appointment')
    }

    // Get reschedule policy from config
    const rescheduleConfig = await prisma.config.findUnique({
      where: { key: 'reschedule_policy' },
    })

    const defaultPolicy = {
      cutoffHours: 48,
      allowPaidReschedule: true,
      maxReschedules: 3,
      feePercentage: 0,
    }

    const policy = rescheduleConfig?.value as typeof defaultPolicy || defaultPolicy

    // Check cutoff time
    const hoursUntilAppointment = differenceInHours(appointment.startAt, new Date())
    if (hoursUntilAppointment < policy.cutoffHours) {
      return errorResponse(`Appointments can only be rescheduled more than ${policy.cutoffHours} hours in advance`)
    }

    // Validate new times
    const newStart = new Date(newStartAt)
    const newEnd = new Date(newEndAt)

    if (newStart <= new Date()) {
      return errorResponse('New appointment time cannot be in the past')
    }

    if (newEnd <= newStart) {
      return errorResponse('End time must be after start time')
    }

    // Check for conflicts
    const conflictingAppointment = await prisma.appointment.findFirst({
      where: {
        id: { not: appointmentId },
        status: { not: AppointmentStatus.CANCELLED },
        OR: [
          {
            AND: [
              { startAt: { lte: newStart } },
              { endAt: { gt: newStart } },
            ],
          },
          {
            AND: [
              { startAt: { lt: newEnd } },
              { endAt: { gte: newEnd } },
            ],
          },
          {
            AND: [
              { startAt: { gte: newStart } },
              { endAt: { lte: newEnd } },
            ],
          },
        ],
      },
    })

    if (conflictingAppointment) {
      return errorResponse('The requested time slot is already booked')
    }

    // Count previous reschedules
    const rescheduleCount = await prisma.auditLog.count({
      where: {
        appointmentId,
        action: 'appointment_rescheduled',
      },
    })

    if (rescheduleCount >= policy.maxReschedules) {
      return errorResponse(`Maximum number of reschedules (${policy.maxReschedules}) exceeded`)
    }

    // Update appointment
    const originalStartAt = appointment.startAt
    const originalEndAt = appointment.endAt

    const updatedAppointment = await prisma.appointment.update({
      where: { id: appointmentId },
      data: {
        startAt: newStart,
        endAt: newEnd,
      },
      include: {
        client: true,
        service: true,
        invoices: {
          where: {
            status: { in: ['OPEN', 'PAID'] }
          },
          orderBy: { createdAt: 'desc' },
          take: 1,
        },
      },
    })

    // Schedule calendar update
    await scheduleCalendarSyncJob(appointmentId, 'update', 1000)

    // Send notification emails
    const { scheduleEmailJob } = await import('@/lib/queue')
    const { format } = await import('date-fns')

    // Notify client
    await scheduleEmailJob(
      appointment.client.email,
      'Appointment Rescheduled',
      'APPOINTMENT_RESCHEDULED',
      {
        clientName: appointment.client.name,
        serviceName: appointment.service.name,
        originalDate: format(originalStartAt, 'EEEE, MMMM d, yyyy'),
        originalTime: format(originalStartAt, 'h:mm a'),
        newDate: format(newStart, 'EEEE, MMMM d, yyyy'),
        newTime: format(newStart, 'h:mm a'),
        reason: reason || 'No reason provided',
        manageLink: `${process.env.APP_URL}/appointments/${appointmentId}/manage`,
      }
    )

    // Notify staff if rescheduled by client
    if (session.user.role === UserRole.CLIENT) {
      const staffUsers = await prisma.user.findMany({
        where: { role: { in: [UserRole.ADMIN, UserRole.STAFF] } },
      })

      for (const staff of staffUsers) {
        await scheduleEmailJob(
          staff.email,
          'Client Rescheduled Appointment',
          'CLIENT_RESCHEDULE_NOTIFICATION',
          {
            clientName: appointment.client.name,
            clientEmail: appointment.client.email,
            serviceName: appointment.service.name,
            originalDate: format(originalStartAt, 'EEEE, MMMM d, yyyy'),
            originalTime: format(originalStartAt, 'h:mm a'),
            newDate: format(newStart, 'EEEE, MMMM d, yyyy'),
            newTime: format(newStart, 'h:mm a'),
            reason: reason || 'No reason provided',
            adminLink: `${process.env.APP_URL}/admin/appointments/${appointmentId}`,
          }
        )
      }
    }

    // Create audit log
    await createAuditLog({
      actor: session.user.id,
      action: 'appointment_rescheduled',
      entity: 'appointment',
      entityId: appointmentId,
      appointmentId,
      data: {
        originalStartAt,
        originalEndAt,
        newStartAt: newStart,
        newEndAt: newEnd,
        reason,
        rescheduledBy: session.user.role,
        rescheduleCount: rescheduleCount + 1,
      },
      request,
    })

    return successResponse(updatedAppointment, 'Appointment rescheduled successfully')

  } catch (error) {
    console.error('Error rescheduling appointment:', error)
    return errorResponse('Failed to reschedule appointment', 500)
  }
}
