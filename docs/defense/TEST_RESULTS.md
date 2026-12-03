# Testing the defense version

December 3, 2026. Application commit `f9de276` on `main`. The tests ran on Windows with Node.js 24.14.0 and PostgreSQL 17.11. The API tests and the browser scenario used separate temporary databases. Both had migrations `001–012` applied.

| Check | Result |
|---|---|
| `npm run typecheck` | The API and web app passed TypeScript checks. |
| `npm run build` | The NestJS and Next.js production builds succeeded. |
| Node.js tests | 55 checks passed, 0 failed, and 0 were skipped. The total includes 17 unit tests and the parent test for the API suite. |
| `npm run test:e2e` | One scenario passed in Chromium. The user signed in through the interface, turned on history, saved a message, edited it, deleted it, and reloaded the page. The final GET request returned 200 and an empty list. |
| Python `/health` | The service reported that it loaded the 128-class `qolym-rsl-128-v1` model and the kk/ru dictionaries. The check confirmed that the model loaded. Camera recognition accuracy was outside the scope of this check. |

The integration tests made real HTTP requests to the API and used PostgreSQL. They checked the 401 response for guests and the 403 response for the learner role, all four CRUD operations for editors, and the reviewer’s publishing rights. History tests covered consent, record ownership, repeat requests, and cascading deletions. Camera lesson tests checked step order and consent. The ML service was off during the integration run.

**Second browser run.** On the first run in an isolated Windows environment, the server processes had to be stopped manually. The same command ran again in a normal local Windows environment. The scenario passed in 4.4 seconds. Playwright reported `1 passed (17.1s)`. The command exited on its own with code 0.

**Defense demo.** All four accounts in the separate demo database signed in through the Chrome login form. For each account, `/auth/me` returned the expected role and a request to an API endpoint available to that role succeeded. The roles were learner, editor, reviewer, and admin.

## How to repeat the checks

1. Install the dependencies using the README. Run `npm run typecheck`, `npm run build`, and `npm run test:unit`.
2. Create an empty local database for the API tests. Point `DATABASE_URL` to it in both terminals. In the first terminal, run `npm run db:migrate` and `npm run dev:backend`. In the second, run `npm test`. The default API address is `http://127.0.0.1:4000/v1`.
3. `npm run test:e2e` creates a separate database and starts the API and Next.js servers. The PostgreSQL role needs permission to create a test database.
4. Before demonstrating the camera, start the Python service with `npm run dev:ml` and [check its status](http://127.0.0.1:8765/health).

[Full Node.js test output](test-run.txt) · [Browser scenario](../../tests/e2e/history.spec.mjs) · [API tests](../../tests/api.test.mjs)
