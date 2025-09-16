import type { Metadata } from "next"
import { Inter } from "next/font/google"
import "./globals.css"

const inter = Inter({ subsets: ["latin"] })

export const metadata: Metadata = {
  title: "Booking System - Secure Pre-Payment Appointments",
  description: "A robust booking system with calendar integration and secure pre-payment processing",
}

export default function RootLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <html lang="en">
      <body className={inter.className}>
        <div className="min-h-screen bg-gray-50">
          <nav className="bg-white shadow-sm border-b">
            <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
              <div className="flex justify-between h-16 items-center">
                <div className="flex items-center">
                  <a href="/" className="flex items-center">
                    <span className="text-2xl">📅</span>
                    <span className="ml-2 text-xl font-semibold text-gray-900">
                      BookingSystem
                    </span>
                  </a>
                  
                  {/* Main Navigation */}
                  <div className="hidden md:ml-10 md:flex md:space-x-8">
                    <a 
                      href="/admin" 
                      className="text-gray-600 hover:text-gray-900 px-3 py-2 rounded-md text-sm font-medium transition-colors"
                    >
                      Dashboard
                    </a>
                    <a 
                      href="/admin/appointments" 
                      className="text-gray-600 hover:text-gray-900 px-3 py-2 rounded-md text-sm font-medium transition-colors"
                    >
                      Appointments
                    </a>
                    <a 
                      href="/admin/clients" 
                      className="text-gray-600 hover:text-gray-900 px-3 py-2 rounded-md text-sm font-medium transition-colors"
                    >
                      Clients
                    </a>
                    <a 
                      href="/admin/services" 
                      className="text-gray-600 hover:text-gray-900 px-3 py-2 rounded-md text-sm font-medium transition-colors"
                    >
                      Services
                    </a>
                  </div>
                </div>
                
                <div className="flex items-center space-x-4">
                  <a 
                    href="/api/appointments" 
                    className="text-gray-600 hover:text-gray-900 text-sm"
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    API
                  </a>
                  <div className="h-6 w-6 rounded-full bg-blue-100 flex items-center justify-center">
                    <span className="text-xs font-medium text-blue-600">A</span>
                  </div>
                </div>
              </div>
            </div>
          </nav>
          
          <main className="flex-1">
            {children}
          </main>
        </div>
      </body>
    </html>
  )
}