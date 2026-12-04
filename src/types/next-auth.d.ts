import type { DefaultSession } from "next-auth";

declare module "next-auth" {
  interface Session {
    user: { id: string; name: string; email: string } & Omit<DefaultSession["user"], "image">;
  }

  interface User {
    /** Raw session id, set by authorize() and moved into the JWT. Never sent to the browser. */
    sid?: string;
  }
}

declare module "next-auth/jwt" {
  interface JWT {
    sid?: string;
  }
}
