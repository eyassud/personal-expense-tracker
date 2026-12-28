# Authentication and access control

How users sign in, how routes are protected, and how each user is kept to their own data. NextAuth handles sign-in, session cookies and sign-out. The app decides what a signed-in user may touch.

Sign-up, login, logout, route protection and rate limiting are built. Email verification and password reset are not (section 8). The `lib/data/expenses.ts` and `/api/expenses` examples show the pattern to follow; those files do not exist yet.

## 1. Rules

1. **Every route requires sign-in unless it is on the public list** in `auth.config.ts`. A new route is protected without anyone remembering to protect it.
2. **The proxy is not the security boundary.** Every page, Server Action, Route Handler and data function that touches user data checks the session itself.
3. **`userId` comes only from the session.** Never from a form, URL, request body, header or client component.
4. **Every query on user data filters by that `userId`**, including updates and deletes.
5. **Someone else's record is "not found".** Do not reveal that it exists.
6. **Do not hand-write session cookies, tokens or CSRF checks.** NextAuth and Next.js provide them.

Each request passes four checks. Any one of them can fail without exposing data:

| Layer | Where | Stops |
| --- | --- | --- |
| Proxy | `proxy.ts` | Visitors with no valid session cookie, before anything renders |
| Session | `requireUserId()` / `getUserId()` | Sessions that were signed out, revoked or expired |
| Data layer | `lib/data/*` | Access to another user's records |
| Database models | `ownedByUser` plugin and schemas | Queries that forget to filter by user |

## 2. Setup

```bash
npm i --save-exact next-auth@5.0.0-beta.32
npm i @node-rs/argon2 zod
openssl rand -base64 33   # use the output as AUTH_SECRET in .env.local
```

Version 5 is still labelled beta, while npm's `latest` is version 4. This project uses 5 because its `auth()` function works in Server Components, Server Actions, Route Handlers and the proxy. Pin the exact version, and read the release notes before upgrading.

| Variable | Value |
| --- | --- |
| `AUTH_SECRET` | At least 32 random bytes, different in each environment. It encrypts the session cookie, so anyone who has it can forge one. Changing it signs everyone out. |
| `AUTH_URL` | The app's public origin, such as `https://expenses.example.com`. Must be `https` in production, which also makes the cookie `Secure`. |

| `TRUSTED_IP_HEADER` | Optional. The header your host puts the visitor's IP address in. Turns on the per-IP limits in section 8. |

Keep the names in `.env.example`, without a real secret. Never prefix any with `NEXT_PUBLIC_`.

| File | Purpose |
| --- | --- |
| `auth.config.ts` | Public list and session settings, shared with the proxy |
| `proxy.ts` | Redirects signed-out visitors |
| `auth.ts` | NextAuth itself |
| `app/api/auth/[...nextauth]/route.ts` | NextAuth's endpoints |
| `app/(auth)/actions.ts` | `logIn`, `signUp`, `logOut` |
| `lib/auth/` | Passwords, stored sessions, rate limits, account creation, `requireUserId()` |
| `lib/data/` | The only code that reads or writes user data |

## 3. Route protection

"All routes under `/app/*`" means every route in the `app/` directory. URLs do not contain `/app`: the dashboard is `/dashboard`, as in `docs/ui.md`.

| Route | Signed out |
| --- | --- |
| `/login`, `/signup` | Public |
| `/api/auth/*` | Public; NextAuth's endpoints |
| `/api/health` | Public; returns only a status |
| Any other `/api/*` | `401` with JSON |
| Everything else, including `/` and unknown URLs | Redirect to `/login`, then back after signing in |

`auth.config.ts`:

```ts
import type { NextAuthConfig } from "next-auth";

const PUBLIC_PATHS = new Set(["/login", "/signup", "/api/health"]);

/** Shared with proxy.ts, so keep database and password code out of here. */
export const authConfig = {
  providers: [],
  pages: { signIn: "/login" },
  session: { strategy: "jwt", maxAge: 7 * 24 * 60 * 60 },
  callbacks: {
    authorized({ auth, request: { nextUrl } }) {
      if (auth?.user || PUBLIC_PATHS.has(nextUrl.pathname)) return true;
      if (nextUrl.pathname.startsWith("/api/")) {
        return Response.json({ error: "Unauthorized" }, { status: 401 });
      }
      return false; // NextAuth redirects to /login with a callbackUrl.
    },
  },
} satisfies NextAuthConfig;
```

`proxy.ts`:

```ts
import NextAuth from "next-auth";
import { authConfig } from "./auth.config";

export const proxy = NextAuth(authConfig).auth;

export const config = {
  // Everything except NextAuth's own endpoints and build assets.
  matcher: ["/((?!api/auth/|_next/static/|_next/image|favicon\\.ico$).*)"],
};
```

- Next.js 16 uses `proxy.ts`; `middleware.ts` is deprecated.
- Paths match exactly. Do not make a public entry a prefix, or `/login` would also open `/login-history`.
- Files in `public/` are protected too. If a signed-out page needs one, add its exact path to the list.
- The proxy reads the cookie but not the database, so it lets a revoked session through. The next check catches it.
- Do not redirect signed-in visitors away from `/login` in the proxy. A revoked session still looks signed in there, so it would loop.

## 4. Sessions

NextAuth's password login supports only JWT sessions, not its database sessions. A JWT alone cannot be revoked: a copied cookie would keep working after logout. So the encrypted cookie also carries a random session ID, and its hash is stored in the existing `Session` model. Both must be valid.

| Setting | Value |
| --- | --- |
| Cookie | Set by NextAuth: encrypted, `HttpOnly`, `SameSite=Lax`, and `Secure` with a `__Secure-` prefix over HTTPS |
| Idle limit | 7 days, renewed by use |
| Absolute limit | 30 days, then sign in again |
| Log out | Deletes that device's session and cookie |
| Password change | Call `deleteAllSessions(userId)` to sign out every device |

`auth.ts`:

```ts
import "server-only";
import NextAuth, { CredentialsSignin } from "next-auth";
import Credentials from "next-auth/providers/credentials";
import { authConfig } from "./auth.config";
import { verifyCredentials } from "./lib/auth/credentials";
import {
  createSession,
  deleteSession,
  isSessionActive,
} from "./lib/auth/session-store";

export const { handlers, auth, signIn, signOut } = NextAuth({
  ...authConfig,
  providers: [
    Credentials({
      credentials: { email: {}, password: {} },
      authorize: (credentials, request) =>
        verifyCredentials(credentials, request.headers),
    }),
  ],
  callbacks: {
    ...authConfig.callbacks,
    async jwt({ token, user }) {
      if (user?.id) {
        // Signing in: `user` is only set on this call.
        return { sub: user.id, sid: await createSession(user.id) };
      }
      // Every later read. Returning null ends the session. Ignore the
      // `update` trigger's data: it comes from the browser.
      return (await isSessionActive(token.sub, token.sid)) ? token : null;
    },
    session({ session, token }) {
      return { expires: session.expires, user: { id: token.sub! } };
    },
  },
  events: {
    async signOut(message) {
      if ("token" in message) await deleteSession(message.token?.sid);
    },
  },
  logger: {
    error(error) {
      // A wrong password is not a fault.
      if (!(error instanceof CredentialsSignin)) console.error(error);
    },
  },
});
```

`lib/auth/session-store.ts`:

```ts
import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { connectToDatabase } from "@/lib/db/connect";
import { Session } from "@/lib/db/models/session";

const MAX_LIFETIME_MS = 30 * 24 * 60 * 60 * 1000;

const hash = (sid: string) => createHash("sha256").update(sid).digest("hex");

export async function createSession(userId: string) {
  await connectToDatabase();
  const sid = randomBytes(32).toString("base64url");
  await Session.create({
    userId,
    tokenHash: hash(sid),
    expiresAt: new Date(Date.now() + MAX_LIFETIME_MS),
  });
  return sid;
}

export async function isSessionActive(userId: unknown, sid: unknown) {
  if (typeof userId !== "string" || typeof sid !== "string") return false;
  await connectToDatabase();
  const session = await Session.exists({
    userId,
    tokenHash: hash(sid),
    // The TTL index deletes late, so check the expiry here too.
    expiresAt: { $gt: new Date() },
  });
  return session !== null;
}

export async function deleteSession(sid: unknown) {
  if (typeof sid !== "string") return;
  await connectToDatabase();
  await Session.deleteOne({ tokenHash: hash(sid) });
}

/** Call after a password change or when an account may be compromised. */
export async function deleteAllSessions(userId: string) {
  await connectToDatabase();
  await Session.deleteMany({ userId });
}
```

`app/api/auth/[...nextauth]/route.ts`:

```ts
import { handlers } from "@/auth";

export const { GET, POST } = handlers;
```

- The session exposes only the user's ID. Load the name, email or currency from the database, so they are never stale. Anything added to it is readable by browser code at `/api/auth/session`.
- If the database is unreachable, the check fails and the user counts as signed out.

## 5. Checking the user

`lib/auth/current-user.ts`:

```ts
import "server-only";
import { Types } from "mongoose";
import { redirect } from "next/navigation";
import { cache } from "react";
import { auth } from "@/auth";

/** The signed-in user's ID, or null. Deduplicated within one render. */
export const getUserId = cache(async () => {
  const id = (await auth())?.user?.id;
  return id ? new Types.ObjectId(id) : null;
});

/** For pages, Server Actions and the data layer. */
export async function requireUserId() {
  return (await getUserId()) ?? redirect("/login");
}
```

| In | Use |
| --- | --- |
| Pages and components | `requireUserId()`, inside `<Suspense>` |
| Server Actions | `requireUserId()` as the first line |
| Route Handlers | `getUserId()`, returning `401` when it is null |
| Data functions | `requireUserId()`, always, even if the caller has checked |

- **Not only in a layout.** Layouts do not re-run on every navigation and do not protect Server Actions.
- **Server Actions are public endpoints.** Anyone can call one with any arguments, so check the user and validate the input in each.
- **`<Suspense>` is required.** `cacheComponents` fails the build if the session is read outside one. Keep user data out of the static shell.
- **Hiding a button is not access control.** The server must refuse the action too.

## 6. Users and their own data

### On the server

Pages, actions and handlers never import a model for user data. They call `lib/data/`, whose functions take no `userId` parameter, so a caller has no way to ask for someone else's data.

`lib/data/expenses.ts`:

```ts
import "server-only";
import { Types } from "mongoose";
import { requireUserId } from "@/lib/auth/current-user";
import { connectToDatabase } from "@/lib/db/connect";
import { Category } from "@/lib/db/models/category";
import { Expense } from "@/lib/db/models/expense";

type ExpenseInput = {
  categoryId: string;
  amountMinor: number;
  date: Date;
  description?: string;
};

export async function getExpense(id: string) {
  const userId = await requireUserId();
  if (!Types.ObjectId.isValid(id)) return null;

  await connectToDatabase();
  const expense = await Expense.findOne({ _id: id, userId }).lean();
  // Return only what the UI needs, never the whole document.
  return (
    expense && {
      id: expense._id.toString(),
      amountMinor: expense.amountMinor,
      date: expense.date,
      description: expense.description,
    }
  );
}

export async function updateExpense(id: string, input: ExpenseInput) {
  const userId = await requireUserId();
  if (!Types.ObjectId.isValid(id)) return false;

  await connectToDatabase();
  // The category must be the user's own too.
  if (!(await Category.exists({ _id: input.categoryId, userId }))) return false;

  // Name each field: never spread request data into a query or an update.
  const { categoryId, amountMinor, date, description } = input;
  const fields = { categoryId, amountMinor, date };
  const result = await Expense.updateOne(
    { _id: id, userId },
    // Mongoose drops undefined from $set, so clear the description explicitly.
    description === undefined
      ? { $set: fields, $unset: { description: 1 } }
      : { $set: { ...fields, description } },
  );
  return result.matchedCount === 1;
}

export async function getMonthTotal(from: Date, to: Date) {
  const userId = await requireUserId();
  await connectToDatabase();
  const [result] = await Expense.aggregate<{ total: number }>([
    { $match: { userId, date: { $gte: from, $lt: to } } },
    { $group: { _id: null, total: { $sum: "$amountMinor" } } },
  ]);
  return result?.total ?? 0;
}
```

- **IDs from the client are only lookups.** Always pair them: `{ _id: id, userId }`. `findById` ignores the owner.
- **Check linked records.** An expense's category must belong to the same user.
- **Name every field you write.** Spreading a request body into a query or update lets the client choose the fields. Validate input with `zod` in the action first. `docs/data-mutations.md` has the complete pattern for changes, including amounts and a reason for each failure.
- **Return plain objects with only the fields needed.** Never return a `User` document.

A Route Handler turns "not found" and "not yours" into the same response:

`app/api/expenses/[id]/route.ts`:

```ts
import { getUserId } from "@/lib/auth/current-user";
import { getExpense } from "@/lib/data/expenses";

export async function GET(
  _request: Request,
  { params }: RouteContext<"/api/expenses/[id]">,
) {
  if (!(await getUserId())) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }
  const expense = await getExpense((await params).id);
  return expense
    ? Response.json(expense)
    : Response.json({ error: "Not found" }, { status: 404 });
}
```

### In the database

| Protection | Effect |
| --- | --- |
| `ownedByUser` plugin on the model | A query or aggregation without a single `userId` throws |
| `userId` is `required` and `immutable` | No record without an owner, and no changing it later |
| `strict` and `strictQuery` set to `"throw"` | Unknown fields are errors, not silently dropped filters |
| Indexes start with `userId` | Per-user queries stay fast, and names are unique per user |

Every new model that holds user data needs all four.

**Know the limit.** MongoDB has no per-user row security, so these rules run in the app's Mongoose models, not in the database server. They do not cover `bulkWrite`, raw driver calls, or what `$lookup` and `$unionWith` read. The plugin also cannot tell whose ID it was given, which is why rule 3 matters.

In production, require a login and TLS for MongoDB, block public network access, and give the app its own database user with `readWrite` on this database only.

### Caching

- Only cache user data in a `"use cache"` function that takes `userId` as an argument, so each user gets a separate entry. Tag it per user, such as `expenses:${userId}`.
- Do not export that function. Export a wrapper that calls `requireUserId()` and passes the ID as a string.
- Never cache the session check, including with `"use cache: private"`. A revoked session would keep working until the entry expired.

## 7. Signing in, signing up and signing out

### Passwords

`lib/auth/password.ts`:

```ts
import "server-only";
import { hash, verify } from "@node-rs/argon2";

// OWASP's minimum for Argon2id, which is this library's default algorithm.
const OPTIONS = { memoryCost: 19456, timeCost: 2, parallelism: 1 };

export const hashPassword = (password: string) => hash(password, OPTIONS);

let dummyHash: Promise<string> | undefined;

function getDummyHash() {
  dummyHash ??= hashPassword("unused").catch((error) => {
    // Forget the failed attempt so the next login can retry.
    dummyHash = undefined;
    throw error;
  });
  return dummyHash;
}

/** With no stored hash, does the same work and returns false. */
export async function verifyPassword(
  passwordHash: string | undefined,
  password: string,
) {
  const matches = await verify(
    passwordHash ?? (await getDummyHash()),
    password,
  );
  return passwordHash !== undefined && matches;
}
```

`lib/auth/credentials.ts`:

```ts
import "server-only";
import { CredentialsSignin } from "next-auth";
import { connectToDatabase } from "@/lib/db/connect";
import { User } from "@/lib/db/models/user";
import { loginSchema } from "@/lib/validation/auth";
import { verifyPassword } from "./password";
import { allowLogin, clearLoginAttempt, getClientIp } from "./rate-limit";

export class TooManyAttempts extends CredentialsSignin {
  code = "too_many_attempts";
}

/** Runs for every login, including direct calls to NextAuth's endpoint. */
export async function verifyCredentials(input: unknown, headers: Headers) {
  const parsed = loginSchema.safeParse(input);
  if (!parsed.success) return null;
  const { email, password } = parsed.data;
  const ip = getClientIp(headers);

  if (!(await allowLogin(email, ip))) throw new TooManyAttempts();

  await connectToDatabase();
  const user = await User.findOne({ email }).select("+passwordHash");
  const valid = await verifyPassword(user?.passwordHash, password);
  if (!user || !valid) return null;

  await clearLoginAttempt(email, ip);
  return { id: user.id as string };
}
```

- Unknown emails do the same hashing work as real ones, so response time does not reveal who has an account.
- `zod` guarantees strings, so a query object such as `{ "$ne": null }` cannot reach the database.
- Never log passwords, hashes, cookies or form data.

### Log in and log out

From `app/(auth)/actions.ts`, which starts with `"use server"`:

```ts
/**
 * The type is not enforced at run time, and NextAuth throws on a malformed
 * URL. It replaces a URL on another origin with this app's own.
 */
function isUsableUrl(url: unknown): url is string {
  return typeof url === "string" && (url.startsWith("/") || URL.canParse(url));
}

export async function logIn(
  input: LoginInput,
  callbackUrl?: string,
): Promise<ActionState> {
  const parsed = loginSchema.safeParse(input);
  if (!parsed.success) return invalidInput(parsed.error);

  try {
    return await signIn("credentials", {
      ...parsed.data,
      redirectTo: isUsableUrl(callbackUrl) ? callbackUrl : HOME,
    });
  } catch (error) {
    if (error instanceof TooManyAttempts) {
      return { error: "Too many attempts. Try again in 15 minutes." };
    }
    if (error instanceof AuthError) {
      return {
        error:
          error.type === "CredentialsSignin"
            ? "Email or password is incorrect."
            : "Could not log in. Try again in a moment.",
      };
    }
    throw error; // A successful login throws Next.js's redirect.
  }
}

export async function logOut() {
  await signOut({ redirectTo: "/login" });
}
```

- The proxy adds `callbackUrl` to the login URL. `LoginForm` reads it from `window.location` when the form is submitted. Do not use a hidden field streamed from `searchParams`: a password manager can submit before it arrives. NextAuth only follows it within this app; do not add a `redirect` callback that loosens this.
- Show one message for every wrong login, as `docs/ui.md` requires. The rate limit message is the same whether or not the account exists.
- Log out with a form that submits to `logOut`, never a link: a `GET` must not change anything.

### Sign up

`signUp` validates and signs in; `lib/auth/sign-up.ts` creates the account. In this order:

1. Validate name, email and password (15 to 128 characters) on the server. NIST recommends at least 15 when a password is the only factor. The form and the server share `signUpSchema`; keep `docs/ui.md` in step.
2. Hash the password, then create the `User`. Let the unique email index reject duplicates; checking first leaves a race. Call `User.init()` beforehand so the index exists.
3. Call `createDefaultCategories(user._id)`. If it fails, delete the new categories and user so the person can try again.
4. Sign in through NextAuth.

Take only name, email and password from the form.

## 8. Security checklist

| Risk | Handled by |
| --- | --- |
| Stolen cookie | `HttpOnly`, `Secure`, both time limits, revocation |
| Forged requests (CSRF) | NextAuth's token on its endpoints; Next.js's origin check on Server Actions; `SameSite=Lax`. A Route Handler has only `SameSite`, so never change data in one (`docs/data-mutations.md`). |
| Redirects to other sites | NextAuth's default `redirect` callback |
| Database leak | Argon2id password hashes, hashed session IDs |
| Password guessing | Rate limits, below |

### Rate limits

NextAuth has none, so `lib/auth/rate-limit.ts` counts attempts in MongoDB, where every server sees them. Keys are hashed, and a TTL index removes old counts.

| Limit | Value |
| --- | --- |
| Failed logins per email | 5 in 15 minutes |
| Failed logins per IP address | 20 in 15 minutes |
| Sign-ups per IP address | 10 in an hour |

- Logins are counted in `verifyCredentials`, not in `logIn`: `/api/auth/callback/credentials` can be called directly and skips the action.
- An attempt is counted before the password is checked, so parallel guesses cannot slip through. A correct password takes it back.
- IP limits are off until `TRUSTED_IP_HEADER` is set. Visitors can send such headers themselves, so set it only if your host sets or overwrites that header. Only its last entry is used.

### Required before launch

- **`TRUSTED_IP_HEADER`.** Set it for your host, or only the email limit applies.
- **Email verification and password reset.** Until these exist, anyone can register an address they do not own, and a forgotten password locks the user out. Reset links must be random, single-use, short-lived and stored hashed, and must call `deleteAllSessions`.

### Known gaps

- **Locking someone out.** Entering wrong passwords for another person's email blocks their login for up to 15 minutes.
- **Breached passwords.** New passwords are not checked against known breaches.
- **Sign-up reveals registered emails**, because a duplicate is refused. Fixing it needs email verification.

## 9. Before merging a change

- [ ] New routes are absent from the public list, or their addition is deliberate
- [ ] Every new action, handler and data function checks the user itself
- [ ] No `userId` is accepted from the client
- [ ] New models with user data have all four protections in section 6
- [ ] With two accounts, B gets "not found" when reading, editing or deleting A's record by ID
- [ ] B cannot attach A's category to an expense
- [ ] Signed out, pages redirect to `/login` and APIs return `401`
- [ ] A cookie copied before logout stops working after it
- [ ] `npm run lint` and `npm run build` pass
