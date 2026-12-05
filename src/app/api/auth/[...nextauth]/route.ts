import NextAuth from "next-auth";

import { authOptions } from "@/lib/auth/options";
import { getAuthEnv } from "@/lib/env";

const nextAuthHandler = NextAuth(authOptions);

// Validate auth configuration on each request (cached after the first), so a
// missing or weak NEXTAUTH_SECRET fails loudly instead of at an odd moment.
function handler(...args: Parameters<typeof nextAuthHandler>) {
  getAuthEnv();
  return nextAuthHandler(...args);
}

export { handler as GET, handler as POST };
