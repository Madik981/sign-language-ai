# Project context

Before changing product behavior, read `PROJECT_PLAN.md`, `docs/PLANNING_REQUIREMENT_ANALYSIS.md`, and `docs/IMPLEMENTATION.md`. Distinguish agreed requirements from proposals and research tasks. The user's current request takes precedence.

- Keep Next.js/TypeScript + NestJS/TypeScript + PostgreSQL. Product rules belong in the API.
- Translator first. Real RSL-to-Kazakh inference lives in apps/ml. Report availability from the service and never simulate recognition or show draft content as validated instruction.
- UI locale, output locale, and sign-language track are independent.
- History defaults off. Preserve explicit consent, ownership checks, deletion, and idempotency. Never upload camera frames or training material without implementing separate explicit consent.
- Learning requires a valid account session: protect listing, lesson content and attempts in the API and show a registration prompt to guests in the UI.
- Current migrations are in `apps/api/migrations`; do not silently restore deleted legacy SQL files or claim the full planned schema already exists.
- Validate relevant changes with typecheck, build and existing meaningful tests. API tests require a running local API and migrated test database.
- Preserve the independent Qolym visual identity and responsive layout. References are in ignored `docs/screenshots`; do not copy their branding or assets.
