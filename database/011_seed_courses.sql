-- OPTIONAL DEMONSTRATION DATA. Requires 002_courses.sql and 010_seed_core.sql.
BEGIN;

-- courses
INSERT INTO app.courses (id, sign_language_id, slug, status)
VALUES ('00000000-0000-4000-8000-000000000110', 1, 'demo-rsl-intro', 'draft');

-- course_localizations
INSERT INTO app.course_localizations (course_id, locale_code, title, description)
VALUES ('00000000-0000-4000-8000-000000000110', 'ru', 'Знакомство — демо', 'Будущий курс, содержание не проверено.');
INSERT INTO app.course_localizations (course_id, locale_code, title, description)
VALUES ('00000000-0000-4000-8000-000000000110', 'kk', 'Танысу — демо', 'Тексеруді қажет ететін мысал.');

-- lessons
INSERT INTO app.lessons (id, course_id, sign_language_id, position, status)
VALUES ('00000000-0000-4000-8000-000000000111', '00000000-0000-4000-8000-000000000110', 1, 1, 'draft');

-- lesson_localizations
INSERT INTO app.lesson_localizations (lesson_id, locale_code, title, instructions)
VALUES ('00000000-0000-4000-8000-000000000111', 'ru', 'Приветствие', 'Демонстрационный текст будущего задания.');
INSERT INTO app.lesson_localizations (lesson_id, locale_code, title, instructions)
VALUES ('00000000-0000-4000-8000-000000000111', 'kk', 'Сәлемдесу', 'Үлгі нұсқаулық.');

-- exercises
INSERT INTO app.exercises (id, lesson_id, sign_language_id, position, exercise_type, target_sign_id)
VALUES ('00000000-0000-4000-8000-000000000112', '00000000-0000-4000-8000-000000000111', 1, 1, 'produce_sign', '00000000-0000-4000-8000-000000000034');

-- learning_attempts
INSERT INTO app.learning_attempts (id, user_id, exercise_id, sign_language_id, client_request_id, outcome, model_release_id, feedback_code, duration_ms)
VALUES ('00000000-0000-4000-8000-000000000113', '00000000-0000-4000-8000-000000000001', '00000000-0000-4000-8000-000000000112', 1, '00000000-0000-4000-8000-000000000181', 'uncertain', '00000000-0000-4000-8000-000000000060', 'demo_repeat_with_hands_visible', 2400);

-- lesson_progress
INSERT INTO app.lesson_progress (user_id, lesson_id, status)
VALUES ('00000000-0000-4000-8000-000000000001', '00000000-0000-4000-8000-000000000111', 'in_progress');

COMMIT;
