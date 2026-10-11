-- Run after 011_seed_courses.sql. Test changes are rolled back.
BEGIN;
DO $$
BEGIN
    IF (SELECT count(*) FROM app.courses) <> 1 OR (SELECT count(*) FROM app.learning_attempts) <> 1 THEN
        RAISE EXCEPTION 'Optional seed is incomplete';
    END IF;
    BEGIN
        INSERT INTO app.exercises (lesson_id, sign_language_id, position, exercise_type, target_sign_id, target_phrasebook_entry_id)
        VALUES ('00000000-0000-4000-8000-000000000111',1,9,'produce_sign',
                '00000000-0000-4000-8000-000000000034','00000000-0000-4000-8000-000000000041');
        RAISE EXCEPTION 'Exercise accepted two incompatible targets';
    EXCEPTION WHEN check_violation THEN NULL;
    END;
    BEGIN
        UPDATE app.lesson_progress SET status = 'completed', completed_at = NULL;
        RAISE EXCEPTION 'Completed progress accepted without timestamp';
    EXCEPTION WHEN check_violation THEN NULL;
    END;
END;
$$;
ROLLBACK;
SELECT 'Course checks passed; test changes rolled back.' AS result;
