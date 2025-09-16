import { NextAuthOptions, Session, User } from "next-auth"
import { PrismaAdapter } from "@next-auth/prisma-adapter"
import EmailProvider from "next-auth/providers/email"
import { prisma } from "@/lib/db"
import { UserRole } from "@prisma/client"

export const authOptions: NextAuthOptions = {
  adapter: PrismaAdapter(prisma),
  providers: [
    EmailProvider({
      server: {
        host: process.env.EMAIL_SERVER_HOST,
        port: process.env.EMAIL_SERVER_PORT,
        auth: {
          user: process.env.EMAIL_SERVER_USER,
          pass: process.env.EMAIL_SERVER_PASSWORD,
        },
      },
      from: process.env.EMAIL_FROM,
    }),
  ],
  callbacks: {
    async session({ session, user }: { session: Session; user: User }) {
      if (session.user) {
        const dbUser = await prisma.user.findUnique({
          where: { email: session.user.email! },
          include: { client: true }
        })
        
        session.user.id = user.id
        session.user.role = dbUser?.role || UserRole.CLIENT
        session.user.client = dbUser?.client || null
      }
      return session
    },
    async signIn({ user }) {
      // Ensure user exists in database with default role
      if (user.email) {
        await prisma.user.upsert({
          where: { email: user.email },
          update: {},
          create: {
            email: user.email,
            name: user.name,
            role: UserRole.CLIENT,
          },
        })
      }
      return true
    },
  },
  session: {
    strategy: "database",
  },
  pages: {
    signIn: "/auth/signin",
    verifyRequest: "/auth/verify-request",
  },
}

// Role-based access control utilities
export function hasRole(session: Session | null, roles: UserRole[]): boolean {
  if (!session?.user?.role) return false
  return roles.includes(session.user.role as UserRole)
}

export function isAdmin(session: Session | null): boolean {
  return hasRole(session, [UserRole.ADMIN])
}

export function isStaff(session: Session | null): boolean {
  return hasRole(session, [UserRole.ADMIN, UserRole.STAFF])
}

export function isClient(session: Session | null): boolean {
  return hasRole(session, [UserRole.CLIENT])
}
