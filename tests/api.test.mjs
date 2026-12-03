import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import pg from 'pg';
const base = process.env.TEST_API_URL || 'http://127.0.0.1:4000/v1';
const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL });
const created = [];
async function call(path, { method = 'GET', body, cookie, headers = {} } = {}) {
  const response = await fetch(`${base}/${path}`, {
    method,
    headers: {
      'Content-Type': 'application/json',
      'X-Signa-Client': 'web',
      ...(cookie ? { Cookie: cookie } : {}),
      ...headers,
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  return {
    status: response.status,
    body: await response.json(),
    cookie: response.headers.get('set-cookie')?.split(';')[0],
    headers: response.headers,
  };
}
async function account() {
  const email = `test-${randomUUID()}@example.test`;
  const result = await call('auth/register', {
    method: 'POST',
    body: { email, password: 'Test-password-2026', display_name: 'API Test' },
  });
  assert.equal(result.status, 201);
  created.push(result.body.id);
  return { ...result, email };
}
test('Qolym API integration with PostgreSQL', async (t) => {
  try {
    const a = await account(),
      b = await account();
    await t.test(
      'registration works on both local development origins and session persists',
      async () => {
        for (const origin of ['http://localhost:3000', 'http://127.0.0.1:3000']) {
          const email = `origin-${randomUUID()}@example.test`;
          const registration = await call('auth/register', {
            method: 'POST',
            headers: { Origin: origin },
            body: { email, password: 'Test-password-2026', display_name: 'Әлия Қолым' },
          });
          assert.equal(registration.status, 201);
          created.push(registration.body.id);
          assert.equal(
            (await call('auth/me', { cookie: registration.cookie })).body.display_name,
            'Әлия Қолым',
          );
          assert.equal((await call('courses', { cookie: registration.cookie })).status, 200);
          const login = await call('auth/login', {
            method: 'POST',
            headers: { Origin: origin },
            body: { email, password: 'Test-password-2026' },
          });
          assert.equal(login.status, 200);
          assert.equal(
            (await call('auth/me', { cookie: login.cookie })).body.id,
            registration.body.id,
          );
        }
      },
    );
    await t.test('failed registration creates no session or access to learning', async () => {
      const rejected = await call('auth/register', {
        method: 'POST',
        body: {
          email: `invalid-${randomUUID()}@example.test`,
          password: 'short',
          display_name: 'Test',
        },
      });
      assert.equal(rejected.status, 400);
      assert.equal(rejected.cookie, undefined);
      assert.equal((await call('courses', { cookie: rejected.cookie })).status, 401);
      const duplicate = await call('auth/register', {
        method: 'POST',
        body: { email: a.email, password: 'Test-password-2026', display_name: 'Duplicate' },
      });
      assert.equal(duplicate.status, 409);
      assert.equal(duplicate.cookie, undefined);
    });
    await t.test('anonymous history is forbidden and cookies are HttpOnly', async () => {
      assert.equal((await call('translation-results')).status, 401);
      assert.match(a.headers.get('set-cookie'), /HttpOnly/i);
      assert.match(a.headers.get('set-cookie'), /SameSite=Lax/i);
      assert.equal(a.body.save_history, false);
    });
    await t.test('passwords and session tokens are hashed', async () => {
      const u = (await pool.query('SELECT password_hash FROM app.users WHERE id=$1', [a.body.id]))
        .rows[0];
      assert.notEqual(u.password_hash, 'Test-password-2026');
      const s = (
        await pool.query('SELECT token_hash FROM app.auth_sessions WHERE user_id=$1', [a.body.id])
      ).rows[0];
      assert.notEqual(s.token_hash, a.cookie.split('=')[1]);
    });
    await t.test(
      'new indicators belong to the account and concurrent reads are idempotent',
      async () => {
        assert.deepEqual((await call('auth/me', { cookie: a.cookie })).body.read_items, []);
        assert.deepEqual((await call('auth/me', { cookie: b.cookie })).body.read_items, []);
        const signId = (await pool.query('SELECT id FROM app.signs ORDER BY id LIMIT 1')).rows[0]
          .id;
        const first = ['section:learn', 'section:translate', `sign:${signId}`];
        const second = [
          'section:dictionary',
          'section:quests',
          'topic:greetings',
          'banner:learning',
        ];
        const responses = await Promise.all([
          call('ui/read-items', { method: 'POST', cookie: a.cookie, body: { items: first } }),
          call('ui/read-items', { method: 'POST', cookie: a.cookie, body: { items: second } }),
          call('ui/read-items', { method: 'POST', cookie: a.cookie, body: { items: first } }),
        ]);
        for (const response of responses) assert.equal(response.status, 200);
        const initial = (await call('auth/me', { cookie: b.cookie })).body;
        const expected = [
          ...first,
          ...second.filter((key) => key !== 'section:quests'),
          ...initial.notifications.quest_read_items,
        ].sort();
        assert.deepEqual((await call('auth/me', { cookie: a.cookie })).body.read_items, expected);
        const login = await call('auth/login', {
          method: 'POST',
          body: { email: a.email, password: 'Test-password-2026' },
        });
        assert.equal(login.status, 200);
        assert.deepEqual(
          (await call('auth/me', { cookie: login.cookie })).body.read_items,
          expected,
        );
        assert.deepEqual((await call('auth/me', { cookie: b.cookie })).body.read_items, []);
        const exported = (await call('account/export', { cookie: a.cookie })).body;
        assert.deepEqual(exported.profile.read_items, expected);
        assert.deepEqual(
          exported.ui_read_items.map((item) => item.item_key),
          expected,
        );
        assert.deepEqual(
          (await call('account/export', { cookie: b.cookie })).body.ui_read_items,
          [],
        );
        assert.equal(
          (
            await pool.query('SELECT count(*)::int n FROM app.ui_read_items WHERE user_id=$1', [
              a.body.id,
            ])
          ).rows[0].n,
          expected.length,
        );
      },
    );
    await t.test(
      'read indicators require a session and validate all items before saving',
      async () => {
        assert.equal(
          (await call('ui/read-items', { method: 'POST', body: { items: ['section:learn'] } }))
            .status,
          401,
        );
        for (const body of [
          { items: [] },
          { items: ['section:settings'] },
          { items: ['section:learn'], user_id: a.body.id },
          { items: ['sign:../../users'] },
          { items: Array(21).fill('section:learn') },
        ])
          assert.equal(
            (await call('ui/read-items', { method: 'POST', cookie: b.cookie, body })).status,
            400,
          );
        assert.equal(
          (
            await call('ui/read-items', {
              method: 'POST',
              cookie: b.cookie,
              body: { items: ['topic:daily', 'sign:missing-sign'] },
            })
          ).status,
          404,
        );
        assert.deepEqual((await call('auth/me', { cookie: b.cookie })).body.read_items, []);
      },
    );
    await t.test(
      'dictionary needs every card and quest reads acknowledge only current periods',
      async () => {
        const initial = (await call('auth/me', { cookie: b.cookie })).body;
        assert.ok(initial.notifications.unread_items.includes('section:dictionary'));
        const visit = await call('ui/read-items', {
          method: 'POST',
          cookie: b.cookie,
          body: { items: ['section:dictionary', 'topic:greetings'] },
        });
        assert.ok(visit.body.notifications.unread_items.includes('section:dictionary'));
        assert.ok(visit.body.notifications.unread_items.includes('topic:greetings'));
        const catalog = (await pool.query('SELECT id,category FROM app.signs ORDER BY id')).rows;
        const allButLast = catalog.slice(0, -1).map((sign) => `sign:${sign.id}`);
        const partial = await call('ui/read-items', {
          method: 'POST',
          cookie: b.cookie,
          body: { items: allButLast },
        });
        assert.equal(partial.status, 200);
        assert.ok(partial.body.notifications.unread_items.includes('section:dictionary'));
        const last = await call('ui/read-items', {
          method: 'POST',
          cookie: b.cookie,
          body: { items: [`sign:${catalog.at(-1).id}`] },
        });
        assert.equal(last.status, 200);
        assert.ok(!last.body.notifications.unread_items.includes('section:dictionary'));
        assert.ok(!last.body.notifications.unread_items.some((key) => key.startsWith('topic:')));
        assert.ok(last.body.notifications.unread_items.includes('section:quests'));
        const future = await call('ui/read-items', {
          method: 'POST',
          cookie: b.cookie,
          body: { items: ['quests:daily:2099-01-01'] },
        });
        assert.equal(future.status, 409);
        const seen = await call('ui/read-items', {
          method: 'POST',
          cookie: b.cookie,
          body: { items: initial.notifications.quest_read_items },
        });
        assert.equal(seen.status, 200);
        assert.ok(!seen.body.notifications.unread_items.includes('section:quests'));
        const reloaded = (await call('auth/me', { cookie: b.cookie })).body;
        assert.ok(!reloaded.notifications.unread_items.includes('section:quests'));
        assert.ok(!reloaded.read_items.includes('quests:daily:2099-01-01'));
        assert.ok(!reloaded.read_items.includes('section:quests'));
        assert.ok(
          (await call('auth/me', { cookie: a.cookie })).body.notifications.unread_items.includes(
            'section:dictionary',
          ),
        );
      },
    );
    await t.test('CSRF origin and custom header are enforced', async () => {
      for (const Origin of [
        'http://localhost:3001',
        'http://127.0.0.1:3001',
        'https://localhost.attacker.test',
      ]) {
        assert.equal(
          (
            await call('preferences', {
              method: 'PATCH',
              cookie: a.cookie,
              body: { daily_goal: 1 },
              headers: { Origin },
            })
          ).status,
          403,
        );
      }
      assert.equal(
        (
          await call('preferences', {
            method: 'PATCH',
            cookie: a.cookie,
            body: { save_history: true },
            headers: { Origin: 'https://other.example' },
          })
        ).status,
        403,
      );
      assert.equal(
        (
          await call('preferences', {
            method: 'PATCH',
            cookie: a.cookie,
            body: { save_history: true },
            headers: { 'X-Signa-Client': '' },
          })
        ).status,
        403,
      );
    });
    const payload = {
      client_id: randomUUID(),
      final_text: 'Тестовое сообщение',
      source: 'manual',
      output_locale: 'ru',
      sign_language: 'rsl',
    };
    await t.test('history disabled means no database write', async () => {
      assert.equal(
        (await call('translation-results', { method: 'POST', cookie: a.cookie, body: payload }))
          .status,
        403,
      );
      assert.equal(
        (
          await pool.query(
            'SELECT count(*)::int n FROM app.translation_utterances WHERE user_id=$1',
            [a.body.id],
          )
        ).rows[0].n,
        0,
      );
    });
    await t.test('database independently enforces consent', async () => {
      await assert.rejects(
        pool.query(
          "INSERT INTO app.translation_utterances(id,user_id,client_id,final_text,source,output_locale,sign_language,dictionary_version) VALUES($1,$2,$3,'x','manual','ru','rsl','test')",
          [randomUUID(), a.body.id, randomUUID()],
        ),
        /history_consent_required/,
      );
    });
    await t.test(
      'preferences validate enums, reject role injection and separate language axes',
      async () => {
        assert.equal(
          (
            await call('preferences', {
              method: 'PATCH',
              cookie: a.cookie,
              body: { role: 'editor' },
            })
          ).status,
          400,
        );
        assert.equal(
          (
            await call('preferences', {
              method: 'PATCH',
              cookie: a.cookie,
              body: { ui_locale: 'en' },
            })
          ).status,
          400,
        );
        const r = await call('preferences', {
          method: 'PATCH',
          cookie: a.cookie,
          body: { ui_locale: 'kk', save_history: true },
        });
        assert.equal(r.status, 200);
        assert.equal(r.body.sign_language, 'rsl');
        assert.equal(r.body.output_locale, 'ru');
      },
    );
    let saved;
    await t.test('repeated and concurrent save is idempotent', async () => {
      const responses = await Promise.all([
        call('translation-results', { method: 'POST', cookie: a.cookie, body: payload }),
        call('translation-results', { method: 'POST', cookie: a.cookie, body: payload }),
      ]);
      assert.equal(responses[0].status, 201);
      assert.equal(responses[0].body.id, responses[1].body.id);
      saved = responses[0].body;
      assert.equal((await call('translation-results', { cookie: a.cookie })).body.total, 1);
      assert.equal(
        (
          await call('translation-results', {
            method: 'POST',
            cookie: a.cookie,
            body: { ...payload, final_text: 'другой текст' },
          })
        ).status,
        409,
      );
    });
    await t.test('other users cannot read, edit or delete another history record', async () => {
      assert.equal((await call('translation-results', { cookie: b.cookie })).body.total, 0);
      assert.equal(
        (
          await call(`translation-results/${saved.id}`, {
            method: 'PATCH',
            cookie: b.cookie,
            body: { final_text: 'hacked' },
          })
        ).status,
        404,
      );
      assert.equal(
        (await call(`translation-results/${saved.id}`, { method: 'DELETE', cookie: b.cookie }))
          .status,
        404,
      );
    });
    await t.test('edits are atomic and exported with correction trail', async () => {
      const r = await call(`translation-results/${saved.id}`, {
        method: 'PATCH',
        cookie: a.cookie,
        body: { final_text: 'Исправленный текст' },
      });
      assert.equal(r.status, 200);
      const exported = (await call('account/export', { cookie: a.cookie })).body;
      assert.equal(exported.corrections.length, 1);
      assert.equal(exported.history[0].final_text, 'Исправленный текст');
      assert.equal(exported.corrections[0].previous_text, payload.final_text);
      assert.ok(!JSON.stringify(exported).includes('password_hash'));
    });
    await t.test(
      'revoked consent blocks writes and does not erase existing data silently',
      async () => {
        await call('preferences', {
          method: 'PATCH',
          cookie: a.cookie,
          body: { save_history: false },
        });
        assert.equal(
          (
            await call('translation-results', {
              method: 'POST',
              cookie: a.cookie,
              body: { ...payload, client_id: randomUUID() },
            })
          ).status,
          403,
        );
        assert.equal(
          (
            await call(`translation-results/${saved.id}`, {
              method: 'PATCH',
              cookie: a.cookie,
              body: { final_text: 'blocked' },
            })
          ).status,
          403,
        );
        assert.equal((await call('translation-results', { cookie: a.cookie })).body.total, 1);
        assert.equal(
          (await call('account/export', { cookie: a.cookie })).body.corrections.length,
          1,
        );
      },
    );
    await t.test('delete also removes correction records', async () => {
      assert.equal(
        (await call(`translation-results/${saved.id}`, { method: 'DELETE', cookie: a.cookie }))
          .status,
        200,
      );
      assert.equal(
        (
          await pool.query(
            'SELECT count(*)::int n FROM app.translation_corrections WHERE utterance_id=$1',
            [saved.id],
          )
        ).rows[0].n,
        0,
      );
    });
    await t.test(
      'draft catalog, bilingual search, and unsupported track are explicit',
      async () => {
        const r = await call('signs?q=Рақмет&sign_language=rsl');
        assert.equal(r.body.items.length, 1);
        assert.equal(r.body.items[0].status, 'draft');
        assert.equal(r.body.items[0].video_url, null);
        assert.equal((await call('signs?sign_language=krsl')).body.items.length, 0);
        assert.equal((await call('signs?q=%25')).body.items.length, 0);
        assert.equal((await call('signs?category=unknown')).status, 400);
      },
    );
    await t.test('ML and unreviewed phrase outputs never fabricate a prediction', async () => {
      const manifest = (await call('models/manifest')).body;
      assert.ok(['available', 'unavailable'].includes(manifest.status));
      assert.equal(manifest.camera_consent_required, true);
      assert.equal(manifest.camera_upload_enabled, manifest.status === 'available');
      assert.equal(manifest.training_upload_enabled, false);
      if (manifest.status === 'available') {
        assert.equal(manifest.models[0].signs, 128);
      }
      for (const sign_language of ['rsl', 'krsl']) {
        assert.equal(
          manifest.tracks.find((track) => track.id === sign_language)?.status,
          manifest.status,
        );
        for (const output_locale of ['kk', 'ru']) {
          const attempt = { mode: 'word', sign_language, output_locale };
          const noConsent = await call('recognition/attempts', { method: 'POST', body: attempt });
          assert.equal(noConsent.status, 200);
          assert.equal(noConsent.body.reason, 'consent_required');
          assert.equal(noConsent.body.ticket, undefined);
          const ready = await call('recognition/attempts', {
            method: 'POST',
            body: { ...attempt, camera_consent: true },
          });
          const supported =
            manifest.status === 'available' &&
            (output_locale === 'kk' || Boolean(manifest.models[0].dictionaries?.[output_locale]));
          assert.equal(ready.status, 200);
          assert.equal(ready.body.status, supported ? 'ready' : 'unavailable');
          assert.equal(typeof ready.body.ticket, supported ? 'string' : 'undefined');
        }
      }
      const result = await call('recognition/attempts', {
        method: 'POST',
        body: { mode: 'sentence', sign_language: 'rsl', output_locale: 'kk' },
      });
      assert.equal(result.status, 200);
      assert.equal(result.body.hypothesis, null);
      assert.deepEqual(result.body.committed, []);
      const phrase = await call('phrasebook/search', {
        method: 'POST',
        body: { text: 'Мне нужна помощь', locale: 'ru', sign_language: 'rsl' },
      });
      assert.equal(phrase.status, 200);
      assert.equal(phrase.body.status, 'unsupported');
    });
    await t.test('Russian recognition history keeps its source and language', async () => {
      const member = await account();
      const body = {
        ...payload,
        client_id: randomUUID(),
        source: 'recognition',
        sign_language: 'krsl',
      };
      const save = () =>
        call('translation-results', { method: 'POST', cookie: member.cookie, body });
      assert.equal((await save()).status, 403);
      assert.equal(
        (
          await call('preferences', {
            method: 'PATCH',
            cookie: member.cookie,
            body: { save_history: true },
          })
        ).status,
        200,
      );
      const saved = await save();
      assert.equal(saved.status, 201);
      assert.equal(saved.body.source, 'recognition');
      assert.equal(saved.body.sign_language, 'krsl');
      assert.equal(saved.body.output_locale, 'ru');
      assert.equal(saved.body.dictionary_version, 'rsl-ru-128-v1');
      assert.equal((await save()).body.id, saved.body.id);
    });
    await t.test(
      'unpublished lessons are unavailable and authenticated lessons hide answer keys',
      async () => {
        assert.equal((await call('lessons/greetings', { cookie: a.cookie })).status, 404);
        const lesson = (await call('lessons/first-step', { cookie: a.cookie })).body;
        assert.equal(lesson.content.length, 2);
        assert.equal(lesson.content[0].answer, undefined);
      },
    );
    await t.test(
      'the course starts with six camera lessons covering the complete RSL alphabet',
      async () => {
        const alphabet = 'АБВГДЕЁЖЗИЙКЛМНОПРСТУФХЦЧШЩЪЫЬЭЮЯ';
        const expectedSteps = ['АБВ', 'ГДЕЁЖ', 'ЗИЙКЛМН', 'ОПРСТУФ', 'ХЦЧШЩЪЫ', 'ЬЭЮЯАБВ'];
        const signCatalog = JSON.parse(
          await readFile(new URL('../data/recognition/signs.json', import.meta.url), 'utf8'),
        );
        const courses = await call('courses', { cookie: a.cookie });
        assert.equal(courses.status, 200);
        const lessons = courses.body.lessons.slice(0, expectedSteps.length);
        assert.equal(courses.body.lessons[expectedSteps.length].id, 'first-step');
        assert.equal((await call('lessons/alphabet-practice-2')).status, 401);

        const letters = new Set();
        for (const [index, entry] of lessons.entries()) {
          assert.equal(entry.published, true);
          const response = await call(`lessons/${entry.id}`, { cookie: a.cookie });
          assert.equal(response.status, 200);
          const { kind, sign_language, steps } = response.body.practice;
          assert.equal(kind, 'gesture');
          assert.equal(sign_language, 'rsl');
          assert.equal(steps.map(({ letter }) => letter).join(''), expectedSteps[index]);
          for (const { letter, hint, sign_id } of steps) {
            letters.add(letter);
            assert.ok(hint.ru && hint.kk);
            assert.equal(sign_id, undefined);
          }

          const { rows } = await pool.query('SELECT content FROM app.lessons WHERE id=$1', [
            entry.id,
          ]);
          for (const { letter, sign_id } of rows[0].content.steps) {
            assert.equal(signCatalog[sign_id]?.kind, 'letter');
            assert.equal(signCatalog[sign_id]?.text, letter);
          }
        }
        assert.equal([...letters].join(''), alphabet);
      },
    );
    await t.test(
      'alphabet practice has three ordered steps and remembers consent only for its owner',
      async () => {
        const path = 'lessons/alphabet-practice';
        const save = (cookie, familiar) =>
          call(`${path}/familiarity`, { method: 'PATCH', cookie, body: { familiar } });
        const courses = await call('courses', { cookie: a.cookie });
        assert.equal(courses.body.lessons[0].id, 'alphabet-practice');
        assert.equal((await call(path)).status, 401);
        assert.equal((await save(undefined, false)).status, 401);
        const lesson = await call(path, { cookie: a.cookie });
        assert.equal(lesson.body.practice.familiar, null);
        assert.equal(lesson.body.practice.sign_language, 'rsl');
        assert.deepEqual(
          lesson.body.practice.steps.map(({ letter }) => letter),
          ['А', 'Б', 'В'],
        );
        assert.ok(lesson.body.practice.steps.every(({ sign_id }) => sign_id === undefined));
        assert.equal(lesson.body.practice.camera_consent, false);
        const attempt = {
          version: lesson.body.version,
          client_id: randomUUID(),
          step: 0,
        };
        const start = (cookie, body = attempt) =>
          call(`${path}/gesture-session`, { method: 'POST', cookie, body });
        const grant = (cookie, value) =>
          call('learning/camera-consent', {
            method: 'POST',
            cookie,
            body: { camera_consent: value },
          });
        const proof = { ...attempt, ticket: 'a'.repeat(43) };
        const check = (cookie, body = proof) =>
          call(`${path}/gesture`, { method: 'POST', cookie, body });
        assert.equal((await start(undefined)).status, 401);
        assert.equal((await check(undefined)).status, 401);
        assert.equal((await start(a.cookie)).status, 400);
        assert.deepEqual((await save(a.cookie, false)).body, { familiar: false });
        assert.deepEqual((await save(a.cookie, true)).body, { familiar: false });
        assert.equal((await call(path, { cookie: a.cookie })).body.practice.familiar, false);
        assert.equal((await call(path, { cookie: b.cookie })).body.practice.familiar, null);
        assert.equal((await grant(undefined, true)).status, 401);
        assert.equal((await grant(a.cookie, false)).status, 400);
        assert.equal((await start(a.cookie)).status, 403);
        assert.deepEqual((await grant(a.cookie, true)).body, { camera_consent: true });
        assert.equal((await grant(a.cookie, true)).status, 200);
        assert.equal((await call(path, { cookie: a.cookie })).body.practice.camera_consent, true);
        assert.equal((await call(path, { cookie: b.cookie })).body.practice.camera_consent, false);
        await save(b.cookie, true);
        assert.equal((await start(b.cookie)).status, 403);
        const exported = await call('account/export', { cookie: a.cookie });
        assert.equal(exported.body.profile.rsl_alphabet_familiar, false);
        assert.equal(
          exported.body.consents.filter(({ purpose }) => purpose === 'cloud_processing').length,
          1,
        );
        assert.equal(
          (await check(a.cookie, { ...proof, predicted_sign: 'bukva_0410' })).status,
          400,
        );
        assert.equal((await start(a.cookie, { ...attempt, version: 'old' })).status, 409);
        assert.equal((await start(a.cookie, { ...attempt, step: 3 })).status, 400);
        assert.equal((await start(a.cookie, { ...attempt, step: 2 })).status, 409);
        assert.equal((await check(a.cookie, { ...proof, step: 2 })).status, 409);
        const candidate = await start(a.cookie);
        assert.ok([200, 503].includes(candidate.status));
        if (candidate.status === 200) {
          assert.equal(
            (await check(a.cookie, { ...proof, ticket: candidate.body.ticket })).status,
            409,
          );
        }
        assert.equal(
          (
            await call(`${path}/attempts`, {
              method: 'POST',
              cookie: a.cookie,
              body: { answers: [0], client_id: attempt.client_id },
            })
          ).status,
          400,
        );
        assert.deepEqual((await call('progress', { cookie: a.cookie })).body.completed, []);
      },
    );
    await t.test(
      'gesture retry mode is saved and changed only for the signed-in account',
      async () => {
        const lesson = 'lessons/alphabet-practice';
        const mode = async (cookie) =>
          (await call(lesson, { cookie })).body.practice.gesture_auto_retry;
        const saveMode = (cookie, value) =>
          call('preferences', {
            method: 'PATCH',
            cookie,
            body: { gesture_auto_retry: value },
          });
        assert.equal(await mode(a.cookie), null);
        assert.equal(await mode(b.cookie), null);
        assert.equal((await saveMode(undefined, true)).status, 401);
        assert.equal((await saveMode(a.cookie, 'true')).status, 400);
        assert.equal((await saveMode(a.cookie, true)).body.gesture_auto_retry, true);
        assert.equal(await mode(a.cookie), true);
        assert.equal(await mode(b.cookie), null);
        assert.equal((await saveMode(a.cookie, false)).body.gesture_auto_retry, false);
        assert.equal(await mode(a.cookie), false);
        assert.equal(await mode(b.cookie), null);
      },
    );
    await t.test(
      'instant answer feedback is authenticated, validated and does not award progress',
      async () => {
        const path = 'lessons/first-step/check';
        const lesson = (await call('lessons/first-step', { cookie: a.cookie })).body;
        const body = { step: 0, answer: 0, version: lesson.version };
        const before = (await call('progress', { cookie: a.cookie })).body;
        assert.equal((await call(path, { method: 'POST', body })).status, 401);
        const correct = await call(path, { method: 'POST', cookie: a.cookie, body });
        assert.equal(correct.status, 200);
        assert.deepEqual(correct.body, { correct: true, correct_answer: 0 });
        const wrong = await call(path, {
          method: 'POST',
          cookie: a.cookie,
          body: { ...body, answer: 2 },
        });
        assert.equal(wrong.status, 200);
        assert.deepEqual(wrong.body, { correct: false, correct_answer: 0 });
        for (const patch of [
          { step: -1 },
          { step: 999 },
          { step: 0.5 },
          { answer: 999 },
          { answer: -1 },
          { xp: 999 },
        ]) {
          assert.equal(
            (await call(path, { method: 'POST', cookie: a.cookie, body: { ...body, ...patch } }))
              .status,
            400,
          );
        }
        assert.equal(
          (
            await call(path, {
              method: 'POST',
              cookie: a.cookie,
              body: { ...body, version: 'old' },
            })
          ).status,
          409,
        );
        assert.equal(
          (await call('lessons/greetings/check', { method: 'POST', cookie: a.cookie, body }))
            .status,
          404,
        );
        assert.deepEqual((await call('progress', { cookie: a.cookie })).body, before);
      },
    );
    await t.test('server grades answers and ignores forged XP', async () => {
      assert.equal(
        (
          await call('lessons/first-step/attempts', {
            method: 'POST',
            cookie: a.cookie,
            body: { answers: [0, 1], client_id: randomUUID(), xp: 9999 },
          })
        ).status,
        400,
      );
      const wrong = await call('lessons/first-step/attempts', {
        method: 'POST',
        cookie: a.cookie,
        body: { answers: [2, 2], client_id: randomUUID() },
      });
      assert.equal(wrong.body.passed, false);
      assert.equal(wrong.body.xp, 0);
      assert.equal(wrong.body.changes.first_today, false);
      assert.deepEqual(wrong.body.changes.rewards, []);
      assert.deepEqual(wrong.body.changes.before, wrong.body.changes.after);
    });
    await t.test('concurrent repeat attempts do not farm XP', async () => {
      const attempt = { answers: [0, 1], client_id: randomUUID() };
      const [one, two] = await Promise.all([
        call('lessons/first-step/attempts', { method: 'POST', cookie: a.cookie, body: attempt }),
        call('lessons/first-step/attempts', { method: 'POST', cookie: a.cookie, body: attempt }),
      ]);
      assert.equal(one.body.xp + two.body.xp, 20);
      assert.equal(Number(one.body.changes.first_today) + Number(two.body.changes.first_today), 1);
      const awarded = [one.body, two.body].find((r) => r.changes.first_today);
      assert.deepEqual(
        awarded.changes.rewards.map((r) => [r.reward_id, r.xp]),
        [['daily-first', 10]],
      );
      assert.equal([one, two].flatMap((r) => r.body.changes.rewards).length, 1);
      assert.equal(awarded.changes.after.daily.tasks[0].rewarded, true);
      assert.equal(awarded.changes.before.daily.tasks[0].current, 0);
      assert.equal(awarded.changes.after.daily.tasks[0].current, 1);
      assert.equal(awarded.changes.after.achievements[0].completed, true);
      const repeat = await call('lessons/first-step/attempts', {
        method: 'POST',
        cookie: a.cookie,
        body: { ...attempt, client_id: randomUUID() },
      });
      assert.equal(repeat.body.xp, 0);
      assert.equal(repeat.body.changes.first_today, false);
      assert.deepEqual(repeat.body.changes.rewards, []);
      assert.deepEqual(repeat.body.changes.before, repeat.body.changes.after);
      const progress = (await call('progress', { cookie: a.cookie })).body;
      assert.equal(progress.xp, 30);
      assert.equal(progress.motivation.quest_xp, 10);
      assert.equal(progress.today_count, 1);
      assert.equal(progress.streak, 1);
      assert.equal(progress.motivation.daily.tasks[1].current, 1);
      const other = (await call('progress', { cookie: b.cookie })).body;
      assert.equal(other.motivation.daily.tasks[0].current, 0);
      assert.equal(other.motivation.quest_xp, 0);
      assert.ok(other.motivation.achievements.every((item) => !item.completed));
    });
    await t.test('different lessons complete tasks and unlock badges immediately', async () => {
      const results = await Promise.all(
        [
          ['camera-ready', [2]],
          ['your-settings', [0]],
        ].map(([id, answers]) =>
          call(`lessons/${id}/attempts`, {
            method: 'POST',
            cookie: a.cookie,
            body: { answers, client_id: randomUUID() },
          }),
        ),
      );
      for (const result of results) {
        assert.equal(result.status, 201);
        assert.equal(result.body.saved, true);
        assert.equal(result.body.changes.first_today, false);
        assert.equal(result.body.changes.after.daily.tasks[1].completed, true);
      }
      assert.deepEqual(
        results.flatMap((r) => r.body.changes.rewards.map((x) => x.reward_id)).sort(),
        ['daily-all', 'daily-pair', 'weekly-lessons'],
      );
      assert.equal(
        results.flatMap((r) => r.body.changes.rewards).reduce((sum, r) => sum + r.xp, 0),
        65,
      );
      const progress = (await call('progress', { cookie: a.cookie })).body;
      assert.equal(progress.motivation.weekly.tasks[0].completed, true);
      assert.equal(progress.motivation.weekly.tasks[1].current, 1);
      assert.equal(
        progress.motivation.achievements.find((item) => item.id === 'explorer').completed,
        true,
      );
      assert.equal(progress.xp, 135);
      assert.equal(progress.motivation.quest_xp, 75);
      assert.equal(progress.motivation.daily.bonus.rewarded, true);
      assert.equal(progress.motivation.weekly.bonus.rewarded, false);
      const exported = (await call('account/export', { cookie: a.cookie })).body;
      assert.equal(
        exported.quest_rewards.reduce((sum, r) => sum + r.xp, 0),
        75,
      );
      assert.deepEqual((await call('account/export', { cookie: b.cookie })).body.quest_rewards, []);
    });
    await t.test('weekly full-set bonus is saved once and included in account XP', async (t) => {
      const c = await account();
      const initial = (await call('progress', { cookie: c.cookie })).body;
      const today = initial.motivation.today;
      const dayBefore = (n) =>
        new Date(Date.parse(today + 'T12:00:00Z') - n * 86400000).toISOString().slice(0, 10);
      if (dayBefore(2) < initial.motivation.weekly.starts_on) {
        t.skip('Three days in the current week are not available before Wednesday');
        return;
      }
      for (const [lesson, day] of [
        ['camera-ready', dayBefore(2)],
        ['your-settings', dayBefore(1)],
      ]) {
        await pool.query(
          'INSERT INTO app.learning_attempts(id,user_id,client_id,lesson_id,score,total,passed,lesson_version,created_at) VALUES($1,$2,$3,$4,1,1,true,$5,$6)',
          [randomUUID(), c.body.id, randomUUID(), lesson, 'intro-2', day + 'T12:00:00+05:00'],
        );
      }
      const result = await call('lessons/first-step/attempts', {
        method: 'POST',
        cookie: c.cookie,
        body: { answers: [0, 1], client_id: randomUUID() },
      });
      assert.equal(result.status, 201);
      assert.equal(
        result.body.changes.rewards.reduce((sum, r) => sum + r.xp, 0),
        145,
      );
      assert.equal(result.body.changes.after.weekly.bonus.rewarded, true);
      const repeats = await Promise.all(
        Array.from({ length: 2 }, () =>
          call('lessons/first-step/attempts', {
            method: 'POST',
            cookie: c.cookie,
            body: { answers: [0, 1], client_id: randomUUID() },
          }),
        ),
      );
      for (const repeat of repeats) assert.deepEqual(repeat.body.changes.rewards, []);
      const progress = (await call('progress', { cookie: c.cookie })).body;
      assert.equal(progress.xp, 165);
      assert.equal(progress.motivation.quest_xp, 145);
      assert.equal(
        (
          await pool.query(
            "SELECT count(*)::int AS n FROM app.quest_rewards WHERE user_id=$1 AND reward_id='weekly-all'",
            [c.body.id],
          )
        ).rows[0].n,
        1,
      );
    });
    await t.test('guests cannot list, read or submit lessons', async () => {
      assert.equal((await call('progress')).status, 401);
      assert.equal((await call('courses')).status, 401);
      assert.equal((await call('lessons/first-step')).status, 401);
      const r = await call('lessons/camera-ready/attempts', {
        method: 'POST',
        body: { answers: [2], client_id: randomUUID() },
      });
      assert.equal(r.status, 401);
    });
    const draftPath = 'editor/drafts';
    const fields = {
      labels: { ru: 'Тестовая фраза', kk: 'Сынақ тіркесі' },
      description: { ru: 'Контекст фразы', kk: 'Тіркестің мәнмәтіні' },
      category: 'daily',
      kind: 'phrase',
      sign_language: 'krsl',
    };
    const draftRequests = [
      [draftPath, 'GET'],
      [draftPath, 'POST', fields],
      [draftPath + '/hello', 'PUT', { ...fields, revision: 1 }],
      [draftPath + '/hello', 'DELETE', { revision: 1 }],
    ];
    await t.test('guest receives 401 on every editor endpoint', async () => {
      for (const [path, method, body] of draftRequests) {
        assert.equal((await call(path, { method, body })).status, 401);
      }
    });
    await t.test('learner receives 403 on every editor endpoint', async () => {
      assert.equal(a.body.role, 'learner');
      for (const [path, method, body] of draftRequests) {
        assert.equal(
          (await call(path, { method, body, cookie: a.cookie, headers: { 'X-Role': 'editor' } }))
            .status,
          403,
        );
      }
      assert.equal(
        (await call('profile', { method: 'PATCH', cookie: a.cookie, body: { role: 'editor' } }))
          .status,
        400,
      );
    });
    await t.test(
      'editor manages drafts and cannot publish or change reviewed content',
      async () => {
        const cookie = b.cookie;
        let id;
        try {
          await pool.query("UPDATE app.users SET role='editor' WHERE id=$1", [b.body.id]);
          assert.equal((await call('auth/me', { cookie })).body.role, 'editor');
          for (const extra of [
            { status: 'published' },
            { reviewed_by: b.body.id },
            { video_url: 'javascript:alert(1)' },
            { video_url: '//example.test/video.mp4' },
          ]) {
            assert.equal(
              (await call(draftPath, { method: 'POST', cookie, body: { ...fields, ...extra } }))
                .status,
              400,
            );
          }
          const created = await call(draftPath, { method: 'POST', cookie, body: fields });
          assert.equal(created.status, 201);
          id = created.body.id;
          const path = draftPath + '/' + id;
          assert.equal(created.body.status, 'draft');
          assert.equal(created.body.reviewed_by, null);
          const list = await call(draftPath, { cookie });
          assert.equal(list.status, 200);
          assert.ok(list.body.items.some((d) => d.id === id));
          const edit = {
            ...fields,
            labels: { ...fields.labels, ru: 'Обновлённая фраза' },
            revision: created.body.revision,
          };
          const changed = await call(path, { method: 'PUT', cookie, body: edit });
          assert.equal(changed.status, 200);
          assert.deepEqual(changed.body.labels, edit.labels);
          assert.equal(changed.body.status, 'draft');
          assert.equal((await call(path, { method: 'PUT', cookie, body: edit })).status, 409);
          assert.equal(
            (await call(path, { method: 'DELETE', cookie, body: { revision: edit.revision } }))
              .status,
            409,
          );
          const revision = changed.body.revision;
          assert.equal(
            (
              await call(path, {
                method: 'PUT',
                cookie,
                body: { ...edit, revision, status: 'published' },
              })
            ).status,
            400,
          );
          assert.equal(
            (
              await call('phrasebook/search', {
                method: 'POST',
                body: { text: edit.labels.ru, locale: 'ru', sign_language: 'krsl' },
              })
            ).body.status,
            'unsupported',
          );
          assert.equal(
            (await call(path, { method: 'DELETE', cookie, body: { revision } })).status,
            200,
          );
          assert.equal((await call('signs/' + id)).status, 404);

          const published = await call(draftPath, { method: 'POST', cookie, body: fields });
          assert.equal(published.status, 201);
          id = published.body.id;
          await pool.query(
            "UPDATE app.signs SET status='published', reviewed_by=$2, video_url='/test.mp4' WHERE id=$1",
            [id, b.body.id],
          );
          assert.ok(!(await call(draftPath, { cookie })).body.items.some((d) => d.id === id));
          assert.equal(
            (
              await call(draftPath + '/' + id, {
                method: 'PUT',
                cookie,
                body: { ...edit, revision: 1 },
              })
            ).status,
            409,
          );
          assert.equal(
            (await call(draftPath + '/' + id, { method: 'DELETE', cookie, body: { revision: 1 } }))
              .status,
            409,
          );
        } finally {
          if (id) await pool.query('DELETE FROM app.signs WHERE id=$1', [id]);
          await pool.query("UPDATE app.users SET role='learner' WHERE id=$1", [b.body.id]);
        }
        assert.equal((await call(draftPath, { cookie })).status, 403);
      },
    );
    await t.test('only reviewer can return and publish a specific draft revision', async () => {
      const queue = 'reviewer/drafts';
      const reviewer = { cookie: a.cookie };
      const editor = { cookie: b.cookie };
      const promote = (id, role) =>
        pool.query('UPDATE app.users SET role=$2 WHERE id=$1', [id, role]);
      let id;
      try {
        assert.equal((await call(queue)).status, 401);
        assert.equal((await call(queue, reviewer)).status, 403);
        await promote(a.body.id, 'reviewer');
        await promote(b.body.id, 'editor');
        assert.equal((await call(queue, editor)).status, 403);
        assert.equal((await call(draftPath, reviewer)).status, 403);
        const draft = await call(draftPath, { ...editor, method: 'POST', body: fields });
        assert.equal(draft.status, 201);
        id = draft.body.id;
        const decide = (body, session = {}) =>
          call(queue + '/' + id + '/decision', { ...session, method: 'POST', body });
        const publish = { action: 'publish', revision: draft.body.revision, confirmed: true };
        assert.equal((await decide(publish)).status, 401);
        assert.equal((await decide(publish, editor)).status, 403);
        assert.equal((await decide({ ...publish, confirmed: false }, reviewer)).status, 400);
        assert.equal((await decide(publish, reviewer)).status, 409);
        const note = {
          action: 'return',
          revision: draft.body.revision,
          note: 'Добавьте эталонное видео.',
        };
        assert.equal((await decide({ ...note, note: ' ' }, reviewer)).status, 400);
        assert.equal((await decide(note, reviewer)).status, 200);
        assert.ok(!(await call(queue, reviewer)).body.items.some((item) => item.id === id));
        const returned = (await call(draftPath, editor)).body.items.find((item) => item.id === id);
        assert.equal(returned.review_note, note.note);
        assert.equal((await call('signs/' + id)).body.review_note, undefined);
        const video_url = 'https://example.test/reference.mp4';
        const updated = await call(draftPath + '/' + id, {
          ...editor,
          method: 'PUT',
          body: { ...fields, revision: returned.revision, video_url },
        });
        assert.equal(updated.status, 200);
        assert.equal(updated.body.review_note, null);
        assert.equal((await call('signs/' + id)).body.video_url, null);
        assert.ok((await call(queue, reviewer)).body.items.some((item) => item.id === id));
        assert.equal((await decide(publish, reviewer)).status, 409);
        const decision = { ...publish, revision: updated.body.revision };
        const decisions = await Promise.all([
          decide(decision, reviewer),
          decide(decision, reviewer),
        ]);
        assert.deepEqual(decisions.map((response) => response.status).sort(), [200, 409]);
        const published = (await call('signs/' + id)).body;
        assert.equal(published.status, 'published');
        assert.equal(published.video_url, video_url);
        assert.equal(published.reviewed_by, a.body.id);
        assert.ok(Date.parse(published.reviewed_at));
        const lookup = await call('phrasebook/search', {
          method: 'POST',
          body: { text: fields.labels.ru, locale: 'ru', sign_language: 'krsl' },
        });
        assert.equal(lookup.status, 200);
        assert.ok(lookup.body.items.some((item) => item.id === id));
      } finally {
        if (id) await pool.query('DELETE FROM app.signs WHERE id=$1', [id]);
        await promote(a.body.id, 'learner');
        await promote(b.body.id, 'learner');
      }
    });
    await t.test('admin manages accounts and can only use account administration', async () => {
      const path = 'admin/accounts';
      assert.equal((await call(path)).status, 401);
      for (const method of ['GET', 'PATCH', 'DELETE']) {
        assert.equal(
          (
            await call(method === 'GET' ? path : path + '/' + a.body.id, {
              method,
              cookie: b.cookie,
              body: method === 'PATCH' ? { role: 'admin' } : undefined,
            })
          ).status,
          403,
        );
      }
      await pool.query("UPDATE app.users SET role='admin' WHERE id=$1", [b.body.id]);
      const options = { cookie: b.cookie };
      try {
        const list = await call(path, options);
        assert.equal(list.status, 200);
        assert.deepEqual(Object.keys(list.body.items[0]).sort(), [
          'display_name',
          'email',
          'id',
          'role',
        ]);
        for (const route of [
          'courses',
          'progress',
          'signs',
          'editor/drafts',
          'translation-results',
          'models/manifest',
          'account/export',
        ])
          assert.equal((await call(route, options)).status, 403);
        assert.equal((await call('account', { ...options, method: 'DELETE' })).status, 403);
        for (const method of ['PATCH', 'DELETE'])
          assert.equal(
            (
              await call(path + '/' + b.body.id, {
                ...options,
                method,
                body: method === 'PATCH' ? { role: 'learner' } : undefined,
              })
            ).status,
            409,
          );
        const fixture = await pool.query('SELECT email FROM app.users WHERE id=$1', [created[2]]);
        const target = await call('auth/login', {
          method: 'POST',
          body: { email: fixture.rows[0].email, password: 'Test-password-2026' },
        });
        assert.equal(target.status, 200);
        for (const role of ['reviewer', 'editor', 'admin', 'learner']) {
          assert.equal(
            (
              await call(path + '/' + target.body.id, {
                ...options,
                method: 'PATCH',
                body: { role },
              })
            ).status,
            200,
          );
          assert.equal((await call('auth/me', { cookie: target.cookie })).body.role, role);
          assert.equal(
            (await call(path, { cookie: target.cookie })).status,
            role === 'admin' ? 200 : 403,
          );
        }
        assert.equal(
          (
            await call(path + '/' + target.body.id, {
              ...options,
              method: 'PATCH',
              body: { role: 'invalid' },
            })
          ).status,
          400,
        );
        const reviewed = randomUUID();
        try {
          await pool.query(
            `INSERT INTO app.signs (id,sign_language,kind,category,labels,description,version,status,video_url,reviewed_by)
             VALUES ($1,'rsl','word','daily',$2,$2,'test','published','/sample.mp4',$3)`,
            [reviewed, { ru: 'Тест', kk: 'Сынақ' }, target.body.id],
          );
          assert.equal(
            (await call(path + '/' + target.body.id, { ...options, method: 'DELETE' })).status,
            200,
          );
          const card = (await call('signs/' + reviewed)).body;
          assert.equal(card.status, 'draft');
          assert.equal(card.reviewed_by, null);
        } finally {
          await pool.query('DELETE FROM app.signs WHERE id=$1', [reviewed]);
        }
        assert.equal((await call('auth/me', { cookie: target.cookie })).status, 401);
      } finally {
        await pool.query("UPDATE app.users SET role='learner' WHERE id=$1", [b.body.id]);
      }
    });
    await t.test('admin account search and role filtering apply before pagination', async () => {
      const prefix = 'Accounts ' + randomUUID();
      const ids = Array.from({ length: 12 }, () => randomUUID());
      const options = { cookie: b.cookie };
      const list = (params) =>
        call('admin/accounts?' + new URLSearchParams({ q: prefix, ...params }), options);
      await pool.query("UPDATE app.users SET role='admin' WHERE id=$1", [b.body.id]);
      try {
        await pool.query(
          `INSERT INTO app.users (id,email,password_hash,display_name,role)
           SELECT id, id || '@example.test', 'unused', $2 || ' ' || lpad(position::text,2,'0'),
                  CASE WHEN position=1 THEN 'editor' ELSE 'learner' END
           FROM unnest($1::uuid[]) WITH ORDINALITY AS fixture(id,position)`,
          [ids, prefix],
        );
        const first = await list({});
        assert.equal(first.status, 200);
        assert.equal(first.body.page, 1);
        assert.equal(first.body.total, 12);
        assert.equal(first.body.page_size, 10);
        assert.deepEqual(
          first.body.items.map((account) => account.id),
          ids.slice(0, 10),
        );
        const second = await list({ page: '2' });
        assert.equal(second.body.page, 2);
        assert.deepEqual(
          second.body.items.map((account) => account.id),
          ids.slice(10),
        );
        const filtered = await list({ role: 'editor', page: '2' });
        assert.equal(filtered.body.page, 1);
        assert.equal(filtered.body.total, 1);
        assert.deepEqual(
          filtered.body.items.map((account) => account.id),
          ids.slice(0, 1),
        );
        const email = await list({ q: ids[11] + '@example.test', role: 'learner' });
        assert.deepEqual(
          email.body.items.map((account) => account.id),
          ids.slice(11),
        );
        const literal = await list({ q: prefix + '%' });
        assert.equal(literal.body.total, 0);
        assert.deepEqual(literal.body.items, []);
        assert.equal((await list({ role: 'unknown' })).status, 400);
        assert.equal((await list({ page: '0' })).status, 400);
      } finally {
        await pool.query('DELETE FROM app.users WHERE id=ANY($1::uuid[])', [ids]);
        await pool.query("UPDATE app.users SET role='learner' WHERE id=$1", [b.body.id]);
      }
    });
    await t.test('logout invalidates the old session', async () => {
      const logout = await call('auth/logout', { method: 'POST', cookie: b.cookie });
      assert.equal(logout.status, 200);
      assert.deepEqual(logout.body, { ok: true });
      assert.equal((await call('auth/me', { cookie: b.cookie })).status, 401);
      assert.equal((await call('courses', { cookie: b.cookie })).status, 401);
    });
    await t.test('account deletion removes dependent personal records', async () => {
      assert.equal((await call('account', { method: 'DELETE', cookie: a.cookie })).status, 200);
      for (const table of [
        'auth_sessions',
        'user_preferences',
        'consent_records',
        'learning_attempts',
        'lesson_progress',
        'quest_rewards',
        'ui_read_items',
      ])
        assert.equal(
          (
            await pool.query(`SELECT count(*)::int n FROM app.${table} WHERE user_id=$1`, [
              a.body.id,
            ])
          ).rows[0].n,
          0,
        );
      assert.equal((await call('auth/me', { cookie: a.cookie })).status, 401);
    });
  } finally {
    for (const id of created) await pool.query('DELETE FROM app.users WHERE id=$1', [id]);
    await pool.end();
  }
});
