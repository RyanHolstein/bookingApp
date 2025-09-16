#!/usr/bin/env node

import { Worker } from 'bullmq'
import Redis from 'ioredis'
import {
  JobType,
  invoiceQueue,
  reminderQueue,
  calendarQueue,
  notificationQueue,
} from '../src/lib/queue'
import {
  handleScheduleInvoice,
  handleSendReminder,
  handleAutoCancel,
  handleSyncCalendar,
  handleSendEmail,
  handleSendSms,
} from '../src/lib/job-handlers'

const redis = new Redis(process.env.REDIS_URL || 'redis://localhost:6379', {
  maxRetriesPerRequest: 3,
})

const CONCURRENCY = parseInt(process.env.QUEUE_CONCURRENCY || '5')

console.log('Starting job workers...')

// Invoice worker
const invoiceWorker = new Worker(
  'invoice-queue',
  async (job) => {
    console.log(`Processing ${job.name} job ${job.id}`)
    
    switch (job.name) {
      case JobType.SCHEDULE_INVOICE:
        await handleScheduleInvoice(job)
        break
      case JobType.AUTO_CANCEL:
        await handleAutoCancel(job)
        break
      default:
        throw new Error(`Unknown job type: ${job.name}`)
    }
  },
  {
    connection: redis,
    concurrency: CONCURRENCY,
  }
)

// Reminder worker
const reminderWorker = new Worker(
  'reminder-queue',
  async (job) => {
    console.log(`Processing ${job.name} job ${job.id}`)
    
    switch (job.name) {
      case JobType.SEND_REMINDER:
        await handleSendReminder(job)
        break
      case JobType.AUTO_CANCEL:
        await handleAutoCancel(job)
        break
      default:
        throw new Error(`Unknown job type: ${job.name}`)
    }
  },
  {
    connection: redis,
    concurrency: CONCURRENCY,
  }
)

// Calendar worker
const calendarWorker = new Worker(
  'calendar-queue',
  async (job) => {
    console.log(`Processing ${job.name} job ${job.id}`)
    
    switch (job.name) {
      case JobType.SYNC_CALENDAR:
        await handleSyncCalendar(job)
        break
      default:
        throw new Error(`Unknown job type: ${job.name}`)
    }
  },
  {
    connection: redis,
    concurrency: CONCURRENCY,
  }
)

// Notification worker
const notificationWorker = new Worker(
  'notification-queue',
  async (job) => {
    console.log(`Processing ${job.name} job ${job.id}`)
    
    switch (job.name) {
      case JobType.SEND_EMAIL:
        await handleSendEmail(job)
        break
      case JobType.SEND_SMS:
        await handleSendSms(job)
        break
      default:
        throw new Error(`Unknown job type: ${job.name}`)
    }
  },
  {
    connection: redis,
    concurrency: CONCURRENCY,
  }
)

// Error handling
const workers = [invoiceWorker, reminderWorker, calendarWorker, notificationWorker]

workers.forEach((worker, index) => {
  const workerNames = ['Invoice', 'Reminder', 'Calendar', 'Notification']
  
  worker.on('completed', (job) => {
    console.log(`✅ ${workerNames[index]} job ${job.id} completed`)
  })

  worker.on('failed', (job, err) => {
    console.error(`❌ ${workerNames[index]} job ${job?.id} failed:`, err)
  })

  worker.on('error', (err) => {
    console.error(`🚨 ${workerNames[index]} worker error:`, err)
  })
})

// Graceful shutdown
process.on('SIGTERM', async () => {
  console.log('Received SIGTERM, shutting down workers...')
  
  await Promise.all(workers.map(worker => worker.close()))
  await redis.quit()
  
  console.log('Workers shut down gracefully')
  process.exit(0)
})

process.on('SIGINT', async () => {
  console.log('Received SIGINT, shutting down workers...')
  
  await Promise.all(workers.map(worker => worker.close()))
  await redis.quit()
  
  console.log('Workers shut down gracefully')
  process.exit(0)
})

console.log('✅ All workers started successfully')
console.log('Workers running with concurrency:', CONCURRENCY)
console.log('Redis URL:', process.env.REDIS_URL || 'redis://localhost:6379')
