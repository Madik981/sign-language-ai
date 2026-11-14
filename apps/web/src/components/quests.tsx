'use client';

import { useEffect, useState, type CSSProperties } from 'react';
import Link from 'next/link';
import {
  ArrowRight,
  Check,
  Flame,
  CalendarDays,
  Sun,
  Star,
  Sparkles,
  BookOpen,
  Gem,
  LockKeyhole,
  Gift,
  CheckCircle2,
} from 'lucide-react';
import type { Achievement, LessonChanges, RewardQuest, QuestPeriod, QuestBonus } from '@/lib/api';
import { useApp } from './provider';
import { LearningGate } from './learning-gate';
import { Loading, ErrorBox, Modal } from './ui';

function QuestRow({ quest, previous }: { quest: RewardQuest; previous?: number }) {
  const { locale, t } = useApp();
  const [value, setValue] = useState(previous ?? quest.current);
  useEffect(() => {
    let second = 0;
    const first = requestAnimationFrame(() => {
      second = requestAnimationFrame(() => setValue(quest.current));
    });
    return () => {
      cancelAnimationFrame(first);
      cancelAnimationFrame(second);
    };
  }, [quest.current]);
  const gained = previous !== undefined && quest.current > previous;
  return (
    <div
      className={`quest-row ${quest.completed ? 'is-complete' : ''} ${gained ? 'quest-gained' : ''}`}
    >
      <div className="quest-label">
        <span>{quest.title[locale]}</span>
        <span className="quest-count">
          {quest.completed && <Check size={15} aria-hidden="true" />}
          {quest.current}/{quest.target}
        </span>
      </div>
      <div className="quest-meter-line">
        <div
          className="quest-meter"
          role="progressbar"
          aria-label={quest.title[locale]}
          aria-valuenow={quest.current}
          aria-valuemin={0}
          aria-valuemax={quest.target}
        >
          <span style={{ width: `${(value / quest.target) * 100}%` }} />
        </div>
        <span
          className={`quest-xp ${quest.rewarded ? 'is-earned' : ''}`}
          aria-label={
            quest.rewarded
              ? t(`Получено ${quest.xp} XP`, `${quest.xp} XP алынды`)
              : t(`Награда ${quest.xp} XP`, `Сыйақы ${quest.xp} XP`)
          }
        >
          <Star size={12} aria-hidden="true" /> +{quest.xp} XP
        </span>
      </div>
    </div>
  );
}

function QuestSetBonus({
  bonus,
  newlyEarned = false,
}: {
  bonus: QuestBonus;
  newlyEarned?: boolean;
}) {
  const { t } = useApp();
  return (
    <div
      className={`quest-set-bonus ${bonus.rewarded ? 'is-earned' : ''} ${newlyEarned ? 'just-earned' : ''}`}
      role="group"
      aria-label={
        bonus.rewarded
          ? t('Бонус получен', 'Бонус алынды')
          : t('Бонус за все задания', 'Барлық тапсырма үшін бонус')
      }
    >
      {bonus.rewarded ? (
        <CheckCircle2 size={21} aria-hidden="true" />
      ) : (
        <Gift size={21} aria-hidden="true" />
      )}
      <div>
        <strong>{t('Бонус за все задания', 'Барлық тапсырма үшін бонус')}</strong>
        <span>
          {bonus.rewarded
            ? t('Получено', 'Алынды')
            : t('Завершите оба задания', 'Екі тапсырманы аяқтаңыз')}
        </span>
      </div>
      <b>+{bonus.xp} XP</b>
    </div>
  );
}

function QuestGroup({
  period,
  weekly = false,
  previous,
  compact = false,
}: {
  period: QuestPeriod;
  weekly?: boolean;
  previous?: QuestPeriod;
  compact?: boolean;
}) {
  const { t } = useApp();
  const Icon = weekly ? CalendarDays : Sun;
  const reset = new Intl.DateTimeFormat('ru-RU', {
    timeZone: 'Asia/Qyzylorda',
    day: '2-digit',
    month: '2-digit',
  }).format(new Date(period.resets_at));
  return (
    <section className={`quest-group ${compact ? 'compact' : 'panel'}`}>
      <div className="quest-group-heading">
        <span className={`quest-period-icon ${weekly ? 'weekly' : ''}`}>
          <Icon size={21} />
        </span>
        <h2>{weekly ? t('На неделю', 'Осы аптаға') : t('На сегодня', 'Бүгінге')}</h2>
        {!compact && <span className="quest-reset">{t(`До ${reset}`, `${reset} дейін`)}</span>}
      </div>
      {period.tasks.map((quest) => (
        <QuestRow
          key={period.starts_on + quest.id}
          quest={quest}
          previous={
            previous?.starts_on === period.starts_on
              ? previous.tasks.find((item) => item.id === quest.id)?.current
              : undefined
          }
        />
      ))}
      <QuestSetBonus
        bonus={period.bonus}
        newlyEarned={
          !!previous &&
          previous.starts_on === period.starts_on &&
          !previous.bonus.rewarded &&
          period.bonus.rewarded
        }
      />
    </section>
  );
}

export function DailyQuestsCard() {
  const { progress, t, refresh } = useApp();
  const period = progress.motivation?.daily;
  return (
    <section className="panel learning-daily-quests">
      <div className="quest-group-heading">
        <span className="quest-period-icon" aria-hidden="true">
          <Sun size={21} />
        </span>
        <h2>{t('На сегодня', 'Бүгінге')}</h2>
      </div>
      <div className="learning-daily-list">
        {period ? (
          period.tasks.map((quest) => <QuestRow key={period.starts_on + quest.id} quest={quest} />)
        ) : (
          <ErrorBox
            message={t('Не удалось загрузить задания.', 'Тапсырмалар жүктелмеді.')}
            retry={() => void refresh()}
          />
        )}
      </div>
      {period && <QuestSetBonus bonus={period.bonus} />}
      <Link href="/quests" className="button button-outline full">
        {t('Все задания', 'Барлық тапсырмалар')}
        <ArrowRight size={18} />
      </Link>
    </section>
  );
}

export function Quests() {
  const { user, loading, offline, progress, refresh, t } = useApp();
  if (loading) return <Loading />;
  if (!user) return <LearningGate />;
  if (offline || !progress.motivation)
    return (
      <ErrorBox
        message={t('Не удалось загрузить задания.', 'Тапсырмалар жүктелмеді.')}
        retry={() => void refresh()}
      />
    );
  const tasks = [...progress.motivation.daily.tasks, ...progress.motivation.weekly.tasks];
  const completed = tasks.filter((task) => task.completed).length;
  return (
    <div className="quests-page">
      <h1 className="sr-only">{t('Задания', 'Тапсырмалар')}</h1>
      <div className="quests-layout">
        <div className="quests-grid">
          <QuestGroup period={progress.motivation.daily} />
          <QuestGroup period={progress.motivation.weekly} weekly />
        </div>
        <aside className="quests-aside">
          <section className="panel quests-summary">
            <div
              className="quests-total"
              style={
                {
                  '--quest-fill': `${tasks.length ? (completed / tasks.length) * 100 : 0}%`,
                } as CSSProperties
              }
            >
              <div>
                <strong>
                  {completed}
                  <small>/{tasks.length}</small>
                </strong>
                <span>{t('выполнено', 'орындалды')}</span>
              </div>
            </div>
            <h2>
              {completed === tasks.length
                ? t('Все цели достигнуты!', 'Барлық мақсат орындалды!')
                : t('Шаг за шагом', 'Қадам сайын')}
            </h2>
            <p>
              {completed === tasks.length
                ? t(
                    'Отличная работа. Возвращайтесь за новыми заданиями.',
                    'Жарайсыз. Жаңа тапсырмаларға оралыңыз.',
                  )
                : t(
                    'Каждый пройденный урок приближает вас к цели.',
                    'Әр аяқталған сабақ сізді мақсатқа жақындатады.',
                  )}
            </p>
            <Link href="/learn" className="button button-primary full">
              {t('К урокам', 'Сабақтарға')}
              <ArrowRight size={18} />
            </Link>
            <div className="quests-streak">
              <Flame size={20} />
              <span>{t('Ваша серия', 'Сіздің серияңыз')}</span>
              <strong>{progress.streak}</strong>
            </div>
          </section>
          <p className="quests-note">
            {t(
              'Засчитываются успешно пройденные уроки. Обновление в 00:00 (UTC+5), недельных — в понедельник.',
              'Сәтті аяқталған сабақтар есептеледі. Күнделікті жаңарту — 00:00 (UTC+5), апталық — дүйсенбіде.',
            )}
          </p>
        </aside>
      </div>
    </div>
  );
}

const badgeIcons = { 'first-step': Star, explorer: BookOpen, rhythm: Flame, dedication: Gem };
function AchievementBadge({ item }: { item: Achievement }) {
  const { t, locale } = useApp();
  const Icon = badgeIcons[item.id as keyof typeof badgeIcons] ?? Star;
  return (
    <div className={`achievement-badge ${item.completed ? 'earned' : 'locked'} badge-${item.id}`}>
      <span className="badge-symbol" aria-hidden="true">
        <Icon size={27} />
        {item.completed ? (
          <Check className="badge-state" size={13} />
        ) : (
          <LockKeyhole className="badge-state" size={12} />
        )}
      </span>
      <strong>{item.title[locale]}</strong>
      <span className="badge-description">{item.description[locale]}</span>
      <span className="badge-progress">
        {item.completed ? t('Получено', 'Алынды') : `${item.current}/${item.target}`}
      </span>
    </div>
  );
}
export function Achievements({ items }: { items: Achievement[] }) {
  const { t } = useApp();
  const [showAll, setShowAll] = useState(false);
  return (
    <>
      <section className="panel achievements-card">
        <div className="section-heading">
          <h2>{t('Достижения', 'Жетістіктер')}</h2>
          <span className="small-muted">
            {items.filter((item) => item.completed).length}/{items.length}
          </span>
        </div>
        <div className="badges-grid badges-preview">
          {items.slice(0, 2).map((item) => (
            <AchievementBadge key={item.id} item={item} />
          ))}
        </div>
        <button
          type="button"
          className="text-link achievements-more"
          onClick={() => setShowAll(true)}
          aria-haspopup="dialog"
        >
          {t('Все достижения', 'Барлық жетістіктер')}
          <ArrowRight size={17} />
        </button>
      </section>
      {showAll && (
        <Modal title={t('Все достижения', 'Барлық жетістіктер')} onClose={() => setShowAll(false)}>
          <div className="badges-grid badges-collection">
            {items.map((item) => (
              <AchievementBadge key={item.id} item={item} />
            ))}
          </div>
        </Modal>
      )}
    </>
  );
}

export function LessonStreak({ changes }: { changes: LessonChanges }) {
  const { t } = useApp();
  const dayForm = new Intl.PluralRules('ru').select(changes.after.streak);
  const days = dayForm === 'one' ? 'день подряд' : dayForm === 'few' ? 'дня подряд' : 'дней подряд';
  return (
    <div className="finish-streak-display">
      <span className="finish-flame" aria-hidden="true">
        <Flame size={82} strokeWidth={1.7} />
        <Sparkles className="flame-spark" size={26} />
      </span>
      <div className="finish-streak-count">
        <strong>{changes.after.streak}</strong>
        <span>{t(days, 'күн қатарынан')}</span>
      </div>
    </div>
  );
}

export function LessonQuestProgress({ changes }: { changes: LessonChanges }) {
  const { t } = useApp();
  const earned = changes.rewards.reduce((sum, reward) => sum + reward.xp, 0);
  return (
    <div className="lesson-rewards">
      {earned > 0 && (
        <div className="quest-earned-total" role="status">
          <Star size={20} aria-hidden="true" />
          <strong>+{earned} XP</strong>
          <span>{t('за задания', 'тапсырмалар үшін')}</span>
        </div>
      )}
      <div className="lesson-quest-summary">
        <QuestGroup period={changes.after.daily} previous={changes.before.daily} compact />
        <QuestGroup period={changes.after.weekly} previous={changes.before.weekly} weekly compact />
      </div>
    </div>
  );
}
