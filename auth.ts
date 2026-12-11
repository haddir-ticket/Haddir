import NextAuth from "next-auth";
import Google from "next-auth/providers/google";
import { captureProfileName } from "@/lib/profile-name";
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
    // Google is the only place a person's name exists; record it on the profile
    // the first time we see it. Fill only, never overwrite.
    async signIn({ user }) {
      await captureProfileName(user.email, user.name);
      return true;
    },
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
