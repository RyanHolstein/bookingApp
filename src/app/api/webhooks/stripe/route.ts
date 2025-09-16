import { NextRequest } from 'next/server'
import { headers } from 'next/headers'
import { prisma } from '@/lib/db'
import { constructWebhookEvent } from '@/lib/stripe'
import { errorResponse, successResponse, createAuditLog } from '@/lib/api-utils'
import { scheduleCalendarSyncJob, cancelAppointmentJobs, scheduleEmailJob } from '@/lib/queue'
import { AppointmentStatus, InvoiceStatus, PaymentStatus } from '@prisma/client'
import Stripe from 'stripe'

// POST /api/webhooks/stripe - Handle Stripe webhook events
export async function POST(request: NextRequest) {
  try {
    const body = await request.text()
    const signature = headers().get('stripe-signature')

    if (!signature) {
      return errorResponse('Missing stripe-signature header', 400)
    }

    // Construct and verify webhook event
    let event: Stripe.Event
    try {
      event = await constructWebhookEvent(body, signature)
    } catch (error) {
      console.error('Webhook signature verification failed:', error)
      return errorResponse('Invalid signature', 400)
    }

    console.log(`Processing Stripe webhook: ${event.type}`)

    // Handle different event types
    switch (event.type) {
      case 'invoice.paid':
        await handleInvoicePaid(event)
        break

      case 'invoice.payment_failed':
        await handleInvoicePaymentFailed(event)
        break

      case 'invoice.voided':
        await handleInvoiceVoided(event)
        break

      case 'payment_intent.succeeded':
        await handlePaymentIntentSucceeded(event)
        break

      case 'payment_intent.payment_failed':
        await handlePaymentIntentFailed(event)
        break

      case 'customer.created':
        await handleCustomerCreated(event)
        break

      case 'customer.updated':
        await handleCustomerUpdated(event)
        break

      default:
        console.log(`Unhandled event type: ${event.type}`)
    }

    return successResponse({ received: true })

  } catch (error) {
    console.error('Error processing Stripe webhook:', error)
    return errorResponse('Webhook processing failed', 500)
  }
}

async function handleInvoicePaid(event: Stripe.Event) {
  const invoice = event.data.object as Stripe.Invoice

  try {
    // Find the invoice in our database
    const dbInvoice = await prisma.invoice.findUnique({
      where: { stripeInvoiceId: invoice.id },
      include: {
        appointment: {
          include: {
            client: true,
            service: true,
          },
        },
      },
    })

    if (!dbInvoice) {
      console.error(`Invoice not found in database: ${invoice.id}`)
      return
    }

    // Update invoice status
    await prisma.invoice.update({
      where: { id: dbInvoice.id },
      data: {
        status: InvoiceStatus.PAID,
        paidAt: new Date(invoice.status_transitions.paid_at! * 1000),
      },
    })

    // Update appointment status to confirmed
    const updatedAppointment = await prisma.appointment.update({
      where: { id: dbInvoice.appointmentId },
      data: { status: AppointmentStatus.CONFIRMED },
      include: {
        client: true,
        service: true,
      },
    })

    // Cancel any pending reminder jobs (payment received)
    await cancelAppointmentJobs(dbInvoice.appointmentId)

    // Update calendar event to show as paid
    await scheduleCalendarSyncJob(dbInvoice.appointmentId, 'update', 1000)

    // Send payment confirmation email
    const { format } = await import('date-fns')
    await scheduleEmailJob(
      updatedAppointment.client.email,
      'Payment Confirmed - Appointment Secured',
      'PAYMENT_CONFIRMED',
      {
        clientName: updatedAppointment.client.name,
        appointmentDate: format(updatedAppointment.startAt, 'EEEE, MMMM d, yyyy'),
        appointmentTime: format(updatedAppointment.startAt, 'h:mm a'),
        serviceName: updatedAppointment.service.name,
        amount: `${updatedAppointment.service.currency} ${updatedAppointment.service.basePrice}`,
        rescheduleLink: `${process.env.APP_URL}/appointments/${updatedAppointment.id}/manage`,
      }
    )

    // Create audit log
    await createAuditLog({
      actor: 'stripe_webhook',
      action: 'payment_received',
      entity: 'appointment',
      entityId: dbInvoice.appointmentId,
      appointmentId: dbInvoice.appointmentId,
      data: {
        invoiceId: dbInvoice.id,
        stripeInvoiceId: invoice.id,
        amount: invoice.amount_paid / 100,
        currency: invoice.currency,
        paidAt: new Date(invoice.status_transitions.paid_at! * 1000),
      },
    })

    console.log(`Payment confirmed for appointment ${dbInvoice.appointmentId}`)

  } catch (error) {
    console.error(`Error handling invoice.paid for ${invoice.id}:`, error)
    throw error
  }
}

async function handleInvoicePaymentFailed(event: Stripe.Event) {
  const invoice = event.data.object as Stripe.Invoice

  try {
    const dbInvoice = await prisma.invoice.findUnique({
      where: { stripeInvoiceId: invoice.id },
      include: {
        appointment: {
          include: {
            client: true,
            service: true,
          },
        },
      },
    })

    if (!dbInvoice) {
      console.error(`Invoice not found in database: ${invoice.id}`)
      return
    }

    // Send payment failed notification
    const { format } = await import('date-fns')
    await scheduleEmailJob(
      dbInvoice.appointment.client.email,
      'Payment Failed - Action Required',
      'PAYMENT_FAILED',
      {
        clientName: dbInvoice.appointment.client.name,
        appointmentDate: format(dbInvoice.appointment.startAt, 'EEEE, MMMM d, yyyy'),
        appointmentTime: format(dbInvoice.appointment.startAt, 'h:mm a'),
        serviceName: dbInvoice.appointment.service.name,
        amount: `${dbInvoice.appointment.service.currency} ${dbInvoice.appointment.service.basePrice}`,
        paymentLink: invoice.hosted_invoice_url || '',
        rescheduleLink: `${process.env.APP_URL}/appointments/${dbInvoice.appointment.id}/manage`,
      }
    )

    // Create audit log
    await createAuditLog({
      actor: 'stripe_webhook',
      action: 'payment_failed',
      entity: 'appointment',
      entityId: dbInvoice.appointmentId,
      appointmentId: dbInvoice.appointmentId,
      data: {
        invoiceId: dbInvoice.id,
        stripeInvoiceId: invoice.id,
        failureReason: invoice.last_finalization_error?.message || 'Unknown',
      },
    })

    console.log(`Payment failed for appointment ${dbInvoice.appointmentId}`)

  } catch (error) {
    console.error(`Error handling invoice.payment_failed for ${invoice.id}:`, error)
    throw error
  }
}

async function handleInvoiceVoided(event: Stripe.Event) {
  const invoice = event.data.object as Stripe.Invoice

  try {
    const dbInvoice = await prisma.invoice.findUnique({
      where: { stripeInvoiceId: invoice.id },
    })

    if (!dbInvoice) {
      console.error(`Invoice not found in database: ${invoice.id}`)
      return
    }

    // Update invoice status
    await prisma.invoice.update({
      where: { id: dbInvoice.id },
      data: { status: InvoiceStatus.VOID },
    })

    // Create audit log
    await createAuditLog({
      actor: 'stripe_webhook',
      action: 'invoice_voided',
      entity: 'invoice',
      entityId: dbInvoice.id,
      appointmentId: dbInvoice.appointmentId,
      data: {
        stripeInvoiceId: invoice.id,
        voidedAt: new Date(),
      },
    })

    console.log(`Invoice voided: ${invoice.id}`)

  } catch (error) {
    console.error(`Error handling invoice.voided for ${invoice.id}:`, error)
    throw error
  }
}

async function handlePaymentIntentSucceeded(event: Stripe.Event) {
  const paymentIntent = event.data.object as Stripe.PaymentIntent

  try {
    // Find appointment by metadata
    const appointmentId = paymentIntent.metadata?.appointmentId
    if (!appointmentId) {
      console.log(`No appointment ID in payment intent metadata: ${paymentIntent.id}`)
      return
    }

    // Create payment record
    const appointment = await prisma.appointment.findUnique({
      where: { id: appointmentId },
      include: {
        service: true,
      },
    })

    if (!appointment) {
      console.error(`Appointment not found: ${appointmentId}`)
      return
    }

    await prisma.payment.create({
      data: {
        appointmentId,
        stripePaymentIntentId: paymentIntent.id,
        amount: paymentIntent.amount / 100,
        currency: paymentIntent.currency.toUpperCase(),
        status: PaymentStatus.SUCCEEDED,
        receivedAt: new Date(),
      },
    })

    console.log(`Payment recorded for appointment ${appointmentId}`)

  } catch (error) {
    console.error(`Error handling payment_intent.succeeded for ${paymentIntent.id}:`, error)
    throw error
  }
}

async function handlePaymentIntentFailed(event: Stripe.Event) {
  const paymentIntent = event.data.object as Stripe.PaymentIntent

  try {
    const appointmentId = paymentIntent.metadata?.appointmentId
    if (!appointmentId) {
      return
    }

    await prisma.payment.create({
      data: {
        appointmentId,
        stripePaymentIntentId: paymentIntent.id,
        amount: paymentIntent.amount / 100,
        currency: paymentIntent.currency.toUpperCase(),
        status: PaymentStatus.FAILED,
      },
    })

    console.log(`Failed payment recorded for appointment ${appointmentId}`)

  } catch (error) {
    console.error(`Error handling payment_intent.payment_failed for ${paymentIntent.id}:`, error)
    throw error
  }
}

async function handleCustomerCreated(event: Stripe.Event) {
  const customer = event.data.object as Stripe.Customer

  try {
    const clientId = customer.metadata?.clientId
    if (!clientId) {
      return
    }

    // Update client with Stripe customer ID
    await prisma.client.update({
      where: { id: clientId },
      data: { stripeCustomerId: customer.id },
    })

    console.log(`Client ${clientId} linked to Stripe customer ${customer.id}`)

  } catch (error) {
    console.error(`Error handling customer.created for ${customer.id}:`, error)
    throw error
  }
}

async function handleCustomerUpdated(event: Stripe.Event) {
  const customer = event.data.object as Stripe.Customer

  try {
    const clientId = customer.metadata?.clientId
    if (!clientId) {
      return
    }

    // Update client information if needed
    await prisma.client.update({
      where: { id: clientId },
      data: {
        name: customer.name || undefined,
        email: customer.email || undefined,
        phone: customer.phone || undefined,
      },
    })

    console.log(`Client ${clientId} updated from Stripe customer ${customer.id}`)

  } catch (error) {
    console.error(`Error handling customer.updated for ${customer.id}:`, error)
    throw error
  }
}
