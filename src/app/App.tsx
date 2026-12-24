import { Link, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { Page } from '../ui/Page';
import { Avatar } from '../ui/Avatar';
import { Brand } from '../ui/Brand';
import { Icon } from '../ui/Icon';
import { ThemeToggle } from '../ui/ThemeToggle';
import { useSnow } from '../ui/snow/season';
import { Snow, SnowToggle } from '../ui/snow/Snow';
import { SyncStatus } from './SyncStatus';
import { Home } from '../features/home/Home';
import { db } from '../db/db';
import { useLastChange, useMeta, useSettings, useUnfinishedCount } from '../db/hooks';
import { CommandMenu } from './CommandMenu';
import { inExam, PLACES } from './nav';
import { Welcome } from '../features/home/Welcome';
import { lazy, Suspense, useEffect, useState } from 'react';
import { Skeleton } from '../ui/Skeleton';

// Study (the first screen) and Welcome load with the app; every other screen loads when first opened, so
// the exam screens stay out of the first download. The service
// worker precaches every chunk, so this costs nothing offline.
const EditQuestion = lazy(() => import('../features/quizzes/EditQuestion').then((m) => ({ default: m.EditQuestion })));
const Session = lazy(() => import('../features/practice/Session').then((m) => ({ default: m.Session })));
const Settings = lazy(() => import('../features/settings/Settings').then((m) => ({ default: m.Settings })));
const Progress = lazy(() => import('../features/progress/Progress').then((m) => ({ default: m.Progress })));
const MockSetup = lazy(() => import('../features/mock/MockSetup').then((m) => ({ default: m.MockSetup })));
const MockExam = lazy(() => import('../features/mock/MockExam').then((m) => ({ default: m.MockExam })));
const MockHistory = lazy(() => import('../features/mock/MockHistory').then((m) => ({ default: m.MockHistory })));
const MockResults = lazy(() => import('../features/mock/MockResults').then((m) => ({ default: m.MockResults })));
const MockPrint = lazy(() => import('../features/mock/MockPrint').then((m) => ({ default: m.MockPrint })));
const MockEntry = lazy(() => import('../features/mock/MockEntry').then((m) => ({ default: m.MockEntry })));
const Quizzes = lazy(() => import('../features/quizzes/Quizzes').then((m) => ({ default: m.Quizzes })));
const QuizPage = lazy(() => import('../features/quizzes/QuizPage').then((m) => ({ default: m.QuizPage })));
const QuizHistory = lazy(() => import('../features/quizzes/QuizHistory').then((m) => ({ default: m.QuizHistory })));
const PastTakeResults = lazy(() => import('../features/quizzes/QuizHistory').then((m) => ({ default: m.PastTakeResults })));
const NewQuiz = lazy(() => import('../features/quizzes/NewQuiz').then((m) => ({ default: m.NewQuiz })));
const Subjects = lazy(() => import('../features/quizzes/Subjects').then((m) => ({ default: m.Subjects })));
const Flagged = lazy(() => import('../features/quizzes/Flagged').then((m) => ({ default: m.Flagged })));
const Unfinished = lazy(() => import('../features/practice/Unfinished').then((m) => ({ default: m.Unfinished })));
import { Empty } from '../ui/Empty';
import { btn } from '../ui/btn';
import { EMPTY_STATE, getState, requestSync, syncAvailable, type SyncState } from '../sync/trigger';
import { SignInScreen } from './SignInScreen';

function NotFound() {
  return (
    <Page title="Not found">
      <Empty icon="study" title="This page does not exist" text="The link may be old or mistyped.">
        <Link className={btn.primary} to="/">
          Back to Home
        </Link>
      </Empty>
    </Page>
  );
}

/** Every screen reads the database in this browser, so one that keeps it shut would only ever show an empty screen. */
function NoStorage() {
  return (
    <Page title="Storage is blocked">
      <Empty
        icon="alert"
        title="LET Prep cannot open its storage"
        text="Your quizzes and answers are kept in this browser, but it does not let the app open them. Allow cookies and site data for this site, make sure the device has free space, then reload. Some private windows never allow it."
      >
        <button type="button" className={btn.primary} onClick={() => location.reload()}>
          Reload
        </button>
      </Empty>
    </Page>
  );
}

export function App() {
  const [noStorage, setNoStorage] = useState(false);
  useEffect(() => void db.open().catch(() => setNoStorage(true)), []);
  const settings = useSettings();
  const unfinished = useUnfinishedCount();
  // A tab stays lit on the screens it leads to (Quizzes on a quiz session and a question's edit).
  const { pathname, search } = useLocation();
  const exam = inExam(pathname);
  const snowing = useSnow() && !exam;

  // Signed in: bring this device up to date when the app opens, when she comes back to it, and whenever the network
  // comes back. Also when she leaves it, so her answers are in her account before the phone sleeps.
  useEffect(() => {
    requestSync();
    window.addEventListener('online', requestSync);
    document.addEventListener('visibilitychange', requestSync);
    return () => {
      window.removeEventListener('online', requestSync);
      document.removeEventListener('visibilitychange', requestSync);
    };
  }, []);

  // A quiz saved, an edit or a new setting goes up seconds later: one sync for a run of changes. Only a change starts
  // one, never its result, so a record dated in the future (another device's clock) cannot start one after another.
  const lastChange = useLastChange();
  useEffect(() => {
    if (!lastChange) return;
    const soon = setTimeout(async () => lastChange > (await getState()).pushedAt && requestSync(), 3000);
    return () => clearTimeout(soon);
  }, [lastChange]);

  // Signing in comes first: the app opens on the account form until she signs in or creates an account.
  // A build with no account service (no Supabase project) skips it and works on this device alone.
  const sync = useMeta<SyncState>('sync', EMPTY_STATE);
  if (noStorage) return <NoStorage />;
  if (syncAvailable && sync === undefined) return null;
  if (syncAvailable && !sync?.signedIn) return <SignInScreen />;

  // A first visit, with no service worker yet, waits to know that Welcome comes first: Home would only flash before it.
  if (!settings && !navigator.serviceWorker?.controller) return null;

  // Then, once: name, avatar, level and major, before the app itself. The shell stays out of the way until she is done.
  if (settings && !settings.onboarded) return <Welcome settings={settings} />;

  return (
    <>
      {/* What follows the # is the screen's address here, so the browser's own jump to #main would open "Not found". */}
      <a
        className="kn-skip"
        href="#main"
        onClick={(e) => {
          e.preventDefault();
          document.querySelector<HTMLElement>('main h1')?.focus();
        }}
      >
        Skip to main content
      </a>
      {/* A finished or printed exam leaves its own route at once, so only a running one takes the header away. */}
      <header className={exam ? 'kn-header in-exam' : 'kn-header'}>
        <div className="kn-frame kn-header__inner">
          <Link className="kn-brand" to="/" aria-label="LET Prep, home">
            <Brand />
          </Link>
          <nav className="kn-nav" aria-label="Main">
            {PLACES.map((item) => (
              <Link key={item.to} to={item.to} className={item.wideOnly ? 'only-wide' : undefined} aria-current={item.here(pathname, search) ? 'page' : undefined}>
                <Icon name={item.icon} />
                {item.label}
                {item.to === '/unfinished' && unfinished ? (
                  <span className="kn-badge kn-badge--accent nav-count">
                    {unfinished}
                    <span className="sr-only"> to continue</span>
                  </span>
                ) : null}
              </Link>
            ))}
          </nav>
          <div className="kn-header__actions">
            <SyncStatus />
            <CommandMenu />
            {!exam && <SnowToggle />}
            <ThemeToggle className={`${btn.quiet} kn-btn--sm`} />
            {/* Her face leads to her profile and the other settings pages. */}
            <Link className={`${btn.quiet} kn-btn--sm account-link`} to="/settings" aria-current={pathname.startsWith('/settings') ? 'page' : undefined}>
              {settings && <Avatar who={settings} size={24} />}
              You<span className="sr-only">: profile and settings</span>
            </Link>
          </div>
        </div>
      </header>
      {snowing && <Snow />}
      <Suspense
        fallback={
          <main id="main">
            <div className="kn-frame screen">
              <Skeleton />
            </div>
          </main>
        }
      >
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/session" element={<Session />} />
          <Route path="/unfinished" element={<Unfinished />} />
          <Route path="/mock" element={<MockSetup />} />
          <Route path="/mock/results" element={<MockHistory />} />
          <Route path="/mock/:id" element={<MockExam />} />
          <Route path="/mock/:id/print" element={<MockPrint />} />
          <Route path="/mock/:id/entry" element={<MockEntry />} />
          <Route path="/mock/:id/results" element={<MockResults />} />
          <Route path="/quizzes" element={<Quizzes />} />
          <Route path="/quizzes/new" element={<NewQuiz />} />
          <Route path="/quizzes/subjects" element={<Subjects />} />
          <Route path="/quizzes/flagged" element={<Flagged />} />
          <Route path="/quizzes/results" element={<QuizHistory />} />
          <Route path="/quizzes/results/:takeId" element={<PastTakeResults />} />
          <Route path="/quizzes/:area/:sub" element={<Quizzes />} />
          <Route path="/quiz/:id" element={<QuizPage />} />
          <Route path="/question/:id" element={<EditQuestion />} />
          <Route path="/progress" element={<Progress />} />
          <Route path="/settings" element={<Settings />} />
          {/* Subjects moved next to Quizzes; an old link still finds it. */}
          <Route path="/settings/subjects" element={<Navigate to="/quizzes/subjects" replace />} />
          <Route path="/settings/:section" element={<Settings />} />
          <Route path="*" element={<NotFound />} />
        </Routes>
      </Suspense>
    </>
  );
}
