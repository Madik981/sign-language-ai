# Рабочая схема PostgreSQL · Qolym

13 прикладных таблиц схемы `app`. Диаграмма сверена с каталогом PostgreSQL после применения [миграций 001–012](../apps/api/migrations). Служебный журнал `public.signa_migrations` хранит имена миграций и время применения отдельно.

```mermaid
erDiagram
    users ||--o{ auth_sessions : user_id
    users ||--o{ consent_records : user_id
    users ||--o{ gesture_lesson_runs : user_id
    lessons ||--o{ gesture_lesson_runs : lesson_id
    users ||--o{ learning_attempts : user_id
    lessons ||--o{ learning_attempts : lesson_id
    users ||--o{ lesson_progress : user_id
    lessons ||--o{ lesson_progress : lesson_id
    users ||--o{ quest_rewards : user_id
    users |o--o{ signs : reviewed_by
    translation_utterances ||--o{ translation_corrections : utterance_id
    users ||--o{ translation_utterances : user_id
    users ||--o{ ui_read_items : user_id
    users ||--o| user_preferences : user_id
```

PK, составные ключи, FK и поля доступны в [PlantUML](database_schema.puml) и [diagrams.net](database_schema.drawio). Для сообщения уникальна пара `(user_id, client_id)`. Согласие на историю контролируют API и триггер БД. Исправления удаляются вместе с сообщением. При удалении проверяющего его опубликованные карточки возвращаются в черновики.

## Архив проектирования · октябрь 2026

Ниже сохранена исходная модель из 28 предложенных таблиц для сравнения с текущей системой. [Примеры исходного проекта](DATABASE_EXAMPLES.md).

## 1. Основные решения

1. **Язык жестов и язык текста разделены.** `sign_languages` содержит RSL/KRSL как внутренние коды проекта. `locales` — `ru`/`kk`. Казахская локализация жеста РЖЯ не делает его жестом KRSL.
2. **Буквы и словесные жесты находятся в одном словаре с разным типом.** Метки конкретной модели вынесены в `model_labels`. Номер класса 0 одной модели не равен классу 0 другой.
3. **Сессия → высказывания → упорядоченные элементы.** Буква хранится отдельным элементом; одинаковые соседние буквы разрешены. `spelling_group` объединяет буквы одного дактильного слова.
4. **Глоссы и перевод различаются.** `system_text` — исходное предложение системы, `final_text` — текущий исправленный результат. `rendering_method` показывает, применялись ли правила, разговорник или только отображение меток.
5. **История добровольная.** Когда она выключена, поток, промежуточные гипотезы и готовый текст можно держать в памяти клиента/сервиса. Четыре таблицы истории имеют триггер проверки настройки и неотозванного согласия владельца.
6. **Видео и модели — файлы.** PostgreSQL хранит ключи, контрольные суммы и метаданные. Кадры, тензоры, landmarks на каждом шаге и большие обучающие выборки не записываются в SQL.
7. **Неизменяемые выпущенные версии.** После валидации модель, preprocessing, label map и словарные идентификаторы нельзя переиспользовать для другого смысла. Изменение создаёт новый release; контроль выпуска реализуется в NestJS.
8. **Простой запуск.** Одна схема `app`, обычные таблицы, UUID для продуктовых сущностей, `timestamptz` для времени, `text + CHECK` для перечислений. Дополнительные расширения не обязательны.

Ограничения ссылочной целостности и составные внешние ключи применены по [документации PostgreSQL](https://www.postgresql.org/docs/17/ddl-constraints.html). Составные FK не дают привязать букву другого типа/языка или чужой индекс класса к принятому предсказанию. Поэтому некоторые дочерние таблицы повторяют `sign_language_id`; значение не независимо и связано ограничением.

## 2. Обзор связей

Ниже упрощённая схема основных связей; полный UML включает все 28 таблиц и поля.

```mermaid
erDiagram
    users ||--o| user_preferences : has
    users ||--o{ consent_records : grants
    users ||--o{ translation_sessions : owns
    translation_sessions ||--o{ translation_utterances : contains
    translation_utterances ||--o{ utterance_items : orders
    translation_utterances ||--o{ translation_corrections : tracks
    sign_languages ||--o{ signs : defines
    signs ||--o{ sign_localizations : describes
    signs ||--o{ sign_variants : permits
    model_releases ||--o{ model_labels : maps
    signs o|--o{ model_labels : identifies
    model_releases o|--o{ utterance_items : predicts
    signs o|--o{ utterance_items : references
```

## 3. Все таблицы

| Таблица | Назначение | Этап |
|---|---|---|
| [`locales`](#locales) | Языки текстового интерфейса и локализаций. | Переводчик |
| [`sign_languages`](#sign-languages) | Жестовые языки, независимо от языка текста. | Переводчик |
| [`users`](#users) | Профиль пользователя; исходные пароли не хранятся. | Переводчик |
| [`user_preferences`](#user-preferences) | Настройки пользователя; история по умолчанию выключена. | Переводчик |
| [`consent_records`](#consent-records) | Версионированные предоставленные согласия с возможностью отзыва. | Переводчик |
| [`media_assets`](#media-assets) | Метаданные файлов в объектном хранилище; не сами видео и веса. | Переводчик |
| [`signs`](#signs) | Словарные единицы: словесный жест или буква конкретного жестового языка. | Переводчик |
| [`sign_localizations`](#sign-localizations) | Значение жеста на ru/kk; не доказательство поддержки другого жестового языка. | Переводчик |
| [`sign_variants`](#sign-variants) | Варианты исполнения одной словарной единицы. | Переводчик |
| [`sign_variant_media`](#sign-variant-media) | Связь вариантов с эталонными видео и ракурсами. | Переводчик |
| [`phrasebook_entries`](#phrasebook-entries) | Поддерживаемые целые фразы с проверяемым видео для текст → жесты. | Переводчик |
| [`phrasebook_localizations`](#phrasebook-localizations) | Текстовые эквиваленты целых фраз. | Переводчик |
| [`dataset_versions`](#dataset-versions) | Происхождение данных моделей; без построчного копирования видеокорпусов в БД. | Переводчик |
| [`model_releases`](#model-releases) | Неизменяемая после выпуска версия распознавателя, его входов и конфигурации. | Переводчик |
| [`model_training_datasets`](#model-training-datasets) | M:N между моделью и версиями датасетов с ролью и конкретным split. | Переводчик |
| [`model_labels`](#model-labels) | Версионированное соответствие номера выхода модели словарной единице. | Переводчик |
| [`translation_sessions`](#translation-sessions) | Только сохранённые сессии по согласию; временный live-поток в памяти. | Переводчик |
| [`translation_utterances`](#translation-utterances) | Одно высказывание в сессии: исходный текст, системный вариант и подтверждённый результат. | Переводчик |
| [`utterance_items`](#utterance-items) | Упорядоченные подтверждённые элементы; одинаковые буквы могут повторяться. | Переводчик |
| [`translation_corrections`](#translation-corrections) | История пользовательских исправлений текста в одной транзакции с изменением результата. | Переводчик |
| [`data_requests`](#data-requests) | Запросы пользователя на экспорт/удаление; обработка отдельным кодом backend. | Переводчик |
| [`courses`](#courses) | Будущие учебные курсы одного жестового языка. | Курсы |
| [`course_localizations`](#course-localizations) | Названия и описания курса на ru/kk. | Курсы |
| [`lessons`](#lessons) | Уроки курса с фиксированным порядком. | Курсы |
| [`lesson_localizations`](#lesson-localizations) | Названия и краткие инструкции уроков. | Курсы |
| [`exercises`](#exercises) | Будущие задания на понимание/показ жеста либо целой фразы. | Курсы |
| [`learning_attempts`](#learning-attempts) | Результаты будущего оценщика; уверенность классификатора сама по себе не доказывает правильность. | Курсы |
| [`lesson_progress`](#lesson-progress) | Краткое состояние прохождения урока; пересчитывается из попыток по правилам курса. | Курсы |

## 4. Поля, ключи и ограничения

Типы и ограничения ниже соответствуют SQL. `NULL` означает отсутствие значения, а не пустую строку или ноль. Значения по умолчанию и комментарии колонок также находятся в миграциях. Буквы и прочий текст хранятся в UTF-8. UUID не являются механизмом авторизации.

### Справочники

<a id="locales"></a>

#### `locales`

Языки текстового интерфейса и локализаций.

| Поле | Тип | NULL | Назначение |
|---|---|---|---|
| `code` **PK** | `text` | Нет | Внутренний код текстового языка. |
| `name` | `text` | Нет | Название языка. |

<a id="sign-languages"></a>

#### `sign_languages`

Жестовые языки, независимо от языка текста.

| Поле | Тип | NULL | Назначение |
|---|---|---|---|
| `id` **PK** | `smallint` | Нет | Небольшой ID справочника. |
| `code` | `text` | Нет | Код проекта rsl/krsl; не заявление об ISO-коде. |
| `name` | `text` | Нет | Название жестового языка. |
| `notes` | `text` | Да | Покрытие и замечания. |

### Пользователи и согласия

<a id="users"></a>

#### `users`

Профиль пользователя; исходные пароли не хранятся.

| Поле | Тип | NULL | Назначение |
|---|---|---|---|
| `id` **PK** | `uuid` | Нет | Идентификатор записи. |
| `email` | `text` | Нет | Нормализованный адрес; полная проверка и подтверждение в NestJS. |
| `password_hash` | `text` | Да | Хеш пароля; NULL у демонстрационных/неактивных учётных записей. |
| `display_name` | `text` | Нет | Имя в приложении. |
| `role` | `text` | Нет | Роль; права проверяет backend. |
| `email_verified_at` | `timestamptz` | Да | Время подтверждения email. |
| `created_at` | `timestamptz` | Нет | Время создания. |
| `updated_at` | `timestamptz` | Нет | Время изменения; обновляется триггером. |

<a id="user-preferences"></a>

#### `user_preferences`

Настройки пользователя; история по умолчанию выключена.

| Поле | Тип | NULL | Назначение |
|---|---|---|---|
| `user_id` **PK** | `uuid` | Нет | Владелец настроек. |
| `ui_locale` | `text` | Нет | Язык интерфейса. |
| `preferred_sign_language_id` | `smallint` | Да | Предпочитаемый жестовый язык. |
| `save_history` | `boolean` | Нет | Разрешено ли сохранять новые результаты; вместе с действующим согласием. |
| `updated_at` | `timestamptz` | Нет | Время изменения; обновляется триггером. |

Связи:

- `(user_id) → users(id)`; удаление родителя: `CASCADE`.
- `(ui_locale) → locales(code)`; удаление родителя: `RESTRICT`.
- `(preferred_sign_language_id) → sign_languages(id)`; удаление родителя: `RESTRICT`.

<a id="consent-records"></a>

#### `consent_records`

Версионированные предоставленные согласия с возможностью отзыва.

| Поле | Тип | NULL | Назначение |
|---|---|---|---|
| `id` **PK** | `uuid` | Нет | Идентификатор записи. |
| `user_id` | `uuid` | Нет | Пользователь. |
| `purpose` | `text` | Нет | Отдельная цель согласия. |
| `policy_version` | `text` | Нет | Версия показанного текста. |
| `granted_at` | `timestamptz` | Нет | Время предоставления. |
| `revoked_at` | `timestamptz` | Да | Время отзыва; NULL означает не отозвано. |

Ограничения:

- `UNIQUE (user_id, id)`.
- `CHECK (revoked_at IS NULL OR revoked_at >= granted_at)`.

Связи:

- `(user_id) → users(id)`; удаление родителя: `CASCADE`.

<a id="data-requests"></a>

#### `data_requests`

Запросы пользователя на экспорт/удаление; обработка отдельным кодом backend.

| Поле | Тип | NULL | Назначение |
|---|---|---|---|
| `id` **PK** | `uuid` | Нет | Идентификатор записи. |
| `user_id` | `uuid` | Нет | Владелец запроса. |
| `request_type` | `text` | Нет | Действие. |
| `status` | `text` | Нет | Состояние исполнения. |
| `client_request_id` | `uuid` | Нет | Защита от дублей. |
| `error_code` | `text` | Да | Код ошибки без приватного содержимого. |
| `created_at` | `timestamptz` | Нет | Время создания. |
| `finished_at` | `timestamptz` | Да | Время завершения. |

Ограничения:

- `UNIQUE (user_id, client_request_id)`.
- `CHECK ((status IN ('pending','processing') AND finished_at IS NULL) OR (status IN ('completed','failed') AND finished_at IS NOT NULL))`.
- `CHECK (finished_at IS NULL OR finished_at >= created_at)`.

Связи:

- `(user_id) → users(id)`; удаление родителя: `CASCADE`.

### Словарь и медиа

<a id="media-assets"></a>

#### `media_assets`

Метаданные файлов в объектном хранилище; не сами видео и веса.

| Поле | Тип | NULL | Назначение |
|---|---|---|---|
| `id` **PK** | `uuid` | Нет | Идентификатор записи. |
| `object_key` | `text` | Нет | Ключ файла; подписанный URL формируется при выдаче. |
| `kind` | `text` | Нет | Назначение файла. |
| `mime_type` | `text` | Нет | MIME-тип. |
| `byte_size` | `bigint` | Да | Размер после загрузки. |
| `sha256` | `text` | Да | Контрольная сумма реального файла; NULL у заглушек. |
| `duration_ms` | `integer` | Да | Длительность видео. |
| `status` | `text` | Нет | Готовность файла. |
| `license_note` | `text` | Да | Условия использования конкретного файла. |
| `attribution` | `text` | Да | Авторство и источник. |
| `created_at` | `timestamptz` | Нет | Время создания. |

Ограничения:

- `CHECK (kind = 'video' OR duration_ms IS NULL)`.
- `CHECK (status <> 'ready' OR (byte_size IS NOT NULL AND sha256 IS NOT NULL))`.

<a id="signs"></a>

#### `signs`

Словарные единицы: словесный жест или буква конкретного жестового языка.

| Поле | Тип | NULL | Назначение |
|---|---|---|---|
| `id` **PK** | `uuid` | Нет | Идентификатор записи. |
| `sign_language_id` | `smallint` | Нет | Жестовый язык; дублируется в дочерних строках для составных FK. |
| `slug` | `text` | Нет | Стабильный внутренний ключ, не перевод. |
| `kind` | `text` | Нет | Тип единицы. |
| `notation` | `text` | Да | Символ для дактильной буквы; word не обязан соответствовать одному слову текста. |
| `status` | `text` | Нет | Состояние контента; публикация после проверки специалистом. |
| `created_at` | `timestamptz` | Нет | Время создания. |
| `updated_at` | `timestamptz` | Нет | Время изменения; обновляется триггером. |

Ограничения:

- `UNIQUE (sign_language_id, slug)`.
- `UNIQUE (id, sign_language_id)`.
- `UNIQUE (id, sign_language_id, kind)`.
- `CHECK ((kind = 'letter' AND notation IS NOT NULL AND btrim(notation) <> '') OR (kind = 'word' AND notation IS NULL))`.

Связи:

- `(sign_language_id) → sign_languages(id)`; удаление родителя: `RESTRICT`.

<a id="sign-localizations"></a>

#### `sign_localizations`

Значение жеста на ru/kk; не доказательство поддержки другого жестового языка.

| Поле | Тип | NULL | Назначение |
|---|---|---|---|
| `sign_id` **PK** | `uuid` | Нет | Словарная единица. |
| `locale_code` **PK** | `text` | Нет | Язык текста. |
| `term` | `text` | Нет | Основное текстовое обозначение. |
| `description` | `text` | Да | Пояснение смысла/употребления. |
| `aliases` | `text[]` | Нет | Небольшой список синонимов; не список классов ML. |

Ограничения:

- `PRIMARY KEY (sign_id, locale_code)`.

Связи:

- `(sign_id) → signs(id)`; удаление родителя: `CASCADE`.
- `(locale_code) → locales(code)`; удаление родителя: `RESTRICT`.

<a id="sign-variants"></a>

#### `sign_variants`

Варианты исполнения одной словарной единицы.

| Поле | Тип | NULL | Назначение |
|---|---|---|---|
| `id` **PK** | `uuid` | Нет | Идентификатор записи. |
| `sign_id` | `uuid` | Нет | Жест или буква. |
| `name` | `text` | Нет | Название варианта. |
| `handedness` | `text` | Нет | Участие/ведущая рука по разметке; не правило допустимого зеркалирования. |
| `description` | `text` | Да | Отличия и область употребления. |
| `status` | `text` | Нет | Состояние контента; публикация после проверки специалистом. |

Ограничения:

- `UNIQUE (sign_id, name)`.

Связи:

- `(sign_id) → signs(id)`; удаление родителя: `CASCADE`.

<a id="sign-variant-media"></a>

#### `sign_variant_media`

Связь вариантов с эталонными видео и ракурсами.

| Поле | Тип | NULL | Назначение |
|---|---|---|---|
| `variant_id` **PK** | `uuid` | Нет | Вариант исполнения. |
| `media_id` **PK** | `uuid` | Нет | Файл видео. |
| `view_angle` | `text` | Нет | Ракурс. |
| `position` | `integer` | Нет | Порядок показа. |

Ограничения:

- `PRIMARY KEY (variant_id, media_id)`.
- `UNIQUE (variant_id, position)`.

Связи:

- `(variant_id) → sign_variants(id)`; удаление родителя: `CASCADE`.
- `(media_id) → media_assets(id)`; удаление родителя: `RESTRICT`.

<a id="phrasebook-entries"></a>

#### `phrasebook_entries`

Поддерживаемые целые фразы с проверяемым видео для текст → жесты.

| Поле | Тип | NULL | Назначение |
|---|---|---|---|
| `id` **PK** | `uuid` | Нет | Идентификатор записи. |
| `sign_language_id` | `smallint` | Нет | Жестовый язык; дублируется в дочерних строках для составных FK. |
| `slug` | `text` | Нет | Ключ фразы внутри жестового языка. |
| `video_id` | `uuid` | Да | Видео полного исполнения; NULL у черновика. |
| `status` | `text` | Нет | Состояние контента; публикация после проверки специалистом. |
| `created_at` | `timestamptz` | Нет | Время создания. |

Ограничения:

- `UNIQUE (sign_language_id, slug)`.
- `UNIQUE (id, sign_language_id)`.
- `CHECK (status <> 'published' OR video_id IS NOT NULL)`.

Связи:

- `(sign_language_id) → sign_languages(id)`; удаление родителя: `RESTRICT`.
- `(video_id) → media_assets(id)`; удаление родителя: `RESTRICT`.

<a id="phrasebook-localizations"></a>

#### `phrasebook_localizations`

Текстовые эквиваленты целых фраз.

| Поле | Тип | NULL | Назначение |
|---|---|---|---|
| `phrasebook_entry_id` **PK** | `uuid` | Нет | Фраза. |
| `locale_code` **PK** | `text` | Нет | Язык текста. |
| `text` | `text` | Нет | Проверяемый перевод смысла. |

Ограничения:

- `PRIMARY KEY (phrasebook_entry_id, locale_code)`.

Связи:

- `(phrasebook_entry_id) → phrasebook_entries(id)`; удаление родителя: `CASCADE`.
- `(locale_code) → locales(code)`; удаление родителя: `RESTRICT`.

### Модели и происхождение данных

<a id="dataset-versions"></a>

#### `dataset_versions`

Происхождение данных моделей; без построчного копирования видеокорпусов в БД.

| Поле | Тип | NULL | Назначение |
|---|---|---|---|
| `id` **PK** | `uuid` | Нет | Идентификатор записи. |
| `code` | `text` | Нет | Название корпуса. |
| `version` | `text` | Нет | Зафиксированная версия/снимок. |
| `sign_language_id` | `smallint` | Нет | Жестовый язык; дублируется в дочерних строках для составных FK. |
| `manifest_uri` | `text` | Да | Путь к версионированному manifest; не ссылка для публичной раздачи. |
| `manifest_sha256` | `text` | Да | Хеш manifest. |
| `access_status` | `text` | Нет | Статус доступа команды. |
| `license_note` | `text` | Да | Условия и ограничения; проверяются до использования. |

Ограничения:

- `UNIQUE (code, version)`.

Связи:

- `(sign_language_id) → sign_languages(id)`; удаление родителя: `RESTRICT`.

<a id="model-releases"></a>

#### `model_releases`

Неизменяемая после выпуска версия распознавателя, его входов и конфигурации.

| Поле | Тип | NULL | Назначение |
|---|---|---|---|
| `id` **PK** | `uuid` | Нет | Идентификатор записи. |
| `model_key` | `text` | Нет | Семейство/назначение модели. |
| `version` | `text` | Нет | Версия внутри семейства. |
| `sign_language_id` | `smallint` | Нет | Жестовый язык; дублируется в дочерних строках для составных FK. |
| `task` | `text` | Нет | Тип распознавания. |
| `artifact_id` | `uuid` | Да | Файл модели; NULL допустим у черновика. |
| `runtime` | `text` | Нет | Runtime артефакта. |
| `input_schema` | `jsonb` | Нет | Форма/порядок входных тензоров. |
| `preprocessing` | `jsonb` | Нет | Нормализация, кадры, зеркальность и версия кода. |
| `metrics` | `jsonb` | Нет | Измеренные метрики с описанием split; пусто до эксперимента. |
| `status` | `text` | Нет | Стадия выпуска. |
| `created_at` | `timestamptz` | Нет | Время создания. |

Ограничения:

- `UNIQUE (model_key, version)`.
- `UNIQUE (id, sign_language_id)`.
- `CHECK (status = 'draft' OR artifact_id IS NOT NULL)`.

Связи:

- `(sign_language_id) → sign_languages(id)`; удаление родителя: `RESTRICT`.
- `(artifact_id) → media_assets(id)`; удаление родителя: `RESTRICT`.

<a id="model-training-datasets"></a>

#### `model_training_datasets`

M:N между моделью и версиями датасетов с ролью и конкретным split.

| Поле | Тип | NULL | Назначение |
|---|---|---|---|
| `model_release_id` **PK** | `uuid` | Нет | Версия модели. |
| `dataset_version_id` **PK** | `uuid` | Нет | Версия корпуса. |
| `split_role` **PK** | `text` | Нет | Назначение этой части. |
| `split_manifest_uri` | `text` | Нет | Manifest выбранных примеров/исполнителей. |

Ограничения:

- `PRIMARY KEY (model_release_id, dataset_version_id, split_role)`.

Связи:

- `(model_release_id) → model_releases(id)`; удаление родителя: `CASCADE`.
- `(dataset_version_id) → dataset_versions(id)`; удаление родителя: `RESTRICT`.

<a id="model-labels"></a>

#### `model_labels`

Версионированное соответствие номера выхода модели словарной единице.

| Поле | Тип | NULL | Назначение |
|---|---|---|---|
| `model_release_id` **PK** | `uuid` | Нет | Модель. |
| `class_index` **PK** | `integer` | Нет | Индекс выхода; только внутри этой модели. |
| `sign_language_id` | `smallint` | Нет | Жестовый язык; дублируется в дочерних строках для составных FK. |
| `kind` | `text` | Нет | Обычная или служебная метка. |
| `sign_id` | `uuid` | Да | Жест/буква; NULL для служебных меток. |

Ограничения:

- `PRIMARY KEY (model_release_id, class_index)`.
- `UNIQUE (model_release_id, class_index, sign_id, sign_language_id)`.
- `CHECK ((kind IN ('word','letter') AND sign_id IS NOT NULL) OR (kind IN ('blank','background','unknown') AND sign_id IS NULL))`.

Связи:

- `(model_release_id, sign_language_id) → model_releases(id, sign_language_id)`; удаление родителя: `CASCADE`.
- `(sign_id, sign_language_id, kind) → signs(id, sign_language_id, kind)`; удаление родителя: `RESTRICT`.

### Переводчик

<a id="translation-sessions"></a>

#### `translation_sessions`

Только сохранённые сессии по согласию; временный live-поток в памяти.

| Поле | Тип | NULL | Назначение |
|---|---|---|---|
| `id` **PK** | `uuid` | Нет | Идентификатор записи. |
| `user_id` | `uuid` | Нет | Владелец. |
| `history_consent_id` | `uuid` | Нет | Предоставленное согласие этого пользователя. |
| `sign_language_id` | `smallint` | Нет | Жестовый язык; дублируется в дочерних строках для составных FK. |
| `text_locale` | `text` | Нет | Язык результата для sign_to_text или входа для text_to_sign. |
| `direction` | `text` | Нет | Направление. |
| `input_mode` | `text` | Нет | Сценарий ввода; буквы/слова переключаются внутри. |
| `client_request_id` | `uuid` | Нет | Idempotency key клиента. |
| `started_at` | `timestamptz` | Нет | Начало. |
| `ended_at` | `timestamptz` | Да | Окончание. |

Ограничения:

- `UNIQUE (user_id, client_request_id)`.
- `UNIQUE (id, sign_language_id)`.
- `CHECK (ended_at IS NULL OR ended_at >= started_at)`.
- `CHECK ((direction = 'text_to_sign' AND input_mode = 'text') OR (direction = 'sign_to_text' AND input_mode IN ('paused','continuous')))`.

Связи:

- `(user_id) → users(id)`; удаление родителя: `CASCADE`.
- `(user_id, history_consent_id) → consent_records(user_id, id)`; удаление родителя: `NO ACTION DEFERRABLE INITIALLY IMMEDIATE`.
- `(sign_language_id) → sign_languages(id)`; удаление родителя: `RESTRICT`.
- `(text_locale) → locales(code)`; удаление родителя: `RESTRICT`.

<a id="translation-utterances"></a>

#### `translation_utterances`

Одно высказывание в сессии: исходный текст, системный вариант и подтверждённый результат.

| Поле | Тип | NULL | Назначение |
|---|---|---|---|
| `id` **PK** | `uuid` | Нет | Идентификатор записи. |
| `session_id` | `uuid` | Нет | Сессия. |
| `sign_language_id` | `smallint` | Нет | Жестовый язык; дублируется в дочерних строках для составных FK. |
| `position` | `integer` | Нет | Порядок предложения в сессии. |
| `input_text` | `text` | Да | Вход при text_to_sign. |
| `system_text` | `text` | Да | Первоначальный текст системы; сохраняется при исправлении. |
| `final_text` | `text` | Да | Текущий результат с исправлениями. |
| `phrasebook_entry_id` | `uuid` | Да | Выбранная целая фраза для обратного направления. |
| `rendering_method` | `text` | Нет | Как получен текст/исполнение; gloss_display не называется полным переводом. |
| `renderer_version` | `text` | Да | Версия проверенных правил/переводного компонента. |
| `status` | `text` | Нет | Состояние результата. |
| `revision` | `integer` | Нет | Версия для оптимистичного контроля редактирования. |
| `created_at` | `timestamptz` | Нет | Время создания. |
| `updated_at` | `timestamptz` | Нет | Время изменения; обновляется триггером. |

Ограничения:

- `UNIQUE (session_id, position)`.
- `UNIQUE (id, sign_language_id)`.
- `CHECK (rendering_method <> 'rules' OR renderer_version IS NOT NULL)`.
- `CHECK (rendering_method <> 'phrasebook' OR phrasebook_entry_id IS NOT NULL)`.
- `CHECK (status <> 'confirmed' OR (final_text IS NOT NULL AND btrim(final_text) <> ''))`.

Связи:

- `(session_id, sign_language_id) → translation_sessions(id, sign_language_id)`; удаление родителя: `CASCADE`.
- `(phrasebook_entry_id, sign_language_id) → phrasebook_entries(id, sign_language_id)`; удаление родителя: `RESTRICT`.

<a id="utterance-items"></a>

#### `utterance_items`

Упорядоченные подтверждённые элементы; одинаковые буквы могут повторяться.

| Поле | Тип | NULL | Назначение |
|---|---|---|---|
| `id` **PK** | `uuid` | Нет | Идентификатор записи. |
| `utterance_id` | `uuid` | Нет | Высказывание. |
| `sign_language_id` | `smallint` | Нет | Жестовый язык; дублируется в дочерних строках для составных FK. |
| `position` | `integer` | Нет | Порядок элемента; уникален только внутри высказывания. |
| `kind` | `text` | Нет | Тип элемента. |
| `sign_id` | `uuid` | Да | Словарная единица; NULL для неизвестного. |
| `spelling_group` | `integer` | Да | Общий номер дактильного слова для составляющих его букв. |
| `display_text` | `text` | Да | Снимок обозначения элемента на момент распознавания. |
| `start_ms` | `integer` | Да | Начало относительно начала данного высказывания. |
| `end_ms` | `integer` | Да | Конец относительно начала данного высказывания. |
| `model_release_id` | `uuid` | Да | Модель; NULL при ручном вводе. |
| `model_class_index` | `integer` | Да | Индекс предсказанного класса, если принят. |
| `confidence` | `numeric(6,5)` | Да | Оценка модели; не гарантированная вероятность. |
| `source` | `text` | Нет | Происхождение элемента. |
| `created_at` | `timestamptz` | Нет | Время создания. |

Ограничения:

- `UNIQUE (utterance_id, position)`.
- `CHECK ((kind IN ('word','letter') AND sign_id IS NOT NULL) OR (kind = 'unknown' AND sign_id IS NULL))`.
- `CHECK ((kind = 'letter' AND spelling_group IS NOT NULL) OR (kind <> 'letter' AND spelling_group IS NULL))`.
- `CHECK ((start_ms IS NULL AND end_ms IS NULL) OR (start_ms IS NOT NULL AND end_ms IS NOT NULL AND end_ms >= start_ms))`.
- `CHECK (model_class_index IS NULL OR model_release_id IS NOT NULL)`.
- `CHECK (source <> 'model' OR model_release_id IS NOT NULL)`.
- `CHECK (source <> 'manual' OR (model_release_id IS NULL AND model_class_index IS NULL AND confidence IS NULL))`.
- `CHECK (kind <> 'unknown' OR model_class_index IS NULL)`.
- `CHECK (source <> 'model' OR kind = 'unknown' OR model_class_index IS NOT NULL)`.

Связи:

- `(utterance_id, sign_language_id) → translation_utterances(id, sign_language_id)`; удаление родителя: `CASCADE`.
- `(sign_id, sign_language_id, kind) → signs(id, sign_language_id, kind)`; удаление родителя: `RESTRICT`.
- `(model_release_id, sign_language_id) → model_releases(id, sign_language_id)`; удаление родителя: `RESTRICT`.
- `(model_release_id, model_class_index) → model_labels(model_release_id, class_index)`; удаление родителя: `RESTRICT`.
- `(model_release_id, model_class_index, sign_id, sign_language_id) → model_labels(model_release_id, class_index, sign_id, sign_language_id)`; удаление родителя: `RESTRICT`.

<a id="translation-corrections"></a>

#### `translation_corrections`

История пользовательских исправлений текста в одной транзакции с изменением результата.

| Поле | Тип | NULL | Назначение |
|---|---|---|---|
| `id` **PK** | `uuid` | Нет | Идентификатор записи. |
| `utterance_id` | `uuid` | Нет | Исправляемое высказывание. |
| `from_revision` | `integer` | Нет | Версия до исправления. |
| `previous_text` | `text` | Да | Предыдущий текст. |
| `corrected_text` | `text` | Нет | Новый текст. |
| `created_at` | `timestamptz` | Нет | Время создания. |

Ограничения:

- `UNIQUE (utterance_id, from_revision)`.

Связи:

- `(utterance_id) → translation_utterances(id)`; удаление родителя: `CASCADE`.

### Будущие курсы

<a id="courses"></a>

#### `courses`

Будущие учебные курсы одного жестового языка.

| Поле | Тип | NULL | Назначение |
|---|---|---|---|
| `id` **PK** | `uuid` | Нет | Идентификатор. |
| `sign_language_id` | `smallint` | Нет | Жестовый язык; составной FK защищает соответствие курсу. |
| `slug` | `text` | Нет | Ключ курса. |
| `status` | `text` | Нет | Состояние публикации. |

Ограничения:

- `UNIQUE (id, sign_language_id)`.

Связи:

- `(sign_language_id) → sign_languages(id)`; удаление родителя: `RESTRICT`.

<a id="course-localizations"></a>

#### `course_localizations`

Названия и описания курса на ru/kk.

| Поле | Тип | NULL | Назначение |
|---|---|---|---|
| `course_id` **PK** | `uuid` | Нет | Курс. |
| `locale_code` **PK** | `text` | Нет | Язык текста. |
| `title` | `text` | Нет | Название. |
| `description` | `text` | Да | Описание. |

Ограничения:

- `PRIMARY KEY (course_id, locale_code)`.

Связи:

- `(course_id) → courses(id)`; удаление родителя: `CASCADE`.
- `(locale_code) → locales(code)`; удаление родителя: `RESTRICT`.

<a id="lessons"></a>

#### `lessons`

Уроки курса с фиксированным порядком.

| Поле | Тип | NULL | Назначение |
|---|---|---|---|
| `id` **PK** | `uuid` | Нет | Идентификатор. |
| `course_id` | `uuid` | Нет | Курс. |
| `sign_language_id` | `smallint` | Нет | Жестовый язык; составной FK защищает соответствие курсу. |
| `position` | `integer` | Нет | Порядок урока. |
| `status` | `text` | Нет | Состояние публикации. |

Ограничения:

- `UNIQUE (course_id, position)`.
- `UNIQUE (id, sign_language_id)`.

Связи:

- `(course_id, sign_language_id) → courses(id, sign_language_id)`; удаление родителя: `CASCADE`.

<a id="lesson-localizations"></a>

#### `lesson_localizations`

Названия и краткие инструкции уроков.

| Поле | Тип | NULL | Назначение |
|---|---|---|---|
| `lesson_id` **PK** | `uuid` | Нет | Урок. |
| `locale_code` **PK** | `text` | Нет | Язык текста. |
| `title` | `text` | Нет | Название. |
| `instructions` | `text` | Да | Инструкция. |

Ограничения:

- `PRIMARY KEY (lesson_id, locale_code)`.

Связи:

- `(lesson_id) → lessons(id)`; удаление родителя: `CASCADE`.
- `(locale_code) → locales(code)`; удаление родителя: `RESTRICT`.

<a id="exercises"></a>

#### `exercises`

Будущие задания на понимание/показ жеста либо целой фразы.

| Поле | Тип | NULL | Назначение |
|---|---|---|---|
| `id` **PK** | `uuid` | Нет | Идентификатор. |
| `lesson_id` | `uuid` | Нет | Урок. |
| `sign_language_id` | `smallint` | Нет | Жестовый язык; составной FK защищает соответствие курсу. |
| `position` | `integer` | Нет | Порядок задания. |
| `exercise_type` | `text` | Нет | Тип задания. |
| `target_sign_id` | `uuid` | Да | Ожидаемая словарная единица. |
| `target_phrasebook_entry_id` | `uuid` | Да | Ожидаемая целая фраза. |

Ограничения:

- `UNIQUE (lesson_id, position)`.
- `UNIQUE (id, sign_language_id)`.
- `CHECK ((exercise_type IN ('recognize_sign','produce_sign') AND target_sign_id IS NOT NULL AND target_phrasebook_entry_id IS NULL) OR (exercise_type = 'produce_phrase' AND target_sign_id IS NULL AND target_phrasebook_entry_id IS NOT NULL))`.

Связи:

- `(lesson_id, sign_language_id) → lessons(id, sign_language_id)`; удаление родителя: `CASCADE`.
- `(target_sign_id, sign_language_id) → signs(id, sign_language_id)`; удаление родителя: `RESTRICT`.
- `(target_phrasebook_entry_id, sign_language_id) → phrasebook_entries(id, sign_language_id)`; удаление родителя: `RESTRICT`.

<a id="learning-attempts"></a>

#### `learning_attempts`

Результаты будущего оценщика; уверенность классификатора сама по себе не доказывает правильность.

| Поле | Тип | NULL | Назначение |
|---|---|---|---|
| `id` **PK** | `uuid` | Нет | Идентификатор. |
| `user_id` | `uuid` | Нет | Ученик. |
| `exercise_id` | `uuid` | Нет | Задание. |
| `sign_language_id` | `smallint` | Нет | Жестовый язык; составной FK защищает соответствие курсу. |
| `client_request_id` | `uuid` | Нет | Идемпотентность. |
| `outcome` | `text` | Нет | Педагогическое решение оценщика. |
| `model_release_id` | `uuid` | Да | Версия использованной модели. |
| `feedback_code` | `text` | Да | Код проверенной подсказки, а не произвольный диагноз. |
| `duration_ms` | `integer` | Да | Длительность попытки. |
| `created_at` | `timestamptz` | Нет | Время попытки. |

Ограничения:

- `UNIQUE (user_id, client_request_id)`.

Связи:

- `(user_id) → users(id)`; удаление родителя: `CASCADE`.
- `(exercise_id, sign_language_id) → exercises(id, sign_language_id)`; удаление родителя: `RESTRICT`.
- `(model_release_id, sign_language_id) → model_releases(id, sign_language_id)`; удаление родителя: `RESTRICT`.

<a id="lesson-progress"></a>

#### `lesson_progress`

Краткое состояние прохождения урока; пересчитывается из попыток по правилам курса.

| Поле | Тип | NULL | Назначение |
|---|---|---|---|
| `user_id` **PK** | `uuid` | Нет | Ученик. |
| `lesson_id` **PK** | `uuid` | Нет | Урок. |
| `status` | `text` | Нет | Состояние. |
| `completed_at` | `timestamptz` | Да | Время выполнения критериев урока. |
| `updated_at` | `timestamptz` | Нет | Обновляется триггером. |

Ограничения:

- `PRIMARY KEY (user_id, lesson_id)`.
- `CHECK ((status = 'completed' AND completed_at IS NOT NULL) OR (status = 'in_progress' AND completed_at IS NULL))`.

Связи:

- `(user_id) → users(id)`; удаление родителя: `CASCADE`.
- `(lesson_id) → lessons(id)`; удаление родителя: `CASCADE`.

## 5. Как сохранять и исправлять предложение

При включённой истории NestJS проверяет владельца и выполняет транзакцию:

1. Создаёт/находит `translation_sessions` по паре `user_id + client_request_id`.
2. Добавляет `translation_utterances` и принятые `utterance_items` с явными позициями.
3. Сохраняет исходный системный текст и версию переводных правил. Изменяющиеся гипотезы каждого кадра не накапливает.
4. При исправлении блокирует нужное высказывание через `SELECT ... FOR UPDATE`, проверяя владельца через сессию и ожидаемую `revision`.
5. Записывает `translation_corrections` и обновляет `final_text`, увеличивая `revision`, в одной транзакции. Несовпадение версии возвращает конфликт для повторного чтения.
6. Повторный сетевой запрос с тем же ключом возвращает существующий результат, если содержимое совпадает; другой payload с тем же ключом — конфликт.

Уникальная позиция элемента защищает порядок, но не заменяет обработку повторных запросов приложением. После ошибки уникальности нужно откатить транзакцию и прочитать существующий результат либо использовать корректный `ON CONFLICT` по нужному ключу. Текущая версия схемы хранит исправления текста целиком; детальный аудит ручного редактирования каждого токена можно добавить при появлении такого требования.

При голосовом/текстовом вводе в будущем `input_text` содержит исходный текст. Полное видео фразы связывается через `phrasebook_entry_id`. Воспроизведение одиночного жеста может использовать элемент `kind=word`, `source=manual` без ML-модели: здесь `manual` означает выбор пользователя/словаря, а не автоматическое распознавание.

## 6. Что контролирует БД, а что NestJS

| Правило | Где обеспечено |
|---|---|
| Уникальные email, позиции, версии, ключи повторных запросов | UNIQUE-ограничения/индексы |
| Соответствие языка, типа жеста и индекса класса | Составные внешние ключи |
| Интервалы времени и диапазон confidence | CHECK |
| Повтор одинаковой буквы в разных позициях | Разрешён схемой и проверен примером «АННА» |
| Запись истории только с настройкой и неотозванным согласием своего владельца | Триггер на сессиях, высказываниях, элементах и исправлениях |
| Доступ текущего пользователя только к своей истории | NestJS: авторизация и фильтр по владельцу; SQL-триггер согласия не заменяет это |
| Соответствие файла видео/модели нужному назначению; готовность и права на публикацию | NestJS при связывании и публикации |
| Запрет изменения выпущенного label map и preprocessing | Процесс публикации и NestJS; не произвольный CRUD |
| Согласованность направления с заполненными текстовыми полями; непрерывность групп букв | NestJS и интеграционные проверки сценариев |
| Перевод смысла, верные отрицания/имена, допустимость жеста | ML, проверенные правила и языковая экспертиза |
| Срок хранения, экспорт, обработка удаления и отзыва | NestJS/worker по согласованной политике |

Триггер согласия блокирует новые записи и изменения, но сам не удаляет старую историю при отзыве. Для «удалить историю» backend удаляет сессии владельца: высказывания, элементы и исправления удаляются каскадно. Удаление пользователя каскадно удаляет его настройки, согласия, историю, заявки и будущие учебные результаты. Это не удаляет общие словари и модели. Объектное хранилище очищается отдельным процессом, если там появятся добровольно переданные пользовательские записи.

Для истории применяется `NO ACTION DEFERRABLE` на ссылке на согласие: это позволяет согласованно удалить пользователя и все зависимые записи одной операцией. Используемый словарный элемент/модель обычно архивируется, а не удаляется; ссылки из истории защищены.

Не подключать браузер напрямую к PostgreSQL. Разделить роль миграций и роль backend; служебный доступ к БД не должен раздаваться конечным пользователям. RLS в этой версии схемы не включён: обязательная проверка владения остаётся в NestJS.

## 7. Индексы и производительность

Первый набор покрывает историю пользователя по времени, порядок предложений/элементов, словарь по локализации и нормализованному точному термину, model labels и обращения по внешним ключам. Пул соединений на стороне backend ограничен; модели исполняются вне SQL.

`sign_localizations_lookup_idx` обслуживает точный поиск `locale_code + lower(term)`. Он не обещает быстрый нечёткий поиск или поиск по массиву синонимов. Если запросы потребуют опечаток, отдельно добавить и измерить `pg_trgm`; GIN на каждый JSON-параметр заранее не создаётся. [Документация pg_trgm](https://www.postgresql.org/docs/current/pgtrgm.html).

Для истории можно перейти на пагинацию по паре времени и ID вместо больших OFFSET. Пока нет оснований для партиционирования, шардирования или отдельной векторной БД. Измерять реальные запросы через `EXPLAIN (ANALYZE, BUFFERS)` на безопасном тестовом наборе.

## 8. Что пока сознательно не создаём

- Хранилище каждого кадра, landmark и гипотезы потока.
- Полноценную платформу ML-экспериментов: manifest, конфиги, splits и отчёты остаются файлами; БД содержит ссылки происхождения.
- Конструктор грамматики внутри SQL: правила перевода хранятся версионированным кодом/контентом, `renderer_version` фиксирует использованную версию.
- XP, рейтинги, покупки, push-уведомления и сложные учебные траектории — после проверки переводчика.
- Полную систему авторизации со всеми OAuth-провайдерами, refresh-сессиями и восстановлением пароля: она зависит от выбранного способа входа. В текущей схеме есть профиль и поле хеша; демонстрационные пользователи не могут войти без реализации auth. Если команда выберет собственный refresh-token flow, добавить таблицу с хешами токенов отдельной миграцией.

Это базовая прикладная схема, а не обещание готового backend. Не нужно одновременно переносить её в две ORM. После выбора ORM сохранить CHECK, составные FK, частичные индексы и триггеры в явных миграциях; автоматическую синхронизацию схемы в production не включать.
