/**
 * Seeds two sample users with categories, sessions and expenses.
 *   npx tsx --conditions=react-server --env-file=.env.local scripts/seed.ts
 * Both users sign in with the password in SEED_PASSWORD (.env.local, at least
 * 12 characters). Refuses to run against a non-local database, in production,
 * or if either sample user already exists. Monthly summaries are built through
 * recordExpenseCreated(), not inserted directly.
 */
import mongoose, { Types } from "mongoose";

import { hashPassword } from "@/lib/auth/password";
import { connectDB } from "@/lib/db/connect";
import {
  CategoryModel,
  DEFAULT_CATEGORY_NAMES,
  ExpenseModel,
  SessionModel,
  UserModel,
} from "@/lib/db/models";
import { recordExpenseCreated } from "@/lib/data/monthly-summaries";
import { getDatabaseEnv } from "@/lib/env";

const id = (suffix: string) => new Types.ObjectId(`665f0000000000000000${suffix}`);
const day = (iso: string) => new Date(`${iso}T00:00:00.000Z`);
const at = (iso: string) => new Date(iso);

const ALEX = id("0001");
const SAM = id("0002");

const users = [
  { _id: ALEX, email: "alex.rivera@example.com", name: "Alex Rivera", currency: "USD", timezone: "America/New_York", createdAt: at("2026-09-28T14:05:00Z"), updatedAt: at("2026-09-28T14:05:00Z") },
  { _id: SAM, email: "sam.okafor@example.com", name: "Sam Okafor", currency: "EUR", timezone: "Europe/Berlin", createdAt: at("2026-10-30T09:12:00Z"), updatedAt: at("2026-10-30T09:12:00Z") },
];

// Default categories: c101–c109 for Alex, c201–c209 for Sam, in DEFAULT_CATEGORY_NAMES order.
const defaults = (userId: Types.ObjectId, prefix: string, created: Date) =>
  DEFAULT_CATEGORY_NAMES.map((name, i) => ({
    _id: id(`${prefix}${String(i + 1).padStart(2, "0")}`),
    userId,
    name,
    isArchived: false,
    createdAt: created,
    updatedAt: created,
  }));

const categories = [
  ...defaults(ALEX, "c1", users[0].createdAt),
  { _id: id("c110"), userId: ALEX, name: "Pets", isArchived: false, createdAt: at("2026-10-15T18:30:00Z"), updatedAt: at("2026-10-15T18:30:00Z") },
  { _id: id("c111"), userId: ALEX, name: "Gym", isArchived: true, createdAt: at("2026-09-29T12:00:00Z"), updatedAt: at("2026-11-03T20:10:00Z") },
  ...defaults(SAM, "c2", users[1].createdAt),
];

type Row = [suffix: string, userId: Types.ObjectId, category: string, amount: number, date: string, description: string, createdAt: string, notes?: string];

const expenseRows: Row[] = [
  ["e101", ALEX, "c104", 185000, "2026-10-01", "Rent – October", "2026-10-01T13:00:00Z"],
  ["e102", ALEX, "c102", 8742, "2026-10-03", "Whole Foods", "2026-10-03T22:14:00Z"],
  ["e103", ALEX, "c105", 6418, "2026-10-05", "Electric bill", "2026-10-05T16:40:00Z"],
  ["e104", ALEX, "c111", 4999, "2026-10-08", "Gym membership", "2026-10-08T11:02:00Z"],
  ["e105", ALEX, "c101", 5630, "2026-10-12", "Dinner with friends", "2026-10-13T02:25:00Z", "Split three ways – this is my share"],
  ["e106", ALEX, "c103", 3000, "2026-10-19", "Metro card reload", "2026-10-19T12:48:00Z"],
  ["e107", ALEX, "c108", 12000, "2026-10-25", "Concert tickets", "2026-10-25T19:05:00Z"],
  ["e108", ALEX, "c104", 185000, "2026-11-01", "Rent – November", "2026-11-01T13:00:00Z"],
  ["e109", ALEX, "c102", 6215, "2026-11-02", "Trader Joe's", "2026-11-02T21:30:00Z"],
  ["e110", ALEX, "c102", 14388, "2026-11-09", "Costco run", "2026-11-09T18:12:00Z"],
  ["e111", ALEX, "c110", 4599, "2026-11-11", "Dog food", "2026-11-11T15:20:00Z"],
  ["e112", ALEX, "c101", 1475, "2026-11-14", "Lunch – burrito bowl", "2026-11-14T17:45:00Z"],
  ["e113", ALEX, "c106", 1500, "2026-11-20", "Pharmacy co-pay", "2026-11-20T14:10:00Z"],
  ["e114", ALEX, "c107", 11999, "2026-11-27", "Winter jacket", "2026-11-27T23:55:00Z", "Black Friday sale"],
  ["e115", ALEX, "c104", 185000, "2026-12-01", "Rent – December", "2026-12-01T13:00:00Z"],
  ["e201", SAM, "c204", 95000, "2026-11-01", "Miete November", "2026-11-01T08:00:00Z"],
  ["e202", SAM, "c202", 4320, "2026-11-06", "REWE", "2026-11-06T17:30:00Z"],
  ["e203", SAM, "c203", 5800, "2026-11-15", "Deutschlandticket", "2026-11-15T07:15:00Z"],
  ["e204", SAM, "c201", 780, "2026-11-22", "Café", "2026-11-22T10:40:00Z"],
];

const expenses = expenseRows.map(([suffix, userId, category, amount, date, description, createdAt, notes]) => ({
  _id: id(suffix),
  userId,
  categoryId: id(category),
  amount,
  date: day(date),
  description,
  ...(notes ? { notes } : {}),
  createdAt: at(createdAt),
  updatedAt: at(createdAt),
}));

const sessions = [
  { _id: id("a101"), userId: ALEX, tokenHash: "9f2c4e7a1b3d5f6081a2c3e4f5061728394a5b6c7d8e9f0a1b2c3d4e5f607182", expiresAt: at("2026-12-31T00:00:00Z"), lastSeenAt: at("2026-12-01T13:00:00Z"), userAgent: "Mozilla/5.0 (Macintosh; Intel Mac OS X 15_0) AppleWebKit/605.1.15 Safari/605.1.15", createdAt: at("2026-12-01T12:58:00Z"), updatedAt: at("2026-12-01T13:00:00Z") },
  { _id: id("a201"), userId: SAM, tokenHash: "3c8d1e0f2a4b6c8d0e1f2a3b4c5d6e7f8091a2b3c4d5e6f708192a3b4c5d6e7f", expiresAt: at("2026-12-31T00:00:00Z"), lastSeenAt: at("2026-11-22T10:40:00Z"), userAgent: "Mozilla/5.0 (iPhone; CPU iPhone OS 19_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148", createdAt: at("2026-11-01T07:55:00Z"), updatedAt: at("2026-11-22T10:40:00Z") },
];

const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1", "[::1]"]);

/** Seeding writes known sample data, so it only ever touches a local development database. */
function assertLocalDevelopment(): void {
  const env = getDatabaseEnv();
  if (env.NODE_ENV === "production") throw new Error("Refusing to seed: NODE_ENV is production.");
  const hosts = env.MONGODB_URI.replace(/^mongodb(\+srv)?:\/\//, "").split(/[/?]/)[0].split("@").pop() ?? "";
  const isLocal =
    !env.MONGODB_URI.startsWith("mongodb+srv://") &&
    hosts.split(",").every((host) => LOCAL_HOSTS.has(host.replace(/:\d+$/, "")));
  if (!isLocal) throw new Error("Refusing to seed: MONGODB_URI doesn't point at a local database.");
}

function seedPassword(): string {
  const password = process.env.SEED_PASSWORD;
  if (!password || password.length < 12 || password.length > 128) {
    throw new Error("Set SEED_PASSWORD in .env.local (12–128 characters) before seeding.");
  }
  return password;
}

async function main() {
  assertLocalDevelopment();
  const passwordHash = await hashPassword(seedPassword());
  await connectDB();

  const existing = await UserModel.find({ email: { $in: users.map((u) => u.email) } }).select("email").lean();
  if (existing.length) {
    throw new Error(`Already seeded: ${existing.map((u) => u.email).join(", ")}. Nothing written.`);
  }

  // timestamps: false keeps the sample createdAt/updatedAt values. Validation still runs.
  const opts = { timestamps: false } as const;
  await UserModel.insertMany(users.map((user) => ({ ...user, passwordHash })), opts);
  await CategoryModel.insertMany(categories, opts);
  await SessionModel.insertMany(sessions, opts);
  await ExpenseModel.insertMany(expenses, opts);
  for (const e of expenses) await recordExpenseCreated(e);

  console.log(
    `Seeded ${users.length} users, ${categories.length} categories, ${sessions.length} sessions, ${expenses.length} expenses.`,
  );
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => mongoose.disconnect());
