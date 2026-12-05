import mongoose, { Schema, Types } from "mongoose";
import { describe, expect, it } from "vitest";

import { ownedByUser } from "./owned-by-user";

/**
 * A throwaway model on a connection that never connects. The guard runs in
 * pre-hooks, before Mongoose needs the database, so a rejected query throws
 * the guard error. With buffering off, an accepted query then fails at once
 * with a "not connected" error; we only check that it isn't the guard error.
 */
const schema = new Schema(
  { userId: Schema.Types.ObjectId, name: String },
  { bufferCommands: false },
);
schema.plugin(ownedByUser);
const connection = mongoose.createConnection();
const Owned = connection.model("OwnedTest", schema);

const USER = new Types.ObjectId();
const GUARD = /Ownership guard/;

async function guardError(run: () => Promise<unknown>): Promise<Error | undefined> {
  try {
    await run();
  } catch (error) {
    if (error instanceof Error && GUARD.test(error.message)) return error;
  }
  return undefined;
}

describe("ownedByUser query guard", () => {
  it.each([
    ["find without a filter", () => Owned.find({}).exec()],
    ["findOne on _id only", () => Owned.findOne({ _id: new Types.ObjectId() }).exec()],
    ["updateOne without userId", () => Owned.updateOne({ name: "x" }, { name: "y" }).exec()],
    ["deleteMany without userId", () => Owned.deleteMany({}).exec()],
    ["countDocuments without userId", () => Owned.countDocuments({}).exec()],
    ["userId: { $in: [...] }", () => Owned.find({ userId: { $in: [USER] } }).exec()],
    ["userId: { $ne }", () => Owned.find({ userId: { $ne: USER } }).exec()],
    ["userId: { $eq, $ne }", () => Owned.find({ userId: { $eq: USER, $ne: USER } }).exec()],
    ["userId nested in $or", () => Owned.find({ $or: [{ userId: USER }] }).exec()],
    ["userId that isn't an id", () => Owned.find({ userId: "not-an-id" }).exec()],
  ])("rejects %s", async (_label, run) => {
    const error = await guardError(run);
    expect(error?.message).toMatch(/OwnedTest\.\w+\(\) must filter on a single userId/);
  });

  it.each([
    ["an ObjectId", () => Owned.find({ userId: USER }).exec()],
    ["a valid id string", () => Owned.findOne({ userId: String(USER) }).exec()],
    ["{ $eq: id }", () => Owned.updateOne({ userId: { $eq: USER } }, { name: "y" }).exec()],
    ["{ _id, userId }", () => Owned.deleteOne({ _id: new Types.ObjectId(), userId: USER }).exec()],
  ])("accepts userId as %s", async (_label, run) => {
    expect(await guardError(run)).toBeUndefined();
  });
});

describe("ownedByUser document deleteOne", () => {
  it("scopes doc.deleteOne() to the document's owner, so it passes the guard", async () => {
    const doc = Owned.hydrate({ _id: new Types.ObjectId(), userId: USER, name: "x" });
    expect(await guardError(() => doc.deleteOne())).toBeUndefined();
  });
});

describe("ownedByUser aggregate guard", () => {
  it("rejects a pipeline that doesn't start with $match on userId", async () => {
    const error = await guardError(() => Owned.aggregate([{ $group: { _id: "$name" } }]).exec());
    expect(error?.message).toMatch(/aggregate\(\) must start with \{ \$match: \{ userId \} \}/);
  });

  it("rejects a $match on userId that isn't the first stage", async () => {
    const error = await guardError(() =>
      Owned.aggregate([{ $sort: { name: 1 } }, { $match: { userId: USER } }]).exec(),
    );
    expect(error).toBeDefined();
  });

  it("rejects an empty pipeline", async () => {
    expect(await guardError(() => Owned.aggregate([]).exec())).toBeDefined();
  });

  it("accepts a pipeline that starts with { $match: { userId } }", async () => {
    expect(
      await guardError(() => Owned.aggregate([{ $match: { userId: USER } }]).exec()),
    ).toBeUndefined();
  });
});
