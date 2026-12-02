import type { Schema } from "mongoose";

/**
 * JSON shape for every model: `id` instead of `_id`, no `__v`, and
 * `passwordHash` never serialized even if it was explicitly selected.
 */
export function toJSONDefaults(schema: Schema): void {
  schema.set("toJSON", {
    virtuals: true,
    versionKey: false,
    transform(_doc, ret: Record<string, unknown>) {
      delete ret._id;
      delete ret.passwordHash;
      return ret;
    },
  });
}
