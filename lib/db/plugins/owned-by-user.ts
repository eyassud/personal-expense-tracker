import "server-only";
import { Types, type Aggregate, type Query, type Schema } from "mongoose";

const FILTERED_OPERATIONS = [
  "find",
  "findOne",
  "countDocuments",
  "distinct",
  "updateOne",
  "updateMany",
  "deleteOne",
  "deleteMany",
  "findOneAndUpdate",
  "findOneAndDelete",
] as const;

// These either take no filter or overwrite the whole document, owner included.
const BLOCKED_OPERATIONS = [
  "estimatedDocumentCount",
  "replaceOne",
  "findOneAndReplace",
] as const;

/**
 * Makes queries and aggregations fail unless they filter by one `userId`, so
 * a forgotten filter is an error instead of a data leak.
 *
 * Not covered: `bulkWrite`, raw driver calls, and what `$lookup` or
 * `$unionWith` read from other collections. It also cannot tell whose ID it
 * was given: always take `userId` from the verified session.
 */
export function ownedByUser(schema: Schema) {
  for (const operation of FILTERED_OPERATIONS) {
    schema.pre(
      operation,
      { query: true, document: false },
      function (this: Query<unknown, unknown>) {
        const { userId } = this.getFilter() as { userId?: unknown };
        // Mongoose casts ID strings in queries, so those are fine here.
        const isIdString =
          typeof userId === "string" && /^[0-9a-f]{24}$/i.test(userId);
        if (!isIdString && !(userId instanceof Types.ObjectId)) {
          throw new Error(
            `${this.model.modelName}.${operation} must filter by a single userId.`,
          );
        }
      },
    );
  }

  for (const operation of BLOCKED_OPERATIONS) {
    schema.pre(
      operation,
      { query: true, document: false },
      function (this: Query<unknown, unknown>) {
        throw new Error(
          `${this.model.modelName}.${operation} is not allowed on user-owned data.`,
        );
      },
    );
  }

  schema.pre("aggregate", function (this: Aggregate<unknown>) {
    const firstStage = this.pipeline()[0] as
      | { $match?: { userId?: unknown } }
      | undefined;
    // Aggregations do not cast, so a string here would silently match nothing.
    if (!(firstStage?.$match?.userId instanceof Types.ObjectId)) {
      throw new Error(
        "Aggregations on user-owned data must start with a $match on a userId ObjectId.",
      );
    }
  });
}
