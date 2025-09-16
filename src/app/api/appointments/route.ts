import { NextRequest } from 'next/server'
import { prisma } from '@/lib/db'
import { 
  requireAuth, 
  errorResponse, 
  successResponse, 
  parsePagination,
  createPaginatedResponse,
  validateRequest,
  createAuditLog,
  handleIdempotency,
  rateLimit,
  CreateAppointmentSchema
} from '@/lib/api-utils'
import { 
  scheduleInvoiceJob, 
  scheduleCalendarSyncJob,
  scheduleReminderJob,
  scheduleAutoCancelJob
} from '@/lib/queue'
import { UserRole, AppointmentStatus } from '@prisma/client'
import { addDays, subDays } from 'date-fns'

// GET /api/appointments - List appointments with filtering and pagination
export async function GET(request: NextRequest) {
  try {
    const authResult = await requireAuth(request)
    if ('error' in authResult) {
      return errorResponse(authResult.error, authResult.status)
    }

    const { session } = authResult
    const pagination = parsePagination(request)
    const searchParams = request.nextUrl.searchParams

    // Build filters
    const where: any = {}
    
    // Role-based filtering
    if (session.user.role === UserRole.CLIENT && session.user.client) {
      where.clientId = session.user.client.id
    }

    // Additional filters
    const status = searchParams.get('status')
    if (status) {
      where.status = status
    }

    const serviceId = searchParams.get('serviceId')
    if (serviceId) {
      where.serviceId = serviceId
    }

    const clientId = searchParams.get('clientId')
    if (clientId && session.user.role !== UserRole.CLIENT) {
      where.clientId = clientId
    }

    const startDate = searchParams.get('startDate')
    const endDate = searchParams.get('endDate')
    if (startDate || endDate) {
      where.startAt = {}
      if (startDate) where.startAt.gte = new Date(startDate)
      if (endDate) where.startAt.lte = new Date(endDate)
    }

    // Get appointments with related data
    const [appointments, total] = await Promise.all([
      prisma.appointment.findMany({
        where,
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
          _count: {
            select: {
              reminders: true,
              payments: true,
            },
          },
        },
        orderBy: { startAt: 'asc' },
        skip: pagination.offset,
        take: pagination.limit,
      }),
      prisma.appointment.count({ where }),
    ])

    const paginatedResponse = createPaginatedResponse(appointments, total, pagination)
    return successResponse(paginatedResponse)

  } catch (error) {
    console.error('Error fetching appointments:', error)
    return errorResponse('Failed to fetch appointments', 500)
  }
}

// POST /api/appointments - Create new appointment
export async function POST(request: NextRequest) {
  try {
    const authResult = await requireAuth(request, [UserRole.ADMIN, UserRole.STAFF])
    if ('error' in authResult) {
      return errorResponse(authResult.error, authResult.status)
    }

    const { session } = authResult

    // Rate limiting
    const rateLimitResult = rateLimit(`create-appointment:${session.user.id}`, 10, 60000)
    if (!rateLimitResult.allowed) {
      return errorResponse('Rate limit exceeded', 429)
    }

    // Handle idempotency
    const idempotencyResult = await handleIdempotency(request, 'create-appointment')
    if (idempotencyResult?.isReplay) {
      return successResponse(idempotencyResult.previousResult, 'Appointment already created (idempotent)')
    }

    const body = await request.json()
    const validation = validateRequest(CreateAppointmentSchema, body)
    
    if (!validation.success) {
      return errorResponse(validation.error)
    }

    const { clientId, clientData, serviceId, startAt, endAt, location, meetingLink, notes, requiresPrepay } = validation.data

    // Validate service exists
    const service = await prisma.service.findUnique({
      where: { id: serviceId },
    })

    if (!service || !service.isActive) {
      return errorResponse('Service not found or inactive')
    }

    // Validate appointment time
    const startDate = new Date(startAt)
    const endDate = new Date(endAt)
    
    if (startDate <= new Date()) {
      return errorResponse('Appointment cannot be scheduled in the past')
    }

    if (endDate <= startDate) {
      return errorResponse('End time must be after start time')
    }

    // Check for conflicts
    const conflictingAppointment = await prisma.appointment.findFirst({
      where: {
        status: { not: AppointmentStatus.CANCELLED },
        OR: [
          {
            AND: [
              { startAt: { lte: startDate } },
              { endAt: { gt: startDate } },
            ],
          },
          {
            AND: [
              { startAt: { lt: endDate } },
              { endAt: { gte: endDate } },
            ],
          },
          {
            AND: [
              { startAt: { gte: startDate } },
              { endAt: { lte: endDate } },
            ],
          },
        ],
      },
    })

    if (conflictingAppointment) {
      return errorResponse('Time slot is already booked')
    }

    // Handle client creation or lookup
    let client
    if (clientId) {
      client = await prisma.client.findUnique({
        where: { id: clientId },
      })
      if (!client) {
        return errorResponse('Client not found')
      }
    } else if (clientData) {
      // Create or find client by email
      client = await prisma.client.upsert({
        where: { email: clientData.email },
        update: {
          name: clientData.name,
          phone: clientData.phone,
          timezone: clientData.timezone,
        },
        create: clientData,
      })
    }

    if (!client) {
      return errorResponse('Client information required')
    }

    // Create appointment
    const appointment = await prisma.appointment.create({
      data: {
        clientId: client.id,
        serviceId,
        startAt: startDate,
        endAt: endDate,
        location,
        meetingLink,
        notes,
        status: requiresPrepay ? AppointmentStatus.SCHEDULED : AppointmentStatus.CONFIRMED,
        requiresPrepay,
      },
      include: {
        client: true,
        service: true,
      },
    })

    // Schedule jobs
    if (requiresPrepay && service.requiresPrepay) {
      // Schedule invoice creation 30 days before appointment
      const invoiceDate = subDays(startDate, 30)
      if (invoiceDate > new Date()) {
        await scheduleInvoiceJob(appointment.id, invoiceDate)
      } else {
        // If less than 30 days away, create invoice immediately
        await scheduleInvoiceJob(appointment.id, new Date())
      }
    }

    // Schedule calendar sync
    await scheduleCalendarSyncJob(appointment.id, 'create', 1000) // 1 second delay

    // Create audit log
    await createAuditLog({
      actor: session.user.id,
      action: 'appointment_created',
      entity: 'appointment',
      entityId: appointment.id,
      appointmentId: appointment.id,
      data: {
        clientId: client.id,
        serviceId,
        startAt: startDate,
        endAt: endDate,
        requiresPrepay,
        idempotencyKey: idempotencyResult?.idempotencyKey,
      },
      request,
    })

    return successResponse(appointment, 'Appointment created successfully')

  } catch (error) {
    console.error('Error creating appointment:', error)
    return errorResponse('Failed to create appointment', 500)
  }
}
