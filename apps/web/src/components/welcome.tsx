'use client';
import Link from 'next/link';
import {
  ArrowRight,
  ArrowUpRight,
  Clock3,
  Check,
  Flame,
  Target,
  ChevronRight,
  LockKeyhole,
  Quote,
  Star,
} from './icons';
import { useApp } from './provider';
import { HandsArt, MiniArt, TextLink, Loading } from './ui';
import { NewIndicator } from './new-indicator';
import { SectionIcon } from './section-icon';
export function Welcome() {
  const {
    t,
    user,
    locale,
    lessons,
    progress,
    loading,
    openAuth,
    openRegistration,
    isUnread,
    markRead,
  } = useApp();
  const next = lessons.find((l) => l.published && !progress.completed.includes(l.id)) || lessons[0];
  return (
    <>
      <div className="dashboard-grid">
        <div className="dashboard-main">
          <section className="hero">
            <div className="hero-copy">
              <div className="hero-kicker">
                <span /> {t('БОЛЬШЕ, ЧЕМ СЛОВА', 'СӨЗДЕН ДЕ АРТЫҚ')}
              </div>
              <h1>
                {t('Понимать', 'Бір-бірімізді')}
                <br />
                {t('друг друга.', 'түсіну.')}{' '}
                <span>{t('Это главное.', 'Ең маңыздысы - осы.')}</span>
              </h1>
              <p>
                {t(
                  'Маленькие шаги к миру, в котором каждый может быть услышан.',
                  'Әркімнің үні естілетін әлемге қарай шағын қадамдар.',
                )}
              </p>
              <Link href="/learn" className="button">
                {t('Начать обучение', 'Оқуды бастау')}
                <ArrowRight size={18} />
              </Link>
            </div>
            <div className="hero-visual">
              <HandsArt />
              <div className="hero-greeting">
                <span lang={locale}>{t('Привет!', 'Сәлем!')}</span>
                <span lang={locale === 'ru' ? 'kk' : 'ru'}>{t('Сәлем!', 'Привет!')}</span>
              </div>
            </div>
          </section>
          <div className="quick-grid">
            <Link className="quick-card" href="/translate">
              <span className="icon-tile peach">
                <SectionIcon name="translate" size={28} />
              </span>
              <div>
                <h3>{t('Начать разговор', 'Әңгіме бастау')}</h3>
                <p>{t('Камера или текст - выбираете вы', 'Камера не мәтін - өзіңіз таңдаңыз')}</p>
              </div>
              <ArrowUpRight size={21} />
            </Link>
            <Link className="quick-card" href="/dictionary">
              <span className="icon-tile lavender">
                <SectionIcon name="dictionary" size={28} />
              </span>
              <div>
                <h3>{t('Найти в словаре', 'Сөздіктен табу')}</h3>
                <p>{t('Слова для повседневного общения', 'Күнделікті қарым-қатынас сөздері')}</p>
              </div>
              <ArrowUpRight size={21} />
            </Link>
          </div>
          <section className="learning-preview">
            <div className="section-heading">
              <h2>{t('Ваш следующий шаг', 'Сіздің келесі қадамыңыз')}</h2>
              <TextLink href="/learn">{t('Все уроки', 'Барлық сабақтар')}</TextLink>
            </div>
            {!user ? (
              <div className="welcome-start-card">
                <span className="icon-tile lavender" aria-hidden="true">
                  <SectionIcon name="learn" size={32} />
                </span>
                <div className="welcome-start-copy">
                  <h3>{t('Начнём с первого урока', 'Алғашқы сабақтан бастайық')}</h3>
                  <p>
                    {t(
                      'Создайте аккаунт и учитесь в своём темпе.',
                      'Тіркелгі жасап, өз қарқыныңызбен оқыңыз.',
                    )}
                  </p>
                </div>
                <button className="button button-primary" onClick={openRegistration}>
                  {t('Начать', 'Бастау')}
                  <ArrowRight size={18} />
                </button>
              </div>
            ) : loading ? (
              <Loading />
            ) : next ? (
              <Link href="/learn" className="next-lesson">
                <MiniArt />
                <div className="next-lesson-copy">
                  <div className="eyebrow">
                    {t('ЗНАКОМСТВО С QOLYM', 'QOLYM-МЕН ТАНЫСУ')}
                    <span className="pill pale">{t('Для начинающих', 'Бастаушыларға')}</span>
                  </div>
                  <h3>{next.title[locale]}</h3>
                  <p>{next.description[locale]}</p>
                  <div className="lesson-meta">
                    <span>
                      <Clock3 size={14} />
                      {next.duration} {t('минуты', 'минут')}
                    </span>
                    <span>
                      <Star size={14} />
                      20 XP
                    </span>
                  </div>
                </div>
                <span className="round-arrow">
                  <ArrowRight size={20} />
                </span>
              </Link>
            ) : (
              <div className="panel muted">
                {t(
                  'Уроки появятся после подключения сервера.',
                  'Сервер қосылғаннан кейін сабақтар пайда болады.',
                )}
              </div>
            )}
          </section>
          <section>
            <div className="section-heading">
              <h2>{t('От первого слова к разговору', 'Алғашқы сөзден әңгімеге')}</h2>
              <span className="small-muted">{t('Будущие темы', 'Болашақ тақырыптар')}</span>
            </div>
            <div className="topic-grid">
              {[
                {
                  title: t('Знакомство', 'Танысу'),
                  desc: t('Приветствия и первые фразы', 'Сәлемдесу және алғашқы сөйлемдер'),
                  category: 'greetings',
                },
                {
                  title: t('Алфавит и имена', 'Әліпби және есімдер'),
                  desc: t('Буквы, из которых всё начинается', 'Бәрі басталатын әріптер'),
                  category: 'alphabet',
                },
                {
                  title: t('Каждый день', 'Күн сайын'),
                  desc: t('Общение в обычной жизни', 'Күнделікті өмірдегі қарым-қатынас'),
                  category: 'daily',
                },
              ].map((topic, i) => (
                <Link
                  key={topic.category}
                  className="topic-card"
                  href={`/dictionary?category=${topic.category}`}
                  onClick={() => markRead(`topic:${topic.category}`, 'section:dictionary')}
                >
                  <MiniArt variant={i} />
                  <NewIndicator unread={isUnread(`topic:${topic.category}`)} />
                  <div>
                    <h3>{topic.title}</h3>
                    <p>{topic.desc}</p>
                    <span className="topic-status">
                      <LockKeyhole size={12} />
                      {t('Контент готовится', 'Мазмұн дайындалуда')}
                    </span>
                  </div>
                </Link>
              ))}
            </div>
          </section>
        </div>
        <aside className="dashboard-aside">
          <section className="panel goal-card">
            <div className="section-heading">
              <h3>{t('В вашем темпе', 'Өз қарқыныңызбен')}</h3>
              <Target size={21} />
            </div>
            <div
              className="goal-ring"
              style={
                {
                  '--progress': `${Math.min(progress.today_count / (user?.daily_goal || 1), 1) * 100}%`,
                } as React.CSSProperties
              }
            >
              <div>
                <strong>
                  {progress.today_count}
                  <span>/{user?.daily_goal || 1}</span>
                </strong>
                <small>{t('урок сегодня', 'бүгінгі сабақ')}</small>
              </div>
            </div>
            <h4>
              {progress.today_count
                ? t('Отличный шаг вперёд!', 'Алға тамаша қадам!')
                : t('Начнём с малого?', 'Аздан бастаймыз ба?')}
            </h4>
            <p>
              {t(
                'Несколько минут сегодня - чуть больше уверенности завтра.',
                'Бүгінгі бірнеше минут - ертеңгі сенімділік.',
              )}
            </p>
            <Link href="/learn" className="button button-outline full">
              {t('К занятиям', 'Сабақтарға')}
              <ChevronRight size={17} />
            </Link>
            <div className="goal-bottom">
              <Flame size={20} />
              <b>{progress.streak}</b>
              <span>{t('дней в серии', 'күн қатарынан')}</span>
              <Link href="/profile" aria-label={t('Посмотреть прогресс', 'Ілгерілеуді көру')}>
                <ChevronRight size={17} />
              </Link>
            </div>
          </section>
          <section className="panel checklist-card">
            <div className="section-heading">
              <h3>{t('Осваивайтесь', 'Таныса беріңіз')}</h3>
              <span className="small-muted">
                {Number(!!user) + Number(progress.completed.length > 0)}/2
              </span>
            </div>
            <Link href="/learn">
              <span className={`check-circle ${progress.completed.length ? 'done' : ''}`}>
                {progress.completed.length ? <Check size={14} /> : 1}
              </span>
              <div>
                <strong>{t('Пройдите первый урок', 'Алғашқы сабақты өтіңіз')}</strong>
                <small>{t('Всего несколько минут', 'Бірнеше минут қана')}</small>
              </div>
              <ChevronRight size={15} />
            </Link>
            <button onClick={user ? undefined : openAuth} disabled={!!user}>
              <span className={`check-circle ${user ? 'done' : ''}`}>
                {user ? <Check size={14} /> : 2}
              </span>
              <div>
                <strong>{t('Сохраните свой прогресс', 'Ілгерілеуіңізді сақтаңыз')}</strong>
                <small>{t('Создайте личный профиль', 'Жеке профиль жасаңыз')}</small>
              </div>
            </button>
          </section>
          <section className="quote-card">
            <Quote size={28} />
            <blockquote>
              {t(
                'Общение - это не только слова. Это желание понять.',
                'Қарым-қатынас - тек сөз емес. Ол - түсінуге деген ниет.',
              )}
            </blockquote>
            <span>ФИЛОСОФИЯ QOLYM</span>
          </section>
        </aside>
      </div>
    </>
  );
}
