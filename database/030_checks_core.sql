-- Run after 010_seed_core.sql on a development database.
-- All changes, helper functions and test deletions are rolled back.
BEGIN;
CREATE FUNCTION pg_temp.expect_rejected(statement text, expected_state text)
RETURNS void LANGUAGE plpgsql AS $$
BEGIN
    BEGIN
        EXECUTE statement;
    EXCEPTION WHEN OTHERS THEN
        IF SQLSTATE = expected_state THEN RETURN; END IF;
        RAISE EXCEPTION 'Expected SQLSTATE %, received %: %', expected_state, SQLSTATE, SQLERRM;
    END;
    RAISE EXCEPTION 'Statement unexpectedly succeeded: %', statement;
END;
$$;

DO $$
DECLARE letters text;
BEGIN
    SELECT string_agg(display_text, '' ORDER BY position) INTO letters
    FROM app.utterance_items WHERE utterance_id = '00000000-0000-4000-8000-000000000080' AND kind = 'letter';
    IF letters IS DISTINCT FROM 'АННА' THEN
        RAISE EXCEPTION 'Repeated letters were lost: %', letters;
    END IF;
END;
$$;

-- Duplicate position, but repeated values at different positions are legal.
SELECT pg_temp.expect_rejected($q$
INSERT INTO app.utterance_items (utterance_id, sign_language_id, position, kind, sign_id, source)
VALUES ('00000000-0000-4000-8000-000000000080',1,1,'word','00000000-0000-4000-8000-000000000030','manual')
$q$, '23505');

-- Invalid confidence and time intervals.
SELECT pg_temp.expect_rejected($q$
UPDATE app.utterance_items SET confidence = 1.2 WHERE id = '00000000-0000-4000-8000-000000000201'
$q$, '23514');
SELECT pg_temp.expect_rejected($q$
UPDATE app.utterance_items SET end_ms = start_ms - 1 WHERE id = '00000000-0000-4000-8000-000000000202'
$q$, '23514');

-- Kind mismatch: a letter is not a word entry.
SELECT pg_temp.expect_rejected($q$
INSERT INTO app.utterance_items (utterance_id, sign_language_id, position, kind, sign_id, source)
VALUES ('00000000-0000-4000-8000-000000000080',1,99,'word','00000000-0000-4000-8000-000000000032','manual')
$q$, '23503');

-- Accepted class 0 cannot silently refer to sign NAME (class 1).
SELECT pg_temp.expect_rejected($q$
UPDATE app.utterance_items SET sign_id = '00000000-0000-4000-8000-000000000031'
WHERE id = '00000000-0000-4000-8000-000000000201'
$q$, '23503');

-- A KRSL sign cannot be attached to an RSL model label.
INSERT INTO app.signs (id, sign_language_id, slug, kind)
VALUES ('00000000-0000-4000-8000-000000000900',2,'temporary-test-only','word');
SELECT pg_temp.expect_rejected($q$
INSERT INTO app.model_labels (model_release_id, class_index, sign_language_id, kind, sign_id)
VALUES ('00000000-0000-4000-8000-000000000060',99,1,'word','00000000-0000-4000-8000-000000000900')
$q$, '23503');

-- Another user's consent and a different purpose cannot authorize history.
SELECT pg_temp.expect_rejected($q$
INSERT INTO app.translation_sessions (user_id, history_consent_id, sign_language_id, text_locale, direction, input_mode, client_request_id)
VALUES ('00000000-0000-4000-8000-000000000002','00000000-0000-4000-8000-000000000010',1,'ru','sign_to_text','paused',gen_random_uuid())
$q$, '23514');
SELECT pg_temp.expect_rejected($q$
INSERT INTO app.translation_sessions (user_id, history_consent_id, sign_language_id, text_locale, direction, input_mode, client_request_id)
VALUES ('00000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000011',1,'ru','sign_to_text','paused',gen_random_uuid())
$q$, '23514');

-- Turning history off blocks writes even to an existing session.
UPDATE app.user_preferences SET save_history = false WHERE user_id = '00000000-0000-4000-8000-000000000001';
SELECT pg_temp.expect_rejected($q$
UPDATE app.translation_utterances SET final_text = 'blocked' WHERE id = '00000000-0000-4000-8000-000000000080'
$q$, '23514');
UPDATE app.user_preferences SET save_history = true WHERE user_id = '00000000-0000-4000-8000-000000000001';

-- Revoked consent also blocks new child writes.
UPDATE app.consent_records SET revoked_at = granted_at + interval '1 second' WHERE id = '00000000-0000-4000-8000-000000000010';
SELECT pg_temp.expect_rejected($q$
UPDATE app.utterance_items SET display_text = 'blocked' WHERE id = '00000000-0000-4000-8000-000000000201'
$q$, '23514');
UPDATE app.consent_records SET revoked_at = NULL WHERE id = '00000000-0000-4000-8000-000000000010';

-- A used model cannot be deleted along with its class map.
SELECT pg_temp.expect_rejected($q$
DELETE FROM app.model_releases WHERE id = '00000000-0000-4000-8000-000000000060'
$q$, '23503');

-- Delete the owner: all personal history/preferences/consents must disappear.
-- Referenced dictionary and model records remain.
DELETE FROM app.users WHERE id = '00000000-0000-4000-8000-000000000001';
DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM app.translation_sessions WHERE user_id = '00000000-0000-4000-8000-000000000001')
       OR EXISTS (SELECT 1 FROM app.translation_utterances)
       OR EXISTS (SELECT 1 FROM app.utterance_items)
       OR EXISTS (SELECT 1 FROM app.translation_corrections)
       OR EXISTS (SELECT 1 FROM app.consent_records WHERE user_id = '00000000-0000-4000-8000-000000000001')
       OR EXISTS (SELECT 1 FROM app.data_requests WHERE user_id = '00000000-0000-4000-8000-000000000001') THEN
        RAISE EXCEPTION 'Personal data cascade is incomplete';
    END IF;
    IF NOT EXISTS (SELECT 1 FROM app.model_releases WHERE id = '00000000-0000-4000-8000-000000000060') THEN
        RAISE EXCEPTION 'Model was unexpectedly deleted';
    END IF;
END;
$$;
ROLLBACK;
SELECT 'Core checks passed; test changes rolled back.' AS result;
