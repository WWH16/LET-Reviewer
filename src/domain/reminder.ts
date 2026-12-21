// A daily study reminder as a calendar event, since a calendar rings on time even with the app closed: an .ics file
// that any calendar app opens, or a Google Calendar link for phones whose calendar is Google's. Times are floating
// (no zone), so it rings at her chosen hour wherever she is.
import { addDays } from './dates';

export interface ReminderPlan {
  /** "HH:MM", 24-hour. */
  time: string;
  /** The first day, YYYY-MM-DD. */
  today: string;
  /** It stops the day before. With none, or none after today, it repeats with no end. */
  examDate: string | null;
  /** The app, linked from the event. */
  url: string;
  now: Date;
}

const TITLE = 'Study for the LET';
const MINUTES = 30;

/** 2026-12-21 and 19:00 as 20261221T190000. */
const stamp = (day: string, time: string) => `${day.replaceAll('-', '')}T${time.replace(':', '')}00`;
/** A Date's UTC fields in the same form. */
const utc = (t: Date) => t.toISOString().replace(/[-:]/g, '').slice(0, 15);

const rule = (p: ReminderPlan) =>
  p.examDate && p.examDate > p.today ? `RRULE:FREQ=DAILY;UNTIL=${addDays(p.examDate, -1).replaceAll('-', '')}T235959` : 'RRULE:FREQ=DAILY';

const details = (url: string) => `Answer today's new questions, then review the ones you missed.\nOpen LET Prep: ${url}`;

/** TEXT values escape backslashes, semicolons, commas and line breaks (RFC 5545, 3.3.11). */
const text = (s: string) => s.replace(/[\\;,]/g, (c) => `\\${c}`).replace(/\n/g, '\\n');

/** A line over 75 characters goes on in lines that start with a space (RFC 5545, 3.1). Every value here is ASCII. */
function fold(line: string) {
  const parts = [line.slice(0, 75)];
  for (let i = 75; i < line.length; i += 74) parts.push(` ${line.slice(i, i + 74)}`);
  return parts.join('\r\n');
}

/** The event as an .ics file. Its UID is fixed, so adding it again with another time replaces it. */
export function reminderIcs(p: ReminderPlan): string {
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//LET Prep//Study reminder//EN',
    'BEGIN:VEVENT',
    `UID:daily-study@${new URL(p.url).host}`,
    `DTSTAMP:${utc(p.now)}Z`,
    `DTSTART:${stamp(p.today, p.time)}`,
    `DURATION:PT${MINUTES}M`,
    rule(p),
    `SUMMARY:${TITLE}`,
    `DESCRIPTION:${text(details(p.url))}`,
    `URL:${p.url}`,
    'BEGIN:VALARM',
    'ACTION:DISPLAY',
    `DESCRIPTION:${TITLE}`,
    'TRIGGER:PT0M',
    'END:VALARM',
    'END:VEVENT',
    'END:VCALENDAR',
  ];
  return `${lines.map(fold).join('\r\n')}\r\n`;
}

/** The same event, filled in on Google Calendar's new-event page in her time zone. Nothing is saved until she saves it. */
export function googleCalendarLink(p: ReminderPlan & { tz: string }): string {
  const [y, mo, d] = p.today.split('-').map(Number);
  const [h, m] = p.time.split(':').map(Number);
  const end = utc(new Date(Date.UTC(y, mo - 1, d, h, m + MINUTES)));
  const query = new URLSearchParams({
    action: 'TEMPLATE',
    text: TITLE,
    details: details(p.url),
    dates: `${stamp(p.today, p.time)}/${end}`,
    recur: rule(p),
    ctz: p.tz,
  });
  return `https://calendar.google.com/calendar/render?${query}`;
}
