'use client';
import { useEffect, useRef, useState, type CSSProperties } from 'react';
import Link from 'next/link';
import { ArrowRight, Check, Clock3, LockKeyhole, Star, BookOpen, X } from 'lucide-react';
import { useApp } from './provider';
import { MiniArt, Loading, ErrorBox } from './ui';
import { LearningGate } from './learning-gate';
import { LessonTrail } from './lesson-trail';
export function Learning() {
  const { t, user, lessons, locale, progress, loading, offline, refresh } = useApp();
  const [expandedLesson, setExpandedLesson] = useState<string | null>(null);
  const [closing, setClosing] = useState(false);
  const grid = useRef<HTMLDivElement>(null);
  function scrollToPreview() {
    const panel = document.getElementById('lesson-inline-preview');
    const tile = document
      .getElementById('lesson-trigger-' + expandedLesson)
      ?.closest('.lesson-tile');
    if (!panel || !tile) return;
    const headerHeight = document.querySelector('.topbar')?.getBoundingClientRect().height ?? 0;
    const bounds = panel.getBoundingClientRect();
    const tileTop = tile.getBoundingClientRect().top;
    if (tileTop >= headerHeight + 16 && bounds.bottom <= window.innerHeight - 90) return;
    window.scrollTo({
      top: window.scrollY + tileTop - headerHeight - 16,
      behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches
        ? 'instant'
        : 'smooth',
    });
  }
  useEffect(() => {
    if (
      !expandedLesson ||
      closing ||
      !window.matchMedia('(prefers-reduced-motion: reduce)').matches
    )
      return;
    const frame = requestAnimationFrame(scrollToPreview);
    return () => cancelAnimationFrame(frame);
  }, [expandedLesson, closing]);
  useEffect(() => {
    if (!closing) return;
    // Also finish when motion preferences change during the closing animation.
    const timer = window.setTimeout(() => {
      setExpandedLesson(null);
      setClosing(false);
    }, 320);
    return () => window.clearTimeout(timer);
  }, [closing]);
  useEffect(() => {
    setExpandedLesson(null);
    setClosing(false);
  }, [user?.id]);
  if (loading) return <Loading />;
  if (!user) return <LearningGate />;
  if (offline)
    return (
      <ErrorBox
        message={t(
          'Не удалось загрузить уроки. Попробуйте ещё раз.',
          'Сабақтар жүктелмеді. Қайталап көріңіз.',
        )}
        retry={() => void refresh()}
      />
    );
  const selectedLesson = lessons.find((lesson) => lesson.id === expandedLesson);
  function closePreview() {
    document.getElementById('lesson-trigger-' + expandedLesson)?.focus();
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) setExpandedLesson(null);
    else setClosing(true);
  }
  const selectedIndex = lessons.findIndex((lesson) => lesson.id === expandedLesson);
  return (
    <>
      <h1 className="sr-only">{t('Обучение', 'Оқу')}</h1>
      <div className="learning-layout">
        <section>
          <div className="course-header">
            <div>
              <span className="eyebrow">{t('МОДУЛЬ 01 · ВВЕДЕНИЕ', 'МОДУЛЬ 01 · КІРІСПЕ')}</span>
              <h2>{t('Начинаем понимать', 'Түсіне бастаймыз')}</h2>
              <p>
                {t(
                  'Познакомьтесь с приложением и подготовьтесь к общению',
                  'Қолданбамен танысып, қарым-қатынасқа дайындалыңыз',
                )}
              </p>
            </div>
            <BookOpen size={40} strokeWidth={1.3} />
            <div className="course-progress">
              <div style={{ width: `${(progress.completed.length / 3) * 100}%` }} />
            </div>
            <small>
              {progress.completed.length} / 3{' '}
              {t('вводных урока пройдено', 'кіріспе сабақ аяқталды')}
            </small>
            <span className="pill pale course-xp">
              <Star size={16} />
              {progress.xp} XP
            </span>
          </div>
          <div
            ref={grid}
            className="lesson-grid lesson-board"
            aria-label={t('Выберите урок', 'Сабақты таңдаңыз')}
          >
            <LessonTrail
              container={grid}
              layoutKey={expandedLesson ?? 'closed'}
              completed={progress.completed}
            />
            {lessons.map((lesson, i) => {
              const complete = progress.completed.includes(lesson.id);
              return (
                <div
                  key={lesson.id}
                  className={
                    'lesson-tile' + (expandedLesson === lesson.id && !closing ? ' selected' : '')
                  }
                  style={
                    {
                      '--tile-column': Math.floor(i / 3) % 2 ? 3 - (i % 3) : (i % 3) + 1,
                      '--tile-column-mobile': Math.floor(i / 2) % 2 ? 2 - (i % 2) : (i % 2) + 1,
                      '--tile-row':
                        Math.floor(i / 3) +
                        1 +
                        (selectedLesson && Math.floor(i / 3) > Math.floor(selectedIndex / 3)
                          ? 1
                          : 0),
                      '--tile-row-mobile':
                        Math.floor(i / 2) +
                        1 +
                        (selectedLesson && Math.floor(i / 2) > Math.floor(selectedIndex / 2)
                          ? 1
                          : 0),
                    } as CSSProperties
                  }
                >
                  <button
                    type="button"
                    className={[
                      'lesson-node lesson-launch',
                      complete ? 'completed' : '',
                      i === progress.completed.length && lesson.published ? 'current' : '',
                    ].join(' ')}
                    aria-label={
                      t('Подробнее об уроке', 'Сабақ туралы толығырақ') +
                      ': ' +
                      lesson.title[locale]
                    }
                    id={'lesson-trigger-' + lesson.id}
                    aria-controls={
                      expandedLesson === lesson.id ? 'lesson-inline-preview' : undefined
                    }
                    aria-expanded={expandedLesson === lesson.id && !closing}
                    onClick={() => {
                      if (expandedLesson === lesson.id && !closing) closePreview();
                      else {
                        setClosing(false);
                        setExpandedLesson(lesson.id);
                      }
                    }}
                  >
                    {complete ? (
                      <Check size={24} />
                    ) : lesson.published ? (
                      <span>{lesson.position}</span>
                    ) : (
                      <LockKeyhole size={20} />
                    )}
                  </button>
                  <strong>
                    {t('Урок', 'Сабақ')} {String(lesson.position).padStart(2, '0')}
                  </strong>
                  <span>
                    {complete
                      ? t('Пройден', 'Аяқталды')
                      : lesson.published
                        ? t('Можно начать', 'Бастауға болады')
                        : t('Готовится', 'Дайындалуда')}
                  </span>
                </div>
              );
            })}
            {selectedLesson && (
              <div
                className={'lesson-inline-reveal' + (closing ? ' is-closing' : '')}
                inert={closing}
                aria-hidden={closing || undefined}
                onAnimationEnd={(event) => {
                  if (event.target === event.currentTarget && !closing) scrollToPreview();
                  if (event.target === event.currentTarget && closing) {
                    setExpandedLesson(null);
                    setClosing(false);
                  }
                }}
                key={selectedLesson.id}
                style={
                  {
                    '--preview-row': Math.floor(selectedIndex / 3) + 2,
                    '--preview-row-mobile': Math.floor(selectedIndex / 2) + 2,
                  } as CSSProperties
                }
              >
                <div className="lesson-inline-clip">
                  <section
                    id="lesson-inline-preview"
                    className="lesson-inline-panel"
                    aria-labelledby="lesson-preview-title"
                    onKeyDown={(event) => {
                      if (event.key === 'Escape') {
                        event.stopPropagation();
                        closePreview();
                      }
                    }}
                  >
                    <div className="lesson-inline-heading">
                      <h2 id="lesson-preview-title">{selectedLesson.title[locale]}</h2>
                      <button
                        type="button"
                        className="icon-button"
                        onClick={closePreview}
                        aria-label={t('Свернуть описание урока', 'Сабақ сипаттамасын жабу')}
                      >
                        <X size={20} />
                      </button>
                    </div>
                    <div className="lesson-preview">
                      <span className="pill pale">
                        {selectedLesson.published
                          ? t('Вводный урок', 'Кіріспе сабақ')
                          : t('Следующий этап', 'Келесі кезең')}
                      </span>
                      <p>{selectedLesson.description[locale]}</p>
                      {selectedLesson.published ? (
                        <>
                          <div className="lesson-meta">
                            <span>
                              <Clock3 size={16} />
                              {selectedLesson.duration} {t('мин', 'мин')}
                            </span>
                            <span>✦ 20 XP</span>
                          </div>
                          <Link
                            href={'/learn/' + selectedLesson.id}
                            className="button button-primary full"
                          >
                            {progress.completed.includes(selectedLesson.id)
                              ? t('Повторить', 'Қайталау')
                              : t('Начать', 'Бастау')}
                            <ArrowRight size={18} />
                          </Link>
                        </>
                      ) : (
                        <p className="notice">
                          {t(
                            'Этот урок пока готовится. Вернитесь к доступным шагам.',
                            'Бұл сабақ дайындалуда. Қолжетімді қадамдарға оралыңыз.',
                          )}
                        </p>
                      )}
                    </div>
                  </section>
                </div>
              </div>
            )}
          </div>
        </section>
        <aside>
          <div className="panel learning-note">
            <MiniArt variant={2} accent={false} />
            <h2>{t('Каждый шаг считается', 'Әр қадам маңызды')}</h2>
            <p>
              {t(
                'Вводные уроки уже доступны. Практика жестов появится вместе с проверенными видео и моделью.',
                'Кіріспе сабақтар қазір қолжетімді. Ым тәжірибесі тексерілген бейнелермен және модельмен бірге пайда болады.',
              )}
            </p>
          </div>
          <Link href="/dictionary" className="learning-dictionary">
            <span className="icon-tile lavender">
              <BookOpen size={23} />
            </span>
            <div>
              <strong>{t('Загляните в словарь', 'Сөздікке қараңыз')}</strong>
              <p>{t('Посмотрите будущие темы', 'Болашақ тақырыптарды қараңыз')}</p>
            </div>
            <ArrowRight size={18} />
          </Link>
        </aside>
      </div>
    </>
  );
}
