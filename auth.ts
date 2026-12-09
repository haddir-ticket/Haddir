import NextAuth from "next-auth";
import Google from "next-auth/providers/google";
import { getProfileRole } from "@/lib/user-role";

export const { handlers, auth, signIn, signOut } = NextAuth({
  providers: [
    Google({
      clientId: process.env.AUTH_GOOGLE_ID,
      clientSecret: process.env.AUTH_GOOGLE_SECRET,
    }),
  ],
  secret: process.env.AUTH_SECRET,
  session: {
    strategy: "jwt",
  },
  callbacks: {
    async jwt({ token }) {
      const email = token.email?.trim().toLowerCase();
      token.role = email ? await getProfileRole(email) : "customer";
      return token;
    },
    async session({ session, token }) {
      if (session.user) session.user.role = token.role ?? "customer";
      return session;
    },
  },
  trustHost: true,
});
