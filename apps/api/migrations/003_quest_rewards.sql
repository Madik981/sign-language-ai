CREATE TABLE app.quest_rewards (
  user_id uuid NOT NULL REFERENCES app.users ON DELETE CASCADE,
  period text NOT NULL CHECK (period IN ('daily', 'weekly')),
  starts_on date NOT NULL,
  reward_id text NOT NULL,
  xp integer NOT NULL CHECK (xp > 0),
  earned_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, period, starts_on, reward_id),
  CHECK (
    (period = 'daily' AND reward_id IN ('daily-first', 'daily-pair', 'daily-all')) OR
    (period = 'weekly' AND reward_id IN ('weekly-lessons', 'weekly-days', 'weekly-all'))
  )
);

-- Reward existing successful activity too; amounts are the initial XP policy.
WITH activity AS (
  SELECT DISTINCT user_id, lesson_id,
    (created_at AT TIME ZONE 'Asia/Qyzylorda')::date AS day
  FROM app.learning_attempts
  WHERE passed AND created_at <= now()
), daily AS (
  SELECT user_id, day AS starts_on, count(DISTINCT lesson_id) AS lessons
  FROM activity GROUP BY user_id, day
), weekly AS (
  SELECT user_id, date_trunc('week', day::timestamp)::date AS starts_on,
    count(DISTINCT lesson_id) AS lessons, count(DISTINCT day) AS days
  FROM activity GROUP BY user_id, date_trunc('week', day::timestamp)::date
), awards AS (
  SELECT d.user_id, 'daily' AS period, d.starts_on, r.reward_id, r.xp
  FROM daily d CROSS JOIN LATERAL (VALUES
    ('daily-first', 10, d.lessons >= 1),
    ('daily-pair', 10, d.lessons >= 2),
    ('daily-all', 25, d.lessons >= 2)
  ) AS r(reward_id, xp, eligible) WHERE r.eligible
  UNION ALL
  SELECT w.user_id, 'weekly', w.starts_on, r.reward_id, r.xp
  FROM weekly w CROSS JOIN LATERAL (VALUES
    ('weekly-lessons', 30, w.lessons >= 3),
    ('weekly-days', 30, w.days >= 3),
    ('weekly-all', 75, w.lessons >= 3 AND w.days >= 3)
  ) AS r(reward_id, xp, eligible) WHERE r.eligible
)
INSERT INTO app.quest_rewards (user_id, period, starts_on, reward_id, xp)
SELECT user_id, period, starts_on, reward_id, xp FROM awards
ON CONFLICT DO NOTHING;
