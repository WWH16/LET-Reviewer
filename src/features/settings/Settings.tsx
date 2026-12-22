import { useEffect, useRef, useState, type ChangeEvent } from 'react';
import { Link, useLocation, useParams } from 'react-router-dom';
import { Page } from '../../ui/Page';
import { Dialog } from '../../ui/Dialog';
import { useAnnounce } from '../../ui/Status';
import { downloadText } from '../../ui/clipboard';
import { useDemoCount, useMeta, useSettings } from '../../db/hooks';
import { clearDemoData, loadDemoData, protectStorage, saveSettings } from '../../db/repo';
import { checkBackup, deviceCounts, eraseDevice, exportBackup, restoreBackup, type Counts } from '../../db/backup';
import { db } from '../../db/db';
import { parsePasted } from '../../domain/validate';
import type { Backup, Settings as S } from '../../domain/types';
import { btn } from '../../ui/btn';
import { Select } from '../../ui/Select';
import { DateField } from '../../ui/DateField';
import { FieldError, describedBy } from '../../ui/FieldError';
import { focusHeading } from '../../ui/focus';
import { SavedTextField } from '../../ui/SavedTextField';
import { fmtDate, isoDay } from '../../domain/dates';
import { count } from '../../domain/words';
import { ProfileEditor } from './ProfileEditor';
import { AccountSection } from './AccountSection';
import { ReminderSection } from './ReminderSection';
import { EMPTY_STATE, requestSync, syncAvailable, type SyncState } from '../../sync/trigger';
import { SETTINGS_PAGES } from '../../app/nav';
import { AsyncButton } from '../../ui/AsyncButton';
import { Icon } from '../../ui/Icon';
import { IconTile } from '../../ui/IconTile';
import { SignOutButton } from './SignOutButton';
import { SettingRow, SettingToggle } from '../../ui/SettingRow';
import { CheckChoice } from '../quizzes/CheckChoice';

/**
 * The sections stay on the left and open on the right, Profile first. A phone shows one at a time: the list, then the
 * section it opens.
 */
export function Settings() {
  const { section } = useParams();
  const picked = SETTINGS_PAGES.find((x) => x.id === section);
  const page = picked ?? SETTINGS_PAGES[0];
  const s = useSettings();
  const lastBackup = useMeta<{ at: string; attempts: number } | null>('lastBackup', null);
  const [protectedStore, setProtected] = useState<boolean | null>(null);
  /** Protect storage was pressed and the browser said no. */
  const [refused, setRefused] = useState('');
  const [restore, setRestore] = useState<{ backup: Backup; incoming: Counts; device: Counts } | null>(null);
  const [restoreMsg, setRestoreMsg] = useState<{ text: string; questions?: boolean } | null>(null);
  // What erasing would remove, shown in the confirmation. Null while it is closed.
  const [erase, setErase] = useState<Counts | null>(null);
  const [attempts, setAttempts] = useState(0);
  const demo = useDemoCount();
  const sync = useMeta<SyncState>('sync', EMPTY_STATE);
  const restoreInput = useRef<HTMLInputElement>(null);
  const announce = useAnnounce();
  // A link elsewhere ("Set your exam date") names the control it came for.
  const focus = (useLocation().state as { focus?: string } | null)?.focus;
  const loaded = !!s;

  useEffect(() => {
    navigator.storage?.persisted?.().then(setProtected);
    db.attempts.count().then(setAttempts);
  }, []);

  // Runs after Page has focused the heading, so the named control wins.
  useEffect(() => {
    if (!loaded || !focus) return;
    const el = document.getElementById(focus);
    el?.scrollIntoView({ block: 'center' });
    el?.focus();
  }, [loaded, focus]);

  if (!s) return <Page title={picked?.label ?? 'Settings'}>{null}</Page>;
  const show = (id: string) => page.id === id;

  const doExport = async () => {
    const { filename, text } = await exportBackup();
    const file = new File([text], filename, { type: 'application/json' });
    try {
      if (navigator.canShare?.({ files: [file] })) {
        await navigator.share({ files: [file], title: 'LET Prep backup' });
        announce('Backup ready to save');
        return;
      }
    } catch {
      /* share sheet closed: fall back to a download */
    }
    downloadText(filename, text);
    announce('Backup saved to your downloads');
  };

  const pickRestore = async (e: ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    e.target.value = '';
    setRestoreMsg(null);
    if (!f) return;
    const parsed = parsePasted(await f.text());
    if (parsed.kind === 'questions')
      return setRestoreMsg({ text: 'This is a question list, not a backup.', questions: true });
    if (parsed.kind !== 'backup') return setRestoreMsg({ text: 'This file is not a backup made by this app. Nothing was restored.' });
    const r = checkBackup(parsed.value);
    if (!r.ok) return setRestoreMsg({ text: r.error });
    setRestore({ backup: r.backup, incoming: r.counts, device: await deviceCounts() });
  };

  const since = lastBackup ? attempts - lastBackup.attempts : attempts;

  return (
    <Page
      title={picked?.label ?? 'Settings'}
      heading={
        picked && (
          <>
            <span className="only-wide">Settings</span>
            <span className="only-narrow">{picked.label}</span>
          </>
        )
      }
      wide
      crumbs={picked ? [{ to: '/settings', label: 'Settings' }] : undefined}
      noTrail
    >
      <div className={`rail-layout ${picked ? 'shows-panel' : 'shows-rail'}`}>
        <nav className="tile" aria-label="Settings">
          <ul className="rail">
            {SETTINGS_PAGES.map((x) => (
              <li key={x.id}>
                <Link to={`/settings/${x.id}`} aria-current={x === page || undefined}>
                  <span className="tiled">
                    <IconTile icon={x.icon} tone={x.tone} />
                    <span className="rail-entry">
                      {x.label}
                      <span className="caption only-narrow">{x.line}</span>
                    </span>
                  </span>
                  <span className="only-narrow">
                    <Icon name="caret" />
                  </span>
                </Link>
              </li>
            ))}
          </ul>
          {syncAvailable && <SignOutButton className={btn.quiet} />}
        </nav>
        <div className="stack">
          {show('profile') && (
            <section className="tile" aria-label="Name and avatar">
              <ProfileEditor s={s} />
            </section>
          )}

          {show('exam') && (
            <>
              <section className="tile" aria-labelledby="set-let">
                <h2 id="set-let">Your LET</h2>
                <div>
                  <SettingRow htmlFor="s-level" label="Level" hint={s.level === 'secondary' ? 'Adds your major as a third part.' : 'Pick Secondary if you take a major.'}>
                    <Select id="s-level" value={s.level} onChange={(v) => saveSettings({ level: v as S['level'] })}>
                      <option value="elementary">Elementary</option>
                      <option value="secondary">Secondary</option>
                    </Select>
                  </SettingRow>
                  {s.level === 'secondary' && (
                    <SettingRow htmlFor="s-major" label="Major">
                      <SavedTextField id="s-major" placeholder="For example, Filipino" value={s.major} onSave={(major) => saveSettings({ major })} />
                    </SettingRow>
                  )}
                  <SettingRow htmlFor="s-date" label="Target exam date" hint="Home counts the days down to it.">
                    <DateField id="s-date" value={s.examDate} min={isoDay(new Date())} onChange={(examDate) => saveSettings({ examDate })} />
                  </SettingRow>
                </div>
              </section>

              <section className="tile" aria-labelledby="set-quiz">
                <h2 id="set-quiz">Quizzes</h2>
                <div>
                  <SettingRow label="Right and wrong" hint="Check at the end shows them only on the results.">
                    <CheckChoice />
                  </SettingRow>
                </div>
              </section>

              <section className="tile" aria-labelledby="set-mock">
                <h2 id="set-mock">Mock exams</h2>
                <div>
                  <SettingToggle label="Strict answer sheet" hint="In on-screen mock exams, answer on the answer sheet only." checked={s.strictSheet} onChange={(strictSheet) => saveSettings({ strictSheet })} />
                  <SettingToggle label="One item at a time" hint="In on-screen mock exams, show one item per screen." checked={s.oneAtATime} onChange={(oneAtATime) => saveSettings({ oneAtATime })} />
                </div>
              </section>

              {/* Voice control and a stray key press can set off a single-key shortcut, so they all turn off here. */}
              <section className="tile" aria-labelledby="set-keys">
                <h2 id="set-keys">Keyboard</h2>
                <div>
                  <SettingToggle label="Single-key shortcuts" hint="Answer, flag and move with one key, such as A to D, F and Enter." checked={s.shortcuts} onChange={(shortcuts) => saveSettings({ shortcuts })} />
                </div>
              </section>
            </>
          )}


          {show('reminder') && <ReminderSection examDate={s.examDate} />}

          {show('account') && syncAvailable && <AccountSection />}

          {show('data') && (
          <>
          <section className="tile" aria-labelledby="set-backup">
            <h2 id="set-backup">Backup</h2>
            <div>
              <SettingRow
                label="Backup file"
                hint={
                  lastBackup
                    ? `Last backup ${fmtDate(lastBackup.at)}. ${since} answer${since === 1 ? '' : 's'} since then.`
                    : sync?.signedIn
                      ? 'No backup file yet. Your account keeps a copy online; a file is a second one.'
                      : 'No backup yet. Your progress lives only on this device.'
                }
              >
                <div className="row">
                  <button id="s-export" type="button" className={btn.primary} onClick={doExport}>
                    Export backup
                  </button>
                  <button type="button" className={btn.secondary} onClick={() => restoreInput.current?.click()}>
                    Restore backup
                  </button>
                  <input ref={restoreInput} type="file" accept=".json,application/json" className="sr-only" tabIndex={-1} onChange={pickRestore} aria-label="Backup file" />
                </div>
              </SettingRow>
              {restoreMsg && (
                <p role="alert" className="kn-error">
                  {restoreMsg.text} {restoreMsg.questions && <Link to="/quizzes/new">Make a quiz from it instead.</Link>}
                </p>
              )}
              <SettingRow
                label="Storage"
                hint={`${protectedStore === null ? 'Checking…' : protectedStore ? 'Protected.' : 'Not protected.'} The browser ${protectedStore ? 'will not' : 'may'} clear it when space runs low.`}
              >
                {protectedStore === false && (
                  <div className="row">
                    <AsyncButton
                      className={btn.secondary}
                      aria-describedby={describedBy('s-protect', refused)}
                      onClick={async () => {
                        setRefused('');
                        const ok = await protectStorage();
                        if (ok) focusHeading(); // the button goes away
                        else setRefused('The browser did not allow it. Export a backup to be safe.');
                        setProtected(ok);
                      }}
                    >
                      Protect storage
                    </AsyncButton>
                  </div>
                )}
              </SettingRow>
              <FieldError input="s-protect" text={refused} alert />
            </div>
          </section>

          <section className="tile" aria-labelledby="set-device">
            <h2 id="set-device">This device</h2>
            <div>
              <SettingRow
                label="Sample answers"
                hint={
                  demo
                    ? `${demo} sample answers are mixed into your stats. Remove them before you study for real.`
                    : 'Six weeks of made-up answers, to preview Stats and the streak. Your own answers are not touched.'
                }
              >
                <div className="row">
                  {demo ? (
                    <AsyncButton
                      className={btn.secondary}
                      onClick={async () => {
                        await clearDemoData();
                        announce('Sample answers removed');
                      }}
                    >
                      Remove sample answers
                    </AsyncButton>
                  ) : (
                    <AsyncButton className={btn.secondary} onClick={async () => announce(`Added ${await loadDemoData()} sample answers`)}>
                      Add sample answers
                    </AsyncButton>
                  )}
                </div>
              </SettingRow>
            </div>
          </section>

          {/* Last and apart, in the destructive colour: the one action here that cannot be undone. */}
          <section className="tile danger-zone" aria-labelledby="set-danger">
            <div className="tiled">
              <IconTile icon="alert" tone="low" />
              <h2 id="set-danger">Danger zone</h2>
            </div>
            <div>
              <SettingRow
                label="Erase this device"
                hint={`Removes every quiz, answer, mock exam, subject and setting on this device. Your name, avatar, level and major stay${sync?.signedIn ? ', and so does your sign-in' : ''}. Export a backup first if you might want them back.`}
              >
                <div className="row">
                  <AsyncButton className={btn.secondary} onClick={async () => setErase(await deviceCounts())}>
                    Erase everything
                  </AsyncButton>
                </div>
              </SettingRow>
            </div>
          </section>
          {/* Which deploy this device runs: after an Update, the version changes here. */}
          <p className="caption">
            Version {__APP_VERSION__}, built {new Date(__BUILT_AT__).toLocaleString(undefined, { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })}.
          </p>
          </>
          )}
        </div>
      </div>

      <Dialog open={!!erase} onClose={() => setErase(null)} title="Erase everything on this device?">
        {erase && (
          <>
            <p>
              This removes <span className="num">{erase.questions}</span> question{erase.questions === 1 ? '' : 's'},{' '}
              <span className="num">{erase.attempts}</span> answer{erase.attempts === 1 ? '' : 's'},
              your mock exams, subjects and settings from this device. It cannot be undone.
            </p>
            <p>Your name, avatar, level and major stay{sync?.signedIn ? ', and you stay signed in. The copy in your account is not touched' : ''}.</p>
            <div className="row">
              <button type="button" className={btn.secondary} data-autofocus onClick={() => setErase(null)}>
                Keep my data
              </button>
              <AsyncButton
                className={btn.primary}
                onClick={async () => {
                  await eraseDevice();
                  // Start again on an empty Study, with nothing in memory from before.
                  window.location.replace(window.location.pathname);
                }}
              >
                Erase everything
              </AsyncButton>
            </div>
          </>
        )}
      </Dialog>

      <Dialog open={!!restore} onClose={() => setRestore(null)} title="Replace everything on this device?">
        {restore && (
          <>
            <p>
              The backup from {fmtDate(restore.backup.exportedAt)} has {count(restore.incoming.questions, 'question')} and{' '}
              {count(restore.incoming.attempts, 'answer')}.
            </p>
            <p>
              This device now has {count(restore.device.questions, 'question')} and {count(restore.device.attempts, 'answer')}. They will be
              replaced.
            </p>
            <div className="row">
              <button type="button" className={btn.secondary} data-autofocus onClick={() => setRestore(null)}>
                Cancel
              </button>
              <AsyncButton
                className={btn.primary}
                onClick={async () => {
                  await restoreBackup(restore.backup);
                  // The restored records are old by date but may be new to the account: sync from the start.
                  requestSync({ full: true });
                  setRestore(null);
                  announce('Backup restored');
                }}
              >
                Replace with backup
              </AsyncButton>
            </div>
          </>
        )}
      </Dialog>
    </Page>
  );
}
