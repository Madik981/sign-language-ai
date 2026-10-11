-- Sign Language AI: proposed PostgreSQL 17+ schema.
-- Apply once to a new development database. No DROP, no automatic production changes.
-- SQL is the source of truth; sample content is deliberately unpublished.
-- OPTIONAL: apply only after 001_core.sql when starting the learning phase.
BEGIN;

CREATE TABLE app.courses (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    sign_language_id smallint NOT NULL,
    slug text NOT NULL UNIQUE,
    status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','published','archived')),
    UNIQUE (id, sign_language_id),
    FOREIGN KEY (sign_language_id) REFERENCES app.sign_languages (id) ON DELETE RESTRICT
);
COMMENT ON TABLE app.courses IS 'Будущие учебные курсы одного жестового языка.';
COMMENT ON COLUMN app.courses.id IS 'Идентификатор.';
COMMENT ON COLUMN app.courses.sign_language_id IS 'Жестовый язык; составной FK защищает соответствие курсу.';
COMMENT ON COLUMN app.courses.slug IS 'Ключ курса.';
COMMENT ON COLUMN app.courses.status IS 'Состояние публикации.';

CREATE TABLE app.course_localizations (
    course_id uuid NOT NULL,
    locale_code text NOT NULL,
    title text NOT NULL,
    description text,
    PRIMARY KEY (course_id, locale_code),
    FOREIGN KEY (course_id) REFERENCES app.courses (id) ON DELETE CASCADE,
    FOREIGN KEY (locale_code) REFERENCES app.locales (code) ON DELETE RESTRICT
);
COMMENT ON TABLE app.course_localizations IS 'Названия и описания курса на ru/kk.';
COMMENT ON COLUMN app.course_localizations.course_id IS 'Курс.';
COMMENT ON COLUMN app.course_localizations.locale_code IS 'Язык текста.';
COMMENT ON COLUMN app.course_localizations.title IS 'Название.';
COMMENT ON COLUMN app.course_localizations.description IS 'Описание.';

CREATE TABLE app.lessons (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    course_id uuid NOT NULL,
    sign_language_id smallint NOT NULL,
    position integer NOT NULL CHECK (position > 0),
    status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','published','archived')),
    UNIQUE (course_id, position),
    UNIQUE (id, sign_language_id),
    FOREIGN KEY (course_id, sign_language_id) REFERENCES app.courses (id, sign_language_id) ON DELETE CASCADE
);
COMMENT ON TABLE app.lessons IS 'Уроки курса с фиксированным порядком.';
COMMENT ON COLUMN app.lessons.id IS 'Идентификатор.';
COMMENT ON COLUMN app.lessons.course_id IS 'Курс.';
COMMENT ON COLUMN app.lessons.sign_language_id IS 'Жестовый язык; составной FK защищает соответствие курсу.';
COMMENT ON COLUMN app.lessons.position IS 'Порядок урока.';
COMMENT ON COLUMN app.lessons.status IS 'Состояние публикации.';

CREATE TABLE app.lesson_localizations (
    lesson_id uuid NOT NULL,
    locale_code text NOT NULL,
    title text NOT NULL,
    instructions text,
    PRIMARY KEY (lesson_id, locale_code),
    FOREIGN KEY (lesson_id) REFERENCES app.lessons (id) ON DELETE CASCADE,
    FOREIGN KEY (locale_code) REFERENCES app.locales (code) ON DELETE RESTRICT
);
COMMENT ON TABLE app.lesson_localizations IS 'Названия и краткие инструкции уроков.';
COMMENT ON COLUMN app.lesson_localizations.lesson_id IS 'Урок.';
COMMENT ON COLUMN app.lesson_localizations.locale_code IS 'Язык текста.';
COMMENT ON COLUMN app.lesson_localizations.title IS 'Название.';
COMMENT ON COLUMN app.lesson_localizations.instructions IS 'Инструкция.';

CREATE TABLE app.exercises (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    lesson_id uuid NOT NULL,
    sign_language_id smallint NOT NULL,
    position integer NOT NULL CHECK (position > 0),
    exercise_type text NOT NULL CHECK (exercise_type IN ('recognize_sign','produce_sign','produce_phrase')),
    target_sign_id uuid,
    target_phrasebook_entry_id uuid,
    UNIQUE (lesson_id, position),
    UNIQUE (id, sign_language_id),
    CHECK ((exercise_type IN ('recognize_sign','produce_sign') AND target_sign_id IS NOT NULL AND target_phrasebook_entry_id IS NULL) OR (exercise_type = 'produce_phrase' AND target_sign_id IS NULL AND target_phrasebook_entry_id IS NOT NULL)),
    FOREIGN KEY (lesson_id, sign_language_id) REFERENCES app.lessons (id, sign_language_id) ON DELETE CASCADE,
    FOREIGN KEY (target_sign_id, sign_language_id) REFERENCES app.signs (id, sign_language_id) ON DELETE RESTRICT,
    FOREIGN KEY (target_phrasebook_entry_id, sign_language_id) REFERENCES app.phrasebook_entries (id, sign_language_id) ON DELETE RESTRICT
);
COMMENT ON TABLE app.exercises IS 'Будущие задания на понимание/показ жеста либо целой фразы.';
COMMENT ON COLUMN app.exercises.id IS 'Идентификатор.';
COMMENT ON COLUMN app.exercises.lesson_id IS 'Урок.';
COMMENT ON COLUMN app.exercises.sign_language_id IS 'Жестовый язык; составной FK защищает соответствие курсу.';
COMMENT ON COLUMN app.exercises.position IS 'Порядок задания.';
COMMENT ON COLUMN app.exercises.exercise_type IS 'Тип задания.';
COMMENT ON COLUMN app.exercises.target_sign_id IS 'Ожидаемая словарная единица.';
COMMENT ON COLUMN app.exercises.target_phrasebook_entry_id IS 'Ожидаемая целая фраза.';

CREATE TABLE app.learning_attempts (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id uuid NOT NULL,
    exercise_id uuid NOT NULL,
    sign_language_id smallint NOT NULL,
    client_request_id uuid NOT NULL,
    outcome text NOT NULL CHECK (outcome IN ('accepted','rejected','uncertain')),
    model_release_id uuid,
    feedback_code text,
    duration_ms integer CHECK (duration_ms >= 0),
    created_at timestamptz NOT NULL DEFAULT now(),
    UNIQUE (user_id, client_request_id),
    FOREIGN KEY (user_id) REFERENCES app.users (id) ON DELETE CASCADE,
    FOREIGN KEY (exercise_id, sign_language_id) REFERENCES app.exercises (id, sign_language_id) ON DELETE RESTRICT,
    FOREIGN KEY (model_release_id, sign_language_id) REFERENCES app.model_releases (id, sign_language_id) ON DELETE RESTRICT
);
COMMENT ON TABLE app.learning_attempts IS 'Результаты будущего оценщика; уверенность классификатора сама по себе не доказывает правильность.';
COMMENT ON COLUMN app.learning_attempts.id IS 'Идентификатор.';
COMMENT ON COLUMN app.learning_attempts.user_id IS 'Ученик.';
COMMENT ON COLUMN app.learning_attempts.exercise_id IS 'Задание.';
COMMENT ON COLUMN app.learning_attempts.sign_language_id IS 'Жестовый язык; составной FK защищает соответствие курсу.';
COMMENT ON COLUMN app.learning_attempts.client_request_id IS 'Идемпотентность.';
COMMENT ON COLUMN app.learning_attempts.outcome IS 'Педагогическое решение оценщика.';
COMMENT ON COLUMN app.learning_attempts.model_release_id IS 'Версия использованной модели.';
COMMENT ON COLUMN app.learning_attempts.feedback_code IS 'Код проверенной подсказки, а не произвольный диагноз.';
COMMENT ON COLUMN app.learning_attempts.duration_ms IS 'Длительность попытки.';
COMMENT ON COLUMN app.learning_attempts.created_at IS 'Время попытки.';
CREATE INDEX learning_attempts_user_time_idx ON app.learning_attempts (user_id, created_at DESC);

CREATE TABLE app.lesson_progress (
    user_id uuid NOT NULL,
    lesson_id uuid NOT NULL,
    status text NOT NULL DEFAULT 'in_progress' CHECK (status IN ('in_progress','completed')),
    completed_at timestamptz,
    updated_at timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (user_id, lesson_id),
    CHECK ((status = 'completed' AND completed_at IS NOT NULL) OR (status = 'in_progress' AND completed_at IS NULL)),
    FOREIGN KEY (user_id) REFERENCES app.users (id) ON DELETE CASCADE,
    FOREIGN KEY (lesson_id) REFERENCES app.lessons (id) ON DELETE CASCADE
);
COMMENT ON TABLE app.lesson_progress IS 'Краткое состояние прохождения урока; пересчитывается из попыток по правилам курса.';
COMMENT ON COLUMN app.lesson_progress.user_id IS 'Ученик.';
COMMENT ON COLUMN app.lesson_progress.lesson_id IS 'Урок.';
COMMENT ON COLUMN app.lesson_progress.status IS 'Состояние.';
COMMENT ON COLUMN app.lesson_progress.completed_at IS 'Время выполнения критериев урока.';
COMMENT ON COLUMN app.lesson_progress.updated_at IS 'Обновляется триггером.';
CREATE TRIGGER touch_updated_at BEFORE UPDATE ON app.lesson_progress FOR EACH ROW EXECUTE FUNCTION app.touch_updated_at();


COMMIT;
