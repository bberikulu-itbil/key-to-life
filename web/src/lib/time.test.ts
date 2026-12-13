// Run: npx tsx src/lib/time.test.ts
import assert from 'node:assert/strict'
import { codeFrom, routeFrom } from './qr'
import { noticeGroup } from './notices'
import { addDays, byCategory, cycleCode, streak, isSession, isoDow, lessonOn, rate, sessions, weekOf } from './time'

const weekly = { schedule: 'weekly' as const, on_date: null, weekdays: [1, 3], date_from: '2026-10-01', date_to: '2026-10-31' }
const once = { schedule: 'once' as const, on_date: '2026-10-25', weekdays: null, date_from: null, date_to: null }

assert.equal(isoDow('2026-10-12'), 1)                 // Monday
assert.equal(isoDow('2026-10-18'), 7)                 // Sunday
assert.equal(addDays('2026-10-31', 1), '2026-11-01')
assert.ok(isSession(weekly, '2026-10-14'))            // Wednesday in range
assert.ok(!isSession(weekly, '2026-10-15'))           // Thursday
assert.ok(!isSession(weekly, '2026-11-02'))           // Monday after range
assert.ok(isSession(once, '2026-10-25') && !isSession(once, '2026-10-26'))
assert.deepEqual(sessions(weekly, '2026-10-12', '2026-10-19'), ['2026-10-19', '2026-10-14', '2026-10-12'])
assert.deepEqual(weekOf('2026-10-16'), ['2026-10-12', '2026-10-13', '2026-10-14', '2026-10-15', '2026-10-16', '2026-10-17', '2026-10-18'])
assert.equal(rate(['present', 'late', 'absent', 'excused']), 67)
assert.equal(rate(['excused']), null)
assert.equal(rate([]), null)
const lesson = { weekday: 1, valid_from: '2026-10-19', valid_to: '2026-12-30' }
const autumn = [{ from_date: '2026-10-25', to_date: '2026-11-01' }]
assert.ok(lessonOn(lesson, '2026-10-19', autumn))     // first Monday of the term
assert.ok(!lessonOn(lesson, '2026-10-12', autumn))    // before the term
assert.ok(!lessonOn(lesson, '2026-10-26', autumn))    // Monday in the autumn break
assert.ok(lessonOn(lesson, '2026-11-02', autumn))     // back after the break
assert.ok(!lessonOn(lesson, '2027-01-04', autumn))    // after the term
assert.ok(lessonOn({ weekday: 1, valid_from: null, valid_to: null }, '2027-01-04', []))
assert.equal(cycleCode('2026-10-12', '2026-10-12'), 'A1')   // week A Monday
assert.equal(cycleCode('2026-10-16', '2026-10-12'), 'A5')
assert.equal(cycleCode('2026-10-09', '2026-10-12'), 'B5')   // the week before is B
assert.equal(cycleCode('2026-10-21', '2026-10-12'), 'B3')
assert.equal(cycleCode('2026-09-30', '2026-10-12'), 'A3')   // same as 14.10 in the posts
assert.equal(cycleCode('2026-10-18', '2026-10-12'), null)   // Sunday
console.log('time.ts ok')

import { daySlots, pickRange } from './time'
const res = { open_from: '08:00:00', open_to: '10:00:00', slot_minutes: 30 }
const sl = daySlots(res, [{ start_time: '08:30:00', end_time: '09:00:00', status: 'approved' }, { start_time: '09:30:00', end_time: '10:00:00', status: 'pending' }], false, '00:00')
assert.deepEqual(sl.map((s) => s.state), ['free', 'busy', 'free', 'pending'])
assert.deepEqual(sl.map((s) => s.start), ['08:00', '08:30', '09:00', '09:30'])
assert.equal(daySlots(res, [], true, '08:45')[0].state, 'past')
assert.deepEqual(pickRange(sl, null, 2), [2, 2])
assert.deepEqual(pickRange(sl, [0, 0], 2), [2, 2])          // range would cross a busy slot → restart
assert.deepEqual(pickRange(sl, [2, 2], 3), [2, 2])               // pending slot is not selectable
const free = daySlots(res, [], false, '00:00')
assert.deepEqual(pickRange(free, [0, 0], 2), [0, 2])
assert.equal(pickRange(free, [1, 1], 1), null)               // tap again to clear
console.log('slots ok')

import { chatTime } from './time'
const now = new Date(2026, 9, 16, 15, 0)
assert.equal(chatTime(new Date(2026, 9, 16, 9, 5).toISOString(), now), '09:05')
assert.equal(chatTime(new Date(2026, 9, 15, 23, 0).toISOString(), now), 'кеше')
assert.equal(chatTime(new Date(2026, 9, 1, 12, 0).toISOString(), now), '1 қазан')
console.log('chatTime ok')

import { nextSession } from './time'
assert.equal(nextSession(weekly, '2026-10-15'), '2026-10-19')
assert.equal(nextSession(once, '2026-10-20'), '2026-10-25')
assert.equal(nextSession(once, '2026-10-26'), null)
console.log('nextSession ok')

import { sessionTime, sessionType, scheduleLabel, planDates } from './time'
const multi = { ...weekly, slots: [{ wd: 1, start: '15:00', end: '16:30' }, { wd: 3, start: '17:00', end: '18:00' }], extra: [{ id: 'x', on_date: '2026-10-17', start_time: '10:00:00', end_time: '12:00:00', note: null }], start_time: '15:00:00', end_time: '16:30:00' }
assert.ok(isSession(multi, '2026-10-12') && isSession(multi, '2026-10-14') && isSession(multi, '2026-10-17'))   // Mon, Wed, extra Sat
assert.ok(!isSession(multi, '2026-10-13'))
assert.deepEqual(sessionTime(multi, '2026-10-14'), { start: '17:00', end: '18:00' })
assert.deepEqual(sessionTime(multi, '2026-10-17'), { start: '10:00', end: '12:00' })
console.log('slots+extra ok')

// calendar-only activity: no weekdays, sessions only from the calendar; type from the session, else the default
{
  const types = [{ id: 't1', name: 'Çalışma', importance: 1 as const, category: 'calisma' as const }, { id: 't3', name: 'KBO', importance: 3 as const, category: 'olympiad' as const }]
  const cal = { schedule: 'weekly' as const, on_date: null, weekdays: null, date_from: '2026-10-01', date_to: '2026-12-31', start_time: '15:00', end_time: '16:30', types, default_type_id: 't1',
    extra: [{ id: 'x', on_date: '2026-11-20', start_time: '09:00', end_time: '13:00', note: null, type_id: 't3' }] }
  assert.ok(!isSession(cal, '2026-10-14') && isSession(cal, '2026-11-20'))
  assert.equal(sessionType(cal, '2026-11-20')?.name, 'KBO')
  assert.equal(sessionType(cal, '2026-10-14')?.name, 'Çalışma')
  assert.equal(scheduleLabel(cal as never), 'Күнтізбе бойынша · 1 сабақ')
  console.log('calendar types ok')
}

assert.deepEqual(planDates('2026-10-19', '2026-10-31', 7, [1, 3]), ['2026-10-19', '2026-10-21', '2026-10-26', '2026-10-28'])
assert.deepEqual(planDates('2026-10-21', '2026-11-08', 14, [1, 7]), ['2026-10-25', '2026-11-02', '2026-11-08'])
assert.deepEqual(planDates('2026-10-21', '2026-11-08', 0, [1]), ['2026-10-21'])
console.log('planDates ok')

assert.equal(streak(new Set(['2026-10-16', '2026-10-17', '2026-10-18']), '2026-10-18'), 3)
assert.equal(streak(new Set(['2026-10-16', '2026-10-17']), '2026-10-18'), 2)   // today not ticked yet: the run is still alive
assert.equal(streak(new Set(['2026-10-15']), '2026-10-18'), 0)
console.log('streak ok')

{
  const a = { types: [{ id: 'c', name: 'Camp', importance: 2 as const, category: 'camp' as const }], default_type_id: null, extra: [{ id: 'x', on_date: '2026-10-10', start_time: '', end_time: '', note: null, type_id: 'c' }] }
  const r = byCategory(a, [{ session_date: '2026-10-10', status: 'present' }, { session_date: '2026-10-10', status: 'absent' }, { session_date: '2026-10-12', status: 'present' }])
  assert.deepEqual(r.find((x) => x.cat === 'camp'), { cat: 'camp', held: 1, pct: rate(['present', 'absent']) })
  assert.deepEqual(r.find((x) => x.cat === 'other'), { cat: 'other', held: 1, pct: 100 })
  console.log('byCategory ok')
}

{
  assert.equal(codeFrom('https://x.github.io/key-to-life/#/v/l-3f9a2c'), 'L-3F9A2C')
  assert.equal(codeFrom(' B-12AB '), 'B-12AB')
  assert.equal(codeFrom('https://example.com'), null)
  console.log('qr ok')
}

{
  assert.equal(noticeGroup({ title: 'Тіркелу өтініші', body: 'X', link: '/registrations' }).key, 'reg')
  assert.equal(noticeGroup({ title: 'Бронь сұрауы', body: 'Аты · 105 · 21.10 15:00', link: '/bookings/review?r=abc' }).key, 'book')
  assert.equal(noticeGroup({ title: 'Бронь', body: null, link: '/bookings' }).key, 'book')
  assert.equal(noticeGroup({ title: 'Шағым · 7B сыныбы', body: 'x', link: '/chats/reports?c=c1' }).key, 'rep')
  assert.equal(noticeGroup({ title: 'Іс-шара расталды', body: null, link: '/a/1' }).key, 'act')
  assert.equal(noticeGroup({ title: 'Рұқсат', body: null, link: '/leaves' }).key, 'leave')
  assert.equal(noticeGroup({ title: 'Жарыс', body: null, link: '/contest/x' }).key, 'contest')
  assert.equal(noticeGroup({ title: 'Ескертпе', body: null, link: '/conduct' }).key, 'conduct')
  assert.equal(noticeGroup({ title: 'Пікір', body: null, link: '/p/1' }).key, 'feed')
  assert.equal(noticeGroup({ title: 'x', body: null, link: '/me' }).key, 'sys')
  console.log('notices ok')
}

// dormitory placement
import { allocate, flagsFor, historyFrom, prevTerm, termOf } from './dorm'
assert.equal(termOf('2026-10-29'), '2026-2027-1')
assert.equal(termOf('2026-11-03'), '2026-2027-2')
assert.equal(termOf('2027-02-10'), '2026-2027-3')
assert.equal(termOf('2027-04-10'), '2026-2027-4')
assert.equal(prevTerm('2026-2027-1'), '2025-2026-4')
assert.equal(prevTerm('2026-2027-3'), '2026-2027-2')
{
  // last term: a+b in r1, c+d in r2; now 4 boys, 2 rooms of 2 → the only clean answer swaps partners and rooms
  const h = historyFrom([
    { term: '2026-2027-1', student_id: 'a', room_id: 'r1' }, { term: '2026-2027-1', student_id: 'b', room_id: 'r1' },
    { term: '2026-2027-1', student_id: 'c', room_id: 'r2' }, { term: '2026-2027-1', student_id: 'd', room_id: 'r2' },
  ], '2026-2027-2')
  const rooms = [{ id: 'r1', capacity: 2, others: [] }, { id: 'r2', capacity: 2, others: [] }]
  const p = allocate(['a', 'b', 'c', 'd'], rooms, {}, h)
  const f = flagsFor(p, rooms, h)
  assert.ok(Object.values(f).every((x) => x.pair.length === 0), 'no repeated pair')
  assert.ok(p.a !== p.b && p.c !== p.d)
  // a pinned to r1 again gets the room flag, nobody is left out
  const q = allocate(['a', 'b', 'c', 'd'], rooms, { a: 'r1' }, h)
  assert.equal(q.a, 'r1')
  assert.ok(flagsFor(q, rooms, h).a.room)
  assert.ok(Object.values(q).every(Boolean))
  // another class's boy already in r1 takes a bed: only one of ours fits there
  const r = allocate(['a', 'b', 'c'], [{ id: 'r1', capacity: 2, others: ['z'] }, { id: 'r2', capacity: 2, others: [] }], {}, h)
  assert.equal(Object.values(r).filter((x) => x === 'r1').length, 1)
}
import { dormCodeFrom, nextTerm } from './dorm'
assert.equal(nextTerm('2026-2027-4'), '2027-2028-1')
assert.equal(dormCodeFrom('https://x.io/app/#/dorm/item/D-AB12CD34'), 'D-AB12CD34')
assert.equal(dormCodeFrom('d-ab12'), 'D-AB12')
assert.equal(dormCodeFrom('L-3F9A2C'), null)
console.log('dorm ok')
assert.equal(routeFrom('https://x.io/#/v/L-3F9A2C'), '/v/L-3F9A2C')
assert.equal(routeFrom('b-12ab'), '/v/B-12AB')
assert.equal(routeFrom('https://x.io/#/cert/C-1A2B3C'), '/cert/C-1A2B3C')
assert.equal(routeFrom('c-1a2b3c'), '/cert/C-1A2B3C')
assert.equal(routeFrom('https://x.io/#/dorm/item/D-AB12CD34'), '/dorm/item/D-AB12CD34')
assert.equal(routeFrom('D-AB12'), '/dorm/item/D-AB12')
assert.equal(routeFrom('https://x.io/#/a/0f8e2a9c-1b2c-4d5e-8f90-123456789abc'), '/a/0f8e2a9c-1b2c-4d5e-8f90-123456789abc')
assert.equal(routeFrom('hello'), null)
console.log('routeFrom ok')
import { weekendOf } from './dorm'
assert.equal(weekendOf('2026-10-29'), '2026-10-31')
assert.equal(weekendOf('2026-10-31'), '2026-10-31')
assert.equal(weekendOf('2026-11-01'), '2026-10-31')
assert.equal(weekendOf('2026-11-02'), '2026-11-07')
console.log('weekend ok')
import { MBTI, mbtiScore } from './mbti'
assert.equal(MBTI.length, 70)
assert.equal(mbtiScore(Array(70).fill(-3)).type, 'ESTJ')
assert.equal(mbtiScore(Array(70).fill(3)).type, 'INFP')
assert.equal(mbtiScore(Array(70).fill(0)).type, 'XXXX')
{ // only the E/I column (items 1, 8, 15 … ) leans right
  const a = Array.from({ length: 70 }, (_, i) => (i % 7 === 0 ? 2 : -1))
  const r = mbtiScore(a)
  assert.equal(r.type, 'ISTJ'); assert.equal(r.pct[0], 17); assert.equal(r.pct[1], 67)
}
console.log('mbti ok')

import { MI, miKind, miScore } from './mi'
assert.equal(MI.length, 90)
assert.deepEqual([0, 1, 2, 3, 4, 5, 6, 7, 8].map((k) => MI.filter((_, i) => miKind(i) === k).length), Array(9).fill(10))
assert.deepEqual(miScore(Array(90).fill(3)), Array(9).fill(100))
assert.deepEqual(miScore(Array(90).fill(-3)), Array(9).fill(0))
console.log('mi ok')

import { HOLLAND, HOLLAND_SIDES, hollandScore } from './holland'
assert.equal(HOLLAND.length, 42)
// every three pairs hold all six letters once
for (let g = 0; g < 42; g += 3) assert.equal(new Set(HOLLAND_SIDES.slice(g, g + 3).flat()).size, 6)
assert.deepEqual(hollandScore(HOLLAND_SIDES.map((p) => (p[0] === 'I' ? -1 : p[1] === 'I' ? 1 : -1))).counts[1], 14)
console.log('holland ok')

import { fundTotals } from './money'
// numeric columns arrive from PostgREST as strings
assert.deepEqual(fundTotals([{ amount: '10000', planned: false }, { amount: -2500, planned: false }, { amount: '-4000.50', planned: true }]), { balance: 7500, planned: -4000.5, after: 3499.5 })
console.log('fund ok')

import { mentorStatus } from './mentor'
{
  const now = Date.UTC(2026, 9, 31), day = 86400e3
  assert.deepEqual(mentorStatus([], 30, now), { days: null, next: false, due: true })
  assert.deepEqual(mentorStatus([{ starts_at: '', done_at: new Date(now - 10 * day).toISOString() }], 30, now), { days: 10, next: false, due: false })
  assert.equal(mentorStatus([{ starts_at: '', done_at: new Date(now - 40 * day).toISOString() }], 30, now).due, true)
  // a planned meeting covers an overdue student
  assert.equal(mentorStatus([{ starts_at: new Date(now + day).toISOString(), done_at: null }], 30, now).due, false)
  console.log('mentor ok')
}

import { avgStars, seasonAvgs } from './stars'
assert.equal(avgStars([]), null)
assert.deepEqual(avgStars([5, 4, null, 4]), { avg: 4.3, n: 3 })
assert.deepEqual(seasonAvgs([{ 1: 5, 2: 3 }, { 1: 4 }], 2), [{ avg: 4.5, n: 2 }, { avg: 3, n: 1 }])
console.log('stars ok')

import { parseTags, scaleAmount } from './recipe'
assert.equal(scaleAmount(200, 4, 10), 500)
assert.equal(scaleAmount(1, 3, 2), 0.67)
assert.equal(scaleAmount(null, 4, 8), null)
assert.deepEqual(parseTags('#Пудинг #десерт, шоколад #пудинг'), ['пудинг', 'десерт', 'шоколад'])
console.log('recipe ok')

import { groupSeries, pagesByDay } from './stars'
{
  const g = groupSeries([{ id: 'a' }, { id: 'h2', series: 'HP', series_no: 2 }, { id: 'b' }, { id: 'h1', series: 'hp ', series_no: 1 }])
  assert.deepEqual(g.map((x) => x.items.map((i) => i.id)), [['a'], ['h1', 'h2'], ['b']])
  const d = pagesByDay([{ on_date: '2026-11-17', pages: 10 }, { on_date: '2026-11-17', pages: 5 }, { on_date: '2026-11-15', pages: 3 }, { on_date: '2026-10-01', pages: 99 }], 3, '2026-11-17')
  assert.deepEqual(d, [{ day: '2026-11-15', pages: 3 }, { day: '2026-11-16', pages: 0 }, { day: '2026-11-17', pages: 15 }])
  console.log('series ok')
}

// night duty 3-week cycle (lib/duty.ts), week 1 starting Monday 2026-11-23 — same as SQL duty_week()
import { dutyWeek } from './duty'
assert.equal(dutyWeek('2026-11-23', '2026-11-23'), 1)
assert.equal(dutyWeek('2026-11-29', '2026-11-23'), 1)
assert.equal(dutyWeek('2026-11-30', '2026-11-23'), 2)
assert.equal(dutyWeek('2026-12-07', '2026-11-23'), 3)
assert.equal(dutyWeek('2026-12-14', '2026-11-23'), 1)
assert.equal(dutyWeek('2026-11-16', '2026-11-23'), 3)
console.log('duty ok')

// timetable clashes: one teacher or room in two places; a group lesson shared by classes and a class's parallel groups are fine
{
  const { clashes } = await import('./schedule')
  const l = (id: string, cls: string, subject: string, start: string, end: string, t: string | null, room: string | null, wd = 1) =>
    ({ id, class_id: cls, subject, weekday: wd, start_time: start, end_time: end, teacher_id: null, teacher_name: t, room })
  const c = clashes([
    l('a', '7A', 'Алгебра', '08:30', '09:15', 'Ахметова А.', '204'), l('b', '7B', 'Геометрия', '08:30', '09:15', 'ахметова а. ', '205'),   // same teacher
    l('c', '8A', 'Химия', '09:00', '09:45', 'Бек Б.', '204 каб.'),                                                                    // room 204 overlaps a
    l('d', '7A', 'Физика', '09:20', '10:05', 'Бек Б.', '204'),                                                                        // teacher and room overlap c
    l('e', '7A', 'Түрік тілі', '09:30', '10:00', null, null), l('f', '9A', 'Алгебра', '08:30', '09:15', 'Ахметова А.', '204', 2),     // a group of 7A; other day
    l('g', '10A', 'Физика', '10:35', '11:20', 'Олжас', null), l('h', '10B', 'Физика', '10:35', '11:20', 'Олжас', null),               // one group lesson in two classes
    l('i', '10A', 'География', '10:35', '11:20', 'Рамазан', '406'),                                                                   // parallel group of 10A
  ])
  assert.deepEqual(c.get('a')?.map((x) => x.why).sort(), ['room', 'teacher'])
  assert.deepEqual(c.get('b'), [{ with: 'a', why: 'teacher' }])
  assert.deepEqual(c.get('d'), [{ with: 'c', why: 'teacher' }, { with: 'c', why: 'room' }])
  for (const id of ['e', 'f', 'g', 'h', 'i']) assert.equal(c.has(id), false, id)
}

// teacher card: what is on now or within the next hour
{
  const { withinHour } = await import('./schedule')
  const ls = [{ id: 'a', start_time: '08:30:00', end_time: '09:15:00' }, { id: 'b', start_time: '09:20:00', end_time: '10:05:00' }, { id: 'c', start_time: '10:35:00', end_time: '11:20:00' }]
  assert.deepEqual(withinHour(ls, '09:00').map((l) => l.id), ['a', 'b'])
  assert.deepEqual(withinHour(ls, '09:16').map((l) => l.id), ['b'])
  assert.deepEqual(withinHour(ls, '11:30').map((l) => l.id), [])
}

// etude «Көшіру»: present/late → present or stays, absent → absent or leaves, excused asked, unmarked skipped
{
  const { copyMarks } = await import('./etude')
  const src = { a: { status: 'present' as const }, b: { status: 'late' as const, late_min: 10 }, c: { status: 'absent' as const }, d: { status: 'excused' as const } }
  assert.deepEqual(copyMarks(src, 'e2'), { marks: { a: { status: 'present' }, b: { status: 'present' }, c: { status: 'absent' } }, ask: ['d'] })
  assert.deepEqual(copyMarks(src, 'dorm').marks, { a: { status: 'stays' }, b: { status: 'stays' }, c: { status: 'leaves' } })
}

// app-open suggestion: the lesson being taught now, else etude roll call 19:00–21:00 for tutors / duty
{
  const { rollSuggestion } = await import('./etude')
  const ls = [{ id: 'a', weekday: 1, start_time: '08:30:00', end_time: '09:15:00', subject: 'Алгебра' }, { id: 'e', weekday: 1, start_time: '19:00:00', end_time: '19:45:00', subject: 'Этюд-1' }]
  assert.deepEqual(rollSuggestion('08:40', 1, ls, false), { kind: 'lesson', lesson: ls[0] })
  assert.equal(rollSuggestion('08:40', 2, ls, false), null)
  assert.equal(rollSuggestion('09:15', 1, ls, false), null)
  assert.deepEqual(rollSuggestion('19:10', 1, ls, true), { kind: 'etude' })
  assert.equal(rollSuggestion('19:10', 1, ls, false), null)
  assert.equal(rollSuggestion('21:00', 1, ls, true), null)
}
{
  const { roomFits, addMinutes } = await import('./schedule')
  const r = { open_from: '08:00:00', open_to: '22:00:00', max_minutes: 90 }
  const busy = [{ start_time: '14:00:00', end_time: '15:00:00' }]
  assert.equal(addMinutes('15:00', 120), '17:00')
  assert.equal(roomFits(r, busy, '15:00', '17:00', true), true)    // touching edge is fine
  assert.equal(roomFits(r, busy, '15:00', '17:00'), false)         // over max_minutes
  assert.equal(roomFits(r, busy, '13:30', '14:30', true), false)   // overlaps a lesson
  assert.equal(roomFits(r, busy, '21:00', '23:00', true), false)   // after closing
}
{
  const { TALENT, TALENT_N, talentScore, talentRank, talentDomains } = await import('./talentmap')
  assert.equal(TALENT_N, 34)
  assert.equal(TALENT.length, 136)
  // agreeing with everything: agree-keyed 6+6+6, reverse-keyed 0 → 75% for every trait
  assert.ok(talentScore(Array(136).fill(3)).every((v) => v === 75))
  // trait 5 all the way up (incl. its reverse item at 3*34+5 = disagree), the rest neutral
  const a = Array(136).fill(0); [5, 39, 73].forEach((i) => (a[i] = 3)); a[107] = -3
  const s = talentScore(a)
  assert.equal(s[5], 100); assert.equal(s[0], 50)
  assert.equal(talentRank(s)[0], 5)
  assert.equal(talentDomains(s).influencing, 50)
  console.log('talent ok')
}
{
  const { TALENT_DESC, TALENT_N, talentScore, talentSummary, talentPrompt } = await import('./talentmap')
  assert.equal(TALENT_DESC.length, TALENT_N)
  // strategic traits (26–33) high, the rest neutral → strategic leads, its pair text is there
  const a = Array(136).fill(0); for (let k = 26; k < 34; k++) [k, k + 34, k + 68].forEach((i) => (a[i] = 3))
  const sum = talentSummary(talentScore(a))
  assert.ok(sum[0].startsWith('Ең күшті доменіңіз — Стратегиялық ойлау'))
  assert.ok(sum.every(Boolean))
  const p = talentPrompt('Демо', '7B сынып оқушысы', talentScore(a))
  assert.ok(p.includes('34. ') && p.includes('Демо, 7B сынып оқушысы'))
  console.log('talent text ok')
}
{
  const { TALENT_EN, TALENT_N, talentName } = await import('./talentmap')
  assert.equal(TALENT_EN.length, TALENT_N)
  assert.equal(talentName(26, 'en'), 'Lifelong Learner'); assert.equal(talentName(26, 'ru'), 'Ученик')
  console.log('talent names ok')
}
{
  const { TALENT_GALLUP, TALENT_N, talentName } = await import('./talentmap')
  assert.equal(TALENT_GALLUP.length, TALENT_N)
  assert.equal(talentName(13, 'gallup'), 'Woo'); assert.equal(talentName(33, 'gallup'), 'Strategic')
  console.log('talent gallup ok')
}
{
  const { talentLayout, TALENT_GALLUP } = await import('./talentmap')
  assert.deepEqual(talentLayout('executing').map((k) => TALENT_GALLUP[k]), ['Achiever', 'Arranger', 'Belief', 'Consistency', 'Deliberative', 'Discipline', 'Focus', 'Responsibility', 'Restorative'])
  console.log('talent layout ok')
}
