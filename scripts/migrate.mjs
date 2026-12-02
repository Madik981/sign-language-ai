import pg from 'pg';
import { readdir, readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';
const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
if (!process.env.DATABASE_URL)
  throw new Error('Copy .env.example to .env and configure DATABASE_URL');
const client = new pg.Client({ connectionString: process.env.DATABASE_URL });
await client.connect();
try {
  await client.query('SELECT pg_advisory_lock(724013)');
  await client.query(
    'CREATE TABLE IF NOT EXISTS public.signa_migrations (name text PRIMARY KEY, applied_at timestamptz DEFAULT now())',
  );
  for (const name of (await readdir(resolve(root, 'apps/api/migrations')))
    .filter((x) => x.endsWith('.sql'))
    .sort()) {
    if (
      (await client.query('SELECT 1 FROM public.signa_migrations WHERE name=$1', [name])).rowCount
    )
      continue;
    await client.query('BEGIN');
    try {
      await client.query(await readFile(resolve(root, 'apps/api/migrations', name), 'utf8'));
      await client.query('INSERT INTO public.signa_migrations(name) VALUES($1)', [name]);
      await client.query('COMMIT');
      console.log(`Applied ${name}`);
    } catch (e) {
      await client.query('ROLLBACK');
      throw e;
    }
  }
  await client.query('BEGIN');
  const seed = await client.query(
    "INSERT INTO public.signa_migrations(name) VALUES('seed_catalog_draft_1') ON CONFLICT DO NOTHING RETURNING name",
  );
  if (seed.rowCount) {
    for (const s of JSON.parse(await readFile(resolve(root, 'data/signs.json'), 'utf8'))) {
      await client.query(
        `INSERT INTO app.signs(id,sign_language,kind,category,labels,description,version) VALUES($1,'rsl',$2,$3,$4,$5,'catalog-draft-1') ON CONFLICT(id) DO NOTHING`,
        [s.id, s.kind, s.category, s.labels, s.description],
      );
    }
  }
  for (const l of JSON.parse(await readFile(resolve(root, 'data/lessons.json'), 'utf8'))) {
    await client.query(
      'INSERT INTO app.lessons(id,position,title,description,duration,content,published,version) VALUES($1,$2,$3,$4,$5,$6,$7,$8) ON CONFLICT(id) DO NOTHING',
      [
        l.id,
        l.position,
        l.title,
        l.description,
        l.duration,
        JSON.stringify(l.content),
        l.published,
        'intro-2',
      ],
    );
  }
  await client.query('COMMIT');
  console.log('Catalog drafts and introductory lessons ready.');
} finally {
  await client.end();
}
