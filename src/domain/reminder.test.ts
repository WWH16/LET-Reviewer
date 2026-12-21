import { describe, expect, it } from 'vitest';
import { googleCalendarLink, reminderIcs } from './reminder';

const plan = { time: '19:00', today: '2026-12-21', examDate: '2027-03-28', url: 'https://let.example/', now: new Date('2026-12-21T03:04:05Z') };

describe('reminderIcs', () => {
  it('rings daily at her time until the day before the exam, in lines a calendar accepts', () => {
    const ics = reminderIcs(plan);
    const lines = ics.split('\r\n');
    expect(lines[0]).toBe('BEGIN:VCALENDAR');
    expect(lines).toContain('DTSTART:20261221T190000');
    expect(lines).toContain('DURATION:PT30M');
    expect(lines).toContain('RRULE:FREQ=DAILY;UNTIL=20270327T235959');
    expect(lines).toContain('DTSTAMP:20261221T030405Z');
    expect(lines).toContain('TRIGGER:PT0M');
    expect(ics.endsWith('END:VCALENDAR\r\n')).toBe(true);
    // Long lines fold at 75 characters, and unfold to the escaped text.
    expect(lines.every((l) => l.length <= 75)).toBe(true);
    expect(ics.replace(/\r\n /g, '')).toContain(
      "DESCRIPTION:Answer today's new questions\\, then review the ones you missed.\\nOpen LET Prep: https://let.example/",
    );
  });

  it('repeats with no end when there is no exam date, or it is not after today', () => {
    expect(reminderIcs({ ...plan, examDate: null })).toContain('RRULE:FREQ=DAILY\r\n');
    expect(reminderIcs({ ...plan, examDate: '2026-12-21' })).toContain('RRULE:FREQ=DAILY\r\n');
  });
});

describe('googleCalendarLink', () => {
  it('fills in the same daily event in her time zone, past midnight too', () => {
    const u = new URL(googleCalendarLink({ ...plan, time: '23:45', tz: 'Asia/Manila' }));
    expect(u.origin + u.pathname).toBe('https://calendar.google.com/calendar/render');
    expect(u.searchParams.get('action')).toBe('TEMPLATE');
    expect(u.searchParams.get('text')).toBe('Study for the LET');
    expect(u.searchParams.get('dates')).toBe('20261221T234500/20261222T001500');
    expect(u.searchParams.get('recur')).toBe('RRULE:FREQ=DAILY;UNTIL=20270327T235959');
    expect(u.searchParams.get('ctz')).toBe('Asia/Manila');
  });
});
