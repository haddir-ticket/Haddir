import type { DefaultSession } from "next-auth";

type UserRole = "customer" | "organizer" | "admin";

declare module "next-auth" {
  interface Session {
    user: {
      role: UserRole;
    } & DefaultSession["user"];
  }
}

declare module "@auth/core/jwt" {
  interface JWT {
    role?: UserRole;
  }
}