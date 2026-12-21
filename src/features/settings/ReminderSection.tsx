import { useState } from 'react';
import { btn } from '../../ui/btn';
import { downloadText } from '../../ui/clipboard';
import { Select } from '../../ui/Select';
import { SettingRow } from '../../ui/SettingRow';
import { useAnnounce } from '../../ui/Status';
import { isoDay } from '../../domain/dates';
import { googleCalendarLink, reminderIcs } from '../../domain/reminder';

/** Every half hour from 5:00 in the morning to 11:30 at night, as "19:00". A list, so there is never a time to fix. */
const TIMES = Array.from({ length: 38 }, (_, i) => `${String(5 + Math.floor(i / 2)).padStart(2, '0')}:${i % 2 ? '30' : '00'}`);
const shown = (t: string) => new Date(`2000-01-01T${t}`).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });

/**
 * A daily reminder to study, put in her own calendar: the calendar rings on time with this app closed, offline,
 * or on a phone that blocks web notifications. The time is not kept here; the calendar holds it.
 */
export function ReminderSection({ examDate }: { examDate: string | null }) {
  const [time, setTime] = useState('19:00');
  const announce = useAnnounce();
  const today = isoDay(new Date());
  const plan = { time, today, examDate, url: `${location.origin}${location.pathname}`, now: new Date() };
  return (
    <section className="tile" aria-labelledby="set-reminder">
      <h2 id="set-reminder">Daily reminder</h2>
      <div>
        <SettingRow
          htmlFor="s-remind"
          label="Time"
          hint={examDate && examDate > today ? 'Every day, until the day before your exam.' : 'Every day. With an exam date, it ends the day before.'}
        >
          <Select id="s-remind" value={time} onChange={setTime}>
            {TIMES.map((t) => (
              <option key={t} value={t}>
                {shown(t)}
              </option>
            ))}
          </Select>
        </SettingRow>
      </div>
      <div className="row">
        <button
          type="button"
          className={btn.primary}
          onClick={() => {
            downloadText('let-prep-reminder.ics', reminderIcs(plan), 'text/calendar');
            announce('Reminder downloaded. Open it to add it to your calendar.');
          }}
        >
          Add to calendar
        </button>
        <a
          className={btn.secondary}
          href={googleCalendarLink({ ...plan, tz: Intl.DateTimeFormat().resolvedOptions().timeZone })}
          target="_blank"
          rel="noreferrer"
        >
          Add to Google Calendar
        </a>
      </div>
    </section>
  );
}
