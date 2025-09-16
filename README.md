# Robust Pre-Payment Booking System

A production-ready appointment booking system with automated payment processing, calendar integration, and comprehensive reminder management.

## 🚀 Features

### Core Functionality
- **Calendar-First Appointments**: Google Calendar as the source of truth
- **Automated Pre-Payment**: Required payment 30 days before appointments
- **Smart Reminders**: Configurable email/SMS reminder cadence
- **Auto-Cancellation**: Automatic cancellation for unpaid appointments
- **Role-Based Access**: Admin, Staff, and Client roles with appropriate permissions

### Payment Processing
- **Stripe Integration**: Secure invoice generation and payment processing
- **Payment Links**: Hosted payment pages with multiple payment methods
- **Webhook Handling**: Real-time payment status updates
- **Refund Management**: Configurable refund policies

### Communication
- **Email Templates**: Professional email templates for all scenarios
- **SMS Notifications**: Twilio integration for SMS reminders
- **Multi-Channel**: Email + SMS reminder combinations
- **Template Engine**: Dynamic content with client/appointment data

### Admin Features
- **Dashboard**: Comprehensive overview with key metrics
- **Appointment Management**: Full CRUD operations with conflict detection
- **Client Management**: Client database with appointment history
- **Service Configuration**: Flexible service definitions with pricing
- **Queue Monitoring**: Real-time job queue status and metrics

## 🛠 Tech Stack

### Frontend
- **Next.js 14** with App Router
- **TypeScript** for type safety
- **Tailwind CSS** for styling
- **Radix UI** for accessible components
- **NextAuth.js** for authentication

### Backend
- **Next.js API Routes** for REST endpoints
- **Prisma ORM** with PostgreSQL
- **BullMQ + Redis** for job processing
- **Stripe** for payments
- **Google Calendar API** for calendar sync

### External Services
- **SendGrid** for email delivery
- **Twilio** for SMS messaging
- **Google Calendar** for appointment storage
- **Stripe** for payment processing

## 📋 Prerequisites

- Node.js 18+ and npm
- PostgreSQL database
- Redis instance
- Stripe account
- SendGrid account
- Twilio account (optional, for SMS)
- Google Cloud Project with Calendar API enabled

## 🔧 Installation

### 1. Clone and Install Dependencies

```bash
git clone <repository-url>
cd booking-system
npm install
```

### 2. Environment Configuration

Copy the environment template:

```bash
cp env.example .env.local
```

Configure the following environment variables:

```bash
# Database
DATABASE_URL="postgresql://username:password@localhost:5432/booking_system"

# NextAuth.js
NEXTAUTH_URL="http://localhost:3000"
NEXTAUTH_SECRET="your-secure-random-string"

# Stripe
STRIPE_PUBLISHABLE_KEY="pk_test_..."
STRIPE_SECRET_KEY="sk_test_..."
STRIPE_WEBHOOK_SECRET="whsec_..."

# Google Calendar API
GOOGLE_CLIENT_EMAIL="service-account@project.iam.gserviceaccount.com"
GOOGLE_PRIVATE_KEY="-----BEGIN PRIVATE KEY-----\n...\n-----END PRIVATE KEY-----\n"
GOOGLE_CALENDAR_ID="your-calendar@gmail.com"

# SendGrid
SENDGRID_API_KEY="SG...."
SENDGRID_FROM_EMAIL="noreply@yourdomain.com"
SENDGRID_FROM_NAME="Your Booking System"

# Twilio (optional)
TWILIO_ACCOUNT_SID="AC..."
TWILIO_AUTH_TOKEN="..."
TWILIO_PHONE_NUMBER="+1234567890"

# Redis
REDIS_URL="redis://localhost:6379"

# Application
APP_URL="http://localhost:3000"
ADMIN_EMAIL="admin@yourdomain.com"
```

### 3. Database Setup

```bash
# Generate Prisma client
npm run db:generate

# Run database migrations
npm run db:migrate

# Seed demo data (optional)
npm run db:seed
```

### 4. External Service Setup

#### Stripe Setup
1. Create a Stripe account
2. Get API keys from Dashboard
3. Set up webhook endpoint: `https://yourdomain.com/api/webhooks/stripe`
4. Subscribe to events: `invoice.paid`, `invoice.payment_failed`, `payment_intent.succeeded`

#### Google Calendar Setup
1. Create Google Cloud Project
2. Enable Calendar API
3. Create Service Account
4. Download service account key
5. Share target calendar with service account email

#### SendGrid Setup
1. Create SendGrid account
2. Generate API key
3. Verify sender identity

#### Twilio Setup (Optional)
1. Create Twilio account
2. Get Account SID and Auth Token
3. Purchase phone number

## 🚀 Development

### Start Development Servers

```bash
# Start Next.js development server
npm run dev

# Start job worker (in separate terminal)
npm run worker:dev

# Start Prisma Studio (optional)
npm run db:studio
```

The application will be available at:
- **Frontend**: http://localhost:3000
- **API**: http://localhost:3000/api
- **Prisma Studio**: http://localhost:5555

### Default Accounts (from seed data)

- **Admin**: admin@bookingsystem.com
- **Staff**: staff@bookingsystem.com
- **Client**: client1@example.com

## 📁 Project Structure

```
booking-system/
├── prisma/
│   ├── schema.prisma          # Database schema
│   └── seed.ts               # Seed data script
├── src/
│   ├── app/                  # Next.js App Router
│   │   ├── api/             # API routes
│   │   ├── admin/           # Admin dashboard
│   │   ├── auth/            # Authentication pages
│   │   └── appointments/    # Client appointment pages
│   ├── components/          # React components
│   │   ├── ui/             # Base UI components
│   │   └── layout/         # Layout components
│   └── lib/                 # Utility libraries
│       ├── auth.ts         # Authentication config
│       ├── db.ts           # Database client
│       ├── stripe.ts       # Stripe integration
│       ├── google-calendar.ts # Calendar integration
│       ├── queue.ts        # Job queue setup
│       ├── email.ts        # Email service
│       └── sms.ts          # SMS service
├── worker/
│   └── index.ts             # Background job worker
└── types/
    └── next-auth.d.ts       # NextAuth type extensions
```

## 🔄 Job Processing

The system uses BullMQ for background job processing:

### Job Types
- **Invoice Creation**: Generate and send invoices 30 days before appointments
- **Reminders**: Send email/SMS reminders at configured intervals
- **Auto-Cancellation**: Cancel unpaid appointments 24 hours before
- **Calendar Sync**: Create/update/delete calendar events
- **Notifications**: Send emails and SMS messages

### Job Queues
- **Invoice Queue**: Payment-related jobs
- **Reminder Queue**: Reminder and cancellation jobs
- **Calendar Queue**: Calendar synchronization
- **Notification Queue**: Email and SMS delivery

## 📊 API Documentation

### Authentication
All admin/staff endpoints require authentication. Use NextAuth session or API key.

### Key Endpoints

#### Appointments
- `GET /api/appointments` - List appointments (with filters)
- `POST /api/appointments` - Create new appointment
- `GET /api/appointments/:id` - Get appointment details
- `PATCH /api/appointments/:id` - Update appointment
- `DELETE /api/appointments/:id` - Cancel appointment
- `POST /api/appointments/:id/reschedule` - Reschedule appointment

#### Services
- `GET /api/services` - List services
- `POST /api/services` - Create service (admin only)

#### Clients
- `GET /api/clients` - List clients (staff only)
- `POST /api/clients` - Create client (staff only)

#### Webhooks
- `POST /api/webhooks/stripe` - Stripe webhook handler

### Response Format
```json
{
  "success": true,
  "data": { ... },
  "message": "Optional message"
}
```

## 🔒 Security Features

- **Role-Based Access Control**: Admin, Staff, Client roles
- **Input Validation**: Zod schema validation on all inputs
- **Rate Limiting**: Configurable rate limits per endpoint
- **Audit Logging**: Complete audit trail of all actions
- **Webhook Verification**: Stripe webhook signature verification
- **Idempotency**: Idempotent operations with idempotency keys

## 📈 Monitoring & Operations

### Health Checks
- Database connectivity
- Redis connectivity
- External service status
- Queue health

### Metrics
- Appointment conversion rates
- Payment success rates
- Queue processing times
- Error rates by service

### Logging
- Structured JSON logging
- Request/response logging
- Error tracking with stack traces
- Audit log for compliance

## 🚀 Deployment

### Vercel Deployment (Recommended)

1. **Frontend & API**:
```bash
# Deploy to Vercel
vercel --prod

# Set environment variables in Vercel dashboard
```

2. **Database**: Use managed PostgreSQL (Supabase, PlanetScale, or Neon)

3. **Redis**: Use managed Redis (Upstash or Redis Cloud)

4. **Worker**: Deploy to Railway, Fly.io, or similar:

```dockerfile
# Dockerfile for worker
FROM node:18-alpine
WORKDIR /app
COPY package*.json ./
RUN npm ci --only=production
COPY . .
RUN npm run build
CMD ["npm", "run", "worker"]
```

### Environment Variables for Production

Update all URLs and secrets for production:
- Set `NEXTAUTH_URL` to your domain
- Use production Stripe keys
- Configure production database
- Set up production Redis instance
- Configure production email/SMS services

### Post-Deployment Checklist

- [ ] Run database migrations: `npm run db:deploy`
- [ ] Verify Stripe webhooks are receiving events
- [ ] Test Google Calendar integration
- [ ] Verify email delivery
- [ ] Test SMS delivery (if enabled)
- [ ] Monitor job queues
- [ ] Set up error monitoring (Sentry recommended)
- [ ] Configure backup schedules

## 🧪 Testing

### Unit Tests
```bash
npm run test
```

### Integration Tests
```bash
npm run test:integration
```

### E2E Tests
```bash
npm run test:e2e
```

## 📝 Configuration

### Reminder Schedule
Configure in database `config` table with key `reminder_schedule`:
```json
{
  "reminders": [
    { "offsetMs": 1814400000, "templateKey": "REMINDER_21_DAYS" },
    { "offsetMs": 1209600000, "templateKey": "REMINDER_14_DAYS" },
    { "offsetMs": 604800000, "templateKey": "REMINDER_7_DAYS" },
    { "offsetMs": 259200000, "templateKey": "REMINDER_3_DAYS" },
    { "offsetMs": 86400000, "templateKey": "REMINDER_1_DAY" },
    { "offsetMs": 43200000, "templateKey": "REMINDER_12_HOURS" }
  ]
}
```

### Cancellation Policy
```json
{
  "autoCancelHours": 24,
  "finalWarningHours": 168,
  "refundPolicy": {
    "fullRefund": 72,
    "partialRefund": 24,
    "refundPercentage": 50
  }
}
```

## 🤝 Contributing

1. Fork the repository
2. Create a feature branch
3. Make your changes
4. Add tests
5. Submit a pull request

## 📄 License

This project is licensed under the MIT License.

## 🆘 Support

For support and questions:
- Create an issue in the repository
- Check the documentation
- Review the audit logs for debugging

---

**Built with ❤️ for professional service providers who need reliable appointment management.**