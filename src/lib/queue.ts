import { Queue, Job } from 'bullmq'
import Redis from 'ioredis'

const redis = new Redis(process.env.REDIS_URL || 'redis://localhost:6379', {
  maxRetriesPerRequest: 3,
})

// Job types
export enum JobType {
  SCHEDULE_INVOICE = 'schedule-invoice',
  SEND_REMINDER = 'send-reminder',
  CHECK_NONPAYMENT = 'check-nonpayment',
  AUTO_CANCEL = 'auto-cancel',
  SYNC_CALENDAR = 'sync-calendar',
  SEND_EMAIL = 'send-email',
  SEND_SMS = 'send-sms',
}

// Job data interfaces
export interface ScheduleInvoiceJobData {
  appointmentId: string
  dueDate: Date
}

export interface SendReminderJobData {
  appointmentId: string
  reminderType: 'email' | 'sms' | 'both'
  templateKey: string
}

export interface CheckNonpaymentJobData {
  appointmentId: string
  escalationLevel: 'warning' | 'hold' | 'cancel'
}

export interface AutoCancelJobData {
  appointmentId: string
}

export interface SyncCalendarJobData {
  appointmentId: string
  action: 'create' | 'update' | 'delete'
}

export interface SendEmailJobData {
  to: string
  subject: string
  template: string
  data: Record<string, any>
}

export interface SendSmsJobData {
  to: string
  message: string
}

// Queue instances
export const invoiceQueue = new Queue('invoice-queue', {
  connection: redis,
  defaultJobOptions: {
    attempts: 3,
    backoff: {
      type: 'exponential',
      delay: 2000,
    },
    removeOnComplete: 100,
    removeOnFail: 50,
  },
})

export const reminderQueue = new Queue('reminder-queue', {
  connection: redis,
  defaultJobOptions: {
    attempts: 3,
    backoff: {
      type: 'exponential',
      delay: 2000,
    },
    removeOnComplete: 100,
    removeOnFail: 50,
  },
})

export const calendarQueue = new Queue('calendar-queue', {
  connection: redis,
  defaultJobOptions: {
    attempts: 3,
    backoff: {
      type: 'exponential',
      delay: 2000,
    },
    removeOnComplete: 100,
    removeOnFail: 50,
  },
})

export const notificationQueue = new Queue('notification-queue', {
  connection: redis,
  defaultJobOptions: {
    attempts: 3,
    backoff: {
      type: 'exponential',
      delay: 2000,
    },
    removeOnComplete: 100,
    removeOnFail: 50,
  },
})

// Job scheduling utilities
export async function scheduleInvoiceJob(appointmentId: string, scheduleAt: Date) {
  const jobData: ScheduleInvoiceJobData = {
    appointmentId,
    dueDate: new Date(scheduleAt.getTime() + 24 * 60 * 60 * 1000), // Due 1 day after scheduling
  }

  return invoiceQueue.add(
    JobType.SCHEDULE_INVOICE,
    jobData,
    {
      delay: scheduleAt.getTime() - Date.now(),
      jobId: `invoice-${appointmentId}`,
    }
  )
}

export async function scheduleReminderJob(
  appointmentId: string,
  scheduleAt: Date,
  reminderType: 'email' | 'sms' | 'both',
  templateKey: string
) {
  const jobData: SendReminderJobData = {
    appointmentId,
    reminderType,
    templateKey,
  }

  return reminderQueue.add(
    JobType.SEND_REMINDER,
    jobData,
    {
      delay: scheduleAt.getTime() - Date.now(),
      jobId: `reminder-${appointmentId}-${templateKey}`,
    }
  )
}

export async function scheduleAutoCancelJob(appointmentId: string, scheduleAt: Date) {
  const jobData: AutoCancelJobData = {
    appointmentId,
  }

  return reminderQueue.add(
    JobType.AUTO_CANCEL,
    jobData,
    {
      delay: scheduleAt.getTime() - Date.now(),
      jobId: `autocancel-${appointmentId}`,
    }
  )
}

export async function scheduleCalendarSyncJob(
  appointmentId: string,
  action: 'create' | 'update' | 'delete',
  delay: number = 0
) {
  const jobData: SyncCalendarJobData = {
    appointmentId,
    action,
  }

  return calendarQueue.add(
    JobType.SYNC_CALENDAR,
    jobData,
    {
      delay,
      jobId: `calendar-${action}-${appointmentId}`,
    }
  )
}

export async function scheduleEmailJob(
  to: string,
  subject: string,
  template: string,
  data: Record<string, any>,
  delay: number = 0
) {
  const jobData: SendEmailJobData = {
    to,
    subject,
    template,
    data,
  }

  return notificationQueue.add(
    JobType.SEND_EMAIL,
    jobData,
    {
      delay,
    }
  )
}

export async function scheduleSmsJob(
  to: string,
  message: string,
  delay: number = 0
) {
  const jobData: SendSmsJobData = {
    to,
    message,
  }

  return notificationQueue.add(
    JobType.SEND_SMS,
    jobData,
    {
      delay,
    }
  )
}

// Job cancellation utilities
export async function cancelAppointmentJobs(appointmentId: string) {
  const jobIds = [
    `invoice-${appointmentId}`,
    `autocancel-${appointmentId}`,
  ]

  // Cancel reminder jobs (we need to find them by pattern)
  const reminderJobs = await reminderQueue.getJobs(['delayed', 'waiting'])
  const reminderJobsToCancel = reminderJobs.filter(job => 
    job.id?.startsWith(`reminder-${appointmentId}-`)
  )

  // Cancel all related jobs
  await Promise.all([
    ...jobIds.map(id => invoiceQueue.remove(id)),
    ...jobIds.map(id => reminderQueue.remove(id)),
    ...reminderJobsToCancel.map(job => job.remove()),
  ])
}

// Utility to get queue stats
export async function getQueueStats() {
  const [invoiceStats, reminderStats, calendarStats, notificationStats] = await Promise.all([
    invoiceQueue.getJobCounts(),
    reminderQueue.getJobCounts(),
    calendarQueue.getJobCounts(),
    notificationQueue.getJobCounts(),
  ])

  return {
    invoice: invoiceStats,
    reminder: reminderStats,
    calendar: calendarStats,
    notification: notificationStats,
  }
}
