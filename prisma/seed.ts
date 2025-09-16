import { PrismaClient, UserRole } from '@prisma/client'
import { addDays, addHours } from 'date-fns'

const prisma = new PrismaClient()

async function main() {
  console.log('Seeding database...')

  // Create admin user
  const adminUser = await prisma.user.upsert({
    where: { email: 'admin@bookingsystem.com' },
    update: {},
    create: {
      email: 'admin@bookingsystem.com',
      name: 'Admin User',
      role: UserRole.ADMIN,
    },
  })

  // Create staff user
  const staffUser = await prisma.user.upsert({
    where: { email: 'staff@bookingsystem.com' },
    update: {},
    create: {
      email: 'staff@bookingsystem.com',
      name: 'Staff User',
      role: UserRole.STAFF,
    },
  })

  // Create client users
  const clientUser1 = await prisma.user.upsert({
    where: { email: 'client1@example.com' },
    update: {},
    create: {
      email: 'client1@example.com',
      name: 'John Doe',
      role: UserRole.CLIENT,
    },
  })

  const clientUser2 = await prisma.user.upsert({
    where: { email: 'client2@example.com' },
    update: {},
    create: {
      email: 'client2@example.com',
      name: 'Jane Smith',
      role: UserRole.CLIENT,
    },
  })

  // Create clients
  const client1 = await prisma.client.upsert({
    where: { email: 'client1@example.com' },
    update: {},
    create: {
      userId: clientUser1.id,
      name: 'John Doe',
      email: 'client1@example.com',
      phone: '+1234567890',
      timezone: 'America/New_York',
    },
  })

  const client2 = await prisma.client.upsert({
    where: { email: 'client2@example.com' },
    update: {},
    create: {
      userId: clientUser2.id,
      name: 'Jane Smith',
      email: 'client2@example.com',
      phone: '+1987654321',
      timezone: 'America/Los_Angeles',
    },
  })

  const client3 = await prisma.client.upsert({
    where: { email: 'client3@example.com' },
    update: {},
    create: {
      name: 'Bob Johnson',
      email: 'client3@example.com',
      phone: '+1555666777',
      timezone: 'America/Chicago',
    },
  })

  // Create services
  const consultation = await prisma.service.upsert({
    where: { id: 'service-consultation' },
    update: {},
    create: {
      id: 'service-consultation',
      name: 'Initial Consultation',
      description: 'One-on-one consultation session',
      durationMins: 60,
      basePrice: 150.00,
      currency: 'USD',
      requiresPrepay: true,
    },
  })

  const followUp = await prisma.service.upsert({
    where: { id: 'service-followup' },
    update: {},
    create: {
      id: 'service-followup',
      name: 'Follow-up Session',
      description: 'Follow-up consultation session',
      durationMins: 30,
      basePrice: 75.00,
      currency: 'USD',
      requiresPrepay: true,
    },
  })

  const workshop = await prisma.service.upsert({
    where: { id: 'service-workshop' },
    update: {},
    create: {
      id: 'service-workshop',
      name: 'Group Workshop',
      description: 'Group workshop session',
      durationMins: 120,
      basePrice: 200.00,
      currency: 'USD',
      requiresPrepay: true,
    },
  })

  // Create sample appointments
  const now = new Date()
  
  // Future appointments
  const appointment1 = await prisma.appointment.create({
    data: {
      clientId: client1.id,
      serviceId: consultation.id,
      startAt: addDays(addHours(now, 2), 45), // 45 days from now
      endAt: addDays(addHours(now, 3), 45),
      location: '123 Main St, Office 101',
      notes: 'First-time client',
      status: 'SCHEDULED',
      requiresPrepay: true,
    },
  })

  const appointment2 = await prisma.appointment.create({
    data: {
      clientId: client2.id,
      serviceId: followUp.id,
      startAt: addDays(addHours(now, 10), 20), // 20 days from now
      endAt: addDays(addHours(now, 10.5), 20),
      meetingLink: 'https://meet.google.com/abc-defg-hij',
      notes: 'Follow-up session',
      status: 'PENDING_PAYMENT',
      requiresPrepay: true,
    },
  })

  const appointment3 = await prisma.appointment.create({
    data: {
      clientId: client3.id,
      serviceId: workshop.id,
      startAt: addDays(addHours(now, 14), 7), // 7 days from now
      endAt: addDays(addHours(now, 16), 7),
      location: 'Conference Room A',
      notes: 'Group workshop for team building',
      status: 'CONFIRMED',
      requiresPrepay: false,
    },
  })

  // Create configuration entries
  await prisma.config.upsert({
    where: { key: 'reminder_schedule' },
    update: {},
    create: {
      key: 'reminder_schedule',
      description: 'Default reminder schedule configuration',
      value: {
        reminders: [
          { offsetMs: 21 * 24 * 60 * 60 * 1000, templateKey: 'REMINDER_21_DAYS' },
          { offsetMs: 14 * 24 * 60 * 60 * 1000, templateKey: 'REMINDER_14_DAYS' },
          { offsetMs: 7 * 24 * 60 * 60 * 1000, templateKey: 'REMINDER_7_DAYS' },
          { offsetMs: 3 * 24 * 60 * 60 * 1000, templateKey: 'REMINDER_3_DAYS' },
          { offsetMs: 1 * 24 * 60 * 60 * 1000, templateKey: 'REMINDER_1_DAY' },
          { offsetMs: 12 * 60 * 60 * 1000, templateKey: 'REMINDER_12_HOURS' },
        ]
      },
    },
  })

  await prisma.config.upsert({
    where: { key: 'reschedule_policy' },
    update: {},
    create: {
      key: 'reschedule_policy',
      description: 'Appointment reschedule policy configuration',
      value: {
        cutoffHours: 48,
        allowPaidReschedule: true,
        maxReschedules: 3,
        feePercentage: 0,
      },
    },
  })

  await prisma.config.upsert({
    where: { key: 'cancellation_policy' },
    update: {},
    create: {
      key: 'cancellation_policy',
      description: 'Appointment cancellation policy configuration',
      value: {
        autoCancelHours: 24,
        finalWarningHours: 168, // 7 days
        refundPolicy: {
          fullRefund: 72, // hours before appointment
          partialRefund: 24,
          refundPercentage: 50,
        },
      },
    },
  })

  console.log('Seed data created successfully!')
  console.log('Admin user:', adminUser.email)
  console.log('Staff user:', staffUser.email)
  console.log('Client users:', [clientUser1.email, clientUser2.email])
  console.log('Clients created:', [client1.name, client2.name, client3.name])
  console.log('Services created:', [consultation.name, followUp.name, workshop.name])
  console.log('Appointments created:', 3)
}

main()
  .catch((e) => {
    console.error('Error seeding database:', e)
    process.exit(1)
  })
  .finally(async () => {
    await prisma.$disconnect()
  })
