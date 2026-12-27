import "server-only";
import NextAuth, { CredentialsSignin } from "next-auth";
import Credentials from "next-auth/providers/credentials";
import { authConfig } from "./auth.config";
import { verifyCredentials } from "./lib/auth/credentials";
import {
  createSession,
  deleteSession,
  isSessionActive,
} from "./lib/auth/session-store";

export const { handlers, auth, signIn, signOut } = NextAuth({
  ...authConfig,
  providers: [
    Credentials({
      credentials: { email: {}, password: {} },
      authorize: (credentials, request) =>
        verifyCredentials(credentials, request.headers),
    }),
  ],
  callbacks: {
    ...authConfig.callbacks,
    async jwt({ token, user }) {
      if (user?.id) {
        // Signing in: `user` is only set on this call.
        return { sub: user.id, sid: await createSession(user.id) };
      }
      // Every later read. Returning null ends the session. Ignore the
      // `update` trigger's data: it comes from the browser.
      return (await isSessionActive(token.sub, token.sid)) ? token : null;
    },
    session({ session, token }) {
      return { expires: session.expires, user: { id: token.sub! } };
    },
  },
  events: {
    async signOut(message) {
      if ("token" in message) await deleteSession(message.token?.sid);
    },
  },
  logger: {
    error(error) {
      // A wrong password is not a fault.
      if (!(error instanceof CredentialsSignin)) console.error(error);
    },
  },
});
