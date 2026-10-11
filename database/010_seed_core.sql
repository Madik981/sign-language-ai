-- DEMONSTRATION DATA ONLY. Not a validated dictionary, model or training result.
-- Files under demo/ do not exist. All content/models remain draft/pending.
-- No usable passwords; metrics are empty and confidence numbers are synthetic.
-- Apply once after 001_core.sql in a fresh development database.
BEGIN;

-- locales
INSERT INTO app.locales (code, name)
VALUES ('ru', 'Русский');
INSERT INTO app.locales (code, name)
VALUES ('kk', 'Қазақша');

-- sign_languages
INSERT INTO app.sign_languages (id, code, name, notes)
VALUES (1, 'rsl', 'Русский жестовый язык', 'Код rsl принят внутри проекта.');
INSERT INTO app.sign_languages (id, code, name, notes)
VALUES (2, 'krsl', 'Казахский жестовый язык', 'Покрытие уточняется после получения FluentSigners-50.');

-- users
INSERT INTO app.users (id, email, display_name, role)
VALUES ('00000000-0000-4000-8000-000000000001', 'anna@example.invalid', 'Анна — демо', 'learner');
INSERT INTO app.users (id, email, display_name, role)
VALUES ('00000000-0000-4000-8000-000000000002', 'editor@example.invalid', 'Редактор — демо', 'editor');

-- user_preferences
INSERT INTO app.user_preferences (user_id, ui_locale, preferred_sign_language_id, save_history)
VALUES ('00000000-0000-4000-8000-000000000001', 'ru', 1, true);
INSERT INTO app.user_preferences (user_id, ui_locale, preferred_sign_language_id, save_history)
VALUES ('00000000-0000-4000-8000-000000000002', 'kk', 2, false);

-- consent_records
INSERT INTO app.consent_records (id, user_id, purpose, policy_version, granted_at)
VALUES ('00000000-0000-4000-8000-000000000010', '00000000-0000-4000-8000-000000000001', 'translation_history', 'demo-history-v1', '2026-10-11T08:00:00Z');
INSERT INTO app.consent_records (id, user_id, purpose, policy_version, granted_at)
VALUES ('00000000-0000-4000-8000-000000000011', '00000000-0000-4000-8000-000000000001', 'cloud_processing', 'demo-cloud-v1', '2026-10-11T08:00:00Z');

-- media_assets
INSERT INTO app.media_assets (id, object_key, kind, mime_type, status, license_note)
VALUES ('00000000-0000-4000-8000-000000000020', 'demo/videos/greeting-front.mp4', 'video', 'video/mp4', 'pending', 'DEMO: файл отсутствует; права и содержимое не подтверждены.');
INSERT INTO app.media_assets (id, object_key, kind, mime_type, status, license_note)
VALUES ('00000000-0000-4000-8000-000000000021', 'demo/videos/phrase-hello.mp4', 'video', 'video/mp4', 'pending', 'DEMO: файл отсутствует; права и содержимое не подтверждены.');
INSERT INTO app.media_assets (id, object_key, kind, mime_type, status, license_note)
VALUES ('00000000-0000-4000-8000-000000000022', 'demo/models/rsl-words.onnx', 'model', 'application/octet-stream', 'pending', 'DEMO: файл отсутствует; права и содержимое не подтверждены.');
INSERT INTO app.media_assets (id, object_key, kind, mime_type, status, license_note)
VALUES ('00000000-0000-4000-8000-000000000023', 'demo/models/rsl-letters.onnx', 'model', 'application/octet-stream', 'pending', 'DEMO: файл отсутствует; права и содержимое не подтверждены.');

-- signs
INSERT INTO app.signs (id, sign_language_id, slug, kind, notation, status)
VALUES ('00000000-0000-4000-8000-000000000030', 1, 'demo-i', 'word', NULL, 'draft');
INSERT INTO app.signs (id, sign_language_id, slug, kind, notation, status)
VALUES ('00000000-0000-4000-8000-000000000031', 1, 'demo-name', 'word', NULL, 'draft');
INSERT INTO app.signs (id, sign_language_id, slug, kind, notation, status)
VALUES ('00000000-0000-4000-8000-000000000032', 1, 'demo-letter-a', 'letter', 'А', 'draft');
INSERT INTO app.signs (id, sign_language_id, slug, kind, notation, status)
VALUES ('00000000-0000-4000-8000-000000000033', 1, 'demo-letter-n', 'letter', 'Н', 'draft');
INSERT INTO app.signs (id, sign_language_id, slug, kind, notation, status)
VALUES ('00000000-0000-4000-8000-000000000034', 1, 'demo-hello', 'word', NULL, 'draft');

-- sign_localizations
INSERT INTO app.sign_localizations (sign_id, locale_code, term, description, aliases)
VALUES ('00000000-0000-4000-8000-000000000030', 'ru', 'Я', 'Иллюстрация структуры, не проверенный лингвистический материал.', '{}'::text[]);
INSERT INTO app.sign_localizations (sign_id, locale_code, term, description, aliases)
VALUES ('00000000-0000-4000-8000-000000000030', 'kk', 'Мен', 'DEMO: перевод требует проверки специалистом.', '{}'::text[]);
INSERT INTO app.sign_localizations (sign_id, locale_code, term, description, aliases)
VALUES ('00000000-0000-4000-8000-000000000031', 'ru', 'Имя', 'Иллюстрация структуры, не проверенный лингвистический материал.', '{}'::text[]);
INSERT INTO app.sign_localizations (sign_id, locale_code, term, description, aliases)
VALUES ('00000000-0000-4000-8000-000000000031', 'kk', 'Есім', 'DEMO: перевод требует проверки специалистом.', '{}'::text[]);
INSERT INTO app.sign_localizations (sign_id, locale_code, term, description, aliases)
VALUES ('00000000-0000-4000-8000-000000000032', 'ru', 'Буква А', 'Иллюстрация структуры, не проверенный лингвистический материал.', '{}'::text[]);
INSERT INTO app.sign_localizations (sign_id, locale_code, term, description, aliases)
VALUES ('00000000-0000-4000-8000-000000000032', 'kk', 'А әрпі', 'DEMO: перевод требует проверки специалистом.', '{}'::text[]);
INSERT INTO app.sign_localizations (sign_id, locale_code, term, description, aliases)
VALUES ('00000000-0000-4000-8000-000000000033', 'ru', 'Буква Н', 'Иллюстрация структуры, не проверенный лингвистический материал.', '{}'::text[]);
INSERT INTO app.sign_localizations (sign_id, locale_code, term, description, aliases)
VALUES ('00000000-0000-4000-8000-000000000033', 'kk', 'Н әрпі', 'DEMO: перевод требует проверки специалистом.', '{}'::text[]);
INSERT INTO app.sign_localizations (sign_id, locale_code, term, description, aliases)
VALUES ('00000000-0000-4000-8000-000000000034', 'ru', 'Привет', 'Иллюстрация структуры, не проверенный лингвистический материал.', '{}'::text[]);
INSERT INTO app.sign_localizations (sign_id, locale_code, term, description, aliases)
VALUES ('00000000-0000-4000-8000-000000000034', 'kk', 'Сәлем', 'DEMO: перевод требует проверки специалистом.', '{}'::text[]);

-- sign_variants
INSERT INTO app.sign_variants (id, sign_id, name, handedness, description, status)
VALUES ('00000000-0000-4000-8000-000000000040', '00000000-0000-4000-8000-000000000034', 'Демонстрационный вариант', 'unspecified', 'Сам жест и допустимые варианты ещё не заданы.', 'draft');

-- sign_variant_media
INSERT INTO app.sign_variant_media (variant_id, media_id, view_angle, position)
VALUES ('00000000-0000-4000-8000-000000000040', '00000000-0000-4000-8000-000000000020', 'front', 1);

-- phrasebook_entries
INSERT INTO app.phrasebook_entries (id, sign_language_id, slug, video_id, status)
VALUES ('00000000-0000-4000-8000-000000000041', 1, 'demo-hello', '00000000-0000-4000-8000-000000000021', 'draft');

-- phrasebook_localizations
INSERT INTO app.phrasebook_localizations (phrasebook_entry_id, locale_code, text)
VALUES ('00000000-0000-4000-8000-000000000041', 'ru', 'Привет!');
INSERT INTO app.phrasebook_localizations (phrasebook_entry_id, locale_code, text)
VALUES ('00000000-0000-4000-8000-000000000041', 'kk', 'Сәлем!');

-- dataset_versions
INSERT INTO app.dataset_versions (id, code, version, sign_language_id, manifest_uri, access_status, license_note)
VALUES ('00000000-0000-4000-8000-000000000050', 'slovo', 'demo-snapshot', 1, NULL, 'available', 'DEMO: статус со слов команды; реальную версию, manifest и условия нужно заполнить.');
INSERT INTO app.dataset_versions (id, code, version, sign_language_id, manifest_uri, access_status, license_note)
VALUES ('00000000-0000-4000-8000-000000000051', 'bukva', 'demo-snapshot', 1, NULL, 'available', 'DEMO: статус со слов команды; реальную версию, manifest и условия нужно заполнить.');
INSERT INTO app.dataset_versions (id, code, version, sign_language_id, manifest_uri, access_status, license_note)
VALUES ('00000000-0000-4000-8000-000000000052', 'fluentsigners-50', 'demo-snapshot', 2, NULL, 'pending', 'DEMO: статус со слов команды; реальную версию, manifest и условия нужно заполнить.');

-- model_releases
INSERT INTO app.model_releases (id, model_key, version, sign_language_id, task, artifact_id, runtime, input_schema, preprocessing, metrics, status)
VALUES ('00000000-0000-4000-8000-000000000060', 'rsl-words', '0.0.0-demo', 1, 'words', '00000000-0000-4000-8000-000000000022', 'onnx', '{"example_only":true,"shape":["batch",32,"features"]}'::jsonb, '{"example_only":true,"pipeline_version":"demo-v1"}'::jsonb, '{}'::jsonb, 'draft');
INSERT INTO app.model_releases (id, model_key, version, sign_language_id, task, artifact_id, runtime, input_schema, preprocessing, metrics, status)
VALUES ('00000000-0000-4000-8000-000000000061', 'rsl-letters', '0.0.0-demo', 1, 'letters', '00000000-0000-4000-8000-000000000023', 'onnx', '{"example_only":true,"shape":["batch",32,"features"]}'::jsonb, '{"example_only":true,"pipeline_version":"demo-v1"}'::jsonb, '{}'::jsonb, 'draft');

-- model_training_datasets
INSERT INTO app.model_training_datasets (model_release_id, dataset_version_id, split_role, split_manifest_uri)
VALUES ('00000000-0000-4000-8000-000000000060', '00000000-0000-4000-8000-000000000050', 'train', 'demo/manifests/slovo/train.jsonl');
INSERT INTO app.model_training_datasets (model_release_id, dataset_version_id, split_role, split_manifest_uri)
VALUES ('00000000-0000-4000-8000-000000000061', '00000000-0000-4000-8000-000000000051', 'train', 'demo/manifests/bukva/train.jsonl');

-- model_labels
INSERT INTO app.model_labels (model_release_id, class_index, sign_language_id, kind, sign_id)
VALUES ('00000000-0000-4000-8000-000000000060', 0, 1, 'word', '00000000-0000-4000-8000-000000000030');
INSERT INTO app.model_labels (model_release_id, class_index, sign_language_id, kind, sign_id)
VALUES ('00000000-0000-4000-8000-000000000060', 1, 1, 'word', '00000000-0000-4000-8000-000000000031');
INSERT INTO app.model_labels (model_release_id, class_index, sign_language_id, kind, sign_id)
VALUES ('00000000-0000-4000-8000-000000000060', 2, 1, 'word', '00000000-0000-4000-8000-000000000034');
INSERT INTO app.model_labels (model_release_id, class_index, sign_language_id, kind, sign_id)
VALUES ('00000000-0000-4000-8000-000000000060', 3, 1, 'background', NULL);
INSERT INTO app.model_labels (model_release_id, class_index, sign_language_id, kind, sign_id)
VALUES ('00000000-0000-4000-8000-000000000061', 0, 1, 'letter', '00000000-0000-4000-8000-000000000032');
INSERT INTO app.model_labels (model_release_id, class_index, sign_language_id, kind, sign_id)
VALUES ('00000000-0000-4000-8000-000000000061', 1, 1, 'letter', '00000000-0000-4000-8000-000000000033');
INSERT INTO app.model_labels (model_release_id, class_index, sign_language_id, kind, sign_id)
VALUES ('00000000-0000-4000-8000-000000000061', 2, 1, 'blank', NULL);

-- translation_sessions
INSERT INTO app.translation_sessions (id, user_id, history_consent_id, sign_language_id, text_locale, direction, input_mode, client_request_id, started_at, ended_at)
VALUES ('00000000-0000-4000-8000-000000000070', '00000000-0000-4000-8000-000000000001', '00000000-0000-4000-8000-000000000010', 1, 'ru', 'sign_to_text', 'paused', '00000000-0000-4000-8000-000000000170', '2026-10-11T09:00:00Z', '2026-10-11T09:01:00Z');
INSERT INTO app.translation_sessions (id, user_id, history_consent_id, sign_language_id, text_locale, direction, input_mode, client_request_id, started_at)
VALUES ('00000000-0000-4000-8000-000000000071', '00000000-0000-4000-8000-000000000001', '00000000-0000-4000-8000-000000000010', 1, 'kk', 'text_to_sign', 'text', '00000000-0000-4000-8000-000000000171', '2026-10-11T09:05:00Z');

-- translation_utterances
INSERT INTO app.translation_utterances (id, session_id, sign_language_id, position, system_text, final_text, rendering_method, renderer_version, status, revision)
VALUES ('00000000-0000-4000-8000-000000000080', '00000000-0000-4000-8000-000000000070', 1, 1, 'Меня зовут Анна', 'Меня зовут Анна.', 'rules', 'demo-rules-v1', 'confirmed', 2);
INSERT INTO app.translation_utterances (id, session_id, sign_language_id, position, system_text, final_text, rendering_method, status)
VALUES ('00000000-0000-4000-8000-000000000081', '00000000-0000-4000-8000-000000000070', 1, 2, NULL, NULL, 'gloss_display', 'needs_review');
INSERT INTO app.translation_utterances (id, session_id, sign_language_id, position, input_text, system_text, final_text, phrasebook_entry_id, rendering_method, status)
VALUES ('00000000-0000-4000-8000-000000000082', '00000000-0000-4000-8000-000000000071', 1, 1, 'Сәлем!', 'Сәлем!', 'Сәлем!', '00000000-0000-4000-8000-000000000041', 'phrasebook', 'confirmed');

-- utterance_items
INSERT INTO app.utterance_items (id, utterance_id, sign_language_id, position, kind, sign_id, spelling_group, display_text, start_ms, end_ms, model_release_id, model_class_index, confidence, source)
VALUES ('00000000-0000-4000-8000-000000000201', '00000000-0000-4000-8000-000000000080', 1, 1, 'word', '00000000-0000-4000-8000-000000000030', NULL, 'Я', 0, 700, '00000000-0000-4000-8000-000000000060', 0, 0.91, 'model');
INSERT INTO app.utterance_items (id, utterance_id, sign_language_id, position, kind, sign_id, spelling_group, display_text, start_ms, end_ms, model_release_id, model_class_index, confidence, source)
VALUES ('00000000-0000-4000-8000-000000000202', '00000000-0000-4000-8000-000000000080', 1, 2, 'word', '00000000-0000-4000-8000-000000000031', NULL, 'ИМЯ', 1200, 1900, '00000000-0000-4000-8000-000000000060', 1, 0.91, 'model');
INSERT INTO app.utterance_items (id, utterance_id, sign_language_id, position, kind, sign_id, spelling_group, display_text, start_ms, end_ms, model_release_id, model_class_index, confidence, source)
VALUES ('00000000-0000-4000-8000-000000000203', '00000000-0000-4000-8000-000000000080', 1, 3, 'letter', '00000000-0000-4000-8000-000000000032', 1, 'А', 2400, 3100, '00000000-0000-4000-8000-000000000061', 0, 0.91, 'model');
INSERT INTO app.utterance_items (id, utterance_id, sign_language_id, position, kind, sign_id, spelling_group, display_text, start_ms, end_ms, model_release_id, model_class_index, confidence, source)
VALUES ('00000000-0000-4000-8000-000000000204', '00000000-0000-4000-8000-000000000080', 1, 4, 'letter', '00000000-0000-4000-8000-000000000033', 1, 'Н', 3600, 4300, '00000000-0000-4000-8000-000000000061', 1, 0.91, 'model');
INSERT INTO app.utterance_items (id, utterance_id, sign_language_id, position, kind, sign_id, spelling_group, display_text, start_ms, end_ms, model_release_id, model_class_index, confidence, source)
VALUES ('00000000-0000-4000-8000-000000000205', '00000000-0000-4000-8000-000000000080', 1, 5, 'letter', '00000000-0000-4000-8000-000000000033', 1, 'Н', 4800, 5500, '00000000-0000-4000-8000-000000000061', 1, 0.91, 'model');
INSERT INTO app.utterance_items (id, utterance_id, sign_language_id, position, kind, sign_id, spelling_group, display_text, start_ms, end_ms, model_release_id, model_class_index, confidence, source)
VALUES ('00000000-0000-4000-8000-000000000206', '00000000-0000-4000-8000-000000000080', 1, 6, 'letter', '00000000-0000-4000-8000-000000000032', 1, 'А', 6000, 6700, '00000000-0000-4000-8000-000000000061', 0, 0.91, 'model');
INSERT INTO app.utterance_items (id, utterance_id, sign_language_id, position, kind, sign_id, display_text, start_ms, end_ms, model_release_id, model_class_index, confidence, source)
VALUES ('00000000-0000-4000-8000-000000000207', '00000000-0000-4000-8000-000000000081', 1, 1, 'unknown', NULL, '[не распознано]', 0, 1500, '00000000-0000-4000-8000-000000000060', NULL, 0.24, 'model');

-- translation_corrections
INSERT INTO app.translation_corrections (id, utterance_id, from_revision, previous_text, corrected_text)
VALUES ('00000000-0000-4000-8000-000000000090', '00000000-0000-4000-8000-000000000080', 1, 'Меня зовут Анна', 'Меня зовут Анна.');

-- data_requests
INSERT INTO app.data_requests (id, user_id, request_type, status, client_request_id)
VALUES ('00000000-0000-4000-8000-000000000100', '00000000-0000-4000-8000-000000000001', 'export', 'pending', '00000000-0000-4000-8000-000000000180');

-- Keep identity sequence above explicit reference IDs.
SELECT setval(pg_get_serial_sequence('app.sign_languages', 'id'), (SELECT max(id) FROM app.sign_languages));
COMMIT;
