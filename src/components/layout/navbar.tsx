'use client'

import Link from 'next/link'
import { useSession, signOut } from 'next-auth/react'
import { Button } from '@/components/ui/button'
import { 
  Calendar, 
  Users, 
  Settings, 
  LogOut, 
  User,
  Bell,
  Menu
} from 'lucide-react'
import { UserRole } from '@prisma/client'
import { useState } from 'react'

export function Navbar() {
  const { data: session, status } = useSession()
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)

  const isAdmin = session?.user?.role === UserRole.ADMIN
  const isStaff = session?.user?.role === UserRole.STAFF || isAdmin
  const isClient = session?.user?.role === UserRole.CLIENT

  const navigation = [
    ...(isStaff ? [
      { name: 'Dashboard', href: '/admin', icon: Calendar },
      { name: 'Appointments', href: '/admin/appointments', icon: Calendar },
      { name: 'Clients', href: '/admin/clients', icon: Users },
      { name: 'Services', href: '/admin/services', icon: Settings },
    ] : []),
    ...(isClient ? [
      { name: 'My Appointments', href: '/appointments', icon: Calendar },
      { name: 'Book Appointment', href: '/book', icon: Calendar },
    ] : []),
    ...(isAdmin ? [
      { name: 'Settings', href: '/admin/settings', icon: Settings },
    ] : []),
  ]

  if (status === 'loading') {
    return (
      <nav className="bg-white shadow-sm border-b">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex justify-between h-16">
            <div className="flex items-center">
              <div className="h-8 w-8 bg-gray-200 rounded animate-pulse" />
              <div className="ml-2 h-6 w-32 bg-gray-200 rounded animate-pulse" />
            </div>
          </div>
        </div>
      </nav>
    )
  }

  return (
    <nav className="bg-white shadow-sm border-b">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex justify-between h-16">
          {/* Logo and primary navigation */}
          <div className="flex">
            <Link href="/" className="flex items-center">
              <Calendar className="h-8 w-8 text-blue-600" />
              <span className="ml-2 text-xl font-semibold text-gray-900">
                BookingSystem
              </span>
            </Link>

            {/* Desktop navigation */}
            {session && (
              <div className="hidden sm:ml-6 sm:flex sm:space-x-8">
                {navigation.map((item) => (
                  <Link
                    key={item.name}
                    href={item.href}
                    className="inline-flex items-center px-1 pt-1 text-sm font-medium text-gray-500 hover:text-gray-700 hover:border-gray-300"
                  >
                    <item.icon className="h-4 w-4 mr-2" />
                    {item.name}
                  </Link>
                ))}
              </div>
            )}
          </div>

          {/* Right side */}
          <div className="flex items-center space-x-4">
            {session ? (
              <>
                {/* Notifications */}
                <Button variant="ghost" size="icon">
                  <Bell className="h-5 w-5" />
                </Button>

                {/* User menu */}
                <div className="flex items-center space-x-2">
                  <div className="hidden sm:block text-sm">
                    <div className="font-medium text-gray-900">
                      {session.user.name}
                    </div>
                    <div className="text-gray-500 capitalize">
                      {session.user.role.toLowerCase()}
                    </div>
                  </div>
                  
                  <Button
                    variant="ghost"
                    size="icon"
                    onClick={() => signOut({ callbackUrl: '/' })}
                    title="Sign out"
                  >
                    <LogOut className="h-5 w-5" />
                  </Button>
                </div>

                {/* Mobile menu button */}
                <div className="sm:hidden">
                  <Button
                    variant="ghost"
                    size="icon"
                    onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
                  >
                    <Menu className="h-5 w-5" />
                  </Button>
                </div>
              </>
            ) : (
              <div className="flex items-center space-x-2">
                <Link href="/auth/signin">
                  <Button variant="outline">Sign In</Button>
                </Link>
                <Link href="/book">
                  <Button>Book Appointment</Button>
                </Link>
              </div>
            )}
          </div>
        </div>

        {/* Mobile navigation menu */}
        {session && mobileMenuOpen && (
          <div className="sm:hidden">
            <div className="pt-2 pb-3 space-y-1">
              {navigation.map((item) => (
                <Link
                  key={item.name}
                  href={item.href}
                  className="flex items-center px-3 py-2 text-base font-medium text-gray-500 hover:text-gray-700 hover:bg-gray-50"
                  onClick={() => setMobileMenuOpen(false)}
                >
                  <item.icon className="h-5 w-5 mr-3" />
                  {item.name}
                </Link>
              ))}
            </div>
          </div>
        )}
      </div>
    </nav>
  )
}
