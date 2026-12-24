import { useRef, useState, type ReactNode } from 'react';
import { Page } from '../../ui/Page';
import { saveSettings } from '../../db/repo';
import type { Level, Settings } from '../../domain/types';
import { NameField, ProfileEditor } from '../settings/ProfileEditor';
import { btn } from '../../ui/btn';
import { Icon } from '../../ui/Icon';
import { DateField } from '../../ui/DateField';
import { isoDay } from '../../domain/dates';
import { FieldError, describedBy } from '../../ui/FieldError';
import { Snow, SnowToggle } from '../../ui/snow/Snow';

const NEED_MAJOR = 'Type your major, for example Filipino.';
const STEPS = ['Your name', 'Your LET', 'Your avatar'];
const LEVELS: { id: Level; name: string; line: string }[] = [
  { id: 'elementary', name: 'Elementary', line: 'General and Professional Education' },
  { id: 'secondary', name: 'Secondary', line: 'Adds your major as a third part' },
];

/**
 * Shown once, before anything else, one question at a time: your name, which LET you take and when, then your
 * avatar. Secondary takers name their major here, so the Specialization part is ready from the start. All of it
 * can be changed later in Settings.
 */
export function Welcome({ settings }: { settings: Settings }) {
  const [step, setStep] = useState(0);
  const [level, setLevel] = useState<Level>(settings.level);
  const [major, setMajor] = useState(settings.major);
  const [majorError, setMajorError] = useState('');
  const heading = useRef<HTMLHeadingElement>(null);

  const go = (to: number) => {
    setStep(to);
    requestAnimationFrame(() => heading.current?.focus());
  };
  const next = () => {
    if (step === 1) {
      if (level === 'secondary' && !major.trim()) {
        setMajorError(NEED_MAJOR);
        document.getElementById('w-major')?.focus();
        return;
      }
      const date = document.getElementById('w-date') as HTMLInputElement;
      if (!date.checkValidity()) {
        date.focus();
        return;
      }
      saveSettings({ level, major: level === 'secondary' ? major.trim() : settings.major });
    }
    if (step === STEPS.length - 1) saveSettings({ onboarded: true });
    else go(step + 1);
  };

  const title = ['What is your name?', 'Which LET are you taking?', 'Pick your avatar'][step];
  const body: ReactNode[] = [
    <NameField key="name" s={settings} />,
    <>
      <fieldset aria-labelledby="w-title">
        <div className="choice-pair">
          {LEVELS.map((l) => (
            <label key={l.id} className="kn-answer" data-selected={level === l.id}>
              <input type="radio" name="w-level" checked={level === l.id} onChange={() => (setLevel(l.id), setMajorError(''))} />
              <span className="kn-answer__radio" aria-hidden="true" />
              <span>
                <span className="setting-name">{l.name}</span>
                <span className="caption">{l.line}</span>
              </span>
            </label>
          ))}
        </div>
      </fieldset>
      {level === 'secondary' && (
        <div className="kn-field">
          <label htmlFor="w-major">Major</label>
          <input
            className="kn-input"
            id="w-major"
            type="text"
            required
            placeholder="Filipino"
            aria-invalid={!!majorError}
            aria-describedby={describedBy('w-major', majorError)}
            value={major}
            onChange={(e) => (setMajor(e.target.value), setMajorError(''))}
          />
          <FieldError input="w-major" text={majorError} />
        </div>
      )}
      <div className="kn-field">
        <label htmlFor="w-date">Exam date</label>
        <DateField id="w-date" value={settings.examDate} min={isoDay(new Date())} onChange={(examDate) => saveSettings({ examDate })} />
        <span className="kn-hint">Home counts the days down to it. Leave it blank if you have no date yet.</span>
      </div>
    </>,
    <ProfileEditor key="avatar" s={settings} avatarOnly />,
  ];

  return (
    <>
      <Snow />
      <Page title="Welcome, LPT" actions={<SnowToggle />}>
        <ol className="progress-steps" aria-label="Steps">
          {STEPS.map((name, i) => (
            <li key={name} className={i < step ? 'is-done' : undefined} aria-current={i === step ? 'step' : undefined}>
              <span className="progress-mark" aria-hidden="true">
                {i < step ? <Icon name="check" /> : i + 1}
              </span>
              <span className="progress-name">
                {name}
                {i < step && <span className="sr-only">, done</span>}
              </span>
            </li>
          ))}
        </ol>
        <form
          className="tile"
          // The app says what is wrong under the field, not the browser in a bubble.
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            next();
          }}
        >
          <h2 id="w-title" ref={heading} tabIndex={-1}>
            {title}
          </h2>
          {body[step]}
          <div className="spread">
            {step > 0 ? (
              <button type="button" className={btn.quiet} onClick={() => go(step - 1)}>
                Back
              </button>
            ) : (
              <span className="caption">You can change all of this later in Settings.</span>
            )}
            <button type="submit" className={btn.primary}>
              {step === STEPS.length - 1 ? 'Start reviewing' : 'Next'}
            </button>
          </div>
        </form>
      </Page>
    </>
  );
}
