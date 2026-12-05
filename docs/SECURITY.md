# Security

Security practices for this project, with the most weight on **secrets**: keys, tokens, passwords, and connection strings. Application-level security (authentication, sessions, data ownership, validation, error handling) is covered in detail in `docs/auth.md` and `docs/errors-and-validation.md`. This doc covers how secrets are created, stored, used, and deployed, and how sensitive data is kept out of the browser, the repository, and the logs.

> GitHub shows `docs/SECURITY.md` as the repository's security policy. See §12 for how to report a vulnerability.

---

## 1. Non-negotiable rules

1. **Never hardcode secrets.** No secret key, API token, password, private key, or credentialed connection string ever appears in source code, config files, tests, scripts, docs, comments, commit messages, issues, or PR descriptions, not even "temporarily" or "just for local dev". Code reads secrets from environment variables, through the validated `env` object (§3.4).
2. **Never commit environment files.** `.env`, `.env.local`, `.env.production`, and every other `.env*` file stay out of Git. The only committed env file is **`.env.example`**, which holds **placeholders, never real values**.
3. **Never expose secrets or sensitive data to the client.** Secrets live only in server-only modules. Nothing secret is prefixed `NEXT_PUBLIC_`, passed as a prop to a Client Component, put in a URL, or stored in browser storage.
4. **Never log secrets or sensitive data.** Logs never contain secrets, passwords or hashes, session tokens, cookies, authorization headers, full request bodies, or connection strings.
5. **A leaked secret is a compromised secret.** If a secret is ever committed, pushed, pasted, logged, or shared somewhere it shouldn't be, **rotate it immediately** (§6). Deleting the commit or message is not enough.

---

## 2. What counts as a secret here

| Variable | Secret? | Used by | Notes |
|---|---|---|---|
| `MONGODB_URI` | **Yes** when it contains credentials (always in production) | `src/lib/db/connect.ts`, `scripts/` | Local dev uses `mongodb://127.0.0.1:27017/personal-expense-tracker` with no credentials. Production uses a URI with a username, password, and TLS. |
| `NEXTAUTH_SECRET` | **Yes** | NextAuth (JWT encryption), `src/proxy.ts`, `getToken()` | At least 32 random bytes. Anyone holding it can forge sessions. A different value per environment. |
| `NEXTAUTH_URL` | No (but must be correct) | NextAuth, Proxy | Decides the cookie name (auth.md §7.4). Not secret, but set it per environment. |
| `MDB_MCP_CONNECTION_STRING` | **Yes** if it ever has credentials | MongoDB MCP server (dev only) | Points only at the local dev database. Never at production (§9). |
| Future third-party keys (email, error tracking, analytics) | **Yes**, unless the provider documents them as public | Server code | Server-only by default. A key goes into `NEXT_PUBLIC_` only if the provider says it's designed to be public (e.g. a browser analytics site id), and that decision is written down in this table. |

Other sensitive data (not secrets, but protected the same way in logs and the client): password hashes, session ids and token hashes, users' emails, names, expense descriptions, notes, and amounts.

---

## 3. Environment variable management

### 3.1 Files

| File | Committed? | Contents |
|---|---|---|
| `.env.example` | **Yes** | Every variable the app needs, with **placeholder values** and a comment on how to generate or obtain each one. No real values, ever. |
| `.env.local` | **Never** | Your real local values. Loaded by `next dev`/`next build` and by `scripts/` (`tsx --env-file=.env.local`). |
| `.env`, `.env.development`, `.env.production`, `.env.*.local` | **Never** | Not used in this project. Don't create them. Production values live in the host's secret store (§4.2), not in files. |

`.gitignore` already contains:

```
.env*
!.env.example
*.pem
```

Don't weaken these rules. If a new kind of secret file is introduced (service-account JSON, `.p12`, `.key`), add its pattern to `.gitignore` **in the same change**.

> **Gap to fix:** CLAUDE.md refers to `.env.example`, but the file doesn't exist yet. Create it (placeholders only) in the next approved change:
> ```
> # MongoDB connection string. Local dev: mongodb://127.0.0.1:27017/personal-expense-tracker
> MONGODB_URI=
> # Generate with: openssl rand -base64 32   (different value per environment)
> NEXTAUTH_SECRET=
> # http://localhost:3000 in dev; https://<your-domain> in production
> NEXTAUTH_URL=
> ```

### 3.2 Server-only by default

- Next.js exposes a variable to the browser **only** when it's prefixed `NEXT_PUBLIC_`. Those values are **inlined into the JavaScript bundle at build time** and anyone can read them. **A secret must never have the `NEXT_PUBLIC_` prefix.** The prefix is a one-way decision: once a value is built into a bundle, treat it as public forever.
- **Never use the `env` key in `next.config.ts`** for secrets. It also inlines values into the bundle.
- `NEXT_PUBLIC_` values are frozen at build time. A build made with one environment's public values must not be promoted to another environment.
- Read secrets only in modules marked `import "server-only"`: `src/lib/env.ts`, `src/lib/db/`, `src/lib/data/`, `src/lib/auth/`. If a Client Component imports one by mistake, the build fails.

### 3.3 Naming

- `UPPER_SNAKE_CASE`, prefixed by the service it belongs to (`MONGODB_URI`, `NEXTAUTH_SECRET`, future `RESEND_API_KEY`).
- Names describe the purpose, not the value. A variable is either secret or public. Never mix the two in one value.

### 3.4 Validate before use

All server code reads configuration through **`src/lib/env.ts`** (`server-only`). It has two Zod schemas so scripts that only touch the database don't need auth secrets: `getDatabaseEnv()` (`MONGODB_URI`) and `getAuthEnv()` (`NEXTAUTH_SECRET`, `NEXTAUTH_URL`). Each parses `process.env` on first call and caches the result (errors-and-validation.md §2.4):

- required variables are present (`MONGODB_URI`, `NEXTAUTH_SECRET`, `NEXTAUTH_URL`)
- formats are right (URLs parse; `NEXTAUTH_SECRET` is at least 32 characters; production `NEXTAUTH_URL` is `https://`)
- **a missing or invalid variable throws on first use** (the first database connection or auth request) with a message naming the **variable**, never printing its **value**. Validation is lazy so `next build` runs without production secrets. Smoke-test a deploy by loading `/sign-in` and signing in.

Code uses `getDatabaseEnv().MONGODB_URI`, never `process.env.MONGODB_URI` scattered around the codebase. (NextAuth and `withAuth` also read `NEXTAUTH_*` directly, which is expected.)

---

## 4. Secret storage

### 4.1 Local development

- Real values go only in `.env.local` at the project root. Restrict its permissions: `chmod 600 .env.local`.
- Local dev uses a **local MongoDB with no production data** and a **local-only `NEXTAUTH_SECRET`** (generate your own: `openssl rand -base64 32`).
- **Never copy production secrets or production data to a laptop.**
- To share a dev value with a teammate, use a password manager's shared vault, never chat, email, issues, or screenshots.

### 4.2 Deployed environments

- Production (and staging or preview) secrets live in the **hosting platform's encrypted environment-variable store** (e.g. Vercel environment variables marked *Sensitive*) or a dedicated **secret manager** (AWS Secrets Manager, GCP Secret Manager, Doppler, 1Password Secrets Automation), injected at **runtime**.
- **Every environment has its own secrets:** separate `NEXTAUTH_SECRET`, a separate database and database user, separate third-party keys. A leak in preview must not open production.
- Access follows least privilege: only the people who deploy can read production secrets. Platform access is protected with SSO or 2FA.
- Secrets are **never baked into build artifacts**: not into Docker images (`ARG`/`ENV` lines, copied `.env` files), not into the `.next` output, and not passed as build arguments. This app needs **no secrets at build time** (no `NEXT_PUBLIC_` secrets exist), so CI builds run without production secrets.
- CI (e.g. GitHub Actions) uses **encrypted repository or environment secrets**, scoped to the jobs that need them, with production secrets behind a protected environment that requires approval. Never `echo` a secret in a workflow, never print the environment (`env`, `printenv`), and never pass secrets on the command line where they show up in process lists or logs.

### 4.3 Generating and rotating

| Secret | Generate | Rotate when | Effect of rotating |
|---|---|---|---|
| `NEXTAUTH_SECRET` | `openssl rand -base64 32` | Suspected leak, people with access leave, or yearly | **Signs out every user** (NextAuth v4 supports one secret, auth.md §7.1). Plan it as a forced sign-out. |
| MongoDB user password | Password manager, 32+ random characters | Suspected leak, people with access leave, or yearly | Create the new user/password, update the secret store, redeploy, then remove the old credentials. |
| Third-party API keys | Provider dashboard (most restrictive scopes available) | Suspected leak, or per provider policy | Issue the new key, deploy, revoke the old one. |

---

## 5. Keeping secrets out of Git

- Check before every commit: `git status` and `git diff --staged`. Add files by name, and look at what a broad `git add` would include first.
- **Turn on GitHub secret scanning with push protection** for the repository (Settings → Code security). Pushes that contain detected tokens are then blocked.
- **Add a pre-commit secret scanner** (e.g. `gitleaks protect --staged`) through an approved change (AI-workflow.md), so leaks are caught before they reach a commit.
- Placeholders in `.env.example`, docs, and tests must look obviously fake (`NEXTAUTH_SECRET=`, `example.com` emails, `mongodb://127.0.0.1…`). Don't paste a real-looking key "as an example".
- Seed and test data use fake people and `example.com` addresses, and never real passwords (`scripts/seed.ts` already uses a placeholder hash).
- `.mcp.json` is committed and must stay credential-free (§9).

---

## 6. If a secret leaks

1. **Rotate first** (§4.3): revoke or replace the secret in every environment where it's valid. Do this before anything else, because bots scan public commits within minutes.
2. **Redeploy** with the new value, and confirm the old one no longer works.
3. **Check for misuse:** database and auth logs since the time of the leak (unexpected sign-ins, queries, new sessions). For a leaked `NEXTAUTH_SECRET`, rotation already invalidates every session.
4. **Clean up history** where possible: remove the secret from Git history (`git filter-repo`) and coordinate the force-push with everyone who has a clone. Also check forks, PRs, CI logs, and caches. Treat cleanup as hygiene. **Rotation is the actual fix.**
5. **Write down** what leaked, when, how, and what changed to stop it happening again.

---

## 7. Keeping sensitive data out of the client

The browser is untrusted. Anything sent to it (HTML, the RSC payload, JS bundles, source maps, cookies readable by JS, URLs) should be treated as public to that user.

- **Server-only modules:** database, data access, auth, and env code import `"server-only"`.
- **Minimal DTOs:** Server Components pass Client Components only the fields they display (best-practices.md §3.6), never Mongoose documents, never `passwordHash`, session records, or token hashes (auth.md rule 6). `/api/auth/session` exposes only `id`, `name`, `email`.
- **Optional extra guard:** turn on `experimental.taint` in `next.config.ts` and taint the `env` object and secret values with React's `experimental_taintObjectReference` / `experimental_taintUniqueValue`, so passing them to the client throws. Do this through an approved change. It adds to DTO filtering and doesn't replace it.
- **No secrets or sensitive data in URLs** (query strings end up in logs, history, and referrers). Ids are fine. Tokens, emails, and passwords are not.
- **Browser storage** holds only the theme preference (best-practices.md §4.4). No tokens, ids of other records, amounts, or personal data in `localStorage`/`sessionStorage`.
- **Cookies:** the session cookie is httpOnly, Secure, and SameSite=Lax (NextAuth defaults, auth.md §7.1). Don't add JS-readable cookies with sensitive content.
- **Production builds:** keep `productionBrowserSourceMaps` off (the default). Set `poweredByHeader: false`. Server error messages are redacted by Next in production, and the UI never shows technical details anyway (errors-and-validation.md).
- **Security headers and CSP** as specified in auth.md §7.3.

---

## 8. Keeping sensitive data out of logs

**Never log:**
- secrets or env values (never `console.log(process.env)` or the `env` object, even in debugging)
- passwords, password hashes, session tokens, `sid`, token hashes
- `Cookie`, `Set-Cookie`, and `Authorization` headers, or whole request/response header sets
- full request bodies or Server Action inputs (log field *names* for validation failures, errors-and-validation.md §4.4)
- connection strings (`MONGODB_URI`). Driver errors can include the host. Log the error code and a sanitized message.
- expense descriptions, notes, and amounts unless strictly needed for a specific investigation

**Do log:** event type, user id, timestamp, route or action name, outcome, error reference, and the IP for auth events (auth.md §7.3).

- Debug modes are **off in production**: NextAuth `debug: false`, no `mongoose.set("debug", true)`, no verbose logging flags.
- Log in one place (`logServerError` and the `onRequestError` instrumentation, errors-and-validation.md §4.4), so redaction happens once instead of being rewritten at every call site.
- Log storage is access-controlled and has a retention limit. Logs are sensitive too.

---

## 9. Database and local tooling

- **Production MongoDB:** authentication enabled, TLS required, network access limited to the app's hosts (never exposed to `0.0.0.0/0` or a public `27017`), a **least-privilege user** with `readWrite` on the app database only (auth.md §5.2), and backups encrypted and access-controlled.
- **Development:** a local MongoDB bound to `127.0.0.1`, with fake data (`scripts/seed.ts`).
- **Scripts** (`scripts/`) read `.env.local` and act on whatever `MONGODB_URI` points to. **The seed script must refuse to run against anything but a local database** (e.g. abort unless the host is `127.0.0.1`/`localhost` and `NODE_ENV !== "production"`). Add that guard in an approved change before the seed script is committed.
- **MongoDB MCP server** (`.mcp.json`): read-only (`MDB_MCP_READ_ONLY`), telemetry off, and pointed **only at the local dev database. Never at staging or production.** `.mcp.json` is committed, so it must **never contain credentials**. If the local database ever needs auth, reference an environment variable instead (`"MDB_MCP_CONNECTION_STRING": "${MDB_MCP_CONNECTION_STRING}"`) and keep the value in your shell or a gitignored file.

---

## 10. Dependencies and supply chain

- Commit `package-lock.json`. Install in CI with **`npm ci`** (exact lockfile versions).
- Pin security-critical packages exactly (`next-auth`, auth.md §7.3). Pin tools run through `npx` to a version (`.mcp.json` pins `mongodb-mcp-server@3.4.0`).
- Run `npm audit` in CI and fix high or critical issues promptly. Enable Dependabot (or similar) security updates.
- Before adding a dependency, check its maintenance, download count, and install scripts. Every new dependency needs approval (AI-workflow.md).

---

## 11. Safe deployment checklist

Before each production deploy:

- [ ] Every required variable (§2) is set in the host's secret store for **this** environment, and `src/lib/env.ts` validation passes (sign in once after deploying).
- [ ] `NODE_ENV=production`, the site is served only over **HTTPS**, and `NEXTAUTH_URL` is the `https://` production URL.
- [ ] Production uses its **own** database and database user (least privilege, TLS, network-restricted) and its own `NEXTAUTH_SECRET`.
- [ ] No secrets in the build: the image or artifact contains no `.env*` files and no secret build args. `NEXT_PUBLIC_` variables contain nothing secret.
- [ ] `npm ci`, `npm run lint`, and `npm run build` pass, and `npm audit` shows no high or critical issues.
- [ ] `npm run db:indexes` has been run for this deploy (`autoIndex` is off in production, CLAUDE.md), including the TTL indexes for sessions and rate limits.
- [ ] Security headers and CSP are present, cookies are `Secure`/`HttpOnly`/`SameSite=Lax` with the `__Secure-` prefix, and debug logging is off (auth.md §9).
- [ ] Preview and staging deployments point at non-production databases and secrets.
- [ ] Rollback is possible: the previous build is still available, and any schema or data change has a documented way back.

---

## 12. Reporting a vulnerability

Please **don't open a public issue** for security problems. Report them privately with GitHub's **"Report a vulnerability"** button (Security tab → Advisories), and include steps to reproduce and the impact. Reports are acknowledged as soon as possible, and fixes are coordinated before any public disclosure.

---

## 13. Rules for AI assistants

These add to `docs/AI-workflow.md`:

- Never write a real secret into code, config, docs, tests, commit messages, or PRs. Use placeholders and `getDatabaseEnv()` / `getAuthEnv()` lookups.
- Don't print, quote, or summarize the contents of `.env.local` or any secret file in chat or tool output. If a secret's value has to be checked, confirm only that it's set and well-formed.
- Never send secrets, connection strings, or user data to external services (web searches, pastebins, third-party APIs).
- Don't commit or stage `.env*` files (except `.env.example`), even when asked. Warn instead.
- Don't point the MongoDB MCP server at anything but the local database, and don't lift its read-only mode.
- If a secret turns up somewhere it shouldn't be (in code, history, logs, or a pasted message), stop and tell the developer that it needs rotating (§6).
