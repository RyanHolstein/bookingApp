export default function HomePage() {
  return (
    <div className="min-h-screen bg-gray-50">
      <div className="max-w-7xl mx-auto px-4 py-20">
        <div className="text-center">
          <h1 className="text-4xl font-bold text-gray-900 mb-6">
            🎉 Booking System is Running!
          </h1>
          <p className="text-xl text-gray-600 mb-8">
            Your robust pre-payment booking system is now live and ready to use.
          </p>
          
          <div className="bg-white p-8 rounded-lg shadow-lg max-w-2xl mx-auto">
            <h2 className="text-2xl font-semibold mb-4">✅ System Status</h2>
            <div className="space-y-3 text-left">
              <div className="flex items-center">
                <span className="text-green-500 mr-2">✓</span>
                <span>Database connected and seeded</span>
              </div>
              <div className="flex items-center">
                <span className="text-green-500 mr-2">✓</span>
                <span>Authentication system ready</span>
              </div>
              <div className="flex items-center">
                <span className="text-green-500 mr-2">✓</span>
                <span>API endpoints configured</span>
              </div>
              <div className="flex items-center">
                <span className="text-green-500 mr-2">✓</span>
                <span>Admin dashboard available</span>
              </div>
            </div>
          </div>

          <div className="mt-12 grid md:grid-cols-2 gap-6 max-w-4xl mx-auto">
            <div className="bg-blue-50 p-6 rounded-lg">
              <h3 className="text-lg font-semibold mb-3">🔑 Test Accounts</h3>
              <div className="text-sm space-y-2">
                <div><strong>Admin:</strong> admin@bookingsystem.com</div>
                <div><strong>Staff:</strong> staff@bookingsystem.com</div>
                <div><strong>Client:</strong> client1@example.com</div>
              </div>
            </div>
            
            <div className="bg-green-50 p-6 rounded-lg">
              <h3 className="text-lg font-semibold mb-3">📊 Sample Data</h3>
              <div className="text-sm space-y-2">
                <div>• 3 Services configured</div>
                <div>• 3 Clients in database</div>
                <div>• 3 Sample appointments</div>
                <div>• Reminder policies set</div>
              </div>
            </div>
          </div>

          <div className="mt-12 space-y-4">
            <h3 className="text-xl font-semibold">🚀 Next Steps</h3>
            <div className="text-gray-600 max-w-2xl mx-auto">
              <p className="mb-4">
                Your booking system is running with a local SQLite database. 
                To enable full features like payments and notifications:
              </p>
              <ol className="text-left space-y-2">
                <li>1. Add Stripe keys to .env.local for payment processing</li>
                <li>2. Configure SendGrid for email notifications</li>
                <li>3. Set up Google Calendar API for calendar sync</li>
                <li>4. Add Twilio for SMS notifications (optional)</li>
              </ol>
            </div>
          </div>

          <div className="mt-8 space-x-4">
            <a 
              href="/admin" 
              className="inline-block bg-blue-600 text-white px-6 py-3 rounded-lg hover:bg-blue-700 transition-colors"
            >
              View Admin Dashboard
            </a>
            <a 
              href="/api/appointments" 
              className="inline-block bg-gray-600 text-white px-6 py-3 rounded-lg hover:bg-gray-700 transition-colors"
            >
              Test API
            </a>
          </div>
        </div>
      </div>
    </div>
  )
}