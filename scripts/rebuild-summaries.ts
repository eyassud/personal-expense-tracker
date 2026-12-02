/**
 * Rebuilds monthly summaries from expenses.
 *   npm run db:rebuild-summaries                     every user
 *   npm run db:rebuild-summaries -- --user a@b.com   one user (email or id)
 */
import mongoose from "mongoose";

import { connectDB } from "@/lib/db/connect";
import { UserModel } from "@/lib/db/models";
import { listSummaryMonths, rebuildMonthlySummary } from "@/lib/data/monthly-summaries";

function parseUserArg(): string | undefined {
  const i = process.argv.indexOf("--user");
  return i === -1 ? undefined : process.argv[i + 1];
}

async function main() {
  await connectDB();

  const target = parseUserArg();
  const filter = !target
    ? {}
    : mongoose.isValidObjectId(target)
      ? { _id: target }
      : { email: target.toLowerCase() };

  const users = await UserModel.find(filter).select("_id email").lean();
  if (target && users.length === 0) throw new Error(`No user matches "${target}"`);

  for (const user of users) {
    const months = await listSummaryMonths(user._id);
    for (const month of months) await rebuildMonthlySummary(user._id, month);
    console.log(`${user.email}: rebuilt ${months.length} month(s)`);
  }
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => mongoose.disconnect());
