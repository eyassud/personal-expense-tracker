# Authentication and Access Control

How users sign up, sign in, stay signed in, and sign out, and how the app guarantees that **each user can only see and change their own data**.

NextAuth owns authentication, the session cookie, CSRF protection for its endpoints, and sign-in redirects. The app owns password storage, sign-up, rate limiting, server-side session revocation, and data ownership. Each section says which side is responsible.

> **Version: NextAuth v4 (latest stable, `next-auth@4.24.15`).** v5 / Auth.js is still in beta and is **not** used. Most tutorials now show v5 APIs; don't copy them. In particular, none of these exist in v4: `auth()`, the `{ handlers, auth, signIn, signOut } = NextAuth()` export, a server-side `signIn()`/`signOut()`, `AUTH_SECRET_1` rotation, or `export { auth as middleware }`.
>
> Before writing auth code, read the installed sources, not memory:
> - NextAuth v4: type definitions in `node_modules/next-auth/` (`index.d.ts`, `next/index.d.ts`, `middleware.d.ts`, `jwt/index.d.ts`, `react/index.d.ts`, `providers/credentials.d.ts`).
> - Next.js 16: `node_modules/next/dist/docs/app/guides/authentication.md`, `authentication-with-cache-components.md`, `data-security.md`, and `api-reference/file-conventions/proxy.md`. In Next 16, **Middleware is renamed Proxy** (`src/proxy.ts`, Node.js runtime by default).

---

## 1. Rules (non-negotiable)

1. **Everything under `/app/*` requires a signed-in user.** Protection is on by default. A new page under `src/app/app/` is protected without any extra code. Public routes are an explicit allow-list (§4.1).
2. **Identity comes only from the session, never from the request.** No server action, route handler, or data function accepts a `userId` from a form field, URL, query string, header, or request body. The user id is always read from the verified session on the server.
3. **Every data access is checked twice:**
   - **Server:** the Data Access Layer (`src/lib/data/`) calls `requireUser()` and scopes the work to that user.
   - **Database:** the `ownedByUser` Mongoose plugin refuses any query on per-user data that doesn't filter on one top-level `userId` (see `src/lib/db/plugins/owned-by-user.ts`).
4. **Proxy is a convenience, not a security boundary.** It redirects signed-out visitors early. The real check is rule 3, which runs in every page, action, and route handler.
5. **Another user's data looks the same as data that doesn't exist.** Looking up a record you don't own returns `null` and ends in `notFound()` / 404, never 403, so ids can't be probed.
6. **Secrets never reach the client.** `passwordHash` is `select: false`. Session ids, token hashes, and `NEXTAUTH_SECRET` never appear in props, session payloads, logs, or cache keys.

---

## 2. Stack and decisions

| Concern | Choice | Why |
|---|---|---|
| Library | **`next-auth@4.24.15`**, pinned exactly (no `^`) | Latest stable release. Its peer range covers Next 16 and React 19. App Router support is through a route handler, `getServerSession`, `getToken`, and `withAuth`. |
| Sign-in method | **Credentials provider** (email + password) against the existing `users` collection | The `User` schema already holds `passwordHash`. OAuth providers can be added later. |
| Session strategy | **JWT** (encrypted JWE, httpOnly cookie) **plus a server-side session record** in the `sessions` collection | NextAuth requires the JWT strategy with Credentials. The `sessions` record makes sessions **revocable** and enforces idle and absolute timeouts: sign out, "sign out everywhere", password change, and account deletion take effect on the next request. A plain JWT can't do that. |
| Database adapter | **None** | Adapters are for OAuth/email providers. Credentials doesn't use them, and the adapter's collections would duplicate `users` / `sessions`. |
| Client session state | **No `SessionProvider` / `useSession`** | The server renders identity. This keeps session data out of client JS and avoids polling `/api/auth/session`. Only `signIn` / `signOut` from `next-auth/react` are used, in two client components. |
| Password hashing | **Argon2id** (`@node-rs/argon2`), OWASP parameters (m = 19 MiB, t = 2, p = 1) | Memory-hard and the current OWASP recommendation. The `User` schema comment already allows bcrypt or Argon2. |
| Input validation | **Zod** schemas shared by the sign-up action and `authorize()` | One definition of a valid email/password, enforced on the server. |

---

## 3. File layout

```
src/
  proxy.ts                         withAuth: optimistic redirect for /app/* (Next 16 Proxy)
  types/next-auth.d.ts             Module augmentation: session.user.id, JWT { sid }
  app/
    api/auth/[...nextauth]/route.ts   const handler = NextAuth(authOptions); export { handler as GET, handler as POST }
    (auth)/sign-in/page.tsx        Public. Server page: signed in → redirect("/app"); renders <SignInForm>
    (auth)/sign-in/_components/sign-in-form.tsx  "use client": calls signIn("credentials", { redirect: false, … })
    (auth)/sign-up/page.tsx        Public. Same redirect; renders <SignUpForm>
    (auth)/sign-up/_components/sign-up-form.tsx  "use client": server action signUp(), then signIn(…)
    page.tsx                       Public: redirects to /app or /sign-in
    app/                           ← URL prefix /app: everything in here is protected
      layout.tsx                   App shell (UI only, NOT an auth check; see §4.4)
      _components/sign-out-button.tsx  "use client": calls signOut({ callbackUrl: "/sign-in" })
      page.tsx                     /app  (Overview)
      expenses/page.tsx            /app/expenses   (add / edit / delete are dialogs on this page: see docs/routing.md §5)
      expenses/categories/page.tsx /app/expenses/categories
      settings/page.tsx            /app/settings
  lib/
    auth/
      options.ts                   authOptions: NextAuthOptions (providers, callbacks, events)   (server-only)
      session.ts                   requireUser(), getVerifiedUser(), session record helpers      (server-only)
      password.ts                  hashPassword(), verifyPassword()                              (server-only)
      rate-limit.ts                Sign-in / sign-up throttling                                   (server-only)
      (Zod schemas for auth live in src/lib/validation/account.ts: see docs/errors-and-validation.md §2.1)
    data/
      auth.ts                      createUserWithPassword(), verifyCredentials()                (server-only)
      account.ts                   seedDefaultCategories(), deleteUserAndData()  (exists)
      expenses.ts, categories.ts …  Every exported function starts with requireUser()
```

Every module in `src/lib/auth/` and `src/lib/data/` begins with `import "server-only"`. `src/proxy.ts` imports only `next-auth/middleware`, never `options.ts` (that module pulls in Mongoose and Argon2).

---

## 4. Route protection

### 4.1 Route map

| Path | Access | Signed-out visitor | Signed-in visitor |
|---|---|---|---|
| `/` | Public | → `/sign-in` | → `/app` |
| `/sign-in`, `/sign-up` | Public | Shown | → `/app` (redirect done by the page, server-side) |
| `/api/auth/*` | Public (NextAuth endpoints, CSRF-protected by NextAuth) | n/a | n/a |
| `/app` and `/app/*` | **Authenticated** | → `/sign-in?callbackUrl=<original path + query>` | Shown (own data only) |
| `/api/*` (other) | **Authenticated** | `401` JSON, no redirect | Shown (own data only) |

### 4.2 Layer 1: Proxy (optimistic, fast)

`src/proxy.ts` runs before routing. `withAuth` decodes the session JWT with `NEXTAUTH_SECRET` and redirects to the sign-in page when there's no valid token. It **doesn't touch the database**, so a revoked session can still get past it. Layer 2 catches that.

```ts
// src/proxy.ts
import { withAuth } from "next-auth/middleware";

export default withAuth({
  pages: { signIn: "/sign-in" },       // must match authOptions.pages.signIn
});

export const config = {
  matcher: ["/app/:path*"],
};
```

Notes:
- `withAuth` adds `callbackUrl=<pathname + search>` to the redirect.
- `withAuth` picks the cookie name from `NEXTAUTH_URL`: the `__Secure-next-auth.session-token` cookie when the URL is `https://`, otherwise `next-auth.session-token`. **`NEXTAUTH_URL` must be set correctly in every environment**, or Proxy won't find the cookie and every request redirects to sign-in (§7.4).
- Next 16 accepts a default export from `proxy.ts`. Confirm that against `api-reference/file-conventions/proxy.md` when implementing.

### 4.3 Layer 2: `requireUser()` (authoritative, every request)

`src/lib/auth/session.ts` exports the only two ways to get the current user:

```ts
import "server-only";
import { cache } from "react";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { getToken } from "next-auth/jwt";

/** Verified user id for this request, or redirect to /sign-in. Use in pages, actions and data functions. */
export const requireUser = cache(async (): Promise<{ userId: string }> => {
  const user = await verifySession();
  if (!user) redirect("/sign-in");
  return user;
});

/** Same check, but returns null instead of redirecting. Use in route handlers (→ 401) and the auth pages. */
export const getVerifiedUser = cache(verifySession);

async function verifySession(): Promise<{ userId: string } | null> {
  // Same request shape next-auth's own getServerSession builds in RSC mode.
  const req = {
    headers: Object.fromEntries(await headers()),
    cookies: Object.fromEntries((await cookies()).getAll().map((c) => [c.name, c.value])),
  };
  const token = await getToken({ req: req as never, secret: getAuthEnv().NEXTAUTH_SECRET });
  if (!token?.sub || !token.sid) return null;
  // 1. SessionModel.findByTokenHash(sha256(token.sid)): ignores records past expiresAt (absolute limit)
  // 2. record.userId must equal token.sub
  // 3. idle limit: lastSeenAt older than 7 days → delete the record, return null
  // 4. bump lastSeenAt at most once per 15 minutes
  // → { userId: token.sub }
}
```

Why `getToken` and not `getServerSession`: the session id (`sid`) lives only inside the encrypted JWT and is never put in the `session` object, because `/api/auth/session` returns that object to the browser. `getServerSession(authOptions)` stays available for display-only use, but it **doesn't check revocation**, so it must never be used to authorize.

`react`'s `cache()` makes this run once per request, however many components and data functions call it. **Never wrap `requireUser()` in `"use cache"`, `"use cache: remote"`, or `"use cache: private"`**, because a cached "yes" would outlive a revoked session.

### 4.4 Where each check goes

| Code | Check | On failure |
|---|---|---|
| Page / Server Component under `/app` | Calls DAL functions, which call `requireUser()`. Pages that read no data still call `await requireUser()` at the top. | Redirect to `/sign-in` |
| Server Action | First line: `const { userId } = await requireUser()`, or call a DAL function that does | Redirect / `{ error }` |
| Route Handler (`/api/*`) | `const user = await getVerifiedUser()` | `return Response.json({ error: "Unauthorized" }, { status: 401 })` |
| `/sign-in`, `/sign-up` pages | `if (await getVerifiedUser()) redirect("/app")` | n/a |
| Layout | **Never** used as the auth check (layouts don't re-render on client navigation) | n/a |
| Client Component | Never decides access. It only reflects what the server sent. | n/a |

Because `requireUser()` reads cookies, anything that calls it renders at request time and must sit inside `<Suspense>` with Cache Components enabled (see the Next auth-with-cache-components guide). The `Skeleton` fallbacks in `docs/UI.md` §7.2 fill those boundaries.

---

## 5. Data ownership: server and database

### 5.1 Server: the Data Access Layer

Every **exported** function in `src/lib/data/` gets the user itself. Callers never pass a user id:

```ts
// src/lib/data/expenses.ts
import "server-only";

export async function getExpense(expenseId: string) {
  const { userId } = await requireUser();
  await connectDB();
  if (!Types.ObjectId.isValid(expenseId)) return null;
  const doc = await ExpenseModel.findOne({ _id: expenseId, userId }).lean();
  return doc ? toExpenseDTO(doc) : null;   // DTO: only fields the UI needs
}

export async function updateExpense(expenseId: string, input: unknown) {
  const { userId } = await requireUser();
  const data = expenseInputSchema.parse(input);            // Zod: no userId field exists in the schema
  await assertCategoryOwned(userId, data.categoryId);      // referenced docs must be owned too
  const before = await ExpenseModel.findOne({ _id: expenseId, userId });
  if (!before) return null;                                // not yours or doesn't exist → caller does notFound()
  // … write, then recordExpenseUpdated(before, after) per CLAUDE.md
}
```

Conventions:
- **Filter by `{ _id, userId }`, never by `_id` alone.** Use `findOne({ _id, userId })`, not `findById`. Updates and deletes use the same compound filter, so a foreign id matches nothing.
- **Validate input with Zod `.strict()` schemas** that don't contain `userId`, `_id`, or timestamps, so a crafted form can't set them (mass assignment). Write with `$set` from the parsed object only.
- **Check every reference.** An expense's `categoryId` must belong to the same user (`CategoryModel.exists({ _id, userId })`) before the write.
- **Return DTOs, not Mongoose documents.** Plain objects with an explicit field list, so internal fields can't leak into Client Component props.
- **Internal helpers that take a `userId`** (e.g. `recordExpenseCreated`, `seedDefaultCategories`) stay unexported, or are only called from other `src/lib/data/` functions after `requireUser()`. Pages and actions never call them directly. The documented exceptions are sign-up (§6.1), `authorize()` (§6.2), and the `scripts/` CLIs.
- **Caching user data:** if a read is cached, follow the Next guide's pattern. The exported getter calls `requireUser()` and passes `userId` into an **unexported** `"use cache"` function tagged `expenses:${userId}`. Mutations call `updateTag()` with the same tag. Cache keys and tags hold the user id only, never an email or token.

### 5.2 Database: the ownership guard

MongoDB has no row-level security, so the database layer is enforced by Mongoose, in code that every query passes through:

- **`ownedByUser` plugin** (on `Category`, `Expense`, `MonthlySummary`, `Session`): queries without one top-level `userId`, and aggregates that don't start with `{ $match: { userId } }`, **throw before reaching MongoDB**. A forgotten filter fails loudly in development instead of leaking data in production.
- **Known bypasses are banned** for user data: `bulkWrite`, `Model.collection.*`, and `populate()` without `match: { userId }`. The one reviewed exception is `SessionModel.findByTokenHash()`, which runs before the user is known.
- **Indexes lead with `userId`**, so every scoped query is efficient and a full scan is never needed.
- **Least-privilege database user in production:** a MongoDB user with `readWrite` on the `personal-expense-tracker` database only, with auth enabled and TLS on. The MCP server stays read-only (see CLAUDE.md).

### 5.3 What a request for someone else's data looks like

`GET /app/expenses/6650…/edit` where the id belongs to another user:
1. Proxy: cookie valid → continue.
2. Page calls `getExpense(id)` → `requireUser()` returns *your* `userId`.
3. Query `{ _id: "6650…", userId: <yours> }` → `null`.
4. Page calls `notFound()` → 404. Nothing reveals that the record exists.

If a developer forgot `userId` in step 3, the ownership guard throws and the request fails with a 500. It never returns the other user's data.

---

## 6. Flows

### 6.1 Sign up (app-owned; NextAuth has no sign-up)

1. `<SignUpForm>` (client) calls the server action `signUp(input: SignUpInput)` with a typed object (data-mutations.md §4), which:
   - validates with Zod: name (1–100), email (normalized: trimmed and lowercased, ≤ 254), password (**12–128 characters**; no composition rules, per NIST SP 800-63B; spaces and Unicode allowed), and timezone (browser-supplied hidden field, validated against `Intl`);
   - rate-limits by IP (§7.3);
   - calls `createUserWithPassword()`, which hashes with Argon2id and inserts the user (currency defaults to USD);
   - calls `seedDefaultCategories(user._id)` (see `src/lib/data/account.ts`);
   - returns `{ ok: true }` or field errors. **It never returns the user id or anything secret.**
2. On `ok`, the form calls `signIn("credentials", { email, password, redirect: false })` from `next-auth/react`, then `router.replace("/app")`.
3. Existing email: the action returns the generic error "We couldn't create an account with these details" on the email field. It doesn't say "already registered". Rate limiting (5 per hour per IP) keeps this from being used to scan for emails at scale.

### 6.2 Sign in

1. `<SignInForm>` (client) calls `signIn("credentials", { email, password, redirect: false, callbackUrl })` from `next-auth/react`. That function fetches the CSRF token and posts to `/api/auth/callback/credentials`.
2. `authorize(credentials, req)` in `authOptions`:
   - Parses with Zod. Invalid input → `null`.
   - Checks the rate limit for **email + IP** (§7.3). The IP comes from `req.headers["x-forwarded-for"]`, trusted only behind a known proxy. Over the limit → `throw new Error("rate_limited")`, which reaches the client as `result.error === "rate_limited"`.
   - `verifyCredentials(email, password)` loads the user with `.select("+passwordHash")` and verifies with Argon2. **If no user exists, it still verifies against a fixed dummy hash**, so response timing doesn't reveal which emails exist.
   - Failure → counts a hit against both sign-in limits and returns `null` (the client gets `result.error === "CredentialsSignin"`).
   - Success → clears the email + IP counter and creates the session record with `createSessionRecord()` (`src/lib/auth/session.ts`). It makes a random 32-byte `sid` (`crypto.randomBytes`) and stores `sha256(sid)` as `tokenHash` with `expiresAt` (now + 30 days), `userAgent`, and `lastSeenAt`. This happens in `authorize` rather than the `jwt` callback because only `authorize` receives the request (for the user agent). It returns `{ id, name, email, sid }`. A fresh `sid` on every sign-in prevents session fixation.
3. `jwt` callback: when `user` is present (right after `authorize`), sets `token.sub = user.id` and `token.sid = user.sid`. On other calls it returns the token unchanged, with no database work.
4. `session` callback: exposes **only** `user.id`, `user.name`, `user.email`, never `sid`.
5. `redirect` callback: returns the target only if it's a relative path starting with `/app` (or the same origin + `/app…`), otherwise `${baseUrl}/app`. The client then navigates to `result.url` (or `/app`).
6. Errors: the form shows one message in an `Alert`: **"Email or password is incorrect"**, or "Too many attempts. Try again in a few minutes." for `rate_limited`. It never says which field was wrong.

### 6.3 Staying signed in

No `SessionProvider` means the JWT cookie isn't rolled forward, so its lifetime acts as a hard limit. Idle and absolute timeouts are therefore enforced on the server-side record, where they can't be bypassed:

| Setting | Value |
|---|---|
| `session.strategy` | `"jwt"` |
| `session.maxAge` (JWT + cookie) | 30 days |
| Session record `expiresAt` | Sign-in + 30 days: the **absolute** lifetime, never extended. The TTL index then deletes the record. |
| Idle timeout | 7 days since `lastSeenAt` → `verifySession()` deletes the record and the user must sign in again |

### 6.4 Sign out

- **This device:** `<SignOutButton>` (client) calls `signOut({ callbackUrl: "/sign-in" })` from `next-auth/react`. `events.signOut({ token })` deletes the session record by `sha256(token.sid)`, and NextAuth clears the cookie.
- **Everywhere:** Settings → "Sign out of all devices" runs a server action that deletes every `sessions` record for `requireUser().userId`, then the client calls `signOut()`.
- **Password change:** requires the current password. On success, the server action deletes **all** of the user's session records (this one included), and the client calls `signOut({ callbackUrl: "/sign-in?reason=password-changed" })`. The user signs in again with the new password, which issues a new `sid`.
- **Account deletion:** requires the current password (re-authentication) in the confirmation dialog. `deleteUserAndData()` deletes sessions first, so every device is signed out immediately, then deletes the data and the user. The client then calls `signOut()` to clear the cookie.

### 6.5 Session check on every request

```
Browser ──cookie──▶ Proxy (withAuth): valid JWT? ──no──▶ /sign-in?callbackUrl=…
                         │yes
                         ▼
                    Page / Action / Route Handler
                         │ requireUser() → getToken()
                         ▼
               JWT { sub, sid } ──sha256(sid)──▶ sessions.findByTokenHash
                         │ exists, not expired, not idle, userId == sub ?
                    no ──┴── yes
                    ▼         ▼
             /sign-in     DAL queries scoped to { userId }  ──▶ ownedByUser guard ──▶ MongoDB
```

---

## 7. Security controls

### 7.1 Owned by NextAuth (configure, don't rebuild)

- **Session cookie:** encrypted JWT (JWE). `httpOnly`, `SameSite=Lax`, `path=/`, and in production `Secure` with the `__Secure-next-auth.session-token` name. Keep the defaults and don't override `cookies` options (Proxy and `getToken` rely on the default names).
- **CSRF** on NextAuth endpoints (double-submit `next-auth.csrf-token` cookie, sent automatically by `next-auth/react`).
- **Redirect validation** through the `redirect` callback (§6.2), on top of the same-origin default.
- **Secret:** `NEXTAUTH_SECRET`, at least 32 random bytes (`openssl rand -base64 32`). v4 supports **one** secret. Rotating it invalidates every JWT, so plan rotation as a forced sign-out of all users.

### 7.2 Owned by Next.js

- **Server Actions** are POST-only and Next compares `Origin` with `Host`, which gives CSRF protection. Don't add `serverActions.allowedOrigins` unless there's a known reverse-proxy domain.
- Action ids are unguessable but **public**, so every action authorizes itself (§4.4).

### 7.3 Owned by the app

| Control | Requirement |
|---|---|
| Rate limiting | Sign-in: 5 failures per 15 min per email+IP, and 50 per 15 min per IP. Sign-up: 5 per hour per IP. Stored in the `ratelimits` collection (`RateLimitModel`) keyed by a SHA-256 of the key, with a TTL index. It isn't per-user data, so it doesn't use `ownedByUser`. Writes go through `src/lib/auth/rate-limit.ts` only. |
| Passwords | Argon2id; 12–128 characters; never logged, never returned (`select: false`); re-hash on sign-in if the parameters have changed. |
| Account enumeration | Same message and similar timing for unknown email vs wrong password (dummy hash). Sign-up gives a generic error for an existing email. |
| Open redirects | `callbackUrl` must resolve to a same-origin path starting with `/app` (`redirect` callback). |
| Security headers | Set in `next.config.ts` `headers()`: a strict **Content-Security-Policy** (follow `node_modules/next/dist/docs/app/guides/content-security-policy.md`, nonce-based), `Strict-Transport-Security: max-age=63072000; includeSubDomains`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, `frame-ancestors 'none'` (in the CSP), and `Permissions-Policy` disabling unused features. |
| Logging | Log sign-in success/failure, rate-limit hits, sign-outs, password changes, and deletions, with user id, timestamp, IP, and outcome. Use NextAuth's `events` and the `logger` option. **Never** log passwords, tokens, `sid`, cookies, or full request bodies. Set `debug: false` in production. |
| Client exposure | Only DTOs cross into Client Components. No `SessionProvider` / `useSession`: the server renders identity, and the header gets `{ name }` through props or context. |
| Dependencies | Pin `next-auth` exactly. Review its changelog before upgrading. Run `npm audit` in CI. Moving to v5 is a separate, deliberate migration once v5 is stable, and it means updating this doc. |

### 7.4 Environment variables

Add to `.env.example` (placeholders only) and `.env.local`:

```
NEXTAUTH_SECRET=        # openssl rand -base64 32
NEXTAUTH_URL=           # http://localhost:3000 in dev; https://<your-domain> in production
```

`NEXTAUTH_URL` is required in every environment. It decides the cookie name (`__Secure-` on https), which `withAuth` and `getToken` must agree on.

---

## 8. Types

`src/types/next-auth.d.ts` augments the types so `session.user.id` is a `string` and the JWT carries `sid`:

```ts
import type { DefaultSession } from "next-auth";

declare module "next-auth" {
  interface Session { user: { id: string } & DefaultSession["user"] }
}
declare module "next-auth/jwt" {
  interface JWT { sid?: string }
}
```

---

## 9. Testing checklist

No test runner is configured yet. Until there is one, check these by hand before merging auth work. Once a runner exists, they become the first automated tests.

- [ ] Signed out: `/app`, `/app/expenses`, and a deep link with a query string redirect to `/sign-in?callbackUrl=…`, and land back on the same URL after sign-in.
- [ ] Signed in: `/sign-in` and `/sign-up` redirect to `/app`.
- [ ] `callbackUrl=https://evil.example` and `callbackUrl=//evil.example` both end at `/app`.
- [ ] Wrong password and unknown email show the same message, with similar timing.
- [ ] The 6th failed sign-in within 15 minutes is rejected with the rate-limit message.
- [ ] After signing out, replaying the old session cookie is rejected by `requireUser()` (the record is gone), even though Proxy lets it through.
- [ ] "Sign out of all devices" and a password change sign out a second browser on its next request.
- [ ] A session unused for more than 7 days is rejected (set `lastSeenAt` back through a script to test).
- [ ] With two users A and B, B's expense/category ids used in A's URLs, forms, and actions return 404 and never change B's data. An expense can't be assigned to B's category.
- [ ] Removing `userId` from any DAL query makes it throw (ownership guard).
- [ ] `/api/auth/session` returns only `id`, `name`, `email`. No `passwordHash`, `sid`, or token hash appears anywhere in the page HTML or RSC payload.
- [ ] Account deletion needs the current password, signs out every device, and leaves no documents with that `userId`.
- [ ] Cookies in production have `HttpOnly`, `Secure`, `SameSite=Lax`, and the `__Secure-` prefix, and the security headers are present.
