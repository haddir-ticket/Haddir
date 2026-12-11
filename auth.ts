import NextAuth from "next-auth";
import Google from "next-auth/providers/google";
import { ensureProfile } from "@/lib/profile";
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
    // Google is the only place a person's name exists, and the profile row is
    // what the dashboard can see: create it on the first sign-in, and fill the
    // name only when it is empty. Never overwrite a name somebody chose.
    async signIn({ user }) {
      await ensureProfile(user.email, user.name);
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
