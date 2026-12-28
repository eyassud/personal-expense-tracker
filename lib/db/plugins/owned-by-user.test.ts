import mongoose, { Schema, Types } from "mongoose";
import { describe, expect, it } from "vitest";
import { Category } from "../models/category";
import { Expense } from "../models/expense";
import { ownedByUser } from "./owned-by-user";

// Without buffering, a query that passes the plugin fails at once because
// nothing is connected.
const PASSED = /before initial connection/;
const NEEDS_OWNER = /must filter by a single userId/;
const NEEDS_MATCH = /must start with a \$match on a userId ObjectId/;

const schema = new Schema(
  { userId: Schema.Types.ObjectId, name: String },
  { bufferCommands: false, autoIndex: false, autoCreate: false },
);
schema.plugin(ownedByUser);
const Note = mongoose.model("OwnedByUserTestNote", schema);

const userId = new Types.ObjectId();
type Filter = { userId?: Types.ObjectId };

const operations: [string, (filter: Filter) => PromiseLike<unknown>][] = [
  ["find", (filter) => Note.find(filter)],
  ["findOne", (filter) => Note.findOne(filter)],
  ["exists", (filter) => Note.exists(filter)],
  ["countDocuments", (filter) => Note.countDocuments(filter)],
  ["distinct", (filter) => Note.distinct("name", filter)],
  ["updateOne", (filter) => Note.updateOne(filter, { name: "x" })],
  ["updateMany", (filter) => Note.updateMany(filter, { name: "x" })],
  ["deleteOne", (filter) => Note.deleteOne(filter)],
  ["deleteMany", (filter) => Note.deleteMany(filter)],
  ["findOneAndUpdate", (filter) => Note.findOneAndUpdate(filter, { name: "x" })],
  ["findOneAndDelete", (filter) => Note.findOneAndDelete(filter)],
  ["a find cursor", (filter) => Note.find(filter).cursor().next()],
];

describe("queries", () => {
  it.each(operations)("refuses %s without an owner", async (_, run) => {
    await expect(run({})).rejects.toThrow(NEEDS_OWNER);
  });

  it.each(operations)("allows %s for one owner", async (_, run) => {
    await expect(run({ userId })).rejects.toThrow(PASSED);
  });

  it("refuses lookups by ID alone", async () => {
    const id = new Types.ObjectId();
    await expect(Note.findById(id)).rejects.toThrow(NEEDS_OWNER);
    await expect(Note.findByIdAndUpdate(id, { name: "x" })).rejects.toThrow(
      NEEDS_OWNER,
    );
    await expect(Note.findByIdAndDelete(id)).rejects.toThrow(NEEDS_OWNER);
  });

  it.each([
    ["several owners", { $in: [userId] }],
    ["any owner", { $ne: null }],
    ["a malformed ID", "not-an-id"],
    ["undefined", undefined],
  ])("refuses a filter for %s", async (_, owner) => {
    await expect(Note.find({ userId: owner } as never)).rejects.toThrow(
      NEEDS_OWNER,
    );
  });

  it("accepts the owner's ID as a string", async () => {
    await expect(Note.find({ userId: userId.toString() })).rejects.toThrow(PASSED);
  });

  it.each<[string, () => PromiseLike<unknown>]>([
    ["replaceOne", () => Note.replaceOne({ userId }, { name: "x" })],
    ["findOneAndReplace", () => Note.findOneAndReplace({ userId }, { name: "x" })],
    ["estimatedDocumentCount", () => Note.estimatedDocumentCount()],
  ])("always refuses %s", async (_, run) => {
    await expect(run()).rejects.toThrow("is not allowed on user-owned data");
  });
});

describe("aggregations", () => {
  it.each<[string, mongoose.PipelineStage[]]>([
    ["no stages", []],
    ["no $match", [{ $group: { _id: null } }]],
    ["a $match without an owner", [{ $match: { name: "x" } }]],
    ["the owner as a string", [{ $match: { userId: userId.toString() } }]],
    ["a late $match", [{ $sort: { name: 1 } }, { $match: { userId } }]],
  ])("refuses a pipeline with %s", async (_, pipeline) => {
    await expect(Note.aggregate(pipeline)).rejects.toThrow(NEEDS_MATCH);
  });

  it("allows a pipeline that starts with one owner", async () => {
    await expect(Note.aggregate([{ $match: { userId } }])).rejects.toThrow(PASSED);
  });
});

it("protects categories and expenses", async () => {
  await expect(Category.find({})).rejects.toThrow(NEEDS_OWNER);
  await expect(Expense.find({})).rejects.toThrow(NEEDS_OWNER);
});
