import Stripe from 'stripe'

if (!process.env.STRIPE_SECRET_KEY) {
  throw new Error('STRIPE_SECRET_KEY is not set')
}

export const stripe = new Stripe(process.env.STRIPE_SECRET_KEY, {
  apiVersion: '2024-06-20',
})

export const stripeConfig = {
  publishableKey: process.env.STRIPE_PUBLISHABLE_KEY!,
  webhookSecret: process.env.STRIPE_WEBHOOK_SECRET!,
}

// Stripe utility functions
export async function createInvoice({
  customerId,
  amount,
  currency = 'usd',
  description,
  dueDate,
  metadata = {},
}: {
  customerId: string
  amount: number
  currency?: string
  description: string
  dueDate?: Date
  metadata?: Record<string, string>
}) {
  try {
    // Create invoice item first
    const invoiceItem = await stripe.invoiceItems.create({
      customer: customerId,
      amount: Math.round(amount * 100), // Convert to cents
      currency,
      description,
    })

    // Create the invoice
    const invoice = await stripe.invoices.create({
      customer: customerId,
      collection_method: 'send_invoice',
      days_until_due: dueDate ? Math.ceil((dueDate.getTime() - Date.now()) / (1000 * 60 * 60 * 24)) : 0,
      metadata,
      auto_advance: true,
    })

    return invoice
  } catch (error) {
    console.error('Error creating Stripe invoice:', error)
    throw error
  }
}

export async function createCustomer({
  email,
  name,
  phone,
  metadata = {},
}: {
  email: string
  name: string
  phone?: string
  metadata?: Record<string, string>
}) {
  try {
    const customer = await stripe.customers.create({
      email,
      name,
      phone,
      metadata,
    })
    return customer
  } catch (error) {
    console.error('Error creating Stripe customer:', error)
    throw error
  }
}

export async function sendInvoice(invoiceId: string) {
  try {
    const invoice = await stripe.invoices.sendInvoice(invoiceId)
    return invoice
  } catch (error) {
    console.error('Error sending Stripe invoice:', error)
    throw error
  }
}

export async function createPaymentLink({
  priceId,
  quantity = 1,
  metadata = {},
}: {
  priceId: string
  quantity?: number
  metadata?: Record<string, string>
}) {
  try {
    const paymentLink = await stripe.paymentLinks.create({
      line_items: [
        {
          price: priceId,
          quantity,
        },
      ],
      metadata,
    })
    return paymentLink
  } catch (error) {
    console.error('Error creating payment link:', error)
    throw error
  }
}

export async function constructWebhookEvent(
  payload: string | Buffer,
  signature: string
) {
  try {
    const event = stripe.webhooks.constructEvent(
      payload,
      signature,
      stripeConfig.webhookSecret
    )
    return event
  } catch (error) {
    console.error('Error constructing webhook event:', error)
    throw error
  }
}
