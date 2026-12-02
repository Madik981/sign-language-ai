ALTER TABLE app.users DROP CONSTRAINT users_role_check;
ALTER TABLE app.users ADD CONSTRAINT users_role_check
  CHECK (role IN ('learner', 'editor', 'reviewer', 'admin'));
