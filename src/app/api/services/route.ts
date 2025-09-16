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
  CreateServiceSchema
} from '@/lib/api-utils'
import { UserRole } from '@prisma/client'

// GET /api/services - List services
export async function GET(request: NextRequest) {
  try {
    const pagination = parsePagination(request)
    const searchParams = request.nextUrl.searchParams

    // Build filters
    const where: any = {}
    
    const isActive = searchParams.get('isActive')
    if (isActive !== null) {
      where.isActive = isActive === 'true'
    }

    const requiresPrepay = searchParams.get('requiresPrepay')
    if (requiresPrepay !== null) {
      where.requiresPrepay = requiresPrepay === 'true'
    }

    // Get services
    const [services, total] = await Promise.all([
      prisma.service.findMany({
        where,
        include: {
          _count: {
            select: {
              appointments: true,
            },
          },
        },
        orderBy: { name: 'asc' },
        skip: pagination.offset,
        take: pagination.limit,
      }),
      prisma.service.count({ where }),
    ])

    const paginatedResponse = createPaginatedResponse(services, total, pagination)
    return successResponse(paginatedResponse)

  } catch (error) {
    console.error('Error fetching services:', error)
    return errorResponse('Failed to fetch services', 500)
  }
}

// POST /api/services - Create new service
export async function POST(request: NextRequest) {
  try {
    const authResult = await requireAuth(request, [UserRole.ADMIN, UserRole.STAFF])
    if ('error' in authResult) {
      return errorResponse(authResult.error, authResult.status)
    }

    const { session } = authResult

    const body = await request.json()
    const validation = validateRequest(CreateServiceSchema, body)
    
    if (!validation.success) {
      return errorResponse(validation.error)
    }

    const serviceData = validation.data

    // Create service
    const service = await prisma.service.create({
      data: serviceData,
    })

    // Create audit log
    await createAuditLog({
      actor: session.user.id,
      action: 'service_created',
      entity: 'service',
      entityId: service.id,
      data: serviceData,
      request,
    })

    return successResponse(service, 'Service created successfully')

  } catch (error) {
    console.error('Error creating service:', error)
    return errorResponse('Failed to create service', 500)
  }
}
