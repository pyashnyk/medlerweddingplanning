import "server-only";
import NextAuth from "next-auth";
import Google from "next-auth/providers/google";
import { isAllowed, readConfig } from "@/lib/config";

export const { handlers, auth, signIn, signOut } = NextAuth({
  providers: [Google({ authorization: { params: { prompt: "select_account" } } })],
  session: { strategy: "jwt", maxAge: 60 * 60 * 24 * 30 },
  pages: { signIn: "/login", error: "/login" },
  callbacks: {
    signIn({ account, profile }) {
      return (
        account?.provider === "google" &&
        profile?.email_verified === true &&
        isAllowed(readConfig(process.env), profile.email)
      );
    },
  },
});
