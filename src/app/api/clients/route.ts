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
  CreateClientSchema
} from '@/lib/api-utils'
import { UserRole } from '@prisma/client'

// GET /api/clients - List clients
export async function GET(request: NextRequest) {
  try {
    const authResult = await requireAuth(request, [UserRole.ADMIN, UserRole.STAFF])
    if ('error' in authResult) {
      return errorResponse(authResult.error, authResult.status)
    }

    const pagination = parsePagination(request)
    const searchParams = request.nextUrl.searchParams

    // Build filters
    const where: any = {}
    
    const search = searchParams.get('search')
    if (search) {
      where.OR = [
        { name: { contains: search, mode: 'insensitive' } },
        { email: { contains: search, mode: 'insensitive' } },
        { phone: { contains: search, mode: 'insensitive' } },
      ]
    }

    // Get clients
    const [clients, total] = await Promise.all([
      prisma.client.findMany({
        where,
        include: {
          user: {
            select: {
              id: true,
              role: true,
            },
          },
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
      prisma.client.count({ where }),
    ])

    const paginatedResponse = createPaginatedResponse(clients, total, pagination)
    return successResponse(paginatedResponse)

  } catch (error) {
    console.error('Error fetching clients:', error)
    return errorResponse('Failed to fetch clients', 500)
  }
}

// POST /api/clients - Create new client
export async function POST(request: NextRequest) {
  try {
    const authResult = await requireAuth(request, [UserRole.ADMIN, UserRole.STAFF])
    if ('error' in authResult) {
      return errorResponse(authResult.error, authResult.status)
    }

    const { session } = authResult

    const body = await request.json()
    const validation = validateRequest(CreateClientSchema, body)
    
    if (!validation.success) {
      return errorResponse(validation.error)
    }

    const clientData = validation.data

    // Check if client already exists by email
    const existingClient = await prisma.client.findUnique({
      where: { email: clientData.email },
    })

    if (existingClient) {
      return errorResponse('Client with this email already exists')
    }

    // Create client
    const client = await prisma.client.create({
      data: clientData,
    })

    // Create audit log
    await createAuditLog({
      actor: session.user.id,
      action: 'client_created',
      entity: 'client',
      entityId: client.id,
      data: clientData,
      request,
    })

    return successResponse(client, 'Client created successfully')

  } catch (error) {
    console.error('Error creating client:', error)
    return errorResponse('Failed to create client', 500)
  }
}
