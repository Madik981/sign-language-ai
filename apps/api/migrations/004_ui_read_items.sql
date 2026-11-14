CREATE TABLE app.ui_read_items (
  user_id uuid NOT NULL REFERENCES app.users ON DELETE CASCADE,
  item_key text NOT NULL CHECK (length(item_key) BETWEEN 1 AND 120),
  read_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, item_key)
);
