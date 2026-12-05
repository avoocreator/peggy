import { describe, expect, it } from 'vitest';
import { parseIcs, expand, onDay } from './ics';

const wrap = (b: string) => `BEGIN:VCALENDAR\r\nVERSION:2.0\r\n${b}\r\nEND:VCALENDAR`;
const ev = (lines: string[]) => `BEGIN:VEVENT\r\nUID:x1\r\n${lines.join('\r\n')}\r\nEND:VEVENT`;
const D = (s: string) => new Date(s);

describe('ics', () => {
  it('event seharian + lipat baris', () => {
    const l = parseIcs(wrap(ev(['DTSTART;VALUE=DATE:20261201', 'DTEND;VALUE=DATE:20261202', 'SUMMARY:Hacktiv - AI', ' Training'])));
    const x = expand(l, new Date(2026, 11, 1), new Date(2026, 11, 3));
    expect(x).toHaveLength(1); expect(x[0].allDay).toBe(true); expect(x[0].title).toBe('Hacktiv - AITraining');
  });
  it('TZID Asia/Jakarta -> UTC', () => {
    const l = parseIcs(wrap(ev(['DTSTART;TZID=Asia/Jakarta:20261203T090000', 'DTEND;TZID=Asia/Jakarta:20261203T100000', 'SUMMARY:Rapat'])));
    const x = expand(l, D('2026-12-03T00:00:00Z'), D('2026-12-04T00:00:00Z'));
    expect(new Date(x[0].start).toISOString()).toBe('2026-12-03T02:00:00.000Z');
    expect(x[0].end - x[0].start).toBe(3600000);
  });
  it('mingguan BYDAY + COUNT + EXDATE', () => {
    const l = parseIcs(wrap(ev(['DTSTART:20261202T020000Z', 'DTEND:20261202T030000Z', 'RRULE:FREQ=WEEKLY;BYDAY=WE,FR;COUNT=6', 'EXDATE:20261204T020000Z', 'SUMMARY:Kuliah'])));
    const x = expand(l, D('2026-11-30T00:00:00Z'), D('2027-02-01T00:00:00Z'));
    expect(x.map((i) => new Date(i.start).toISOString().slice(0, 10))).toEqual(['2026-12-02', '2026-12-09', '2026-12-11', '2026-12-16', '2026-12-18']);
  });
  it('bulanan Selasa ke-2 dan UNTIL', () => {
    const l = parseIcs(wrap(ev(['DTSTART:20261208T030000Z', 'DTEND:20261208T040000Z', 'RRULE:FREQ=MONTHLY;BYDAY=2TU;UNTIL=20270210T000000Z', 'SUMMARY:Bulanan'])));
    const x = expand(l, D('2026-12-01T00:00:00Z'), D('2027-06-01T00:00:00Z'));
    expect(x.map((i) => new Date(i.start).toISOString().slice(0, 10))).toEqual(['2026-12-08', '2027-01-12', '2027-02-09']);
  });
  it('override RECURRENCE-ID', () => {
    const base = ev(['DTSTART:20261201T020000Z', 'DTEND:20261201T030000Z', 'RRULE:FREQ=DAILY;COUNT=3', 'SUMMARY:A']);
    const ov = `BEGIN:VEVENT\r\nUID:x1\r\nRECURRENCE-ID:20261202T020000Z\r\nDTSTART:20261202T050000Z\r\nDTEND:20261202T060000Z\r\nSUMMARY:A (pindah)\r\nEND:VEVENT`;
    const x = expand(parseIcs(wrap(base + '\r\n' + ov)), D('2026-12-01T00:00:00Z'), D('2026-12-10T00:00:00Z'));
    expect(x.map((i) => i.title)).toEqual(['A', 'A (pindah)', 'A']);
  });
  it('onDay memilih event hari itu', () => {
    const l = parseIcs(wrap(ev(['DTSTART;VALUE=DATE:20261202', 'SUMMARY:S'])));
    const x = expand(l, new Date(2026, 11, 1), new Date(2026, 11, 9));
    expect(onDay(x, new Date(2026, 11, 2))).toHaveLength(1); expect(onDay(x, new Date(2026, 11, 3))).toHaveLength(0);
  });
});
