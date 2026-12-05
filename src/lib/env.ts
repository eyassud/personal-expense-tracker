import "server-only";

import { z } from "zod";

/**
 * Validated server configuration (docs/SECURITY.md §3.4). Each group is parsed
 * on first use, not at import time, so `next build` needs no secrets and the
 * database scripts need only MONGODB_URI. Errors name the variable, never its
 * value.
 */

const nodeEnv = z.enum(["development", "production", "test"]).default("development");

const databaseSchema = z.object({
  NODE_ENV: nodeEnv,
  MONGODB_URI: z.url({
    protocol: /^mongodb(\+srv)?$/,
    error: "must be a mongodb:// or mongodb+srv:// URL",
  }),
});

const authSchema = z
  .object({
    NODE_ENV: nodeEnv,
    NEXTAUTH_SECRET: z.string().min(32, { error: "must be at least 32 characters" }),
    NEXTAUTH_URL: z.url({ protocol: /^https?$/, error: "must be an http(s) URL" }),
  })
  .refine((env) => env.NODE_ENV !== "production" || env.NEXTAUTH_URL.startsWith("https://"), {
    path: ["NEXTAUTH_URL"],
    error: "must use https:// in production",
  });

export type DatabaseEnv = z.infer<typeof databaseSchema>;
export type AuthEnv = z.infer<typeof authSchema>;

function parseEnv<T>(schema: z.ZodType<T>): T {
  const result = schema.safeParse(process.env);
  if (!result.success) {
    const problems = result.error.issues
      .map((issue) => `  ${issue.path.join(".")}: ${issue.message}`)
      .join("\n");
    throw new Error(`Invalid environment configuration (see .env.example):\n${problems}`);
  }
  return result.data;
}

let databaseEnv: DatabaseEnv | undefined;
let authEnv: AuthEnv | undefined;

export function getDatabaseEnv(): DatabaseEnv {
  return (databaseEnv ??= parseEnv(databaseSchema));
}

export function getAuthEnv(): AuthEnv {
  return (authEnv ??= parseEnv(authSchema));
}
