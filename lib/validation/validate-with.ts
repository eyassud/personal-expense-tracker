import type { z } from "zod";

/** Turns a schema into a HeroUI `validate` prop, so both show one message. */
export const validateWith = (schema: z.ZodType) => (value: unknown) =>
  schema.safeParse(value).error?.issues[0]?.message ?? null;
