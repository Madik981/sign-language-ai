CREATE TABLE app.gesture_lesson_runs (
  user_id uuid NOT NULL REFERENCES app.users ON DELETE CASCADE,
  lesson_id text NOT NULL REFERENCES app.lessons ON DELETE CASCADE,
  client_id uuid NOT NULL,
  lesson_version text NOT NULL,
  completed_steps integer NOT NULL DEFAULT 0 CHECK (completed_steps >= 0),
  PRIMARY KEY (user_id, lesson_id)
);

-- Letter hints follow Appendix 3 of the Russian Academy of Education teaching guide.
-- https://ikp-rao.ru/wp-content/uploads/2024/12/Obuchenie_zhestovomu_yazyku_detej_s_narusheniem_sluha_metodicheskoe_posobie2.pdf#page=34
UPDATE app.lessons
SET title = '{"ru":"Первые буквы на жестовом языке", "kk":"Ым тіліндегі алғашқы әріптер"}',
    description = '{"ru":"Покажите на камеру буквы «А», «Б» и «В» русского жестового языка", "kk":"Камераға орыс ым тіліндегі «А», «Б» және «В» әріптерін көрсетіңіз"}',
    duration = 3,
    version = 'alphabet-2',
    content = '{
      "kind":"gesture",
      "sign_language":"rsl",
      "steps":[
        {"sign_id":"bukva_0410","letter":"А","hint":{
          "ru":"Согните четыре пальца вместе. Большой палец направьте вверх.",
          "kk":"Төрт саусағыңызды бірге бүгіңіз. Бас бармағыңызды жоғары қаратыңыз."
        }},
        {"sign_id":"bukva_0411","letter":"Б","hint":{
          "ru":"Поднимите указательный палец вверх и согните остальные пальцы.",
          "kk":"Сұқ саусағыңызды жоғары көтеріп, қалған саусақтарыңызды бүгіңіз."
        }},
        {"sign_id":"bukva_0412","letter":"В","hint":{
          "ru":"Поверните ладонь к камере. Четыре пальца держите вместе и отведите большой в сторону.",
          "kk":"Алақаныңызды камераға қаратыңыз. Төрт саусағыңызды бірге ұстап, бас бармағыңызды шетке бұрыңыз."
        }}
      ]
    }'
WHERE id = 'alphabet-practice' AND version = 'alphabet-1';
