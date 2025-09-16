import { Job } from 'bullmq'
import { prisma } from '@/lib/db'
import { stripe, createInvoice, createCustomer } from '@/lib/stripe'
import { sendEmail, EMAIL_TEMPLATES, EmailData } from '@/lib/email'
import { sendSms, SMS_TEMPLATES, SmsData } from '@/lib/sms'
import { 
  createCalendarEvent, 
  updateCalendarEvent, 
  deleteCalendarEvent,
  formatAppointmentForCalendar 
} from '@/lib/google-calendar'
import { 
  JobType,
  ScheduleInvoiceJobData,
  SendReminderJobData,
  CheckNonpaymentJobData,
  AutoCancelJobData,
  SyncCalendarJobData,
  SendEmailJobData,
  SendSmsJobData,
  cancelAppointmentJobs,
  scheduleReminderJob,
  scheduleAutoCancelJob
} from '@/lib/queue'
import { AppointmentStatus, InvoiceStatus, ReminderStatus, UserRole } from '@prisma/client'
import { format, addDays, differenceInDays, differenceInHours } from 'date-fns'

// Job handler for creating and sending invoices
export async function handleScheduleInvoice(job: Job<ScheduleInvoiceJobData>) {
  const { appointmentId, dueDate } = job.data
  
  try {
    // Get appointment with related data
    const appointment = await prisma.appointment.findUnique({
      where: { id: appointmentId },
      include: {
        client: true,
        service: true,
        invoices: true,
      },
    })

    if (!appointment) {
      throw new Error(`Appointment ${appointmentId} not found`)
    }

    if (appointment.status !== AppointmentStatus.SCHEDULED) {
      console.log(`Appointment ${appointmentId} is not in SCHEDULED status, skipping invoice creation`)
      return
    }

    // Check if invoice already exists
    const existingInvoice = appointment.invoices.find(inv => 
      inv.status === InvoiceStatus.OPEN || inv.status === InvoiceStatus.DRAFT
    )
    
    if (existingInvoice) {
      console.log(`Invoice already exists for appointment ${appointmentId}`)
      return
    }

    // Create or get Stripe customer
    let stripeCustomerId = appointment.client.stripeCustomerId
    if (!stripeCustomerId) {
      const customer = await createCustomer({
        email: appointment.client.email,
        name: appointment.client.name,
        phone: appointment.client.phone || undefined,
        metadata: {
          clientId: appointment.client.id,
        },
      })
      stripeCustomerId = customer.id

      // Update client with Stripe customer ID
      await prisma.client.update({
        where: { id: appointment.client.id },
        data: { stripeCustomerId },
      })
    }

    // Create Stripe invoice
    const stripeInvoice = await createInvoice({
      customerId: stripeCustomerId,
      amount: Number(appointment.service.basePrice),
      currency: appointment.service.currency.toLowerCase(),
      description: `${appointment.service.name} - ${format(appointment.startAt, 'PPP p')}`,
      dueDate,
      metadata: {
        appointmentId: appointment.id,
        clientId: appointment.client.id,
        serviceId: appointment.service.id,
      },
    })

    // Save invoice to database
    const dbInvoice = await prisma.invoice.create({
      data: {
        appointmentId: appointment.id,
        stripeInvoiceId: stripeInvoice.id,
        amount: appointment.service.basePrice,
        currency: appointment.service.currency,
        status: InvoiceStatus.DRAFT,
        dueAt: dueDate,
      },
    })

    // Send the invoice
    await stripe.invoices.sendInvoice(stripeInvoice.id)
    
    // Update invoice status
    await prisma.invoice.update({
      where: { id: dbInvoice.id },
      data: { status: InvoiceStatus.OPEN },
    })

    // Update appointment status
    await prisma.appointment.update({
      where: { id: appointmentId },
      data: { status: AppointmentStatus.PENDING_PAYMENT },
    })

    // Send email notification
    const emailData: EmailData = {
      clientName: appointment.client.name,
      appointmentDate: format(appointment.startAt, 'EEEE, MMMM d, yyyy'),
      appointmentTime: format(appointment.startAt, 'h:mm a'),
      serviceName: appointment.service.name,
      amount: `${appointment.service.currency} ${appointment.service.basePrice}`,
      paymentLink: stripeInvoice.hosted_invoice_url || '',
      rescheduleLink: `${process.env.APP_URL}/appointments/${appointment.id}/manage`,
    }

    await sendEmail(appointment.client.email, 'INVOICE_CREATED', emailData)

    // Send SMS if phone number exists
    if (appointment.client.phone) {
      const smsData: SmsData = {
        clientName: appointment.client.name,
        appointmentDate: format(appointment.startAt, 'M/d'),
        appointmentTime: format(appointment.startAt, 'h:mm a'),
        serviceName: appointment.service.name,
        amount: `$${appointment.service.basePrice}`,
        paymentLink: stripeInvoice.hosted_invoice_url || '',
      }
      
      await sendSms(appointment.client.phone, 'INVOICE_CREATED', smsData)
    }

    // Schedule reminder jobs based on config
    const reminderConfig = await getReminderConfig()
    for (const reminder of reminderConfig.reminders) {
      const reminderDate = new Date(appointment.startAt.getTime() - reminder.offsetMs)
      if (reminderDate > new Date()) {
        await scheduleReminderJob(
          appointmentId,
          reminderDate,
          'both',
          reminder.templateKey
        )
      }
    }

    // Schedule auto-cancel job
    const autoCancelDate = new Date(appointment.startAt.getTime() - (24 * 60 * 60 * 1000)) // 24h before
    if (autoCancelDate > new Date()) {
      await scheduleAutoCancelJob(appointmentId, autoCancelDate)
    }

    // Create audit log
    await prisma.auditLog.create({
      data: {
        actor: 'system',
        action: 'invoice_created',
        entity: 'appointment',
        entityId: appointmentId,
        appointmentId,
        data: {
          invoiceId: dbInvoice.id,
          stripeInvoiceId: stripeInvoice.id,
          amount: appointment.service.basePrice,
        },
      },
    })

    console.log(`Invoice created and sent for appointment ${appointmentId}`)
  } catch (error) {
    console.error(`Error creating invoice for appointment ${appointmentId}:`, error)
    throw error
  }
}

// Job handler for sending reminders
export async function handleSendReminder(job: Job<SendReminderJobData>) {
  const { appointmentId, reminderType, templateKey } = job.data
  
  try {
    const appointment = await prisma.appointment.findUnique({
      where: { id: appointmentId },
      include: {
        client: true,
        service: true,
        invoices: {
          where: {
            status: { in: [InvoiceStatus.OPEN, InvoiceStatus.PAID] }
          },
          orderBy: { createdAt: 'desc' },
          take: 1,
        },
      },
    })

    if (!appointment) {
      throw new Error(`Appointment ${appointmentId} not found`)
    }

    // Skip if appointment is already paid or cancelled
    if (appointment.status === AppointmentStatus.CONFIRMED || 
        appointment.status === AppointmentStatus.CANCELLED) {
      console.log(`Appointment ${appointmentId} is ${appointment.status}, skipping reminder`)
      return
    }

    const invoice = appointment.invoices[0]
    if (!invoice) {
      console.log(`No invoice found for appointment ${appointmentId}, skipping reminder`)
      return
    }

    if (invoice.status === InvoiceStatus.PAID) {
      console.log(`Invoice for appointment ${appointmentId} is already paid, skipping reminder`)
      return
    }

    const daysUntil = differenceInDays(appointment.startAt, new Date())
    const hoursUntil = differenceInHours(appointment.startAt, new Date())

    // Get invoice payment URL
    const stripeInvoice = await stripe.invoices.retrieve(invoice.stripeInvoiceId)
    const paymentLink = stripeInvoice.hosted_invoice_url || ''

    // Send email reminder
    if (reminderType === 'email' || reminderType === 'both') {
      const emailData: EmailData = {
        clientName: appointment.client.name,
        appointmentDate: format(appointment.startAt, 'EEEE, MMMM d, yyyy'),
        appointmentTime: format(appointment.startAt, 'h:mm a'),
        serviceName: appointment.service.name,
        amount: `${appointment.service.currency} ${appointment.service.basePrice}`,
        paymentLink,
        rescheduleLink: `${process.env.APP_URL}/appointments/${appointment.id}/manage`,
        daysUntil,
        hoursUntil,
      }

      const emailTemplateKey = templateKey as keyof typeof EMAIL_TEMPLATES
      if (EMAIL_TEMPLATES[emailTemplateKey]) {
        await sendEmail(appointment.client.email, emailTemplateKey, emailData)
      }
    }

    // Send SMS reminder
    if ((reminderType === 'sms' || reminderType === 'both') && appointment.client.phone) {
      const smsData: SmsData = {
        clientName: appointment.client.name,
        appointmentDate: format(appointment.startAt, 'M/d'),
        appointmentTime: format(appointment.startAt, 'h:mm a'),
        serviceName: appointment.service.name,
        amount: `$${appointment.service.basePrice}`,
        paymentLink,
        daysUntil,
        hoursUntil,
      }

      const smsTemplateKey = templateKey as keyof typeof SMS_TEMPLATES
      if (SMS_TEMPLATES[smsTemplateKey]) {
        await sendSms(appointment.client.phone, smsTemplateKey, smsData)
      }
    }

    // Create reminder record
    await prisma.reminder.create({
      data: {
        appointmentId,
        type: reminderType.toUpperCase() as any,
        templateKey,
        scheduledFor: new Date(),
        sentAt: new Date(),
        status: ReminderStatus.SENT,
      },
    })

    console.log(`Reminder sent for appointment ${appointmentId} using template ${templateKey}`)
  } catch (error) {
    console.error(`Error sending reminder for appointment ${appointmentId}:`, error)
    
    // Create failed reminder record
    await prisma.reminder.create({
      data: {
        appointmentId,
        type: reminderType.toUpperCase() as any,
        templateKey,
        scheduledFor: new Date(),
        status: ReminderStatus.FAILED,
        errorMessage: error instanceof Error ? error.message : 'Unknown error',
      },
    })
    
    throw error
  }
}

// Job handler for auto-cancelling unpaid appointments
export async function handleAutoCancel(job: Job<AutoCancelJobData>) {
  const { appointmentId } = job.data
  
  try {
    const appointment = await prisma.appointment.findUnique({
      where: { id: appointmentId },
      include: {
        client: true,
        service: true,
        invoices: {
          where: {
            status: { in: [InvoiceStatus.OPEN, InvoiceStatus.PAID] }
          },
          orderBy: { createdAt: 'desc' },
          take: 1,
        },
      },
    })

    if (!appointment) {
      console.log(`Appointment ${appointmentId} not found for auto-cancel`)
      return
    }

    // Skip if already paid or cancelled
    if (appointment.status === AppointmentStatus.CONFIRMED || 
        appointment.status === AppointmentStatus.CANCELLED) {
      console.log(`Appointment ${appointmentId} is ${appointment.status}, skipping auto-cancel`)
      return
    }

    const invoice = appointment.invoices[0]
    if (invoice && invoice.status === InvoiceStatus.PAID) {
      console.log(`Invoice for appointment ${appointmentId} is paid, skipping auto-cancel`)
      return
    }

    // Cancel the appointment
    await prisma.appointment.update({
      where: { id: appointmentId },
      data: { status: AppointmentStatus.CANCELLED },
    })

    // Void the Stripe invoice if it exists
    if (invoice) {
      try {
        await stripe.invoices.voidInvoice(invoice.stripeInvoiceId)
        await prisma.invoice.update({
          where: { id: invoice.id },
          data: { status: InvoiceStatus.VOID },
        })
      } catch (error) {
        console.error(`Error voiding Stripe invoice ${invoice.stripeInvoiceId}:`, error)
      }
    }

    // Remove calendar event
    if (appointment.externalCalendarEventId) {
      try {
        await deleteCalendarEvent(appointment.externalCalendarEventId)
      } catch (error) {
        console.error(`Error deleting calendar event ${appointment.externalCalendarEventId}:`, error)
      }
    }

    // Cancel all pending jobs for this appointment
    await cancelAppointmentJobs(appointmentId)

    // Send cancellation notification
    const emailData: EmailData = {
      clientName: appointment.client.name,
      appointmentDate: format(appointment.startAt, 'EEEE, MMMM d, yyyy'),
      appointmentTime: format(appointment.startAt, 'h:mm a'),
      serviceName: appointment.service.name,
      rescheduleLink: `${process.env.APP_URL}/book`,
    }

    await sendEmail(appointment.client.email, 'APPOINTMENT_CANCELLED', emailData)

    if (appointment.client.phone) {
      const smsData: SmsData = {
        clientName: appointment.client.name,
        appointmentDate: format(appointment.startAt, 'M/d'),
        appointmentTime: format(appointment.startAt, 'h:mm a'),
        serviceName: appointment.service.name,
      }
      
      await sendSms(appointment.client.phone, 'APPOINTMENT_CANCELLED', smsData)
    }

    // Notify staff
    const adminUsers = await prisma.user.findMany({
      where: { role: { in: [UserRole.ADMIN, UserRole.STAFF] } },
    })

    for (const admin of adminUsers) {
      await sendEmail(admin.email, 'APPOINTMENT_CANCELLED', {
        ...emailData,
        clientName: `${appointment.client.name} (${appointment.client.email})`,
      })
    }

    // Create audit log
    await prisma.auditLog.create({
      data: {
        actor: 'system',
        action: 'appointment_auto_cancelled',
        entity: 'appointment',
        entityId: appointmentId,
        appointmentId,
        data: {
          reason: 'non_payment',
          cancelledAt: new Date(),
        },
      },
    })

    console.log(`Appointment ${appointmentId} auto-cancelled due to non-payment`)
  } catch (error) {
    console.error(`Error auto-cancelling appointment ${appointmentId}:`, error)
    throw error
  }
}

// Job handler for syncing calendar events
export async function handleSyncCalendar(job: Job<SyncCalendarJobData>) {
  const { appointmentId, action } = job.data
  
  try {
    const appointment = await prisma.appointment.findUnique({
      where: { id: appointmentId },
      include: {
        client: true,
        service: true,
        invoices: {
          where: { status: InvoiceStatus.PAID },
          take: 1,
        },
      },
    })

    if (!appointment) {
      throw new Error(`Appointment ${appointmentId} not found`)
    }

    const isPaid = appointment.invoices.length > 0

    switch (action) {
      case 'create':
        const calendarEvent = formatAppointmentForCalendar({
          clientName: appointment.client.name,
          clientEmail: appointment.client.email,
          serviceName: appointment.service.name,
          startAt: appointment.startAt,
          endAt: appointment.endAt,
          location: appointment.location,
          meetingLink: appointment.meetingLink,
          notes: appointment.notes,
          isPaid,
        })

        const eventId = await createCalendarEvent(calendarEvent)
        
        await prisma.appointment.update({
          where: { id: appointmentId },
          data: { externalCalendarEventId: eventId },
        })
        break

      case 'update':
        if (appointment.externalCalendarEventId) {
          const updatedEvent = formatAppointmentForCalendar({
            clientName: appointment.client.name,
            clientEmail: appointment.client.email,
            serviceName: appointment.service.name,
            startAt: appointment.startAt,
            endAt: appointment.endAt,
            location: appointment.location,
            meetingLink: appointment.meetingLink,
            notes: appointment.notes,
            isPaid,
          })

          await updateCalendarEvent(appointment.externalCalendarEventId, updatedEvent)
        }
        break

      case 'delete':
        if (appointment.externalCalendarEventId) {
          await deleteCalendarEvent(appointment.externalCalendarEventId)
          
          await prisma.appointment.update({
            where: { id: appointmentId },
            data: { externalCalendarEventId: null },
          })
        }
        break
    }

    console.log(`Calendar ${action} completed for appointment ${appointmentId}`)
  } catch (error) {
    console.error(`Error syncing calendar for appointment ${appointmentId}:`, error)
    throw error
  }
}

// Job handler for sending emails
export async function handleSendEmail(job: Job<SendEmailJobData>) {
  const { to, subject, template, data } = job.data
  
  try {
    if (EMAIL_TEMPLATES[template as keyof typeof EMAIL_TEMPLATES]) {
      await sendEmail(to, template as keyof typeof EMAIL_TEMPLATES, data as EmailData)
    } else {
      // Handle custom email
      await sendCustomEmail(to, subject, data.html || '', data.text)
    }
  } catch (error) {
    console.error(`Error sending email to ${to}:`, error)
    throw error
  }
}

// Job handler for sending SMS
export async function handleSendSms(job: Job<SendSmsJobData>) {
  const { to, message } = job.data
  
  try {
    await sendCustomSms(to, message)
  } catch (error) {
    console.error(`Error sending SMS to ${to}:`, error)
    throw error
  }
}

// Utility function to get reminder configuration
async function getReminderConfig() {
  const config = await prisma.config.findUnique({
    where: { key: 'reminder_schedule' },
  })

  const defaultConfig = {
    reminders: [
      { offsetMs: 21 * 24 * 60 * 60 * 1000, templateKey: 'REMINDER_21_DAYS' },
      { offsetMs: 14 * 24 * 60 * 60 * 1000, templateKey: 'REMINDER_14_DAYS' },
      { offsetMs: 7 * 24 * 60 * 60 * 1000, templateKey: 'REMINDER_7_DAYS' },
      { offsetMs: 3 * 24 * 60 * 60 * 1000, templateKey: 'REMINDER_3_DAYS' },
      { offsetMs: 1 * 24 * 60 * 60 * 1000, templateKey: 'REMINDER_1_DAY' },
      { offsetMs: 12 * 60 * 60 * 1000, templateKey: 'REMINDER_12_HOURS' },
    ]
  }

  return config?.value as typeof defaultConfig || defaultConfig
}

// Helper function to send custom email (referenced in email handler)
async function sendCustomEmail(to: string, subject: string, html: string, text?: string) {
  const { sendCustomEmail: sendEmail } = await import('@/lib/email')
  return sendEmail(to, subject, html, text)
}
