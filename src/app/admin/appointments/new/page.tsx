'use client'

import { useState, useEffect } from 'react'
import { useRouter } from 'next/navigation'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { Select } from '@/components/ui/select'
import { Badge } from '@/components/ui/badge'
import { 
  Calendar, 
  Clock, 
  User, 
  Mail, 
  Phone, 
  MapPin, 
  Video, 
  DollarSign,
  ArrowLeft,
  Plus,
  Search,
  CheckCircle,
  AlertTriangle,
  Loader2
} from 'lucide-react'
import Link from 'next/link'
import { formatCurrency } from '@/lib/utils'

interface Client {
  id: string
  name: string
  email: string
  phone?: string
  timezone: string
}

interface Service {
  id: string
  name: string
  description?: string
  durationMins: number
  basePrice: number
  currency: string
  requiresPrepay: boolean
}

interface FormData {
  // Client selection
  clientId: string
  clientData: {
    name: string
    email: string
    phone: string
    timezone: string
  }
  useExistingClient: boolean
  
  // Service and timing
  serviceId: string
  startAt: string
  endAt: string
  
  // Location
  locationType: 'in-person' | 'virtual' | 'phone'
  location: string
  meetingLink: string
  
  // Additional details
  notes: string
  requiresPrepay: boolean
}

export default function NewAppointmentPage() {
  const router = useRouter()
  const [loading, setLoading] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [success, setSuccess] = useState(false)
  
  // Data
  const [clients, setClients] = useState<Client[]>([])
  const [services, setServices] = useState<Service[]>([])
  const [searchingClients, setSearchingClients] = useState(false)
  const [clientSearch, setClientSearch] = useState('')
  
  // Form state
  const [formData, setFormData] = useState<FormData>({
    clientId: '',
    clientData: {
      name: '',
      email: '',
      phone: '',
      timezone: 'America/New_York'
    },
    useExistingClient: true,
    serviceId: '',
    startAt: '',
    endAt: '',
    locationType: 'in-person',
    location: '',
    meetingLink: '',
    notes: '',
    requiresPrepay: true
  })

  // Load initial data
  useEffect(() => {
    loadInitialData()
  }, [])

  // Auto-calculate end time when service or start time changes
  useEffect(() => {
    if (formData.serviceId && formData.startAt) {
      const service = services.find(s => s.id === formData.serviceId)
      if (service) {
        const startDate = new Date(formData.startAt)
        const endDate = new Date(startDate.getTime() + service.durationMins * 60000)
        setFormData(prev => ({
          ...prev,
          endAt: endDate.toISOString().slice(0, 16),
          requiresPrepay: service.requiresPrepay
        }))
      }
    }
  }, [formData.serviceId, formData.startAt, services])

  const loadInitialData = async () => {
    setLoading(true)
    try {
      // Load services (required)
      const servicesRes = await fetch('/api/services?isActive=true')
      if (servicesRes.ok) {
        const servicesResult = await servicesRes.json()
        if (servicesResult.success) {
          setServices(servicesResult.data.data || [])
        }
      } else {
        // Mock services for demonstration
        setServices([
          {
            id: 's1',
            name: 'Initial Consultation',
            description: 'Comprehensive first-time consultation',
            durationMins: 60,
            basePrice: 150,
            currency: 'USD',
            requiresPrepay: true
          },
          {
            id: 's2',
            name: 'Follow-up Session',
            description: 'Follow-up consultation',
            durationMins: 30,
            basePrice: 75,
            currency: 'USD',
            requiresPrepay: true
          },
          {
            id: 's3',
            name: 'Group Workshop',
            description: 'Interactive group session',
            durationMins: 120,
            basePrice: 200,
            currency: 'USD',
            requiresPrepay: false
          }
        ])
      }

      // Load recent clients for quick selection
      const clientsRes = await fetch('/api/clients?limit=20')
      if (clientsRes.ok) {
        const clientsResult = await clientsRes.json()
        if (clientsResult.success) {
          setClients(clientsResult.data.data || [])
        }
      } else {
        // Mock clients for demonstration
        setClients([
          {
            id: 'c1',
            name: 'John Doe',
            email: 'john@example.com',
            phone: '+1234567890',
            timezone: 'America/New_York'
          },
          {
            id: 'c2',
            name: 'Jane Smith',
            email: 'jane@example.com',
            phone: '+1987654321',
            timezone: 'America/Los_Angeles'
          }
        ])
      }
    } catch (err) {
      console.error('Error loading initial data:', err)
      setError('Failed to load services and clients')
    } finally {
      setLoading(false)
    }
  }

  const searchClients = async (query: string) => {
    if (!query.trim()) return
    
    setSearchingClients(true)
    try {
      const response = await fetch(`/api/clients?search=${encodeURIComponent(query)}&limit=10`)
      if (response.ok) {
        const result = await response.json()
        if (result.success) {
          setClients(result.data.data || [])
        }
      }
    } catch (err) {
      console.error('Error searching clients:', err)
    } finally {
      setSearchingClients(false)
    }
  }

  const handleClientSelect = (client: Client) => {
    setFormData(prev => ({
      ...prev,
      clientId: client.id,
      clientData: {
        name: client.name,
        email: client.email,
        phone: client.phone || '',
        timezone: client.timezone
      }
    }))
  }

  const validateForm = (): string | null => {
    if (formData.useExistingClient && !formData.clientId) {
      return 'Please select a client'
    }
    
    if (!formData.useExistingClient) {
      if (!formData.clientData.name.trim()) return 'Client name is required'
      if (!formData.clientData.email.trim()) return 'Client email is required'
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(formData.clientData.email)) {
        return 'Please enter a valid email address'
      }
    }
    
    if (!formData.serviceId) return 'Please select a service'
    if (!formData.startAt) return 'Please select start date and time'
    
    const startDate = new Date(formData.startAt)
    if (startDate <= new Date()) {
      return 'Appointment cannot be scheduled in the past'
    }
    
    if (formData.locationType === 'in-person' && !formData.location.trim()) {
      return 'Please enter the location for in-person appointments'
    }
    
    if (formData.locationType === 'virtual' && !formData.meetingLink.trim()) {
      return 'Please enter the meeting link for virtual appointments'
    }
    
    return null
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    
    const validationError = validateForm()
    if (validationError) {
      setError(validationError)
      return
    }
    
    setSaving(true)
    setError(null)
    
    try {
      const appointmentData = {
        ...(formData.useExistingClient 
          ? { clientId: formData.clientId }
          : { clientData: formData.clientData }
        ),
        serviceId: formData.serviceId,
        startAt: new Date(formData.startAt).toISOString(),
        endAt: new Date(formData.endAt).toISOString(),
        ...(formData.locationType === 'in-person' && { location: formData.location }),
        ...(formData.locationType === 'virtual' && { meetingLink: formData.meetingLink }),
        notes: formData.notes,
        requiresPrepay: formData.requiresPrepay
      }
      
      const response = await fetch('/api/appointments', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Idempotency-Key': `new-appointment-${Date.now()}`
        },
        body: JSON.stringify(appointmentData)
      })
      
      const result = await response.json()
      
      if (result.success) {
        setSuccess(true)
        setTimeout(() => {
          router.push(`/admin/appointments/${result.data.id}`)
        }, 2000)
      } else {
        setError(result.error || 'Failed to create appointment')
      }
    } catch (err) {
      console.error('Error creating appointment:', err)
      setError('Failed to create appointment. Please try again.')
    } finally {
      setSaving(false)
    }
  }

  if (loading) {
    return (
      <div className="p-6">
        <div className="animate-pulse space-y-4">
          <div className="h-8 bg-gray-200 rounded w-1/4"></div>
          <div className="h-64 bg-gray-200 rounded"></div>
        </div>
      </div>
    )
  }

  if (success) {
    return (
      <div className="p-6">
        <Card className="max-w-2xl mx-auto">
          <CardContent className="p-8 text-center">
            <CheckCircle className="h-16 w-16 text-green-500 mx-auto mb-4" />
            <h2 className="text-2xl font-bold text-gray-900 mb-2">Appointment Created!</h2>
            <p className="text-gray-600 mb-4">
              The appointment has been successfully scheduled and all automated processes have been initiated.
            </p>
            <div className="space-x-4">
              <Button onClick={() => router.push('/admin/appointments')}>
                View All Appointments
              </Button>
              <Button variant="outline" onClick={() => router.push('/admin')}>
                Back to Dashboard
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>
    )
  }

  const selectedService = services.find(s => s.id === formData.serviceId)
  const selectedClient = clients.find(c => c.id === formData.clientId)

  return (
    <div className="p-6">
      {/* Header */}
      <div className="mb-8">
        <div className="flex items-center mb-4">
          <Link href="/admin/appointments">
            <Button variant="ghost" size="sm">
              <ArrowLeft className="h-4 w-4 mr-2" />
              Back to Appointments
            </Button>
          </Link>
        </div>
        <h1 className="text-3xl font-bold text-gray-900">Create New Appointment</h1>
        <p className="text-gray-600">Schedule a new appointment with automated payment processing</p>
      </div>

      <form onSubmit={handleSubmit} className="max-w-4xl mx-auto space-y-8">
        {/* Error Message */}
        {error && (
          <Card className="border-red-200 bg-red-50">
            <CardContent className="p-4">
              <div className="flex items-center text-red-800">
                <AlertTriangle className="h-5 w-5 mr-2" />
                <span>{error}</span>
              </div>
            </CardContent>
          </Card>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
          {/* Main Form */}
          <div className="lg:col-span-2 space-y-6">
            {/* Client Selection */}
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center">
                  <User className="h-5 w-5 mr-2" />
                  Client Information
                </CardTitle>
                <CardDescription>
                  Select an existing client or create a new one
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="flex space-x-4">
                  <Button
                    type="button"
                    variant={formData.useExistingClient ? "default" : "outline"}
                    onClick={() => setFormData(prev => ({ ...prev, useExistingClient: true }))}
                  >
                    Existing Client
                  </Button>
                  <Button
                    type="button"
                    variant={!formData.useExistingClient ? "default" : "outline"}
                    onClick={() => setFormData(prev => ({ ...prev, useExistingClient: false }))}
                  >
                    New Client
                  </Button>
                </div>

                {formData.useExistingClient ? (
                  <div className="space-y-4">
                    <div>
                      <Label htmlFor="client-search">Search Clients</Label>
                      <div className="flex space-x-2 mt-1">
                        <Input
                          id="client-search"
                          placeholder="Search by name, email, or phone..."
                          value={clientSearch}
                          onChange={(e) => setClientSearch(e.target.value)}
                        />
                        <Button
                          type="button"
                          variant="outline"
                          onClick={() => searchClients(clientSearch)}
                          disabled={searchingClients}
                        >
                          {searchingClients ? (
                            <Loader2 className="h-4 w-4 animate-spin" />
                          ) : (
                            <Search className="h-4 w-4" />
                          )}
                        </Button>
                      </div>
                    </div>
                    
                    {clients.length > 0 && (
                      <div className="space-y-2 max-h-64 overflow-y-auto">
                        {clients.map((client) => (
                          <div
                            key={client.id}
                            className={`p-3 border rounded-lg cursor-pointer transition-colors ${
                              formData.clientId === client.id
                                ? 'border-blue-500 bg-blue-50'
                                : 'border-gray-200 hover:border-gray-300'
                            }`}
                            onClick={() => handleClientSelect(client)}
                          >
                            <div className="flex items-center justify-between">
                              <div>
                                <div className="font-medium">{client.name}</div>
                                <div className="text-sm text-gray-500 flex items-center">
                                  <Mail className="h-3 w-3 mr-1" />
                                  {client.email}
                                </div>
                                {client.phone && (
                                  <div className="text-sm text-gray-500 flex items-center">
                                    <Phone className="h-3 w-3 mr-1" />
                                    {client.phone}
                                  </div>
                                )}
                              </div>
                              {formData.clientId === client.id && (
                                <CheckCircle className="h-5 w-5 text-blue-500" />
                              )}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div>
                      <Label htmlFor="client-name">Full Name *</Label>
                      <Input
                        id="client-name"
                        value={formData.clientData.name}
                        onChange={(e) => setFormData(prev => ({
                          ...prev,
                          clientData: { ...prev.clientData, name: e.target.value }
                        }))}
                        placeholder="Enter client's full name"
                      />
                    </div>
                    <div>
                      <Label htmlFor="client-email">Email Address *</Label>
                      <Input
                        id="client-email"
                        type="email"
                        value={formData.clientData.email}
                        onChange={(e) => setFormData(prev => ({
                          ...prev,
                          clientData: { ...prev.clientData, email: e.target.value }
                        }))}
                        placeholder="client@example.com"
                      />
                    </div>
                    <div>
                      <Label htmlFor="client-phone">Phone Number</Label>
                      <Input
                        id="client-phone"
                        type="tel"
                        value={formData.clientData.phone}
                        onChange={(e) => setFormData(prev => ({
                          ...prev,
                          clientData: { ...prev.clientData, phone: e.target.value }
                        }))}
                        placeholder="+1 (555) 123-4567"
                      />
                    </div>
                    <div>
                      <Label htmlFor="client-timezone">Timezone</Label>
                      <Select
                        id="client-timezone"
                        value={formData.clientData.timezone}
                        onChange={(e) => setFormData(prev => ({
                          ...prev,
                          clientData: { ...prev.clientData, timezone: e.target.value }
                        }))}
                      >
                        <option value="America/New_York">Eastern Time</option>
                        <option value="America/Chicago">Central Time</option>
                        <option value="America/Denver">Mountain Time</option>
                        <option value="America/Los_Angeles">Pacific Time</option>
                        <option value="UTC">UTC</option>
                      </Select>
                    </div>
                  </div>
                )}
              </CardContent>
            </Card>

            {/* Service Selection */}
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center">
                  <Calendar className="h-5 w-5 mr-2" />
                  Service & Scheduling
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <div>
                  <Label htmlFor="service">Service *</Label>
                  <Select
                    id="service"
                    value={formData.serviceId}
                    onChange={(e) => setFormData(prev => ({ ...prev, serviceId: e.target.value }))}
                  >
                    <option value="">Select a service...</option>
                    {services.map((service) => (
                      <option key={service.id} value={service.id}>
                        {service.name} - {formatCurrency(service.basePrice)} ({service.durationMins} min)
                      </option>
                    ))}
                  </Select>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <Label htmlFor="start-time">Start Date & Time *</Label>
                    <Input
                      id="start-time"
                      type="datetime-local"
                      value={formData.startAt}
                      onChange={(e) => setFormData(prev => ({ ...prev, startAt: e.target.value }))}
                      min={new Date(Date.now() + 60000).toISOString().slice(0, 16)}
                    />
                  </div>
                  <div>
                    <Label htmlFor="end-time">End Date & Time</Label>
                    <Input
                      id="end-time"
                      type="datetime-local"
                      value={formData.endAt}
                      onChange={(e) => setFormData(prev => ({ ...prev, endAt: e.target.value }))}
                      readOnly
                      className="bg-gray-50"
                    />
                    <p className="text-xs text-gray-500 mt-1">
                      Automatically calculated based on service duration
                    </p>
                  </div>
                </div>
              </CardContent>
            </Card>

            {/* Location */}
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center">
                  <MapPin className="h-5 w-5 mr-2" />
                  Location Details
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <div>
                  <Label>Appointment Type</Label>
                  <div className="flex space-x-4 mt-2">
                    {[
                      { value: 'in-person', label: 'In Person', icon: MapPin },
                      { value: 'virtual', label: 'Virtual', icon: Video },
                      { value: 'phone', label: 'Phone Call', icon: Phone }
                    ].map(({ value, label, icon: Icon }) => (
                      <Button
                        key={value}
                        type="button"
                        variant={formData.locationType === value ? "default" : "outline"}
                        onClick={() => setFormData(prev => ({ ...prev, locationType: value as any }))}
                        className="flex items-center"
                      >
                        <Icon className="h-4 w-4 mr-2" />
                        {label}
                      </Button>
                    ))}
                  </div>
                </div>

                {formData.locationType === 'in-person' && (
                  <div>
                    <Label htmlFor="location">Location Address *</Label>
                    <Input
                      id="location"
                      value={formData.location}
                      onChange={(e) => setFormData(prev => ({ ...prev, location: e.target.value }))}
                      placeholder="123 Main St, Suite 100, City, State 12345"
                    />
                  </div>
                )}

                {formData.locationType === 'virtual' && (
                  <div>
                    <Label htmlFor="meeting-link">Meeting Link *</Label>
                    <Input
                      id="meeting-link"
                      type="url"
                      value={formData.meetingLink}
                      onChange={(e) => setFormData(prev => ({ ...prev, meetingLink: e.target.value }))}
                      placeholder="https://meet.google.com/abc-defg-hij"
                    />
                  </div>
                )}
              </CardContent>
            </Card>

            {/* Additional Details */}
            <Card>
              <CardHeader>
                <CardTitle>Additional Details</CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <div>
                  <Label htmlFor="notes">Notes</Label>
                  <Textarea
                    id="notes"
                    value={formData.notes}
                    onChange={(e) => setFormData(prev => ({ ...prev, notes: e.target.value }))}
                    placeholder="Any special instructions or notes for this appointment..."
                    rows={3}
                  />
                </div>

                <div className="flex items-center space-x-2">
                  <input
                    type="checkbox"
                    id="requires-prepay"
                    checked={formData.requiresPrepay}
                    onChange={(e) => setFormData(prev => ({ ...prev, requiresPrepay: e.target.checked }))}
                    className="rounded border-gray-300"
                  />
                  <Label htmlFor="requires-prepay" className="text-sm">
                    Require pre-payment for this appointment
                  </Label>
                </div>
              </CardContent>
            </Card>
          </div>

          {/* Summary Sidebar */}
          <div className="space-y-6">
            <Card>
              <CardHeader>
                <CardTitle className="text-lg">Appointment Summary</CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                {selectedService && (
                  <div className="p-3 bg-blue-50 rounded-lg">
                    <h4 className="font-medium text-blue-900">{selectedService.name}</h4>
                    <p className="text-sm text-blue-700 mt-1">{selectedService.description}</p>
                    <div className="flex items-center justify-between mt-2">
                      <span className="text-sm text-blue-600 flex items-center">
                        <Clock className="h-3 w-3 mr-1" />
                        {selectedService.durationMins} minutes
                      </span>
                      <span className="font-medium text-blue-900 flex items-center">
                        <DollarSign className="h-3 w-3 mr-1" />
                        {formatCurrency(selectedService.basePrice)}
                      </span>
                    </div>
                    {selectedService.requiresPrepay && (
                      <Badge variant="warning" className="mt-2">
                        Pre-payment Required
                      </Badge>
                    )}
                  </div>
                )}

                {(selectedClient || (!formData.useExistingClient && formData.clientData.name)) && (
                  <div className="p-3 bg-green-50 rounded-lg">
                    <h4 className="font-medium text-green-900">Client</h4>
                    <div className="text-sm text-green-700 mt-1">
                      <div>{formData.useExistingClient ? selectedClient?.name : formData.clientData.name}</div>
                      <div className="flex items-center mt-1">
                        <Mail className="h-3 w-3 mr-1" />
                        {formData.useExistingClient ? selectedClient?.email : formData.clientData.email}
                      </div>
                      {(formData.useExistingClient ? selectedClient?.phone : formData.clientData.phone) && (
                        <div className="flex items-center mt-1">
                          <Phone className="h-3 w-3 mr-1" />
                          {formData.useExistingClient ? selectedClient?.phone : formData.clientData.phone}
                        </div>
                      )}
                    </div>
                  </div>
                )}

                {formData.startAt && (
                  <div className="p-3 bg-purple-50 rounded-lg">
                    <h4 className="font-medium text-purple-900">Schedule</h4>
                    <div className="text-sm text-purple-700 mt-1">
                      <div>{new Date(formData.startAt).toLocaleDateString()}</div>
                      <div className="flex items-center mt-1">
                        <Clock className="h-3 w-3 mr-1" />
                        {new Date(formData.startAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                        {formData.endAt && (
                          <span> - {new Date(formData.endAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
                        )}
                      </div>
                    </div>
                  </div>
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="text-lg">What Happens Next?</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="space-y-3 text-sm">
                  <div className="flex items-start space-x-2">
                    <CheckCircle className="h-4 w-4 text-green-500 mt-0.5" />
                    <span>Appointment created in calendar</span>
                  </div>
                  {formData.requiresPrepay && (
                    <>
                      <div className="flex items-start space-x-2">
                        <Clock className="h-4 w-4 text-blue-500 mt-0.5" />
                        <span>Invoice generated 30 days before</span>
                      </div>
                      <div className="flex items-start space-x-2">
                        <Mail className="h-4 w-4 text-blue-500 mt-0.5" />
                        <span>Automated reminders sent</span>
                      </div>
                    </>
                  )}
                  <div className="flex items-start space-x-2">
                    <Calendar className="h-4 w-4 text-green-500 mt-0.5" />
                    <span>Client receives confirmation</span>
                  </div>
                </div>
              </CardContent>
            </Card>
          </div>
        </div>

        {/* Action Buttons */}
        <div className="flex justify-end space-x-4 pt-6 border-t">
          <Link href="/admin/appointments">
            <Button variant="outline">Cancel</Button>
          </Link>
          <Button type="submit" disabled={saving}>
            {saving ? (
              <>
                <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                Creating Appointment...
              </>
            ) : (
              <>
                <Plus className="h-4 w-4 mr-2" />
                Create Appointment
              </>
            )}
          </Button>
        </div>
      </form>
    </div>
  )
}
