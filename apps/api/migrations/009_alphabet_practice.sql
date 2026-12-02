ALTER TABLE app.user_preferences ADD COLUMN rsl_alphabet_familiar boolean;

-- The description of «А» follows the Russian manual alphabet in Appendix 3.
-- https://ikp-rao.ru/wp-content/uploads/2024/12/Obuchenie_zhestovomu_yazyku_detej_s_narusheniem_sluha_metodicheskoe_posobie2.pdf#page=34
INSERT INTO app.lessons (id, position, title, description, duration, content, published, version)
VALUES (
  'alphabet-practice', 0,
  '{"ru":"Первая буква на жестовом языке", "kk":"Ым тіліндегі алғашқы әріп"}',
  '{"ru":"Покажите букву «А» из русского жестового языка и проверьте жест с камерой", "kk":"Орыс ым тіліндегі «А» әрпін көрсетіп, ымды камерамен тексеріңіз"}',
  2,
  '{
    "kind":"gesture",
    "sign_language":"rsl",
    "sign_id":"bukva_0410",
    "letter":"А",
    "hint":{
      "ru":"Поднимите кисть, согните четыре пальца и держите их вместе. Большой палец направьте вверх.",
      "kk":"Қолыңызды көтеріп, төрт саусағыңызды бүгіп, бірге ұстаңыз. Бас бармағыңызды жоғары қаратыңыз."
    }
  }',
  true, 'alphabet-1'
);
