-- Update published introductory copy without changing progress or answer keys.
UPDATE app.lessons SET
  title = replace(title::text, 'Signa', 'Qolym')::jsonb,
  description = replace(description::text, 'Signa', 'Qolym')::jsonb,
  content = replace(content::text, 'Signa', 'Qolym')::jsonb,
  version = 'intro-2'
WHERE title::text LIKE '%Signa%' OR description::text LIKE '%Signa%' OR content::text LIKE '%Signa%';
