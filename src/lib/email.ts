import sgMail from '@sendgrid/mail'
import { format } from 'date-fns'

if (!process.env.SENDGRID_API_KEY) {
  throw new Error('SENDGRID_API_KEY is not set')
}

sgMail.setApiKey(process.env.SENDGRID_API_KEY)

const FROM_EMAIL = process.env.SENDGRID_FROM_EMAIL || 'noreply@bookingsystem.com'
const FROM_NAME = process.env.SENDGRID_FROM_NAME || 'Booking System'

export interface EmailTemplate {
  subject: string
  html: string
  text: string
}

export interface EmailData {
  clientName: string
  appointmentDate: string
  appointmentTime: string
  serviceName: string
  amount?: string
  paymentLink?: string
  rescheduleLink?: string
  cancelLink?: string
  daysUntil?: number
  hoursUntil?: number
}

// Email templates
export const EMAIL_TEMPLATES = {
  INVOICE_CREATED: {
    subject: 'Invoice for your upcoming appointment on {{appointmentDate}}',
    html: `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
        <h2>Payment Required for Your Appointment</h2>
        <p>Hi {{clientName}},</p>
        <p>Your appointment is coming up and payment is now required to confirm your booking.</p>
        
        <div style="background-color: #f8f9fa; padding: 20px; border-radius: 8px; margin: 20px 0;">
          <h3>Appointment Details</h3>
          <p><strong>Service:</strong> {{serviceName}}</p>
          <p><strong>Date:</strong> {{appointmentDate}}</p>
          <p><strong>Time:</strong> {{appointmentTime}}</p>
          <p><strong>Amount:</strong> {{amount}}</p>
        </div>
        
        <div style="text-align: center; margin: 30px 0;">
          <a href="{{paymentLink}}" style="background-color: #007bff; color: white; padding: 12px 24px; text-decoration: none; border-radius: 6px; display: inline-block;">
            Pay Now
          </a>
        </div>
        
        <p>Please complete your payment to secure your appointment. If payment is not received 24 hours before your appointment, it will be automatically cancelled.</p>
        
        <p>Need to reschedule or cancel? <a href="{{rescheduleLink}}">Click here</a></p>
        
        <p>Thank you!</p>
      </div>
    `,
    text: `Hi {{clientName}},

Your appointment is coming up and payment is now required to confirm your booking.

Appointment Details:
Service: {{serviceName}}
Date: {{appointmentDate}}
Time: {{appointmentTime}}
Amount: {{amount}}

Please pay now: {{paymentLink}}

Please complete your payment to secure your appointment. If payment is not received 24 hours before your appointment, it will be automatically cancelled.

Need to reschedule or cancel? Visit: {{rescheduleLink}}

Thank you!`
  },

  REMINDER_21_DAYS: {
    subject: 'Reminder: Payment due for appointment on {{appointmentDate}}',
    html: `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
        <h2>Payment Reminder</h2>
        <p>Hi {{clientName}},</p>
        <p>This is a friendly reminder that payment is still needed for your upcoming appointment in {{daysUntil}} days.</p>
        
        <div style="background-color: #f8f9fa; padding: 20px; border-radius: 8px; margin: 20px 0;">
          <p><strong>Service:</strong> {{serviceName}}</p>
          <p><strong>Date:</strong> {{appointmentDate}}</p>
          <p><strong>Time:</strong> {{appointmentTime}}</p>
          <p><strong>Amount:</strong> {{amount}}</p>
        </div>
        
        <div style="text-align: center; margin: 30px 0;">
          <a href="{{paymentLink}}" style="background-color: #28a745; color: white; padding: 12px 24px; text-decoration: none; border-radius: 6px; display: inline-block;">
            Complete Payment
          </a>
        </div>
        
        <p>Questions? <a href="{{rescheduleLink}}">Manage your appointment</a></p>
      </div>
    `,
    text: `Hi {{clientName}},

This is a friendly reminder that payment is still needed for your upcoming appointment in {{daysUntil}} days.

Service: {{serviceName}}
Date: {{appointmentDate}}
Time: {{appointmentTime}}
Amount: {{amount}}

Complete payment: {{paymentLink}}

Questions? Manage your appointment: {{rescheduleLink}}`
  },

  FINAL_WARNING: {
    subject: 'URGENT: Payment required - Appointment may be cancelled',
    html: `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
        <h2 style="color: #dc3545;">⚠️ Final Payment Warning</h2>
        <p>Hi {{clientName}},</p>
        <p><strong>Your appointment will be automatically cancelled if payment is not received within the next {{daysUntil}} days.</strong></p>
        
        <div style="background-color: #fff3cd; border: 1px solid #ffeaa7; padding: 20px; border-radius: 8px; margin: 20px 0;">
          <p><strong>Service:</strong> {{serviceName}}</p>
          <p><strong>Date:</strong> {{appointmentDate}}</p>
          <p><strong>Time:</strong> {{appointmentTime}}</p>
          <p><strong>Amount:</strong> {{amount}}</p>
        </div>
        
        <div style="text-align: center; margin: 30px 0;">
          <a href="{{paymentLink}}" style="background-color: #dc3545; color: white; padding: 15px 30px; text-decoration: none; border-radius: 6px; display: inline-block; font-weight: bold;">
            PAY NOW TO SECURE APPOINTMENT
          </a>
        </div>
        
        <p>To avoid cancellation, please complete your payment immediately.</p>
      </div>
    `,
    text: `⚠️ FINAL PAYMENT WARNING

Hi {{clientName}},

Your appointment will be automatically cancelled if payment is not received within the next {{daysUntil}} days.

Service: {{serviceName}}
Date: {{appointmentDate}}
Time: {{appointmentTime}}
Amount: {{amount}}

PAY NOW TO SECURE APPOINTMENT: {{paymentLink}}

To avoid cancellation, please complete your payment immediately.`
  },

  PAYMENT_CONFIRMED: {
    subject: 'Payment confirmed - Your appointment is secured!',
    html: `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
        <h2 style="color: #28a745;">✅ Payment Confirmed!</h2>
        <p>Hi {{clientName}},</p>
        <p>Great news! Your payment has been received and your appointment is now confirmed.</p>
        
        <div style="background-color: #d4edda; border: 1px solid #c3e6cb; padding: 20px; border-radius: 8px; margin: 20px 0;">
          <p><strong>Service:</strong> {{serviceName}}</p>
          <p><strong>Date:</strong> {{appointmentDate}}</p>
          <p><strong>Time:</strong> {{appointmentTime}}</p>
          <p><strong>Status:</strong> Confirmed & Paid</p>
        </div>
        
        <p>We look forward to seeing you at your appointment!</p>
        
        <p>Need to make changes? <a href="{{rescheduleLink}}">Manage your appointment</a></p>
      </div>
    `,
    text: `✅ Payment Confirmed!

Hi {{clientName}},

Great news! Your payment has been received and your appointment is now confirmed.

Service: {{serviceName}}
Date: {{appointmentDate}}
Time: {{appointmentTime}}
Status: Confirmed & Paid

We look forward to seeing you at your appointment!

Need to make changes? Manage your appointment: {{rescheduleLink}}`
  },

  APPOINTMENT_CANCELLED: {
    subject: 'Appointment cancelled due to non-payment',
    html: `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
        <h2 style="color: #dc3545;">Appointment Cancelled</h2>
        <p>Hi {{clientName}},</p>
        <p>Unfortunately, your appointment has been automatically cancelled due to non-payment.</p>
        
        <div style="background-color: #f8d7da; border: 1px solid #f5c6cb; padding: 20px; border-radius: 8px; margin: 20px 0;">
          <p><strong>Cancelled Appointment:</strong></p>
          <p><strong>Service:</strong> {{serviceName}}</p>
          <p><strong>Date:</strong> {{appointmentDate}}</p>
          <p><strong>Time:</strong> {{appointmentTime}}</p>
        </div>
        
        <p>If you'd still like to book this service, please contact us to schedule a new appointment.</p>
        
        <div style="text-align: center; margin: 30px 0;">
          <a href="{{rescheduleLink}}" style="background-color: #007bff; color: white; padding: 12px 24px; text-decoration: none; border-radius: 6px; display: inline-block;">
            Book New Appointment
          </a>
        </div>
      </div>
    `,
    text: `Appointment Cancelled

Hi {{clientName}},

Unfortunately, your appointment has been automatically cancelled due to non-payment.

Cancelled Appointment:
Service: {{serviceName}}
Date: {{appointmentDate}}
Time: {{appointmentTime}}

If you'd still like to book this service, please contact us to schedule a new appointment.

Book new appointment: {{rescheduleLink}}`
  }
}

function replaceTemplate(template: string, data: EmailData): string {
  return template.replace(/\{\{(\w+)\}\}/g, (match, key) => {
    return (data as any)[key] || match
  })
}

export async function sendEmail(
  to: string,
  templateKey: keyof typeof EMAIL_TEMPLATES,
  data: EmailData
): Promise<void> {
  try {
    const template = EMAIL_TEMPLATES[templateKey]
    
    const msg = {
      to,
      from: {
        email: FROM_EMAIL,
        name: FROM_NAME,
      },
      subject: replaceTemplate(template.subject, data),
      text: replaceTemplate(template.text, data),
      html: replaceTemplate(template.html, data),
    }

    await sgMail.send(msg)
    console.log(`Email sent to ${to} with template ${templateKey}`)
  } catch (error) {
    console.error('Error sending email:', error)
    throw error
  }
}

export async function sendCustomEmail(
  to: string,
  subject: string,
  html: string,
  text?: string
): Promise<void> {
  try {
    const msg = {
      to,
      from: {
        email: FROM_EMAIL,
        name: FROM_NAME,
      },
      subject,
      html,
      text: text || html.replace(/<[^>]*>/g, ''), // Strip HTML for text version
    }

    await sgMail.send(msg)
    console.log(`Custom email sent to ${to}`)
  } catch (error) {
    console.error('Error sending custom email:', error)
    throw error
  }
}
