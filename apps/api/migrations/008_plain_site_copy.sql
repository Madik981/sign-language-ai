-- Normalize punctuation in the seeded lesson without changing its content or version.
UPDATE app.lessons
SET content = jsonb_set(
  content,
  '{0,body}',
  translate((content #> '{0,body}')::text, '—', '-')::jsonb
)
WHERE id = 'your-settings'
  AND version IN ('intro-1', 'intro-2')
  AND (content #> '{0,body}')::text LIKE '%—%';

-- Only change the original, unedited dictionary draft.
UPDATE app.signs
SET description = jsonb_set(
      description,
      '{kk}',
      to_jsonb(translate(description->>'kk', '—', '-'))
    ),
    revision = revision + 1
WHERE id = 'me' AND version = 'catalog-draft-1' AND status = 'draft'
  AND revision = 1
  AND description->>'kk' = 'Өзін көрсету. Бұл — сөздік карточкасының жобасы.';
