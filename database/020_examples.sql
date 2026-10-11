-- Read-only queries for the illustrative seed.
-- In NestJS use bound parameters and the authenticated user ID, never string concatenation.
BEGIN READ ONLY;

-- 1. A publication-safe dictionary query. Empty for draft-only seed, intentionally.
SELECT s.id, s.kind, s.notation, coalesce(wanted.term, fallback.term) AS term
FROM app.signs s
LEFT JOIN app.sign_localizations wanted ON wanted.sign_id = s.id AND wanted.locale_code = 'kk'
LEFT JOIN app.sign_localizations fallback ON fallback.sign_id = s.id AND fallback.locale_code = 'ru'
WHERE s.sign_language_id = 1 AND s.status = 'published'
ORDER BY s.slug;

-- 2. Only this user's saved history, most recent first.
SELECT s.id AS session_id, u.id AS utterance_id, s.direction, s.text_locale,
       u.system_text, u.final_text, u.revision, u.status
FROM app.translation_sessions s
JOIN app.translation_utterances u ON u.session_id = s.id
WHERE s.user_id = '00000000-0000-4000-8000-000000000001'
ORDER BY s.started_at DESC, s.id, u.position
LIMIT 20;

-- 3. Repeated letters remain separate. Expected: Я, ИМЯ, А, Н, Н, А.
SELECT i.position, i.kind, i.display_text, i.spelling_group,
       m.model_key, m.version, i.model_class_index
FROM app.utterance_items i
JOIN app.translation_utterances u ON u.id = i.utterance_id
JOIN app.translation_sessions s ON s.id = u.session_id
LEFT JOIN app.model_releases m ON m.id = i.model_release_id
WHERE s.user_id = '00000000-0000-4000-8000-000000000001'
  AND u.id = '00000000-0000-4000-8000-000000000080'
ORDER BY i.position;

-- 4. Assemble a fingerspelled word. Expected: АННА. This is not sentence translation.
SELECT i.spelling_group, string_agg(i.display_text, '' ORDER BY i.position) AS spelled_word
FROM app.utterance_items i
JOIN app.translation_utterances u ON u.id = i.utterance_id
JOIN app.translation_sessions s ON s.id = u.session_id
WHERE s.user_id = '00000000-0000-4000-8000-000000000001'
  AND u.id = '00000000-0000-4000-8000-000000000080' AND i.kind = 'letter'
GROUP BY i.spelling_group;

-- 5. Active model manifest: intentionally empty until a real model is validated.
SELECT m.id, m.model_key, m.version, m.input_schema, m.preprocessing,
       a.object_key, a.sha256, l.class_index, l.kind, l.sign_id
FROM app.model_releases m
JOIN app.media_assets a ON a.id = m.artifact_id AND a.kind = 'model' AND a.status = 'ready'
JOIN app.model_labels l ON l.model_release_id = m.id
WHERE m.model_key = 'rsl-words' AND m.status = 'active'
ORDER BY l.class_index;

-- 6. Reviewed reverse-direction phrasebook: no synthetic draft video is exposed.
SELECT p.id, t.text, a.object_key
FROM app.phrasebook_entries p
JOIN app.phrasebook_localizations t ON t.phrasebook_entry_id = p.id
JOIN app.media_assets a ON a.id = p.video_id AND a.kind = 'video' AND a.status = 'ready'
WHERE p.sign_language_id = 1 AND p.status = 'published' AND t.locale_code = 'kk'
ORDER BY p.slug;
COMMIT;
