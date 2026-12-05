import {
  model,
  models,
  Schema,
  type HydratedDocument,
  type InferSchemaType,
  type Model,
} from "mongoose";

import { ownedByUser } from "../plugins/owned-by-user";
import { toJSONDefaults } from "../plugins/to-json";

const sessionSchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    // SHA-256 (hex) of the cookie token. The raw token is never stored.
    tokenHash: { type: String, required: true, match: /^[a-f0-9]{64}$/ },
    expiresAt: { type: Date, required: true },
    lastSeenAt: { type: Date },
    userAgent: { type: String, trim: true, maxlength: 512 },
  },
  { timestamps: true, strict: true },
);

// Session lookup by token runs before the user is known, so it isn't
// ownership-guarded: use `SessionModel.findByTokenHash()` for that one query.
sessionSchema.index({ tokenHash: 1 }, { unique: true });
sessionSchema.index({ userId: 1 });
// MongoDB deletes each session once its expiresAt has passed.
sessionSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

sessionSchema.plugin(ownedByUser);
sessionSchema.plugin(toJSONDefaults);

export type Session = InferSchemaType<typeof sessionSchema>;
export type SessionDocument = HydratedDocument<Session>;

type SessionModelType = Model<Session> & {
  findByTokenHash(tokenHash: string): Promise<SessionDocument | null>;
};

sessionSchema.static("findByTokenHash", function (tokenHash: string) {
  // Goes through the raw collection on purpose: the token hash is the only
  // key available before authentication. Expired sessions are excluded even
  // if the TTL monitor hasn't removed them yet.
  return this.collection
    .findOne({ tokenHash, expiresAt: { $gt: new Date() } })
    .then((raw) => (raw ? this.hydrate(raw) : null));
});

export const SessionModel =
  (models.Session as SessionModelType | undefined) ??
  (model<Session, SessionModelType>("Session", sessionSchema) as SessionModelType);
