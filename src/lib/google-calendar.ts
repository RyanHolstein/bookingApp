import { google } from 'googleapis'
import { JWT } from 'google-auth-library'

if (!process.env.GOOGLE_CLIENT_EMAIL || !process.env.GOOGLE_PRIVATE_KEY) {
  throw new Error('Google Calendar credentials are not set')
}

const auth = new JWT({
  email: process.env.GOOGLE_CLIENT_EMAIL,
  key: process.env.GOOGLE_PRIVATE_KEY.replace(/\\n/g, '\n'),
  scopes: ['https://www.googleapis.com/auth/calendar'],
})

const calendar = google.calendar({ version: 'v3', auth })

const CALENDAR_ID = process.env.GOOGLE_CALENDAR_ID || 'primary'

export interface CalendarEvent {
  id?: string
  summary: string
  description?: string
  location?: string
  start: {
    dateTime: string
    timeZone?: string
  }
  end: {
    dateTime: string
    timeZone?: string
  }
  attendees?: Array<{
    email: string
    displayName?: string
  }>
  reminders?: {
    useDefault: boolean
    overrides?: Array<{
      method: 'email' | 'popup'
      minutes: number
    }>
  }
}

export async function createCalendarEvent(event: CalendarEvent): Promise<string> {
  try {
    const response = await calendar.events.insert({
      calendarId: CALENDAR_ID,
      requestBody: event,
    })
    
    if (!response.data.id) {
      throw new Error('Failed to create calendar event')
    }
    
    return response.data.id
  } catch (error) {
    console.error('Error creating calendar event:', error)
    throw error
  }
}

export async function updateCalendarEvent(eventId: string, event: Partial<CalendarEvent>): Promise<void> {
  try {
    await calendar.events.update({
      calendarId: CALENDAR_ID,
      eventId,
      requestBody: event,
    })
  } catch (error) {
    console.error('Error updating calendar event:', error)
    throw error
  }
}

export async function deleteCalendarEvent(eventId: string): Promise<void> {
  try {
    await calendar.events.delete({
      calendarId: CALENDAR_ID,
      eventId,
    })
  } catch (error) {
    console.error('Error deleting calendar event:', error)
    throw error
  }
}

export async function getCalendarEvent(eventId: string) {
  try {
    const response = await calendar.events.get({
      calendarId: CALENDAR_ID,
      eventId,
    })
    return response.data
  } catch (error) {
    console.error('Error getting calendar event:', error)
    throw error
  }
}

export async function listCalendarEvents(
  timeMin?: Date,
  timeMax?: Date,
  maxResults: number = 50
) {
  try {
    const response = await calendar.events.list({
      calendarId: CALENDAR_ID,
      timeMin: timeMin?.toISOString(),
      timeMax: timeMax?.toISOString(),
      maxResults,
      singleEvents: true,
      orderBy: 'startTime',
    })
    return response.data.items || []
  } catch (error) {
    console.error('Error listing calendar events:', error)
    throw error
  }
}

// Helper function to format appointment data for calendar
export function formatAppointmentForCalendar({
  clientName,
  clientEmail,
  serviceName,
  startAt,
  endAt,
  location,
  meetingLink,
  notes,
  isPaid = false,
}: {
  clientName: string
  clientEmail: string
  serviceName: string
  startAt: Date
  endAt: Date
  location?: string
  meetingLink?: string
  notes?: string
  isPaid?: boolean
}): CalendarEvent {
  const summary = `${serviceName} - ${clientName}${isPaid ? ' (Paid)' : ''}`
  
  let description = `Client: ${clientName}\nService: ${serviceName}`
  if (notes) description += `\nNotes: ${notes}`
  if (meetingLink) description += `\nMeeting Link: ${meetingLink}`
  if (!isPaid) description += '\n\n⚠️ Payment Pending'

  return {
    summary,
    description,
    location: location || meetingLink,
    start: {
      dateTime: startAt.toISOString(),
      timeZone: 'UTC',
    },
    end: {
      dateTime: endAt.toISOString(),
      timeZone: 'UTC',
    },
    attendees: [
      {
        email: clientEmail,
        displayName: clientName,
      },
    ],
    reminders: {
      useDefault: false,
      overrides: [
        { method: 'email', minutes: 24 * 60 }, // 1 day before
        { method: 'popup', minutes: 60 }, // 1 hour before
      ],
    },
  }
}
