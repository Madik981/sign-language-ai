CREATE SCHEMA IF NOT EXISTS app;
CREATE TABLE app.users (
 id uuid PRIMARY KEY, email text NOT NULL UNIQUE, password_hash text NOT NULL,
 display_name text NOT NULL, role text NOT NULL DEFAULT 'learner' CHECK(role IN ('learner','editor','reviewer')),
 created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE app.user_preferences (
 user_id uuid PRIMARY KEY REFERENCES app.users ON DELETE CASCADE,
 ui_locale text NOT NULL DEFAULT 'ru' CHECK(ui_locale IN ('ru','kk')),
 output_locale text NOT NULL DEFAULT 'ru' CHECK(output_locale IN ('ru','kk')),
 sign_language text NOT NULL DEFAULT 'rsl' CHECK(sign_language IN ('rsl','krsl')),
 save_history boolean NOT NULL DEFAULT false,
 daily_goal integer NOT NULL DEFAULT 1 CHECK(daily_goal BETWEEN 1 AND 3)
);
CREATE TABLE app.auth_sessions (
 token_hash text PRIMARY KEY, user_id uuid NOT NULL REFERENCES app.users ON DELETE CASCADE,
 expires_at timestamptz NOT NULL, created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX ON app.auth_sessions(user_id);
CREATE TABLE app.consent_records (
 id uuid PRIMARY KEY, user_id uuid NOT NULL REFERENCES app.users ON DELETE CASCADE,
 purpose text NOT NULL CHECK(purpose IN ('history','cloud_processing','training')),
 policy_version text NOT NULL, granted_at timestamptz NOT NULL DEFAULT now(), revoked_at timestamptz
);
CREATE UNIQUE INDEX active_consent ON app.consent_records(user_id,purpose) WHERE revoked_at IS NULL;
CREATE TABLE app.signs (
 id text PRIMARY KEY, sign_language text NOT NULL CHECK(sign_language IN ('rsl','krsl')),
 kind text NOT NULL CHECK(kind IN ('word','letter','phrase')), category text NOT NULL,
 labels jsonb NOT NULL, description jsonb NOT NULL, version text NOT NULL,
 status text NOT NULL DEFAULT 'draft' CHECK(status IN ('draft','published')),
 video_url text, reviewed_by uuid REFERENCES app.users,
 CHECK(status <> 'published' OR (video_url IS NOT NULL AND reviewed_by IS NOT NULL))
);
CREATE TABLE app.translation_utterances (
 id uuid PRIMARY KEY, user_id uuid NOT NULL REFERENCES app.users ON DELETE CASCADE,
 client_id uuid NOT NULL, final_text text NOT NULL CHECK(length(final_text) BETWEEN 1 AND 4000),
 source text NOT NULL CHECK(source IN ('manual','recognition')),
 output_locale text NOT NULL CHECK(output_locale IN ('ru','kk')),
 sign_language text NOT NULL CHECK(sign_language IN ('rsl','krsl')),
 items jsonb NOT NULL DEFAULT '[]', model_version text, dictionary_version text NOT NULL,
 created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE(user_id,client_id)
);
CREATE INDEX ON app.translation_utterances(user_id,created_at DESC);
CREATE TABLE app.translation_corrections (
 id uuid PRIMARY KEY, utterance_id uuid NOT NULL REFERENCES app.translation_utterances ON DELETE CASCADE,
 previous_text text NOT NULL, corrected_text text NOT NULL, created_at timestamptz NOT NULL DEFAULT now()
);
CREATE FUNCTION app.require_history_consent() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 PERFORM 1 FROM app.user_preferences WHERE user_id=NEW.user_id AND save_history FOR UPDATE;
 IF NOT FOUND OR NOT EXISTS(SELECT 1 FROM app.consent_records WHERE user_id=NEW.user_id AND purpose='history' AND revoked_at IS NULL) THEN
  RAISE EXCEPTION 'history_consent_required' USING ERRCODE='42501';
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER history_consent BEFORE INSERT OR UPDATE ON app.translation_utterances FOR EACH ROW EXECUTE FUNCTION app.require_history_consent();
CREATE TABLE app.lessons (
 id text PRIMARY KEY, position integer NOT NULL UNIQUE, title jsonb NOT NULL,
 description jsonb NOT NULL, duration integer NOT NULL, content jsonb NOT NULL,
 published boolean NOT NULL DEFAULT false, version text NOT NULL
);
CREATE TABLE app.learning_attempts (
 id uuid PRIMARY KEY, user_id uuid NOT NULL REFERENCES app.users ON DELETE CASCADE,
 client_id uuid NOT NULL, lesson_id text NOT NULL REFERENCES app.lessons,
 score integer NOT NULL, total integer NOT NULL, passed boolean NOT NULL,
 lesson_version text NOT NULL, created_at timestamptz NOT NULL DEFAULT now(), UNIQUE(user_id,client_id)
);
CREATE TABLE app.lesson_progress (
 user_id uuid NOT NULL REFERENCES app.users ON DELETE CASCADE, lesson_id text NOT NULL REFERENCES app.lessons,
 completed_at timestamptz NOT NULL DEFAULT now(), xp integer NOT NULL DEFAULT 20,
 PRIMARY KEY(user_id,lesson_id)
);
