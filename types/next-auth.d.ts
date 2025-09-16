import { UserRole, Client } from "@prisma/client"
import { DefaultSession, DefaultUser } from "next-auth"

declare module "next-auth" {
  interface Session {
    user: {
      id: string
      role: UserRole
      client: Client | null
    } & DefaultSession["user"]
  }

  interface User extends DefaultUser {
    role: UserRole
    client?: Client
  }
}
