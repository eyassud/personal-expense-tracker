import { Types, type Schema } from "mongoose";

/**
 * Ownership guard for collections that hold per-user data.
 *
 * Every query must filter on a single `userId` at the top level of its filter
 * (a plain id or `{ $eq: id }`); anything else throws before it reaches MongoDB.
 * Aggregations must start with a `$match` stage that does the same.
 *
 * Consequences to keep in mind:
 * - `populate()` into an owned model needs `match: { userId }`.
 * - `bulkWrite()` and `Model.collection.*` bypass Mongoose middleware: don't
 *   use them for per-user data.
 */

const GUARDED_QUERY_OPS = [
  "countDocuments",
  "deleteMany",
  "deleteOne",
  "distinct",
  "find",
  "findOne",
  "findOneAndDelete",
  "findOneAndReplace",
  "findOneAndUpdate",
  "replaceOne",
  "updateMany",
  "updateOne",
] as const;

function isSingleUserId(value: unknown): boolean {
  if (value instanceof Types.ObjectId) return true;
  if (typeof value === "string") return Types.ObjectId.isValid(value);
  if (value && typeof value === "object" && "$eq" in value) {
    const keys = Object.keys(value);
    return keys.length === 1 && isSingleUserId((value as { $eq: unknown }).$eq);
  }
  return false;
}

function ownershipError(modelName: string, op: string): Error {
  return new Error(
    `Ownership guard: ${modelName}.${op}() must filter on a single userId.`,
  );
}

export function ownedByUser(schema: Schema): void {
  schema.pre(
    [...GUARDED_QUERY_OPS],
    { document: false, query: true },
    function () {
      if (!isSingleUserId(this.getFilter().userId)) {
        throw ownershipError(this.model.modelName, (this as unknown as { op?: string }).op ?? "query");
      }
    },
  );

  // `doc.deleteOne()` runs as a query on `_id` alone. Mongoose adds `doc.$where`
  // to that filter, so putting the owner there scopes it to `{ _id, userId }`
  // and lets it pass the guard above.
  schema.pre("deleteOne", { document: true, query: false }, function () {
    this.$where = { ...this.$where, userId: this.get("userId") };
  });

  schema.pre("aggregate", function () {
    const first = this.pipeline()[0] as { $match?: { userId?: unknown } } | undefined;
    if (!isSingleUserId(first?.$match?.userId)) {
      throw new Error(
        "Ownership guard: aggregate() must start with { $match: { userId } }.",
      );
    }
  });
}
