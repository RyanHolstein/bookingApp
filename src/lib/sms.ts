import twilio from 'twilio'

if (!process.env.TWILIO_ACCOUNT_SID || !process.env.TWILIO_AUTH_TOKEN) {
  throw new Error('Twilio credentials are not set')
}

const client = twilio(
  process.env.TWILIO_ACCOUNT_SID,
  process.env.TWILIO_AUTH_TOKEN
)

const FROM_PHONE = process.env.TWILIO_PHONE_NUMBER

export interface SmsData {
  clientName: string
  appointmentDate: string
  appointmentTime: string
  serviceName: string
  amount?: string
  paymentLink?: string
  daysUntil?: number
  hoursUntil?: number
}

// SMS templates
export const SMS_TEMPLATES = {
  INVOICE_CREATED: `Hi {{clientName}}! Payment is now required for your {{serviceName}} appointment on {{appointmentDate}} at {{appointmentTime}}. Amount: {{amount}}. Pay now: {{paymentLink}}`,
  
  REMINDER_21_DAYS: `Hi {{clientName}}! Reminder: Payment still needed for your {{serviceName}} appointment in {{daysUntil}} days ({{appointmentDate}}). Pay: {{paymentLink}}`,
  
  REMINDER_14_DAYS: `Hi {{clientName}}! Your {{serviceName}} appointment is in {{daysUntil}} days ({{appointmentDate}}). Please complete payment: {{paymentLink}}`,
  
  REMINDER_7_DAYS: `Hi {{clientName}}! Your {{serviceName}} appointment is in 1 week ({{appointmentDate}}). Payment required: {{paymentLink}}`,
  
  REMINDER_3_DAYS: `Hi {{clientName}}! Your {{serviceName}} appointment is in 3 days ({{appointmentDate}}). Please pay now: {{paymentLink}}`,
  
  REMINDER_1_DAY: `Hi {{clientName}}! Your {{serviceName}} appointment is tomorrow ({{appointmentDate}}). Payment still required: {{paymentLink}}`,
  
  REMINDER_12_HOURS: `Hi {{clientName}}! Your {{serviceName}} appointment is in 12 hours. URGENT: Complete payment now or it will be cancelled: {{paymentLink}}`,
  
  FINAL_WARNING: `⚠️ URGENT {{clientName}}: Your {{serviceName}} appointment on {{appointmentDate}} will be cancelled in {{daysUntil}} days without payment. Pay now: {{paymentLink}}`,
  
  PAYMENT_CONFIRMED: `✅ Hi {{clientName}}! Payment confirmed. Your {{serviceName}} appointment on {{appointmentDate}} at {{appointmentTime}} is secured. See you then!`,
  
  APPOINTMENT_CANCELLED: `Hi {{clientName}}, your {{serviceName}} appointment on {{appointmentDate}} has been cancelled due to non-payment. Contact us to reschedule.`,
}

function replaceTemplate(template: string, data: SmsData): string {
  return template.replace(/\{\{(\w+)\}\}/g, (match, key) => {
    return (data as any)[key] || match
  })
}

export async function sendSms(
  to: string,
  templateKey: keyof typeof SMS_TEMPLATES,
  data: SmsData
): Promise<void> {
  try {
    if (!FROM_PHONE) {
      throw new Error('TWILIO_PHONE_NUMBER is not set')
    }

    // Clean phone number (remove any non-digits and ensure it starts with +)
    const cleanPhone = to.replace(/\D/g, '')
    const formattedPhone = cleanPhone.startsWith('1') ? `+${cleanPhone}` : `+1${cleanPhone}`

    const template = SMS_TEMPLATES[templateKey]
    const message = replaceTemplate(template, data)

    // Ensure message is under 160 characters for single SMS
    const truncatedMessage = message.length > 160 
      ? message.substring(0, 157) + '...' 
      : message

    const result = await client.messages.create({
      body: truncatedMessage,
      from: FROM_PHONE,
      to: formattedPhone,
    })

    console.log(`SMS sent to ${formattedPhone} with template ${templateKey}. SID: ${result.sid}`)
  } catch (error) {
    console.error('Error sending SMS:', error)
    throw error
  }
}

export async function sendCustomSms(
  to: string,
  message: string
): Promise<void> {
  try {
    if (!FROM_PHONE) {
      throw new Error('TWILIO_PHONE_NUMBER is not set')
    }

    // Clean phone number
    const cleanPhone = to.replace(/\D/g, '')
    const formattedPhone = cleanPhone.startsWith('1') ? `+${cleanPhone}` : `+1${cleanPhone}`

    // Ensure message is under 160 characters
    const truncatedMessage = message.length > 160 
      ? message.substring(0, 157) + '...' 
      : message

    const result = await client.messages.create({
      body: truncatedMessage,
      from: FROM_PHONE,
      to: formattedPhone,
    })

    console.log(`Custom SMS sent to ${formattedPhone}. SID: ${result.sid}`)
  } catch (error) {
    console.error('Error sending custom SMS:', error)
    throw error
  }
}

// Utility function to validate phone number format
export function isValidPhoneNumber(phone: string): boolean {
  const cleaned = phone.replace(/\D/g, '')
  return cleaned.length >= 10 && cleaned.length <= 15
}
