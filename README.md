# FieldLog

A separate CSCI 3210 final project: a private web-based environmental observation journal. Users can record species sightings, document identification confidence, review field notes, and export their observations for further analysis.

## Run locally

Requires **Node.js 22.13 or newer** (Node 22 LTS is recommended). SQLite is built into Node; no third-party packages, database setup, API keys or npm install are required. Tested using Node 22.16.0.

```sh
npm start
```

Open `http://localhost:3000` in a browser. Create an account with a unique username, an email address and a password of at least 12 characters. The first run creates `data/fieldlog.sqlite`. To stop the server, press Ctrl+C. The database persists between runs. To run the tests:

```sh
npm test
```

If port 3000 is occupied, run `PORT=3001 npm start` on macOS/Linux and visit `http://localhost:3001`.

## 15 core features

The final rubric lists 15 features but does not name them. This table proposes the 15 distinct features for this original app. Verify these against any separate assignment description before submission.

| # | Feature | Demonstration |
|---|---|---|
| 1 | Account registration | Create an account; reject duplicate usernames/email and weak passwords. |
| 2 | Authentication | Sign in, reload to restore the session, sign out, and sign back in. |
| 3 | Account profile | View username, email, membership date and favorite count in Account details. |
| 4 | Create observation | Add a species, category, date, location, count, identification status and notes. |
| 5 | List observations | Browse your saved observations and see the empty state on a new account. |
| 6 | View observation details | Open a record to see all its fields and full notes. |
| 7 | Edit observation | Update a saved observation and verify the new data appears. |
| 8 | Delete observation | Cancel or confirm deletion; a confirmed deletion updates the journal. |
| 9 | Search observations | Search species, location and notes with a case-insensitive substring query. |
| 10 | Category filtering | Select Bird, Plant or another organism group. |
| 11 | Identification filtering | Filter by Confirmed or Uncertain. |
| 12 | Sort observations | Sort by date, species name or number of individuals. |
| 13 | Favorites | Save/remove a favorite and switch on Favorites only. |
| 14 | Dashboard and category summary | View observation, species, location and individual totals; review breakdown by organism group. |
| 15 | CSV export | Download only your current filtered results, or clear filters to download all your records. |

## Architecture

- Frontend: semantic HTML, responsive CSS and plain JavaScript using Fetch and DOM APIs.
- Backend: Node.js HTTP server with a JSON REST API and server-side validation.
- Database: SQLite, with foreign keys and prepared statements.
- `server.mjs`: server, authentication, validation, database schema and routes.
- `public/`: browser interface, stylesheet and client-side API integration.
- `test/api.test.mjs`: automated API integration tests against an in-memory database.
- `DEMO.md`: manual browser demonstration and verification checklist.

### API routes

| Method | Route | Purpose |
|---|---|---|
| POST | `/api/register` | Create account and session |
| POST | `/api/login` | Sign in |
| POST | `/api/logout` | Invalidate session |
| GET | `/api/session` | Current profile and CSRF token |
| GET | `/api/observations` | List/search/filter/sort observations |
| POST | `/api/observations` | Create a record |
| GET | `/api/observations/:id` | Read a record |
| PATCH | `/api/observations/:id` | Edit a record |
| DELETE | `/api/observations/:id` | Delete a record |
| PATCH | `/api/observations/:id/favorite` | Set favorite status |
| GET | `/api/stats` | Private journal aggregates |
| GET | `/api/export` | CSV download with active filters |

## Security

Passwords are salted and hashed with Node's scrypt. A random session identifier is stored in an HttpOnly, SameSite=Lax cookie; its SHA-256 digest is stored in SQLite with a seven-day expiration. Login/logout rotate or invalidate sessions. All private API routes require authentication, and queries scope observation IDs and data to the authenticated user. State-changing requests require a matching Origin and (after authentication) a CSRF token. Input lengths, data types, counts, dates and enumerations are checked server-side; SQL uses bound parameters and fixed, allowlisted sort expressions. User text is rendered through `textContent`, not HTML injection. CSV cells that start with formula characters are prefixed to reduce spreadsheet formula injection. The server uses restrictive CSP, framing, referrer and MIME-sniffing headers; authentication requests are rate-limited per IP in memory.

No external API or API keys are used. Do not put real passwords or personal field data in Git. The default server listens only on loopback and is intended for local development.

## UI and UX

Responsive layouts for desktop, tablet and mobile; consistent controls and typography; labelled form inputs, visible keyboard focus, skip link, semantic sections and modal dialogs; loading, validation, success/error messages and empty states. Destructive operations require explicit confirmation. Category progress bars include accessible labels and textual counts.

## Testing status

The automated API suite passed 14/14 tests on Node 22.16.0. The browser JavaScript and server passed Node syntax checks. A full browser smoke test could not run in the authoring environment because Chromium blocked navigation to the local server; use the manual checklist in DEMO.md before submission. No public deployment has been completed or tested. This is a course-scale project, not a production security audit; rate limiting is in memory, password recovery and email verification are outside scope, and data backup must be configured separately.

## Optional deployment

A host supporting Node 22.13+, persistent disk and managed HTTPS is required. Configure `HOST=0.0.0.0`, the host-provided `PORT`, `APP_ORIGIN=https://your-real-domain`, `COOKIE_SECURE=1`, and `DB_PATH` pointing to a persistent writable location. The reverse proxy must terminate HTTPS and preserve the original Origin header. Secure cookies and HSTS are enabled when `COOKIE_SECURE=1`. Do not enable it on plain HTTP localhost. Confirm that all features work on the public HTTPS URL and that browser developer tools show no unexpected production errors. Do not claim the deployment bonus until verified.

## Assistance disclosure

OpenAI ChatGPT generated the initial application implementation, automated tests and documentation in response to the project rubric. The student should review, understand, run and verify the code, revise it as appropriate, and follow the course's AI-use and submission policies. No student verification or independent authorship is claimed here.
