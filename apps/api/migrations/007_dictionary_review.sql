ALTER TABLE app.signs
  ADD COLUMN review_note text,
  ADD COLUMN reviewed_at timestamptz,
  ADD CONSTRAINT signs_review_note_draft CHECK (review_note IS NULL OR status = 'draft');

CREATE FUNCTION app.reset_deleted_user_reviews() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  UPDATE app.signs
  SET status = 'draft', reviewed_by = NULL, reviewed_at = NULL, revision = revision + 1
  WHERE reviewed_by = OLD.id;
  RETURN OLD;
END;
$$;

CREATE TRIGGER reset_deleted_user_reviews
  BEFORE DELETE ON app.users FOR EACH ROW EXECUTE FUNCTION app.reset_deleted_user_reviews();
