# Qolym

A web translator built with Next.js, NestJS, and PostgreSQL, with a Python service for camera recognition. The model recognizes 95 Russian Sign Language (RSL) words and phrases and 33 fingerspelled letters. Text and audio are available in Kazakh and Russian. The setup uses pretrained weights.

## Defense materials

[PowerPoint slides](docs/defense/Qolym-English.pptx) · [Seven-minute demo script](docs/defense/DEMO.md) · [Team](docs/defense/TEAM.md) · [Architecture](docs/defense/ARCHITECTURE.md) · [ER diagram](docs/DATABASE_SCHEMA.md) · [Test results](docs/defense/TEST_RESULTS.md). The instructor approved a demonstration on the [local app](http://localhost:3000/translate). On this computer, `.local/demo-access/start.ps1` starts the app with the demo database.

## Quick start

Team members get the code and pretrained models through Git. Create a `.local` folder at the project root and put the `qolym-media.zip` file from the project owner there. After setup, start the app with `npm run dev`.

You need Node.js 22+, Python 3.11–3.13 (64-bit), and a running Docker engine. Run these commands from the root of the cloned repository.

```powershell
npm ci
if (!(Test-Path .env)) { Copy-Item .env.example .env }
npm run ml:setup
npm run media:pull
npm run db:up
npm run db:migrate
npm run dev
```

On macOS or Linux, create the environment file with `test -f .env || cp .env.example .env`. The `npm run dev` command starts the web app, API, and ML service. Open the [translator](http://localhost:3000/translate). Select RSL (**РЖЯ**), choose Kazakh (**Қазақша**) or Russian (**Русский**) as the output language, and select Camera (**Камера**). Turn on the camera and give separate consent to send frames. Keep your face, shoulders, and hands in view and pause between signs. A confirmed word appears in the message box and plays once as audio. The app combines consecutive letters into a word. Each output language keeps its own draft. A new recognition session requires fresh consent to send frames. The example button opens the video for the last recognized sign. The camera stops when you leave the page.

### Audio and example videos

The project owner shares the private `qolym-media.zip` file with team members. Save it at `.local/qolym-media.zip` under the project root and run `npm run media:pull`. The command checks each file’s SHA-256 hash. The full archive contains 128 Kazakh WAV files, 128 Russian WAV files, and 128 MP4 examples shared by both languages. You can still install the archive with Kazakh audio only. Use the full archive for Russian audio.

To prepare the archive, the project owner runs `npm run media:pack` on a computer with the full media set and shares the resulting file using the agreed private storage. Git ignores the local media and archive. Recognition with text output works without the media. Setup requires no camera recordings, training videos, or personal examples.

### Recognition files

| Path | Contents |
|---|---|
| `apps/ml/` | Python service, frame and sequence processing, and dependencies |
| `apps/ml/models/` | Classifier for 128 signs, RGB encoder and letter classifier, two MediaPipe detectors, and the Bukva license |
| `data/recognition/signs.json` | Sign IDs, Kazakh and Russian text, sign type, filename, and media checksums |
| `data/recognition/audio/good.wav`, `data/recognition/audio/ru/good.wav`, `data/recognition/previews/good.mp4` | Two local audio files and one shared example video for a sign |

The service listens on loopback port 8765. NestJS issues a one-time ticket only after the user gives consent. The browser sends JPEG frames over the same site’s `/ml-stream` WebSocket. The service processes frames in memory. The user saves messages to history separately with the save button. For an external HTTPS host, forward the WebSocket Upgrade to Next.js. To change the port, set `ML_PORT` for the service and the same `ML_URL` for NestJS and Next.js. For Next.js, set it in the process environment or in `apps/web/.env.local`. Check the service at `http://127.0.0.1:8765/health`. To check the build, run `npm run typecheck`, `npm run build`, and `npm run test:unit`.

The model uses SLOVO materials and the [Bukva encoder](https://github.com/ai-forever/bukva). The Bukva license is included in `apps/ml/models/bukva_license.pdf`. The ЧТИВО word examples are for local research. Public distribution rights for those examples remain unconfirmed. Follow the material’s terms when using the private media bundle.

To start each service on its own, use three separate terminals from the project root.

```powershell
# Terminal 1. Backend (port 4000)
npm run dev:backend
```

```powershell
# Terminal 2. Frontend (port 3000)
npm run dev:frontend
# Terminal 3. Recognition (port 8765)
npm run dev:ml
```

You can also run `npm run dev` from `apps/web` or `apps/api` to start just that app. Services started separately can be stopped independently. Press Ctrl+C to stop all services started together from the project root.

Docker creates the **qolym** database at **127.0.0.1:2345** and uses the persistent `qolym_pg` volume. Port 2345 must be free. Inside the container, PostgreSQL listens on port 5432. The `npm run db:up` command calls Docker Compose and waits for PostgreSQL to be ready. The example password is for local development. If you change it, `POSTGRES_PASSWORD` and the password in `DATABASE_URL` must match. The container uses its initialization variables when it creates a new empty volume.

In pgAdmin, register a server with Host `127.0.0.1`, Port `2345`, Maintenance database `qolym`, Username `qolym`, and the password from `.env` (`qolym_local` in the example). Find the tables under **Databases → qolym → Schemas → app → Tables**. Accounts are in `users`, lesson attempts are in `learning_attempts`, and progress is in `lesson_progress`.

- Web app at [http://localhost:3000](http://localhost:3000)
- API health check at [http://127.0.0.1:4000/v1/health](http://127.0.0.1:4000/v1/health)
- To create an account, select Sign in and then Register (**Войти → Зарегистрироваться**). Create your own credentials for testing.
- Guests can type messages, use the camera for RSL recognition with Kazakh output, and open the dictionary. The lesson list, lesson content, and attempts require an account and an active session.
- To save history, sign in, turn on history in Settings, and save the message.

Keep your existing `.env` once configured. To use a different API address, set `API_URL` in the Next.js environment or in `apps/web/.env.local`. The API and migration commands load the root `.env` automatically. The API’s `WEB_ORIGIN` must match the address in the browser. Both apps listen on loopback by default. To test from a phone, set up HTTPS access.

## Features

In development, the app accepts both `localhost` and `127.0.0.1` on the port set in `WEB_ORIGIN`. This prevents the “Недопустимый источник запроса” (Invalid request origin) error during registration. In production, the app accepts only the configured origin. The database is named `qolym`. Internal cookie and npm workspace names are kept for compatibility with existing installations.

- The main learning page is `/learn`. The logo opens the separate welcome page at `/welcome`. The avatar menu in the header opens the profile.
- Type messages, use conversation starters, undo changes, clear or copy text, and show text in large type.
- Start the camera with a button and choose the front or rear camera. The app reports permission errors, stops the camera when the user leaves the page or switches away, and handles late `getUserMedia` responses. Frames reach the ML service’s memory only after separate consent.
- Choose the interface language (ru/kk), output language, and sign language (RSL/KRSL) independently.
- Search Russian and Kazakh labels, filter by topic and type, and view dictionary entries. The app shows when a verified video is unavailable. The first 12 entries are **drafts**. KRSL content is currently unavailable.
- Three introductory lessons for signed-in users include server-side answer checks, practice, XP earned once, progress, streaks, and a daily goal. Lesson endpoints return 401 for guests.
- Daily tasks award 10 XP each and 25 extra XP for the full set. Weekly tasks award 30 XP each and 75 extra XP for the full set. The app saves rewards automatically and awards each reward once per period.
- Register, sign in, sign out, change your name or settings, export your account data, and delete your account.
- In the dictionary, editors can open Manage drafts (**Управление черновиками**, `/dictionary/editor`). New accounts get the `learner` role. A database administrator can set `app.users.role` to `editor` for the selected account. The page reads the role from `/auth/me`, and the API checks it on every request. Saved entries stay in draft until a separate language review.
- On the Language review page (**Языковая проверка**, `/dictionary/review`), a user with the `reviewer` role checks the reference video and the Russian and Kazakh meanings. They approve publication or return the draft with a note. An editor can add a link to an approved video and save changes to resubmit the entry.
- History requires consent and an explicit save. Users can edit or delete one entry, clear all history, and browse it by page. Withdrawing consent blocks new entries and edits. Users can still read and delete old messages.
- The app adapts to narrow screens with bottom navigation. It supports keyboard controls, native dialogs that keep keyboard focus inside, and local fonts.

## Account administration

A PostgreSQL operator assigns the first administrator after the selected account has registered.

```sql
UPDATE app.users SET role = 'admin' WHERE email = 'your-admin@example.org';
```

After signing in, the administrator lands on `/admin`. The list shows 10 accounts per page. Search by name or email works with the role filter. The administrator can change another account’s role or delete that account. The app blocks changes to the administrator’s own role and deletion of their own account. Deleting an account ends its sessions and deletes its related personal records. Entries approved by a deleted reviewer return to draft for another language review.

## Temporary demo accounts (§ 7.18 and § 8)

The local demo has one account for each of the `learner`, `editor`, `reviewer`, and `admin` roles. The checks covered sign-in through the site, the role returned in the current session, and access to the right sections. The reviewer opens Language review (**Языковая проверка**) from the dictionary.

The instructor receives a separate PDF with the local address, sign-in steps, and passwords. Open the demo on the computer running Qolym with the demo database. After the demo, the owner deletes the temporary accounts. The PDF is stored in `.local/demo-access/`, which Git ignores.

## API documentation (§ 5.3)

The [Qolym API Postman collection](docs/qolym.postman_collection.json) includes requests and examples of request bodies, success responses, and errors. See the [endpoint list and WebSocket protocol](docs/API.md) in the repository.

1. Start the local API with the database migrations applied. In Postman, select **Import** and open `docs/qolym.postman_collection.json`.
2. Open **Health** in the **Service status** folder and send the request. The default base URL is `http://127.0.0.1:4000/v1`. Change `baseUrl` in **Variables** if needed.
3. For protected requests, set `email` and `password` to your local test account credentials. Send **Login** from the **Authentication** folder. Postman saves `signa_session` in its cookie jar. Use the same host for the remaining requests. All `POST`, `PUT`, `PATCH`, and `DELETE` requests already include the `X-Signa-Client: web` header.
4. Sign in as `editor` for drafts, `reviewer` for language review, or `admin` for account management. To switch roles, send **Logout**, then **Login** and **Current session**. Send the requests you need one at a time. The collection includes deletion and publication requests.

## Commands

```powershell
npm run typecheck
npm run build
# Start the API and apply the migrations before running this test command.
npm test
# Check the recognition buffer contract without a server.
npm run test:unit
```

The API tests create their own `test-<uuid>@example.test` accounts, send real HTTP requests, use PostgreSQL, and delete only their own data. Run them against a local or test database. They check both levels of consent, access to other users’ records, simultaneous repeat requests, edits, cascading deletions, lesson answer checks, and the response when ML is unavailable. Physical camera tests and model accuracy metrics are outside this test suite’s scope.

For a production build, use these commands.

```powershell
npm run build
# Run in three terminals with production environment variables.
npm run start -w @signa/api
npm run start -w @signa/web
npm run dev:ml
```

This version runs locally. A public pilot requires HTTPS with a reverse proxy, separate secrets and a database, backups, email verification and password recovery, approved language materials, and device testing. With `NODE_ENV=production`, session cookies use the Secure flag and require HTTPS. The rate limiter stores its counters in one API process. Multiple instances would need a shared store.

## Browser test for message history

The [Playwright test](tests/e2e/history.spec.mjs) uses Chromium to sign in through the form, turn on history, save a typed message, edit it, confirm deletion, and verify that history is empty after reloading. Each run creates its own account and deletes it afterward. The scenario runs without a camera or the ML service.

After `npm ci`, run the test from the project root.

```powershell
npm run test:e2e
```

The command installs Chromium if needed. With the default configuration, it starts PostgreSQL through Docker Compose if the database is unavailable. Docker Desktop or Docker Engine must be running in that case. The command creates a temporary database, applies migrations, starts the API and Next.js on free ports, and waits for them to be ready. After the run, it stops the test servers and deletes the temporary database. Your regular local app can stay running.

If `.env` exists, the command reads the connection settings from `DATABASE_URL`. Set `E2E_BASE_URL` to run against an existing test environment. If a test fails, Playwright saves a trace in `test-results/`.

**December 3, 2026 · f9de276.** The Chromium scenario passed with migrations 001–012. [Full results and test shutdown details](docs/defense/TEST_RESULTS.md)

## Project structure

```text
apps/web/src/app/          Next.js App Router and styles
apps/web/src/components/  Interface and user flows
apps/web/src/lib/          HTTP client, types, and ML buffer contract
apps/api/src/              NestJS modules for accounts, catalog, translation, and learning
apps/api/migrations/       Versioned SQL migrations for the app
data/                     Draft catalog entries and introductory lessons in ru/kk
scripts/                  Migrations and Docker PostgreSQL startup
tests/                    HTTP/database integration and recognition buffer tests
docs/IMPLEMENTATION.md     Requirements coverage and implementation limits
docs/API.md                API endpoints
```

NestJS enforces the business rules. Next.js proxies `/api/*` to `/v1/*`, so the usual browser flow works without extra CORS configuration. The app uses `pg`, parameterized queries, and explicit migrations to access PostgreSQL. The current implementation uses a small SQL layer without an ORM. PostgreSQL is the only persistent store.

The [current database schema](docs/DATABASE_SCHEMA.md) shows 13 application tables. The same document includes the original design.

Press Ctrl+C to stop the development server. To stop Docker PostgreSQL and keep the data on the volume, run this command.

```powershell
npm run db:stop
```

[Next.js self-hosting documentation](https://nextjs.org/docs/app/guides/self-hosting) · [NestJS documentation](https://docs.nestjs.com/)
