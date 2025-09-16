'use client'

import { useState, useEffect } from 'react'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Badge } from '@/components/ui/badge'
import { 
  Table, 
  TableBody, 
  TableCell, 
  TableHead, 
  TableHeader, 
  TableRow 
} from '@/components/ui/table'
import { 
  Calendar, 
  Search, 
  Filter, 
  Plus,
  Clock,
  DollarSign,
  User,
  Phone,
  Mail,
  MapPin,
  Video,
  MoreHorizontal,
  CheckCircle,
  AlertTriangle,
  XCircle
} from 'lucide-react'
import Link from 'next/link'
import { formatCurrency, formatDateTime } from '@/lib/utils'

interface Client {
  id: string
  name: string
  email: string
  phone?: string
}

interface Service {
  id: string
  name: string
  basePrice: number
  currency: string
  durationMins: number
}

interface Invoice {
  id: string
  amount: number
  currency: string
  status: string
  dueAt: string
}

interface Appointment {
  id: string
  startAt: string
  endAt: string
  status: string
  location?: string
  meetingLink?: string
  notes?: string
  client: Client
  service: Service
  invoices: Invoice[]
  _count: {
    reminders: number
    payments: number
  }
}

interface PaginatedResponse {
  data: Appointment[]
  pagination: {
    page: number
    limit: number
    total: number
    totalPages: number
    hasNext: boolean
    hasPrev: boolean
  }
}

const statusConfig = {
  SCHEDULED: { label: 'Scheduled', variant: 'secondary' as const, icon: Clock },
  PENDING_PAYMENT: { label: 'Pending Payment', variant: 'warning' as const, icon: AlertTriangle },
  CONFIRMED: { label: 'Confirmed', variant: 'success' as const, icon: CheckCircle },
  CANCELLED: { label: 'Cancelled', variant: 'destructive' as const, icon: XCircle },
  NO_SHOW: { label: 'No Show', variant: 'destructive' as const, icon: XCircle },
}

export default function AppointmentsPage() {
  const [appointments, setAppointments] = useState<PaginatedResponse | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  
  // Filters
  const [searchTerm, setSearchTerm] = useState('')
  const [statusFilter, setStatusFilter] = useState('')
  const [page, setPage] = useState(1)
  const [limit] = useState(20)

  const fetchAppointments = async () => {
    try {
      setLoading(true)
      const params = new URLSearchParams({
        page: page.toString(),
        limit: limit.toString(),
        ...(statusFilter && { status: statusFilter }),
        ...(searchTerm && { search: searchTerm }),
      })

      const response = await fetch(`/api/appointments?${params}`)
      if (!response.ok) {
        throw new Error(`HTTP error! status: ${response.status}`)
      }
      
      const result = await response.json()
      if (result.success) {
        setAppointments(result.data)
        setError(null)
      } else {
        throw new Error(result.error || 'Failed to fetch appointments')
      }
    } catch (err) {
      console.error('Error fetching appointments:', err)
      setError(err instanceof Error ? err.message : 'Failed to fetch appointments')
      // Set mock data for demonstration
      setAppointments({
        data: [
          {
            id: '1',
            startAt: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString(),
            endAt: new Date(Date.now() + 25 * 60 * 60 * 1000).toISOString(),
            status: 'CONFIRMED',
            location: '123 Main St, Office 101',
            notes: 'First-time client consultation',
            client: {
              id: 'c1',
              name: 'John Doe',
              email: 'john@example.com',
              phone: '+1234567890'
            },
            service: {
              id: 's1',
              name: 'Initial Consultation',
              basePrice: 150,
              currency: 'USD',
              durationMins: 60
            },
            invoices: [{
              id: 'i1',
              amount: 150,
              currency: 'USD',
              status: 'PAID',
              dueAt: new Date().toISOString()
            }],
            _count: {
              reminders: 3,
              payments: 1
            }
          },
          {
            id: '2',
            startAt: new Date(Date.now() + 2 * 24 * 60 * 60 * 1000).toISOString(),
            endAt: new Date(Date.now() + 2 * 24 * 60 * 60 * 1000 + 30 * 60 * 1000).toISOString(),
            status: 'PENDING_PAYMENT',
            meetingLink: 'https://meet.google.com/abc-defg-hij',
            notes: 'Follow-up session',
            client: {
              id: 'c2',
              name: 'Jane Smith',
              email: 'jane@example.com',
              phone: '+1987654321'
            },
            service: {
              id: 's2',
              name: 'Follow-up Session',
              basePrice: 75,
              currency: 'USD',
              durationMins: 30
            },
            invoices: [{
              id: 'i2',
              amount: 75,
              currency: 'USD',
              status: 'OPEN',
              dueAt: new Date().toISOString()
            }],
            _count: {
              reminders: 2,
              payments: 0
            }
          }
        ],
        pagination: {
          page: 1,
          limit: 20,
          total: 2,
          totalPages: 1,
          hasNext: false,
          hasPrev: false
        }
      })
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    fetchAppointments()
  }, [page, statusFilter])

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault()
    setPage(1)
    fetchAppointments()
  }

  if (loading && !appointments) {
    return (
      <div className="p-6">
        <div className="animate-pulse space-y-4">
          <div className="h-8 bg-gray-200 rounded w-1/4"></div>
          <div className="h-4 bg-gray-200 rounded w-1/2"></div>
          <div className="h-64 bg-gray-200 rounded"></div>
        </div>
      </div>
    )
  }

  return (
    <div className="p-6">
      {/* Header */}
      <div className="mb-8">
        <div className="flex justify-between items-center mb-4">
          <div>
            <h1 className="text-3xl font-bold text-gray-900">Appointments</h1>
            <p className="text-gray-600">Manage all appointments and bookings</p>
          </div>
          <Link href="/admin/appointments/new">
            <Button>
              <Plus className="h-4 w-4 mr-2" />
              New Appointment
            </Button>
          </Link>
        </div>

        {/* Stats Cards */}
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4 mb-6">
          <Card>
            <CardContent className="p-4">
              <div className="flex items-center">
                <Calendar className="h-8 w-8 text-blue-600" />
                <div className="ml-4">
                  <p className="text-sm font-medium text-gray-600">Total</p>
                  <p className="text-2xl font-bold">{appointments?.pagination.total || 0}</p>
                </div>
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4">
              <div className="flex items-center">
                <CheckCircle className="h-8 w-8 text-green-600" />
                <div className="ml-4">
                  <p className="text-sm font-medium text-gray-600">Confirmed</p>
                  <p className="text-2xl font-bold">
                    {appointments?.data.filter(a => a.status === 'CONFIRMED').length || 0}
                  </p>
                </div>
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4">
              <div className="flex items-center">
                <AlertTriangle className="h-8 w-8 text-yellow-600" />
                <div className="ml-4">
                  <p className="text-sm font-medium text-gray-600">Pending</p>
                  <p className="text-2xl font-bold">
                    {appointments?.data.filter(a => a.status === 'PENDING_PAYMENT').length || 0}
                  </p>
                </div>
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4">
              <div className="flex items-center">
                <DollarSign className="h-8 w-8 text-green-600" />
                <div className="ml-4">
                  <p className="text-sm font-medium text-gray-600">Revenue</p>
                  <p className="text-2xl font-bold">
                    {formatCurrency(
                      appointments?.data
                        .filter(a => a.invoices.some(i => i.status === 'PAID'))
                        .reduce((sum, a) => sum + a.service.basePrice, 0) || 0
                    )}
                  </p>
                </div>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>

      {/* Filters */}
      <Card className="mb-6">
        <CardHeader>
          <CardTitle className="text-lg">Filters</CardTitle>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSearch} className="flex gap-4">
            <div className="flex-1">
              <Input
                placeholder="Search by client name, email, or service..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="w-full"
              />
            </div>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              <option value="">All Statuses</option>
              <option value="SCHEDULED">Scheduled</option>
              <option value="PENDING_PAYMENT">Pending Payment</option>
              <option value="CONFIRMED">Confirmed</option>
              <option value="CANCELLED">Cancelled</option>
              <option value="NO_SHOW">No Show</option>
            </select>
            <Button type="submit">
              <Search className="h-4 w-4 mr-2" />
              Search
            </Button>
          </form>
        </CardContent>
      </Card>

      {/* Error Message */}
      {error && (
        <Card className="mb-6 border-red-200 bg-red-50">
          <CardContent className="p-4">
            <div className="flex items-center text-red-800">
              <AlertTriangle className="h-5 w-5 mr-2" />
              <span>API Error: {error} (Showing mock data for demonstration)</span>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Appointments Table */}
      <Card>
        <CardHeader>
          <CardTitle>Appointments</CardTitle>
          <CardDescription>
            {appointments?.pagination.total || 0} total appointments
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Client</TableHead>
                  <TableHead>Service</TableHead>
                  <TableHead>Date & Time</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Payment</TableHead>
                  <TableHead>Location</TableHead>
                  <TableHead>Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {appointments?.data.map((appointment) => {
                  const statusInfo = statusConfig[appointment.status as keyof typeof statusConfig]
                  const StatusIcon = statusInfo?.icon || Clock
                  const latestInvoice = appointment.invoices[0]
                  
                  return (
                    <TableRow key={appointment.id}>
                      <TableCell>
                        <div className="flex items-center space-x-3">
                          <div className="flex-shrink-0">
                            <div className="h-10 w-10 rounded-full bg-gray-200 flex items-center justify-center">
                              <User className="h-5 w-5 text-gray-500" />
                            </div>
                          </div>
                          <div>
                            <div className="text-sm font-medium text-gray-900">
                              {appointment.client.name}
                            </div>
                            <div className="text-sm text-gray-500 flex items-center">
                              <Mail className="h-3 w-3 mr-1" />
                              {appointment.client.email}
                            </div>
                            {appointment.client.phone && (
                              <div className="text-sm text-gray-500 flex items-center">
                                <Phone className="h-3 w-3 mr-1" />
                                {appointment.client.phone}
                              </div>
                            )}
                          </div>
                        </div>
                      </TableCell>
                      
                      <TableCell>
                        <div>
                          <div className="text-sm font-medium text-gray-900">
                            {appointment.service.name}
                          </div>
                          <div className="text-sm text-gray-500">
                            {appointment.service.durationMins} min • {formatCurrency(appointment.service.basePrice)}
                          </div>
                        </div>
                      </TableCell>
                      
                      <TableCell>
                        <div>
                          <div className="text-sm font-medium text-gray-900">
                            {formatDateTime(appointment.startAt)}
                          </div>
                          <div className="text-sm text-gray-500">
                            Duration: {appointment.service.durationMins} minutes
                          </div>
                        </div>
                      </TableCell>
                      
                      <TableCell>
                        <Badge variant={statusInfo?.variant || 'secondary'}>
                          <StatusIcon className="h-3 w-3 mr-1" />
                          {statusInfo?.label || appointment.status}
                        </Badge>
                      </TableCell>
                      
                      <TableCell>
                        {latestInvoice ? (
                          <div>
                            <Badge 
                              variant={latestInvoice.status === 'PAID' ? 'success' : 'warning'}
                            >
                              {latestInvoice.status}
                            </Badge>
                            <div className="text-sm text-gray-500 mt-1">
                              {formatCurrency(latestInvoice.amount)}
                            </div>
                          </div>
                        ) : (
                          <Badge variant="secondary">No Invoice</Badge>
                        )}
                      </TableCell>
                      
                      <TableCell>
                        <div className="text-sm">
                          {appointment.location && (
                            <div className="flex items-center text-gray-600">
                              <MapPin className="h-3 w-3 mr-1" />
                              <span className="truncate max-w-32">{appointment.location}</span>
                            </div>
                          )}
                          {appointment.meetingLink && (
                            <div className="flex items-center text-blue-600 mt-1">
                              <Video className="h-3 w-3 mr-1" />
                              <span>Video Call</span>
                            </div>
                          )}
                        </div>
                      </TableCell>
                      
                      <TableCell>
                        <div className="flex items-center space-x-2">
                          <Link href={`/admin/appointments/${appointment.id}`}>
                            <Button variant="outline" size="sm">
                              View
                            </Button>
                          </Link>
                          <Button variant="ghost" size="sm">
                            <MoreHorizontal className="h-4 w-4" />
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  )
                })}
              </TableBody>
            </Table>
          </div>

          {/* Pagination */}
          {appointments && appointments.pagination.totalPages > 1 && (
            <div className="flex items-center justify-between mt-6">
              <div className="text-sm text-gray-500">
                Showing {((appointments.pagination.page - 1) * appointments.pagination.limit) + 1} to{' '}
                {Math.min(appointments.pagination.page * appointments.pagination.limit, appointments.pagination.total)} of{' '}
                {appointments.pagination.total} appointments
              </div>
              <div className="flex space-x-2">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setPage(page - 1)}
                  disabled={!appointments.pagination.hasPrev}
                >
                  Previous
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setPage(page + 1)}
                  disabled={!appointments.pagination.hasNext}
                >
                  Next
                </Button>
              </div>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  )
}
