/**
 * Creates missing indexes and drops ones no longer in the schemas.
 * Run once per deploy: `npm run db:indexes`.
 */
import mongoose from "mongoose";

import { connectDB } from "@/lib/db/connect";
import {
  CategoryModel,
  ExpenseModel,
  MonthlySummaryModel,
  RateLimitModel,
  SessionModel,
  UserModel,
} from "@/lib/db/models";

const MODELS = [
  UserModel,
  SessionModel,
  CategoryModel,
  ExpenseModel,
  MonthlySummaryModel,
  RateLimitModel,
];

async function main() {
  await connectDB();
  for (const model of MODELS) {
    const dropped = await model.syncIndexes();
    const indexes = await model.listIndexes();
    console.log(`\n${model.collection.collectionName}`);
    for (const index of indexes) {
      const flags = [
        index.unique && "unique",
        index.expireAfterSeconds !== undefined && `ttl=${index.expireAfterSeconds}s`,
      ].filter(Boolean);
      console.log(`  ${JSON.stringify(index.key)}${flags.length ? ` (${flags.join(", ")})` : ""}`);
    }
    if (dropped.length) console.log(`  dropped: ${dropped.join(", ")}`);
  }
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => mongoose.disconnect());
