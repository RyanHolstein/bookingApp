import { NextRequest, NextResponse } from 'next/server'
import { getServerSession } from 'next-auth'
import { authOptions } from '@/lib/auth'
import { prisma } from '@/lib/db'
import { z } from 'zod'
import { UserRole } from '@prisma/client'

// API Response types
export interface ApiResponse<T = any> {
  success: boolean
  data?: T
  error?: string
  message?: string
}

export interface PaginationParams {
  page: number
  limit: number
  offset: number
}

export interface PaginatedResponse<T> {
  data: T[]
  pagination: {
    page: number
    limit: number
    total: number
    totalPages: number
    hasNext: boolean
    hasPrev: boolean
  }
}

// Error response helper
export function errorResponse(message: string, status: number = 400): NextResponse {
  return NextResponse.json(
    { success: false, error: message },
    { status }
  )
}

// Success response helper
export function successResponse<T>(data: T, message?: string): NextResponse {
  return NextResponse.json({
    success: true,
    data,
    message,
  })
}

// Pagination helper
export function parsePagination(request: NextRequest): PaginationParams {
  const searchParams = request.nextUrl.searchParams
  const page = Math.max(1, parseInt(searchParams.get('page') || '1'))
  const limit = Math.min(100, Math.max(1, parseInt(searchParams.get('limit') || '20')))
  const offset = (page - 1) * limit

  return { page, limit, offset }
}

// Create paginated response
export function createPaginatedResponse<T>(
  data: T[],
  total: number,
  pagination: PaginationParams
): PaginatedResponse<T> {
  const totalPages = Math.ceil(total / pagination.limit)
  
  return {
    data,
    pagination: {
      page: pagination.page,
      limit: pagination.limit,
      total,
      totalPages,
      hasNext: pagination.page < totalPages,
      hasPrev: pagination.page > 1,
    },
  }
}

// Authentication middleware
export async function requireAuth(
  request: NextRequest,
  allowedRoles?: UserRole[]
) {
  const session = await getServerSession(authOptions)
  
  if (!session?.user) {
    return { error: 'Authentication required', status: 401 }
  }

  if (allowedRoles && !allowedRoles.includes(session.user.role as UserRole)) {
    return { error: 'Insufficient permissions', status: 403 }
  }

  return { session }
}

// Idempotency key handling
export async function handleIdempotency(
  request: NextRequest,
  operation: string,
  entityId?: string
) {
  const idempotencyKey = request.headers.get('idempotency-key')
  
  if (!idempotencyKey) {
    return null
  }

  // Check if this operation was already performed
  const existing = await prisma.auditLog.findFirst({
    where: {
      data: {
        path: ['idempotencyKey'],
        equals: idempotencyKey,
      },
    },
  })

  if (existing) {
    return {
      isReplay: true,
      previousResult: existing.data,
    }
  }

  return {
    isReplay: false,
    idempotencyKey,
  }
}

// Request validation helper
export function validateRequest<T>(
  schema: z.ZodSchema<T>,
  data: any
): { success: true; data: T } | { success: false; error: string } {
  try {
    const validated = schema.parse(data)
    return { success: true, data: validated }
  } catch (error) {
    if (error instanceof z.ZodError) {
      const errorMessage = error.errors
        .map(err => `${err.path.join('.')}: ${err.message}`)
        .join(', ')
      return { success: false, error: errorMessage }
    }
    return { success: false, error: 'Invalid request data' }
  }
}

// Rate limiting helper (basic implementation)
const rateLimitMap = new Map<string, { count: number; resetTime: number }>()

export function rateLimit(
  identifier: string,
  maxRequests: number = 100,
  windowMs: number = 60 * 1000 // 1 minute
): { allowed: boolean; remaining: number; resetTime: number } {
  const now = Date.now()
  const windowStart = now - windowMs
  
  // Clean up old entries
  for (const [key, value] of rateLimitMap.entries()) {
    if (value.resetTime < now) {
      rateLimitMap.delete(key)
    }
  }
  
  const current = rateLimitMap.get(identifier)
  
  if (!current || current.resetTime < now) {
    // New window
    const resetTime = now + windowMs
    rateLimitMap.set(identifier, { count: 1, resetTime })
    return { allowed: true, remaining: maxRequests - 1, resetTime }
  }
  
  if (current.count >= maxRequests) {
    return { allowed: false, remaining: 0, resetTime: current.resetTime }
  }
  
  current.count++
  return { 
    allowed: true, 
    remaining: maxRequests - current.count, 
    resetTime: current.resetTime 
  }
}

// Audit logging helper
export async function createAuditLog({
  actor,
  action,
  entity,
  entityId,
  appointmentId,
  data,
  request,
}: {
  actor: string
  action: string
  entity: string
  entityId: string
  appointmentId?: string
  data?: any
  request?: NextRequest
}) {
  const ipAddress = request?.headers.get('x-forwarded-for') || 
                   request?.headers.get('x-real-ip') || 
                   'unknown'
  const userAgent = request?.headers.get('user-agent') || 'unknown'

  return prisma.auditLog.create({
    data: {
      actor,
      action,
      entity,
      entityId,
      appointmentId,
      data,
      ipAddress,
      userAgent,
    },
  })
}

// Validation schemas for common operations
export const CreateAppointmentSchema = z.object({
  clientId: z.string().optional(),
  clientData: z.object({
    name: z.string().min(1),
    email: z.string().email(),
    phone: z.string().optional(),
    timezone: z.string().default('UTC'),
  }).optional(),
  serviceId: z.string(),
  startAt: z.string().datetime(),
  endAt: z.string().datetime(),
  location: z.string().optional(),
  meetingLink: z.string().url().optional(),
  notes: z.string().optional(),
  requiresPrepay: z.boolean().default(true),
}).refine(data => data.clientId || data.clientData, {
  message: "Either clientId or clientData must be provided"
})

export const UpdateAppointmentSchema = z.object({
  startAt: z.string().datetime().optional(),
  endAt: z.string().datetime().optional(),
  location: z.string().optional(),
  meetingLink: z.string().url().optional(),
  notes: z.string().optional(),
  status: z.enum(['SCHEDULED', 'PENDING_PAYMENT', 'CONFIRMED', 'CANCELLED', 'NO_SHOW']).optional(),
})

export const CreateServiceSchema = z.object({
  name: z.string().min(1),
  description: z.string().optional(),
  durationMins: z.number().min(1),
  basePrice: z.number().min(0),
  currency: z.string().default('USD'),
  requiresPrepay: z.boolean().default(true),
})

export const CreateClientSchema = z.object({
  name: z.string().min(1),
  email: z.string().email(),
  phone: z.string().optional(),
  timezone: z.string().default('UTC'),
})
