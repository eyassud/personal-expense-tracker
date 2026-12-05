import "server-only";

import type { NextAuthOptions } from "next-auth";
import CredentialsProvider from "next-auth/providers/credentials";

import { clear, hit, isLimited, LIMITS, rateLimitKeys } from "@/lib/auth/rate-limit";
import { getClientIp, getUserAgent } from "@/lib/auth/request";
import {
  createSessionRecord,
  deleteSessionRecord,
  SESSION_MAX_AGE_MS,
} from "@/lib/auth/session";
import { verifyCredentials } from "@/lib/data/auth";
import { logEvent, logServerError } from "@/lib/log";
import { signInSchema } from "@/lib/validation/account";

/** Error code the sign-in form shows as "Too many attempts" (docs/auth.md §6.2). */
export const RATE_LIMITED_ERROR = "rate_limited";

/** Same-origin paths sign-in and sign-out may send users to. */
function isAllowedRedirect(target: URL, base: URL): boolean {
  if (target.origin !== base.origin) return false;
  const { pathname } = target;
  return pathname === "/app" || pathname.startsWith("/app/") || pathname === "/sign-in";
}

export const authOptions: NextAuthOptions = {
  session: {
    strategy: "jwt",
    // The cookie never outlives the server-side record's absolute limit.
    maxAge: SESSION_MAX_AGE_MS / 1000,
  },
  pages: {
    signIn: "/sign-in",
    error: "/sign-in",
  },
  providers: [
    CredentialsProvider({
      id: "credentials",
      name: "Email and password",
      credentials: {
        email: { label: "Email", type: "email" },
        password: { label: "Password", type: "password" },
      },
      async authorize(credentials, req) {
        // `credentials` holds every posted field (csrfToken, callbackUrl, ...): take only these two.
        const parsed = signInSchema.safeParse({
          email: credentials?.email,
          password: credentials?.password,
        });
        if (!parsed.success) return null;

        const headers = req.headers ?? {};
        const ip = getClientIp(headers);
        const emailIpKey = rateLimitKeys.signInEmailIp(parsed.data.email, ip);
        const ipKey = rateLimitKeys.signInIp(ip);

        const [emailIpLimited, ipLimited] = await Promise.all([
          isLimited(emailIpKey, LIMITS.signInPerEmailAndIp),
          isLimited(ipKey, LIMITS.signInPerIp),
        ]);
        if (emailIpLimited || ipLimited) {
          logEvent("auth.signin.blocked", { ip });
          throw new Error(RATE_LIMITED_ERROR);
        }

        const user = await verifyCredentials(parsed.data);
        if (!user) {
          await Promise.all([
            hit(emailIpKey, LIMITS.signInPerEmailAndIp),
            hit(ipKey, LIMITS.signInPerIp),
          ]);
          logEvent("auth.signin.failed", { ip });
          return null;
        }

        await clear(emailIpKey);
        // A fresh session id on every sign-in (no session fixation).
        const sid = await createSessionRecord(user.id, getUserAgent(headers));
        logEvent("auth.signin", { userId: user.id, ip });
        return { id: user.id, name: user.name, email: user.email, sid };
      },
    }),
  ],
  callbacks: {
    async jwt({ token, user }) {
      // `user` is only present right after authorize(); later calls return the token unchanged.
      if (user) {
        token.sub = user.id;
        token.sid = user.sid;
        token.name = user.name;
        token.email = user.email;
        delete token.picture;
      }
      return token;
    },
    async session({ session, token }) {
      // /api/auth/session returns this to the browser: identity only, never sid.
      return {
        expires: session.expires,
        user: { id: token.sub ?? "", name: token.name ?? "", email: token.email ?? "" },
      };
    },
    async redirect({ url, baseUrl }) {
      const base = new URL(baseUrl);
      try {
        const target = new URL(url, base);
        if (isAllowedRedirect(target, base)) return target.toString();
      } catch {
        // Unparseable URL: fall through to the default.
      }
      return `${base.origin}/app`;
    },
  },
  events: {
    async signOut({ token }) {
      if (token?.sub && token.sid) {
        await deleteSessionRecord(token.sub, token.sid);
        logEvent("auth.signout", { userId: token.sub });
      }
    },
  },
  debug: false,
  logger: {
    // Log NextAuth's own errors through the redacting logger; never dump metadata wholesale.
    error(code, metadata) {
      const error =
        metadata instanceof Error
          ? metadata
          : metadata && typeof metadata === "object" && "error" in metadata
            ? (metadata as { error: unknown }).error
            : new Error(code);
      logServerError(error, { source: "next-auth", code });
    },
    warn(code) {
      logEvent("next-auth.warning", { code });
    },
    debug() {},
  },
};
