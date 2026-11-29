import type { DutyOverride, StaffAbsence, TeacherDuty } from './api'
import { addDays, fmtDate, isoDow, parse } from './time'

/** Night duty runs on a 3-week cycle; week 1 starts on the Monday a deputy set. */
const mondayOf = (d: string) => addDays(d, 1 - isoDow(d))
const days = (a: string, b: string) => Math.round((parse(a).getTime() - parse(b).getTime()) / 864e5)
export const dutyWeek = (date: string, start: string) => ((((days(mondayOf(date), mondayOf(start)) / 7) % 3) + 3) % 3) + 1
export const fallsOn = (d: TeacherDuty, date: string, start: string) => d.weekday === isoDow(date) && (d.rotation == null || d.rotation === dutyWeek(date, start))

/** Who is on a duty on a date, once hand-overs and covers are counted. */
export function onDuty(d: TeacherDuty, date: string, ov: DutyOverride[]) {
  const o = ov.find((x) => x.duty_id === d.id && x.on_date === date)
  if (o?.status === 'active') return { name: o.sub?.full_name ?? o.sub_name ?? '—', userId: o.sub_user_id, o }
  return { name: d.user?.full_name ?? d.person_name ?? '—', userId: d.user_id, o }
}


const hm = (t: string | null) => (t ? t.slice(0, 5) : '')
/** «30 қараша 09:00–12:00» or «30 қараша – 2 желтоқсан». */
export const absenceSpan = (a: StaffAbsence) => a.from_time
  ? (a.from_date === a.to_date ? `${fmtDate(a.from_date)} ${hm(a.from_time)}–${hm(a.to_time)}` : `${fmtDate(a.from_date)} ${hm(a.from_time)} – ${fmtDate(a.to_date)} ${hm(a.to_time)}`)
  : (a.from_date === a.to_date ? fmtDate(a.from_date) : `${fmtDate(a.from_date)} – ${fmtDate(a.to_date)}`)

