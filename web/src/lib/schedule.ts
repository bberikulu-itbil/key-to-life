/* School timetable checks for the admin editor: who or which room is in two places at once. */
type L = { id: string; class_id: string; subject: string; weekday: number; start_time: string; end_time: string; teacher_id: string | null; teacher_name: string | null; room: string | null }

export const teacherKey = (l: L) => l.teacher_id ?? (l.teacher_name?.trim().toLowerCase() || null)
export const roomKey = (l: L) => l.room?.trim().toLowerCase().replace(/\s*(каб\.?|кабинет)\s*/g, '') || null

/** For each clashing lesson: the ids it clashes with and why ('teacher' | 'room' | 'class'). */
export function clashes(ls: L[]): Map<string, { with: string; why: 'teacher' | 'room' | 'class' }[]> {
  const out = new Map<string, { with: string; why: 'teacher' | 'room' | 'class' }[]>()
  const add = (a: L, b: L, why: 'teacher' | 'room' | 'class') => {
    for (const [x, y] of [[a, b], [b, a]]) out.set(x.id, [...(out.get(x.id) ?? []), { with: y.id, why }])
  }
  const byDay = new Map<number, L[]>()
  for (const l of ls) byDay.set(l.weekday, [...(byDay.get(l.weekday) ?? []), l])
  for (const day of byDay.values()) {
    for (let i = 0; i < day.length; i++) for (let j = i + 1; j < day.length; j++) {
      const a = day[i], b = day[j]
      if (!(a.start_time < b.end_time && b.start_time < a.end_time)) continue
      // one group lesson shown in several classes (10–11 electives): same subject, teacher and time (room missing on one copy is fine) is not a clash
      if (a.class_id !== b.class_id && a.subject === b.subject && a.start_time === b.start_time && teacherKey(a) === teacherKey(b) && (!roomKey(a) || !roomKey(b) || roomKey(a) === roomKey(b))) continue
      if (teacherKey(a) && teacherKey(a) === teacherKey(b)) add(a, b, 'teacher')
      if (roomKey(a) && roomKey(a) === roomKey(b)) add(a, b, 'room')
      // two lessons of one class at once are its groups (electives, split languages) unless they share a teacher or room
      if (a.class_id === b.class_id && teacherKey(a) === teacherKey(b) && roomKey(a) === roomKey(b) && a.subject === b.subject) add(a, b, 'class')
    }
  }
  return out
}

/** Lessons going on now or starting within the next hour ("HH:MM" strings compare as times). */
export function withinHour<T extends { start_time: string; end_time: string }>(ls: T[], now: string): T[] {
  const [h, m] = now.split(':').map(Number)
  const later = `${String(Math.min(h + 1, 23)).padStart(2, '0')}:${String(m).padStart(2, '0')}`
  return ls.filter((l) => l.start_time.slice(0, 5) < later && l.end_time.slice(0, 5) > now).sort((a, b) => a.start_time.localeCompare(b.start_time))
}

/** Room is free for [start, end) (HH:MM): inside its opening hours, within max_minutes, nothing overlapping. */
export function roomFits(r: { open_from: string; open_to: string; max_minutes?: number | null }, busy: { start_time: string; end_time: string }[], start: string, end: string, boss = false) {
  const mins = (t: string) => +t.slice(0, 2) * 60 + +t.slice(3, 5)
  if (start < r.open_from.slice(0, 5) || end > r.open_to.slice(0, 5) || end <= start) return false
  if (!boss && r.max_minutes && mins(end) - mins(start) > r.max_minutes) return false
  return !busy.some((b) => b.start_time.slice(0, 5) < end && b.end_time.slice(0, 5) > start)
}
export const addMinutes = (t: string, m: number) => { const x = +t.slice(0, 2) * 60 + +t.slice(3, 5) + m; return `${String(Math.floor(x / 60)).padStart(2, '0')}:${String(x % 60).padStart(2, '0')}` }
