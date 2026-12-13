import { createClient } from '@supabase/supabase-js'
import type { Extra, TimeSlot } from './time'
import { iso } from './time'
import { tx, type Lang } from './i18n'
import type { EtudeMark, EtudeStatus, Session } from './etude'
import type { RoadmapGoal, RoadmapHabit, RoadmapTask, StudentRoadmap } from './mentor'

export const supabase = createClient(import.meta.env.VITE_SUPABASE_URL, import.meta.env.VITE_SUPABASE_KEY)

export type Role = 'student' | 'teacher' | 'class_teacher' | 'deputy' | 'admin'
export type ActivityType = 'olympiad_prep' | 'club' | 'course' | 'event' | 'competition' | 'tournament' | 'challenge' | 'league' | 'community' | 'team'
export type ActivityStatus = 'pending_class_teacher' | 'pending_deputy' | 'approved' | 'rejected' | 'cancelled'
export type Feature = 'chat' | 'syllabus' | 'schedule' | 'tasks' | 'attendance'
export type Mark = 'present' | 'late' | 'excused' | 'absent'

export type Me = { id: string; full_name: string; role: Role; title: string | null; subject?: string | null; staff_kind?: Staff['staff_kind']; deputy_kind?: DeputyKind | null; dorm?: boolean; school_id: string; parliament: boolean; photo: string | null; lang: Lang | null
  class: { id: string; name: string; grade: number; teacher_id: string | null } | null; school: { name: string } }

/** importance: 1 орташа, 2 маңызды, 3 өте маңызды */
export type PlanCategory = 'camp' | 'calisma' | 'olympiad' | 'other'
export type SessionType = { id: string; name: string; importance: 1 | 2 | 3; category: PlanCategory }

export type Activity = {
  id: string; type: ActivityType; title: string; description: string; place: string; status: ActivityStatus
  audience_grades: number[]; capacity: number | null; schedule: 'once' | 'weekly'
  on_date: string | null; weekdays: number[] | null; date_from: string | null; date_to: string | null
  start_time: string; end_time: string; author_id: string; supervisor_id: string; curator_id: string | null; created_at: string
  curators: { student_id: string; student: { full_name: string; photo: string | null; class: { name: string } | null } }[]
  features: Feature[]; enrollment_open: boolean; archived_at: string | null
  slots: TimeSlot[] | null; extra: Extra[]
  class_plan: string | null   // a class's own plan (Etude): not listed among initiatives
  default_type_id: string | null; types: SessionType[]; tg_chat_title: string | null
  photo: string | null; icon: string | null; color: string | null
  no_time: boolean; resource_id: string | null; join_requests: boolean
  author: { full_name: string; class: { name: string; teacher_id: string | null } | null }
  supervisor: { full_name: string }
  enrollments: { student_id: string; waitlisted: boolean }[]
}

export type ActivityFull = Omit<Activity, 'enrollments'> & {
  approvals: { id: number; step: ActivityStatus; decision: string; comment: string | null; created_at: string; actor: { full_name: string } }[]
  enrollments: { student_id: string; waitlisted: boolean; created_at: string; student: { full_name: string; photo: string | null; class: { name: string } | null } }[]
}

// Postgres errors raised by our RPCs are already in Kazakh; map the few the database itself produces.
export function errText(e: unknown): string {
  const m = (e as { message?: string })?.message ?? String(e)
  if (m.includes('Invalid login credentials')) return tx('ЖСН немесе құпия сөз қате')
  if (m.includes('check constraint')) return tx('Өрістерді тексеріңіз: кейбір мәндер тым қысқа немесе қате')
  if (m.includes('Failed to fetch')) return tx('Интернет байланысын тексеріңіз')
  if (m.includes('duplicate key')) return tx('Мұндай жазба бұрыннан бар')
  return tx(m)   // our RPCs raise Kazakh text, which is a dictionary key
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function ok<T = any>(p: PromiseLike<{ data: any; error: unknown }>): Promise<T> {
  const { data, error } = await p
  if (error) throw new Error(errText(error))
  return data
}

export const emailFor = (iin: string) => `${iin}@users.lyceum-life.app`

export const signIn = (iin: string, password: string) =>
  ok(supabase.auth.signInWithPassword({ email: emailFor(iin.trim()), password }))
export const signOut = () => supabase.auth.signOut()

/* ---------- several accounts on one device ---------- */
// shortcut: the other accounts' tokens sit in localStorage, like the active session itself; a revoked one is dropped when picked
export type SavedAccount = { id: string; name: string; photo: string | null; role: Role; access_token: string; refresh_token: string }
const ACCOUNTS = 'ktl-accounts'
export const savedAccounts = (): SavedAccount[] => { try { return JSON.parse(localStorage.getItem(ACCOUNTS) ?? '[]') } catch { return [] } }
const putAccounts = (list: SavedAccount[]) => { try { localStorage.setItem(ACCOUNTS, JSON.stringify(list)) } catch { /* private mode */ } }
/** Keeps the signed-in account's latest tokens; the name and photo come once the profile has loaded. */
export function rememberAccount(s: { user: { id: string }; access_token: string; refresh_token: string }, me?: { full_name: string; photo: string | null; role: Role }) {
  const list = savedAccounts(), old = list.find((a) => a.id === s.user.id)
  if (!old && !me) return
  const row = { ...(old as SavedAccount), ...(me ? { name: me.full_name, photo: me.photo, role: me.role } : {}), id: s.user.id, access_token: s.access_token, refresh_token: s.refresh_token }
  putAccounts([row, ...list.filter((a) => a.id !== s.user.id)])
}
export const forgetAccount = (id: string) => putAccounts(savedAccounts().filter((a) => a.id !== id))
export async function switchAccount(id: string) {
  const a = savedAccounts().find((x) => x.id === id)
  const { error } = a ? await supabase.auth.setSession({ access_token: a.access_token, refresh_token: a.refresh_token }) : { error: new Error('') }
  if (error) { forgetAccount(id); throw new Error(tx('Бұл аккаунттың кіру мерзімі өтіп кеткен, қайта кіріңіз')) }
  location.hash = '#/'; location.reload()
}
/** Opens the login screen while this account stays saved (only this device's session ends). */
export const addAccount = () => supabase.auth.signOut({ scope: 'local' })
/** Signs this account out; when another one is saved, moves to it. */
export async function signOutAndSwitch(id: string) {
  forgetAccount(id)
  await supabase.auth.signOut()
  const next = savedAccounts()[0]
  if (next) await switchAccount(next.id).catch(() => {})
}

export const getMe = (id: string) =>
  ok(supabase.from('profiles').select('id, full_name, role, title, subject, staff_kind, deputy_kind, dorm, school_id, parliament, photo, lang, class:classes!class_id(id, name, grade, teacher_id), school:schools(name)')
    .eq('id', id).single()) as unknown as Promise<Me>

const ACT = 'id, type, title, class_plan, photo, icon, color, no_time, resource_id, join_requests, description, place, status, audience_grades, capacity, schedule, on_date, weekdays, date_from, date_to, start_time, end_time, author_id, supervisor_id, curator_id, created_at, features, enrollment_open, archived_at, slots, default_type_id, tg_chat_title, extra:activity_sessions!activity_sessions_activity_id_fkey(id, on_date, start_time, end_time, note, type_id, series_id), types:activity_session_types!activity_session_types_activity_id_fkey(id, name, importance, category), author:profiles!author_id(full_name, class:classes!class_id(name, teacher_id)), supervisor:profiles!supervisor_id(full_name), curators:activity_curators(student_id, student:profiles!student_id(full_name, photo, class:classes!class_id(name))), enrollments(student_id, waitlisted)'

/** Initiatives only: class plans (Etude) are not initiatives. */
export const isInitiative = (a: Activity) => !a.class_plan
export const listActivities = () =>
  ok(supabase.from('activities').select(ACT).order('created_at', { ascending: false })) as unknown as Promise<Activity[]>

export const getActivity = (id: string) =>
  ok(supabase.from('activities').select(ACT.replace('enrollments(student_id, waitlisted)',
    'enrollments(student_id, waitlisted, created_at, student:profiles!student_id(full_name, photo, class:classes!class_id(name))), approvals(id, step, decision, comment, created_at, actor:profiles!actor_id(full_name))'))
    .eq('id', id).single()) as unknown as Promise<ActivityFull>

export const listStaff = () =>
  ok(supabase.from('profiles').select('id, full_name, title, role, staff_kind, deputy_kind, subject').neq('role', 'student').is('removed_at', null).order('full_name')) as Promise<Staff[]>
export type Staff = { id: string; full_name: string; title: string | null; role: Role; staff_kind: 'teacher' | 'tutor' | 'staff' | 'dorm_head' | null; deputy_kind?: DeputyKind | null; subject: string | null }
export const setStaffInfo = (user: string, kind: Staff['staff_kind'], subject: string) => rpc('set_staff_info', { p_user: user, p_kind: kind, p_subject: subject })

export const listClasses = () =>
  ok(supabase.from('classes').select('id, name, grade, teacher_id, tutor_id').order('grade').order('name')) as Promise<{ id: string; name: string; grade: number; teacher_id: string | null; tutor_id: string | null }[]>

export type MarkRow = { status: Mark; late_min?: number | null; excuse?: 'sick' | 'other' | null }
export const getAttendance = (activityId: string, date: string) =>
  ok(supabase.from('attendance').select('student_id, status, late_min, excuse').eq('activity_id', activityId).eq('session_date', date)) as Promise<({ student_id: string } & MarkRow)[]>

export const myAttendance = (me: string) =>
  ok(supabase.from('attendance').select('activity_id, session_date, status, activity:activities(title)').eq('student_id', me)
    .order('session_date', { ascending: false })) as unknown as Promise<{ activity_id: string; session_date: string; status: Mark; activity: { title: string } }[]>

export type AbsenceRequest = { id: string; student_id: string; activity_id: string; session_date: string; category: string; reason: string
  status: 'pending' | 'approved' | 'rejected'; decision_note: string | null; student: { full_name: string } }
export const listRequests = (activityId?: string) => {
  let q = supabase.from('absence_requests').select('id, student_id, activity_id, session_date, category, reason, status, decision_note, student:profiles!student_id(full_name)').order('created_at', { ascending: false })
  if (activityId) q = q.eq('activity_id', activityId)
  return ok(q) as unknown as Promise<AbsenceRequest[]>
}

/** A button under a notification: open a page, call an allowed function, or send a photo. */
export type NoticeAction = { kind: 'link'; label: string; to: string } | { kind: 'rpc'; label: string; fn: string; args: Record<string, unknown> } | { kind: 'photo'; label: string; ref: string }
export type Notice = { id: number; title: string; body: string | null; link: string | null; read_at: string | null; created_at: string
  actions?: NoticeAction[] | null; photo?: string | null; done_at?: string | null; done_label?: string | null }
export const noticeDone = (id: number, label: string) => rpc('notice_done', { p_id: id, p_label: label })
export const submitBookingReport = (booking: string, photo: string) => rpc('submit_booking_report', { p_booking: booking, p_photo: photo })
export const listNotifications = () =>
  ok(supabase.from('notifications').select('*').order('created_at', { ascending: false }).limit(100)) as Promise<Notice[]>
export const unreadCount = async () =>
  (await supabase.from('notifications').select('id', { count: 'exact', head: true }).is('read_at', null)).count ?? 0

const rpc = <T,>(fn: string, args: Record<string, unknown>) => ok(supabase.rpc(fn, args)) as Promise<T>
export const submitActivity = (p: Record<string, unknown>, id?: string) => rpc<string>('submit_activity', { p, p_id: id ?? null })
export const decideActivity = (id: string, approve: boolean, comment?: string) => rpc('decide_activity', { p_id: id, p_approve: approve, p_comment: comment ?? null })
export const cancelActivity = (id: string, reason: string) => rpc('cancel_activity', { p_id: id, p_reason: reason })
export const joinActivity = (id: string) => rpc<boolean>('join_activity', { p_id: id })
// leave_activity also moves the first waitlisted student in and notifies them
export const leaveActivity = (id: string) => rpc('leave_activity', { p_id: id })
export const markAttendance = (id: string, date: string, rows: ({ student_id: string } & MarkRow)[]) =>
  rpc<number>('mark_attendance', { p_id: id, p_date: date, p_rows: rows })
export const requestAbsence = (activity: string, date: string, category: string, reason: string) =>
  rpc('request_absence', { p_activity: activity, p_date: date, p_category: category, p_reason: reason })
export const decideAbsence = (id: string, approve: boolean, note?: string) => rpc('decide_absence', { p_id: id, p_approve: approve, p_note: note ?? null })
export const markRead = () => rpc('mark_notifications_read', {})
export const markNoticesRead = (ids: number[]) => rpc('mark_notices_read', { p_ids: ids })
export const attendanceRate = (student: string) => rpc<number | null>('attendance_rate', { p_student: student })

async function adminUsers<T>(body: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase.functions.invoke('admin-users', { body })
  if (error) {
    const msg = await (error as { context?: Response }).context?.json?.().catch(() => null)
    throw new Error(msg?.error ?? errText(error))
  }
  return data as T
}

/* ---------- self sign-up: a pending account until an admin or the class teacher approves ---------- */
export const signupOptions = () => adminUsers<{ schools: { id: string; name: string }[]; classes: { id: string; name: string; school_id: string }[] }>({ action: 'schools' })
export const registerAccount = (b: { iin: string; password: string; full_name: string; role: 'student' | 'teacher'; school_id: string; class_id?: string; title?: string }) =>
  adminUsers<{ ok: boolean }>({ action: 'register', ...b })
export type Registration = { user_id: string; full_name: string; role: 'student' | 'teacher'; title: string | null; status: 'pending' | 'approved' | 'rejected'; note: string | null; created_at: string; class: { name: string } | null }
const REG = 'user_id, full_name, role, title, status, note, created_at, class:classes(name)'
export const myRegistration = (uid: string) => ok(supabase.from('registrations').select(REG).eq('user_id', uid).maybeSingle()) as unknown as Promise<Registration | null>
export const listRegistrations = () => ok(supabase.from('registrations').select(REG).eq('status', 'pending').order('created_at')) as unknown as Promise<Registration[]>
export const decideRegistration = (id: string, approve: boolean, note?: string) => rpc('decide_registration', { p_user: id, p_approve: approve, p_note: note ?? null })

export async function addUser(body: { full_name: string; iin: string; role: Role; class_id?: string; title?: string; deputy_kind?: DeputyKind }) {
  const { data, error } = await supabase.functions.invoke('admin-users', { body: { action: 'create', ...body } })
  if (error) {
    const msg = await (error as { context?: Response }).context?.json?.().catch(() => null)
    throw new Error(msg?.error ?? errText(error))
  }
  return data as { full_name: string; iin: string; password: string }
}

/** A new password for a student or a teacher (old ones are stored only as hashes and can't be shown). */
/** RoadMap, the class teachers' site; one-time token so it opens signed in. */
export const ROADMAP_URL = (import.meta.env.VITE_ROADMAP_URL as string | undefined) ?? 'https://bberikulu-itbil.github.io/roadmap/'
/** `next`: the RoadMap page to land on (the same paths as here: /class, /mentor/…, /council/…). */
export const roadmapLink = async (next = '/') => {
  const { token_hash } = await adminUsers<{ token_hash: string }>({ action: 'roadmap_link' })
  return `${ROADMAP_URL.replace(/\/$/, '')}/#/auth?th=${encodeURIComponent(token_hash)}&next=${encodeURIComponent(next)}`
}
export const resetPassword = (user_id: string) => adminUsers<{ full_name: string; iin: string; password: string }>({ action: 'reset_password', user_id })
export type DeputyKind = 'academic' | 'upbringing'
export const DEPUTY_LABEL: Record<DeputyKind, string> = { academic: tx('Оқу ісі жөніндегі орынбасар'), upbringing: tx('Тәрбие ісі жөніндегі орынбасар') }
/** The admin makes a teacher a deputy of either kind, or a teacher again. */
export const setStaffRole = (user: string, role: 'teacher' | 'deputy_academic' | 'deputy_upbringing') => rpc('set_staff_role', { p_user: user, p_role: role })

/* ---------- booking ---------- */
export type RoomMode = 'open' | 'request' | 'closed'
export type RoomAudience = 'all' | 'staff' | 'listed'
export type Resource = { id: string; group_id: string; name: string; capacity: number | null; manager_id: string; slot_minutes: number
  open_from: string; open_to: string; active: boolean; manager: { full_name: string }
  title: string | null; mode: RoomMode; audience: RoomAudience; hide_slots: boolean; managers: string[]; viewers: string[]
  rules?: string | null; max_per_day?: number | null; max_minutes?: number | null }
/** A responsible teacher of the room, or a deputy. */
export const managesRoom = (me: Me, r: Resource) => me.role === 'deputy' || me.role === 'admin' || r.manager_id === me.id || r.managers.includes(me.id)
export type Group = { id: string; name: string; sort: number }
export type BookingStatus = 'pending' | 'approved' | 'rejected' | 'cancelled'
export type Booking = { id: string; code: string; resource_id: string; user_id: string; on_date: string; start_time: string; end_time: string
  purpose: string; status: BookingStatus; seats: number | null; note: string | null; created_at: string
  user: { full_name: string }; resource: { name: string; manager_id: string; group: { name: string } } }

export const listGroups = () => ok(supabase.from('resource_groups').select('id, name, sort').order('sort').order('name')) as Promise<Group[]>
export const listResources = () =>
  ok(supabase.from('resources').select('id, group_id, name, capacity, manager_id, slot_minutes, open_from, open_to, active, title, mode, audience, hide_slots, managers, viewers, rules, max_per_day, max_minutes, manager:profiles!manager_id(full_name)').order('name')) as unknown as Promise<Resource[]>
const BOOK = 'id, code, resource_id, user_id, on_date, start_time, end_time, purpose, status, seats, note, created_at, user:profiles!user_id(full_name), resource:resources(name, manager_id, group:resource_groups(name))'
export const bookingsFor = (resource: string, date: string) =>
  ok(supabase.from('bookings').select(BOOK).eq('resource_id', resource).eq('on_date', date).in('status', ['pending', 'approved'])) as unknown as Promise<Booking[]>
export const listBookings = (filter: { user?: string; from?: string }) => {
  let q = supabase.from('bookings').select(BOOK).order('on_date', { ascending: false }).order('start_time').limit(200)
  if (filter.user) q = q.eq('user_id', filter.user)
  if (filter.from) q = q.gte('on_date', filter.from)
  return ok(q) as unknown as Promise<Booking[]>
}
/** seats 1–2: a shared seat in a room others may use; null: the whole room (group, class). */
export const createBooking = (resource: string, date: string, start: string, end: string, purpose: string, seats: number | null = null) =>
  rpc<string>('create_booking', { p_resource: resource, p_date: date, p_start: start, p_end: end, p_purpose: purpose, p_seats: seats })
export const decideBooking = (id: string, approve: boolean, note?: string) => rpc('decide_booking', { p_id: id, p_approve: approve, p_note: note ?? null })
export const cancelBooking = (id: string) => rpc('cancel_booking', { p_id: id })
export const updateRoom = (id: string, p: { title: string; capacity: string; slot: number; from: string; to: string; active: boolean
  mode: RoomMode; audience: RoomAudience; hide_slots: boolean; managers: string[]; viewers: string[]; rules?: string; max_per_day?: string; max_minutes?: string }) => rpc('update_room', { p_id: id, p })
export const createResource = (group: string, name: string, manager: string, capacity: number | null) =>
  rpc<string>('create_resource', { p_group: group, p_name: name, p_manager: manager, p_capacity: capacity })

/* ---------- leave ---------- */
export type LeaveStatus = 'pending_class_teacher' | 'pending_deputy' | 'pending_teacher' | 'approved' | 'rejected' | 'cancelled'
export type Leave = { id: string; code: string; student_id: string; kind: 'outside' | 'lesson'; starts_at: string; ends_at: string; category: string
  reason: string; teacher_id: string | null; class_teacher_id: string | null; status: LeaveStatus; ct_opinion: boolean | null; ct_note: string | null
  escalated: boolean; assigned_deputy: string | null; deadline_at: string | null; decision_note: string | null; created_at: string
  student: { full_name: string; class: { name: string } | null }; teacher: { full_name: string } | null; decider: { full_name: string } | null
  created_by?: string | null; creator?: { full_name: string } | null }
const LEAVE = '*, student:profiles!student_id(full_name, class:classes!class_id(name)), teacher:profiles!teacher_id(full_name), decider:profiles!decided_by(full_name), creator:profiles!created_by(full_name)'
export const listLeaves = (filter: { student?: string; since?: string; until?: string; pending?: boolean }) => {
  let q = supabase.from('leave_requests').select(LEAVE).order('created_at', { ascending: false }).limit(200)
  if (filter.student) q = q.eq('student_id', filter.student)
  if (filter.since) q = q.gte('ends_at', filter.since)
  if (filter.until) q = q.lte('starts_at', filter.until)
  if (filter.pending) q = q.like('status', 'pending%')
  return ok(q) as unknown as Promise<Leave[]>
}
export const createLeave = (kind: 'outside' | 'lesson', starts: string, ends: string, category: string, reason: string, teacher?: string) =>
  rpc<string>('create_leave', { p_kind: kind, p_starts: starts, p_ends: ends, p_category: category, p_reason: reason, p_teacher: teacher ?? null })
/** A teacher asks on a student's behalf; the class teacher, tutor, deputy or dorm head gives it at once. */
export const createLeaveFor = (student: string, kind: 'outside' | 'lesson', starts: string, ends: string, category: string, reason: string, teacher?: string) =>
  rpc<string>('create_leave_for', { p_student: student, p_kind: kind, p_starts: starts, p_ends: ends, p_category: category, p_reason: reason, p_teacher: teacher ?? null })
/** School leave rules, set by deputies. */
/** Who gives an outside leave: the class teacher alone, the class teacher then the duty deputy, or the duty deputy. */
export type LeaveApproval = 'class_teacher' | 'both' | 'deputy'
export type LeaveSettings = { out_from: string | null; out_to: string | null; ct_minutes: number; week_limit: number | null; rules: string | null; approval?: LeaveApproval; updated_at?: string }
export const getLeaveSettings = async () =>
  ((await ok(supabase.from('leave_settings').select('out_from, out_to, ct_minutes, week_limit, rules, approval, updated_at').maybeSingle())) as LeaveSettings | null)
export const setLeaveSettings = (s: { from: string; to: string; minutes: number; limit: number | null; rules: string }) =>
  rpc('set_leave_settings', { p_from: s.from || null, p_to: s.to || null, p_minutes: s.minutes, p_limit: s.limit, p_rules: s.rules })
export const setLeaveApproval = (mode: LeaveApproval) => rpc('set_leave_approval', { p_mode: mode })
export const decideLeave = (id: string, approve: boolean, note?: string) => rpc<LeaveStatus>('decide_leave', { p_id: id, p_approve: approve, p_note: note ?? null })
export const cancelLeave = (id: string) => rpc('cancel_leave', { p_id: id })
export const verifyCode = (code: string) => rpc<Record<string, string | boolean> | null>('verify_code', { p_code: code })
export const listDuty = () => ok(supabase.from('duty_roster').select('weekday, deputy_id, class_id')) as Promise<{ weekday: number; deputy_id: string | null; class_id: string | null }[]>
export const setDutyClass = (weekday: number, classId: string | null) => rpc('set_duty_class', { p_weekday: weekday, p_class: classId })
export const setDuty = (weekday: number, deputy: string | null) => rpc('set_duty', { p_weekday: weekday, p_deputy: deputy })
export const setCurators = (activity: string, students: string[]) => rpc('set_curators', { p_activity: activity, p_students: students })
export const setCurator = (activity: string, student: string | null) => setCurators(activity, student ? [student] : [])

/* ---------- calendars ---------- */
export type CalKind = 'personal' | 'class' | 'school' | 'olympiad'
export type CalAudience = 'all' | 'students' | 'staff' | 'teachers' | 'tutors'
export type Calendar = { id: string; kind: CalKind; name: string; color: string; class_id: string | null; owner_id: string | null }
export type CalEvent = { id: string; calendar_id: string; title: string; starts_at: string; ends_at: string; all_day: boolean; location: string | null; notes: string | null; responsible_name: string | null; audience?: CalAudience }
export type Lesson = { id: string; class_id: string; weekday: number; start_time: string; end_time: string; subject: string; teacher_id: string | null; teacher_name: string | null; room: string | null
  valid_from: string | null; valid_to: string | null; teacher: { full_name: string } | null; class: { name: string } }
export type SchoolBreak = { name: string; from_date: string; to_date: string }
export const listBreaks = () => ok(supabase.from('school_breaks').select('name, from_date, to_date').order('from_date')) as Promise<SchoolBreak[]>

export const ensureCalendars = () => rpc('ensure_calendars', {})
export const listCalendars = () => ok(supabase.from('calendars').select('id, kind, name, color, class_id, owner_id').order('kind')) as Promise<Calendar[]>
export const listEvents = (from: string, to: string) =>
  ok(supabase.from('calendar_events').select('id, calendar_id, title, starts_at, ends_at, all_day, location, notes, responsible_name, audience').lt('starts_at', to).gt('ends_at', from).order('starts_at')) as Promise<CalEvent[]>
export const addEvents = async (rows: { calendar_id: string; title: string; starts_at: string; ends_at: string; all_day?: boolean; location?: string | null; notes?: string | null; responsible_name?: string | null; audience?: CalAudience; import_uid?: string }[]) => {
  const manual = rows.filter((r) => !r.import_uid)
  const imported = rows.filter((r) => !!r.import_uid)
  const [inserted, deduplicated] = await Promise.all([
    manual.length
      ? ok(supabase.from('calendar_events').insert(manual).select('id')) as Promise<{ id: string }[]>
      : Promise.resolve([] as { id: string }[]),
    imported.length
      ? ok(supabase.from('calendar_events').upsert(imported, { onConflict: 'calendar_id,import_uid', ignoreDuplicates: true }).select('id')) as Promise<{ id: string }[]>
      : Promise.resolve([] as { id: string }[]),
  ])
  return [...inserted, ...deduplicated]
}
export const updateEvent = (id: string, patch: Partial<Omit<CalEvent, 'id'>>) =>
  ok(supabase.from('calendar_events').update(patch).eq('id', id))
export const removeEvent = (id: string) => ok(supabase.from('calendar_events').delete().eq('id', id))
export const listHidden = async () => ((await ok(supabase.from('calendar_hidden').select('cal_key'))) as { cal_key: string }[]).map((r) => r.cal_key)
export const setHidden = (key: string, hidden: boolean) =>
  hidden ? ok(supabase.from('calendar_hidden').upsert({ cal_key: key })) : ok(supabase.from('calendar_hidden').delete().eq('cal_key', key))
export const canEditCalendar = (id: string) => rpc<boolean>('can_edit_calendar', { p_cal: id })


/* ---------- timetable & syllabus ---------- */
const LESSON = 'id, class_id, weekday, start_time, end_time, subject, teacher_id, teacher_name, room, valid_from, valid_to, teacher:profiles!teacher_id(full_name), class:classes(name)'
export const listLessons = (f: { classId?: string; teacher?: string; teacherName?: string }) => {
  let q = supabase.from('timetable').select(LESSON).order('weekday').order('start_time')
  if (f.classId) q = q.eq('class_id', f.classId)
  if (f.teacher) q = q.eq('teacher_id', f.teacher)
  if (f.teacherName) q = q.eq('teacher_name', f.teacherName)
  return ok(q) as unknown as Promise<Lesson[]>
}
export const addLesson = (row: { class_id: string; weekday: number; start_time: string; end_time: string; subject: string; teacher_id: string | null; teacher_name?: string | null; room: string | null; valid_from?: string | null; valid_to?: string | null }) =>
  ok(supabase.from('timetable').insert(row))
export const removeLesson = (id: string) => ok(supabase.from('timetable').delete().eq('id', id))
/** What is regularly on in a room that day: lessons (timetable) and other regular use (0097 room_blocks). */
export async function roomDay(room: string, date: string): Promise<{ start_time: string; end_time: string; title: string }[]> {
  const wd = new Date(date + 'T12:00').getDay() || 7
  const inForce = (q: any) => q.eq('weekday', wd).or(`valid_from.is.null,valid_from.lte.${date}`).or(`valid_to.is.null,valid_to.gte.${date}`)   // eslint-disable-line @typescript-eslint/no-explicit-any
  const [ls, bs] = await Promise.all([
    ok(inForce(supabase.from('timetable').select('start_time, end_time, subject, class:classes(name)').ilike('room', room.trim()))) as Promise<{ start_time: string; end_time: string; subject: string; class: { name: string } | null }[]>,
    ok(inForce(supabase.from('room_blocks').select('start_time, end_time, title').ilike('room', room.trim()))) as Promise<{ start_time: string; end_time: string; title: string }[]>,
  ])
  // a group lesson is stored once per class: show it once with all its classes
  const m = new Map<string, { start_time: string; end_time: string; title: string }>()
  for (const l of ls) {
    const k = `${l.start_time}${l.subject}`, x = m.get(k)
    m.set(k, x ? { ...x, title: `${x.title}, ${l.class?.name ?? ''}` } : { start_time: l.start_time, end_time: l.end_time, title: `${l.subject} · ${l.class?.name ?? ''}` })
  }
  return [...m.values(), ...bs].sort((a, b) => a.start_time.localeCompare(b.start_time))
}
/** A teacher's phone (0098): staff of the school can read it, students cannot. */
export const staffPhone = async (user: string) => ((await ok(supabase.from('staff_phones').select('phone').eq('user_id', user).maybeSingle())) as { phone: string } | null)?.phone ?? null
export const setStaffPhone = (user: string, phone: string) => phone
  ? ok(supabase.from('staff_phones').upsert({ user_id: user, phone, updated_at: new Date().toISOString() }))
  : ok(supabase.from('staff_phones').delete().eq('user_id', user))
export const updateLesson = (id: string, patch: Partial<Pick<Lesson, 'weekday' | 'start_time' | 'end_time' | 'subject' | 'teacher_id' | 'teacher_name' | 'room' | 'class_id'>>) =>
  ok(supabase.from('timetable').update(patch).eq('id', id))
/** Links every lesson written with this teacher name to the teacher's account. */
export const linkTeacherName = (name: string, teacher: string) => ok(supabase.from('timetable').update({ teacher_id: teacher }).eq('teacher_name', name).is('teacher_id', null))

export type Topic = { id: string; activity_id: string; sort: number; title: string; body: string | null; problems: string | null; on_date: string | null }
export const listTopics = (activityIds: string[]) =>
  ok(supabase.from('activity_topics').select('*').in('activity_id', activityIds).order('sort')) as Promise<Topic[]>
export const addTopic = (row: Omit<Topic, 'id'>) => ok(supabase.from('activity_topics').insert(row))
export const removeTopic = (id: string) => ok(supabase.from('activity_topics').delete().eq('id', id))
export const myProgress = async (me: string) => ((await ok(supabase.from('topic_progress').select('topic_id').eq('student_id', me))) as { topic_id: string }[]).map((r) => r.topic_id)
export const setProgress = (topic: string, done: boolean) =>
  done ? ok(supabase.from('topic_progress').upsert({ topic_id: topic })) : ok(supabase.from('topic_progress').delete().eq('topic_id', topic))

export type DutyKind = 'day' | 'night'
/** A duty post. A teacher without an account yet is just a name (person_name); it links to the account once it exists. */
export type TeacherDuty = { id: string; weekday: number; user_id: string | null; person_name: string | null; post: string; kind: DutyKind; rotation: number | null; user: { full_name: string } | null }
export const dutyName = (d: TeacherDuty) => d.user?.full_name ?? d.person_name ?? '—'
export const listTeacherDuty = () =>
  ok(supabase.from('teacher_duty').select('id, weekday, user_id, person_name, post, kind, rotation, user:profiles!user_id(full_name)').order('weekday').order('post')) as unknown as Promise<TeacherDuty[]>
export const addTeacherDuty = (weekday: number, who: { user_id: string } | { person_name: string }, post: string, kind: DutyKind = 'day', rotation: number | null = null) =>
  ok(supabase.from('teacher_duty').insert({ weekday, post, kind, rotation, ...who }))
export const removeTeacherDuty = (id: string) => ok(supabase.from('teacher_duty').delete().eq('id', id))

/* ---------- chats ---------- */
export type ChatKind = 'activity' | 'class' | 'channel' | 'direct'
export type ChatRow = { id: string; kind: ChatKind; title: string; locked: boolean; last_body: string | null; last_at: string; last_author: string | null; unread: number }
export type ChatInfo = { id: string; kind: ChatKind; title: string; locked: boolean; pinned_id: number | null; activity_id: string | null
  audience: string | null; moderator: boolean; can_post: boolean; members: number }
export type Message = { id: number; chat_id: string; author_id: string; body: string; poll: { options: string[] } | null; created_at: string
  removed_at: string | null; author: { full_name: string; role: Role } }
export type Person = { id: string; full_name: string; role: Role; class_name: string | null }

export const ensureChats = () => rpc('ensure_chats', {})
export const myChats = () => rpc<ChatRow[]>('my_chats', {})
export type ChatFlags = { chat_id: string; muted: boolean; archived: boolean }
export const myChatFlags = () => ok(supabase.from('chat_state').select('chat_id, muted, archived').or('muted.eq.true,archived.eq.true')) as Promise<ChatFlags[]>
export const setChatFlags = (chat: string, f: { muted?: boolean; archived?: boolean }) => rpc('set_chat_flags', { p_chat: chat, p_muted: f.muted ?? null, p_archived: f.archived ?? null })
export const chatInfo = (id: string) => rpc<ChatInfo | null>('chat_info', { p_chat: id })
export const chatPeople = (id: string) => rpc<Person[]>('chat_people', { p_chat: id })
export const listMessages = (chat: string) =>
  ok(supabase.from('messages').select('id, chat_id, author_id, body, poll, created_at, removed_at, author:profiles!author_id(full_name, role)')
    .eq('chat_id', chat).order('id', { ascending: false }).limit(200)).then((r) => (r as Message[]).reverse())
export const listVotes = (ids: number[]) =>
  ok(supabase.from('poll_votes').select('message_id, user_id, option').in('message_id', ids)) as Promise<{ message_id: number; user_id: string; option: number }[]>
export const sendMessage = (chat: string, body: string, poll?: { options: string[] }) => rpc<number>('send_message', { p_chat: chat, p_body: body, p_poll: poll ?? null })
export const readChat = (chat: string) => rpc('read_chat', { p_chat: chat })
export const messageReaders = (msg: number) => rpc<{ full_name: string; class_name: string | null; read_at: string | null }[]>('message_readers', { p_msg: msg })
export const openDirect = (user: string) => rpc<string>('open_direct', { p_user: user })
export const createChannel = (title: string, audience: string, classId?: string) => rpc<string>('create_channel', { p_title: title, p_audience: audience, p_class: classId ?? null })
export const setChatLocked = (chat: string, locked: boolean) => rpc('set_chat_locked', { p_chat: chat, p_locked: locked })
export const pinMessage = (chat: string, msg: number | null) => rpc('pin_message', { p_chat: chat, p_msg: msg })
export const removeMessage = (msg: number) => rpc('remove_message', { p_msg: msg })
export const votePoll = (msg: number, option: number) => rpc('vote_poll', { p_msg: msg, p_option: option })
export const reportMessage = (msg: number, reason: string) => rpc('report_message', { p_msg: msg, p_reason: reason })
export type Report = { id: number; message_id: number | null; body: string; reason: string; created_at: string; resolved_at: string | null; removed: boolean
  reporter: { full_name: string }; author: { full_name: string; class: { name: string } | null } }
export const listReports = () =>
  ok(supabase.from('chat_reports').select('id, message_id, body, reason, created_at, resolved_at, removed, reporter:profiles!reporter_id(full_name), author:profiles!author_id(full_name, class:classes!class_id(name))')
    .order('created_at', { ascending: false }).limit(100)) as unknown as Promise<Report[]>
export const resolveReport = (id: number, remove: boolean) => rpc('resolve_report', { p_id: id, p_remove: remove })
export const listPeople = () =>
  ok(supabase.from('profiles').select('id, full_name, role, parliament, class:classes!class_id(name)').is('removed_at', null).order('full_name')) as unknown as Promise<{ id: string; full_name: string; role: Role; parliament: boolean; class: { name: string } | null }[]>
/** Live updates for one chat; returns the unsubscribe function. */
export function onMessages(chat: string, cb: () => void) {
  const ch = supabase.channel(`chat-${chat}`).on('postgres_changes', { event: '*', schema: 'public', table: 'messages', filter: `chat_id=eq.${chat}` }, cb).subscribe()
  return () => { supabase.removeChannel(ch) }
}

/* ---------- tasks ---------- */
export type Task = { id: string; author_id: string; title: string; notes: string | null; due_on: string | null; class_id: string | null; activity_id: string | null
  assignee_id: string | null; goal_id: string | null; topic_id: string | null; created_at: string; author: { full_name: string }; assignee: { full_name: string } | null; class: { name: string } | null; activity: { title: string } | null; done: { user_id: string }[] }
export const listTasks = () =>
  ok(supabase.from('tasks').select('id, author_id, title, notes, due_on, class_id, activity_id, assignee_id, goal_id, topic_id, created_at, author:profiles!author_id(full_name), assignee:profiles!assignee_id(full_name), class:classes(name), activity:activities(title), done:task_done(user_id)')
    .order('due_on', { ascending: true, nullsFirst: false }).order('created_at', { ascending: false })) as unknown as Promise<Task[]>
export const addTask = (row: { title: string; notes: string | null; due_on: string | null; class_id: string | null; activity_id: string | null; assignee_id?: string | null; goal_id?: string | null; topic_id?: string | null }) => ok(supabase.from('tasks').insert(row))
export const removeTask = (id: string) => ok(supabase.from('tasks').delete().eq('id', id))
export const setTaskDone = (id: string, done: boolean) =>
  done ? ok(supabase.from('task_done').upsert({ task_id: id })) : ok(supabase.from('task_done').delete().eq('task_id', id))

/* ---------- feed posts ---------- */
export type PostKind = 'news' | 'announcement' | 'project' | 'event' | 'lost' | 'found' | 'proposal'
export type PostStatus = 'open' | 'resolved' | 'considering' | 'accepted' | 'rejected'
export type Post = { id: string; author_id: string; kind: PostKind; title: string; body: string; photo: string | null; place: string | null
  status: PostStatus; answer: string | null; pinned: boolean; created_at: string
  activity_id: string | null; visibility: 'public' | 'members'; activity: { title: string } | null
  addressee: 'parliament' | 'admin' | 'teacher' | null; addressee_id: string | null; to: { full_name: string } | null
  author: { full_name: string; role: Role; photo: string | null; subject?: string | null; class: { name: string } | null }; answerer: { full_name: string } | null; votes: { user_id: string; value: number }[]
  as_subject?: boolean; role?: { title: string } | null
  hide_likes: boolean; comments_off: boolean; repost_of: string | null; comments: { count: number }[]
  orig: { id: string; kind: PostKind; title: string; body: string; photo: string | null; created_at: string; author: { full_name: string; photo: string | null; subject?: string | null }; activity: { title: string } | null; as_subject?: boolean; role?: { title: string } | null } | null }
const POST = 'id, author_id, kind, title, body, photo, place, status, answer, pinned, created_at, activity_id, visibility, activity:activities(title), addressee, addressee_id, to:profiles!addressee_id(full_name), author:profiles!author_id(full_name, role, photo, subject, class:classes!class_id(name)), as_subject, role:activity_roles(title), answerer:profiles!answered_by(full_name), votes:post_votes(user_id, value), '
  + 'hide_likes, comments_off, repost_of, comments:post_comments(count), orig:repost_of(id, kind, title, body, photo, created_at, as_subject, role:activity_roles(title), author:profiles!author_id(full_name, photo, subject), activity:activities(title))'
export const listPosts = () =>
  ok(supabase.from('posts').select(POST).order('pinned', { ascending: false }).order('created_at', { ascending: false }).limit(200)) as unknown as Promise<Post[]>
export const createPost = (kind: PostKind, title: string, body: string, photo?: string | null, place?: string | null) =>
  rpc<string>('create_post', { p_kind: kind, p_title: title, p_body: body, p_photo: photo ?? null, p_place: place ?? null })
export const getPost = (id: string) => ok(supabase.from('posts').select(POST).eq('id', id).maybeSingle()) as unknown as Promise<Post | null>
/** News or announcement in the author's own name, or in an activity's name; with `repost` it shares that post. */
export const createFeedPost = (v: { kind: 'news' | 'announcement' | 'project' | 'event'; title: string; body: string; photo?: string | null; activity?: string | null; hideLikes?: boolean; commentsOff?: boolean; repost?: string | null; role?: string | null; asSubject?: boolean }) =>
  rpc<string>('create_feed_post', { p_kind: v.kind, p_title: v.title, p_body: v.body, p_photo: v.photo ?? null, p_activity: v.activity ?? null,
    p_hide_likes: !!v.hideLikes, p_comments_off: !!v.commentsOff, p_repost_of: v.repost ?? null, p_role: v.role ?? null, p_as_subject: !!v.asSubject })
/* ---------- roles inside an initiative ---------- */
export type ActRole = { id: string; activity_id: string; title: string; holder_id: string | null; sort: number; holder: { full_name: string } | null; activity: { title: string; status: ActivityStatus } }
const ROLE = 'id, activity_id, title, holder_id, sort, holder:profiles!holder_id(full_name), activity:activities(title, status)'
export const listRoles = (activity: string) => ok(supabase.from('activity_roles').select(ROLE).eq('activity_id', activity).order('sort').order('created_at')) as unknown as Promise<ActRole[]>
export const myRoles = (me: string) => ok(supabase.from('activity_roles').select(ROLE).eq('holder_id', me)) as unknown as Promise<ActRole[]>
export const saveRole = (r: { id?: string; activity_id: string; title: string; holder_id: string | null; sort?: number }) => ok(supabase.from('activity_roles').upsert(r))
export const removeRole = (id: string) => ok(supabase.from('activity_roles').delete().eq('id', id))
export const likePost = (id: string, on: boolean) => rpc('like_post', { p_id: id, p_on: on })
export const setPostOptions = (id: string, hideLikes: boolean, commentsOff: boolean) => rpc('set_post_options', { p_id: id, p_hide_likes: hideLikes, p_comments_off: commentsOff })
export type Comment = { id: string; author_id: string; body: string; created_at: string; author: { full_name: string; class: { name: string } | null } }
export const listComments = (post: string) =>
  ok(supabase.from('post_comments').select('id, author_id, body, created_at, author:profiles!author_id(full_name, class:classes!class_id(name))').eq('post_id', post).order('created_at')) as unknown as Promise<Comment[]>
export const addComment = (post: string, body: string) => rpc<string>('add_comment', { p_post: post, p_body: body })
export const hideComment = (id: string) => rpc('hide_comment', { p_id: id })
export const setPostStatus = (id: string, status: PostStatus, answer?: string) => rpc('set_post_status', { p_id: id, p_status: status, p_answer: answer ?? null })
export const votePost = (id: string, on: boolean) => rpc('vote_post', { p_id: id, p_on: on })
export const pinPost = (id: string, on: boolean) => rpc('pin_post', { p_id: id, p_on: on })
export const hidePost = (id: string) => rpc('hide_post', { p_id: id })
export const setParliament = (user: string, on: boolean) => rpc('set_parliament', { p_user: user, p_on: on })
export const photoUrl = (path: string) => supabase.storage.from('posts').getPublicUrl(path).data.publicUrl

/** Shrinks a photo to 1280px JPEG and stores it under the user's own folder. */
export async function uploadPhoto(folder: string, file: File, bucket = 'posts') {
  const img = await createImageBitmap(file)
  const k = Math.min(1, 1280 / Math.max(img.width, img.height))
  const c = document.createElement('canvas')
  c.width = Math.round(img.width * k); c.height = Math.round(img.height * k)
  c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height)
  const blob = await new Promise<Blob>((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error(tx('Фотоны өңдеу мүмкін болмады')))), 'image/jpeg', 0.82))
  const path = `${folder}/${crypto.randomUUID()}.jpg`
  const { error } = await supabase.storage.from(bucket).upload(path, blob, { contentType: 'image/jpeg' })
  if (error) throw new Error(errText(error))
  return path
}

/* ---------- telegram ---------- */
async function tgCall<T>(body: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase.functions.invoke('telegram', { body })
  if (error) {
    const msg = await (error as { context?: Response }).context?.json?.().catch(() => null)
    throw new Error(msg?.error ?? errText(error))
  }
  return data as T
}
export const tgLogin = (initData: string) => tgCall<{ token_hash?: string }>({ action: 'login', initData })
export const tgLink = (initData: string) => tgCall<{ ok: boolean }>({ action: 'link', initData })
export const tgLinkUrl = () => tgCall<{ url: string }>({ action: 'link_url' })
export const tgStatus = async () =>
  ((await ok(supabase.from('telegram_links').select('tg_id, tg_username').not('tg_id', 'is', null).maybeSingle())) as { tg_id: number; tg_username: string | null } | null)
export const tgUnlink = () => rpc('telegram_unlink', {})
// the bot writes to this person in this language
export const setMyLang = (l: Lang) => rpc('set_my_lang', { p_lang: l })
export const tgGroupLinkUrl = (activity: string) => tgCall<{ url: string }>({ action: 'group_link_url', activity })
export const tgUnlinkGroup = (activity: string) => rpc('unlink_telegram_group', { p_activity: activity })
export const tgSendRollcall = (activity: string, date: string) => tgCall<{ ok: boolean }>({ action: 'rollcall', activity, date })

/* ---------- my class ---------- */
export type StudentTrajectoryKind = 'hobby' | 'sport' | 'olympiad' | 'club'
export type StudentTrajectorySummary = {
  student_id: string
  kind: StudentTrajectoryKind
  title: string
  started_on: string | null
  ended_on: string | null
}
export type Student = {
  id: string
  full_name: string
  /** Derived from student_trajectory_items; kept as a display compatibility field. */
  olympiad: string | null
  club: string | null
  trajectory: StudentTrajectorySummary[]
  parliament: boolean
  photo: string | null
}

const trajectorySummaryQuery = 'student_id, kind, title, started_on, ended_on'
export const classStudentTrajectories = async (studentIds: string[]): Promise<StudentTrajectorySummary[]> => {
  if (!studentIds.length) return []
  try {
    return await ok(supabase.from('student_trajectory_items').select(trajectorySummaryQuery).in('student_id', studentIds).order('kind').order('title')) as StudentTrajectorySummary[]
  } catch (e) {
    const message = String((e as { message?: string })?.message ?? e)
    if (!message.includes('started_on') && !message.includes('ended_on') && !message.includes('42703')) throw e
    const legacy = await ok(supabase.from('student_trajectory_items').select('student_id, kind, title').in('student_id', studentIds).order('kind').order('title')) as { student_id: string; kind: StudentTrajectoryKind; title: string }[]
    return legacy.map((item) => ({ ...item, started_on: null, ended_on: null }))
  }
}

export const isCurrentTrajectory = (r: { ended_on?: string | null }) => !r.ended_on || r.ended_on >= iso(new Date())
// Headers and lists show only what the student still attends (no end date, or it is not past yet); the dossier keeps the full history.
const trajectoryTitles = (rows: Pick<StudentTrajectorySummary, 'kind' | 'title' | 'ended_on'>[], kind: StudentTrajectoryKind) => [...new Set(rows.filter((row) => row.kind === kind && isCurrentTrajectory(row)).map((row) => row.title.trim()).filter(Boolean))].join(' · ') || null

export const classStudents = async (classId: string): Promise<Student[]> => {
  const profiles = await ok(supabase.from('profiles').select('id, full_name, parliament, photo').eq('class_id', classId).eq('role', 'student').is('removed_at', null).order('full_name')) as Omit<Student, 'olympiad' | 'club' | 'trajectory'>[]
  const trajectory = await classStudentTrajectories(profiles.map((student) => student.id))
  const byStudent = new Map<string, StudentTrajectorySummary[]>()
  for (const item of trajectory) byStudent.set(item.student_id, [...(byStudent.get(item.student_id) ?? []), item])
  return profiles.map((student) => {
    const rows = byStudent.get(student.id) ?? []
    return { ...student, trajectory: rows, olympiad: trajectoryTitles(rows, 'olympiad'), club: trajectoryTitles(rows, 'club') }
  })
}

export type StudentSearchDetails = { student_id: string; iin: string | null; birthday: string | null }
export const classStudentProfileDetails = async (studentIds: string[]): Promise<Record<string, StudentSearchDetails>> => {
  if (!studentIds.length) return {}
  const rows = await ok(supabase.from('student_profile_details').select('student_id, iin, birthday').in('student_id', studentIds)) as StudentSearchDetails[]
  return Object.fromEntries(rows.map((row) => [row.student_id, row]))
}

/** Admin only: hides the student, bans the account, takes them out of the class (history stays). */
export const removeStudent = (id: string) => rpc('remove_student', { p_id: id })
export const classAttendance = (ids: string[]) =>
  ok(supabase.from('attendance').select('student_id, status').in('student_id', ids)) as Promise<{ student_id: string; status: Mark }[]>
export const setTutor = (classId: string, tutor: string | null) => rpc('set_tutor', { p_class: classId, p_tutor: tutor })

/* ---------- activity modules ---------- */
export const setActivityFeatures = (id: string, features: Feature[]) => rpc('set_activity_features', { p_id: id, p_features: features })
export async function classChatId(classId: string) {
  await rpc('ensure_chats', {})
  return ((await ok(supabase.from('chats').select('id').eq('class_id', classId).eq('kind', 'class').maybeSingle())) as { id: string } | null)?.id ?? null
}
export async function activityChatId(activityId: string) {
  await rpc('ensure_chats', {})
  return ((await ok(supabase.from('chats').select('id').eq('activity_id', activityId).maybeSingle())) as { id: string } | null)?.id ?? null
}

/* ---------- student photos (private bucket, signed URLs) ---------- */
const signed = new Map<string, Promise<string | null>>()
// shortcut: one signed-URL request per photo, cached for the session; batch with createSignedUrls if roll calls grow past ~50
export const avatarUrl = (path: string) => {
  if (!signed.has(path)) signed.set(path, supabase.storage.from('avatars').createSignedUrl(path, 60 * 60 * 6).then((r) => r.data?.signedUrl ?? null))
  return signed.get(path)!
}
/** Center-crops to a 512px square JPEG and stores it as the student's photo. */
export async function uploadStudentPhoto(studentId: string, file: File) {
  const img = await createImageBitmap(file)
  const side = Math.min(img.width, img.height)
  const c = document.createElement('canvas')
  c.width = c.height = Math.min(512, side)
  c.getContext('2d')!.drawImage(img, (img.width - side) / 2, (img.height - side) / 2, side, side, 0, 0, c.width, c.height)
  const blob = await new Promise<Blob>((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error(tx('Суретті өңдеу мүмкін болмады')))), 'image/jpeg', 0.85))
  const path = `${studentId}/${crypto.randomUUID()}.jpg`
  const { error } = await supabase.storage.from('avatars').upload(path, blob, { contentType: 'image/jpeg' })
  if (error) throw new Error(errText(error))
  await rpc('set_student_photo', { p_student: studentId, p_path: path })
  return path
}

export const setClassTeacher = (classId: string, teacher: string | null) => rpc('set_class_teacher', { p_class: classId, p_teacher: teacher })
export const updateStaff = (id: string, fullName: string, title: string) => rpc('update_staff', { p_user: id, p_full_name: fullName, p_title: title })
export const updateStudentName = (id: string, fullName: string) =>
  rpc('update_student_name', { p_student: id, p_full_name: fullName })

type SessionRow = { activity_id: string; on_date: string; start_time: string; end_time: string; note: string | null; type_id: string | null; series_id?: string | null }
// a date already holding a session at that start time is skipped, not an error
export const addSessions = (rows: SessionRow[]) => ok(supabase.from('activity_sessions').upsert(rows, { onConflict: 'activity_id,on_date,start_time', ignoreDuplicates: true }))
export const saveSessionType = (t: { id?: string; activity_id: string; name: string; importance: number; category: PlanCategory }) =>
  ok(supabase.from('activity_session_types').upsert(t).select('id, name, importance, category').single()) as Promise<SessionType>
export const removeSessionType = (id: string) => ok(supabase.from('activity_session_types').delete().eq('id', id))
export const setDefaultSessionType = (activity: string, type: string | null) => rpc('set_default_session_type', { p_activity: activity, p_type: type })
// a repeating plan: change or remove its sessions from `from` on (past ones keep their journal)
export const updateSeries = (series: string, from: string, v: { start_time: string; end_time: string; type_id: string | null; note: string | null }) =>
  ok(supabase.from('activity_sessions').update(v).eq('series_id', series).gte('on_date', from))
export const removeSeries = (series: string, from: string) => ok(supabase.from('activity_sessions').delete().eq('series_id', series).gte('on_date', from))
export const removeSession = (id: string) => ok(supabase.from('activity_sessions').delete().eq('id', id))
export const activityAttendance = (activityId: string) =>
  ok(supabase.from('attendance').select('student_id, session_date, status').eq('activity_id', activityId)) as Promise<{ student_id: string; session_date: string; status: Mark }[]>

export const listActivityPosts = (activityId: string) =>
  ok(supabase.from('posts').select(POST).eq('activity_id', activityId).order('created_at', { ascending: false }).limit(100)) as unknown as Promise<Post[]>
export const createActivityPost = (activityId: string, title: string, body: string, photo: string | null, visibility: 'public' | 'members') =>
  rpc<string>('create_activity_post', { p_activity: activityId, p_title: title, p_body: body, p_photo: photo, p_visibility: visibility })

/* ---------- managing an activity ---------- */
export const updateActivity = (id: string, p: Record<string, unknown>) => rpc('update_activity', { p_id: id, p })
/** No fixed time, the room from the list (booked on approval), joining by request. */
export const setActivityExtras = (id: string, x: { noTime: boolean; resource: string | null; joinRequests: boolean }) =>
  rpc('set_activity_extras', { p_id: id, p_no_time: x.noTime, p_resource: x.resource, p_join_requests: x.joinRequests })

/* ---------- join requests, matches, results, certificates ---------- */
export type JoinRequest = { activity_id: string; student_id: string; note: string | null; status: 'pending' | 'accepted' | 'declined'; created_at: string
  student: { full_name: string; class: { name: string } | null } }
export const listJoinRequests = (activity: string) => ok(supabase.from('join_requests')
  .select('activity_id, student_id, note, status, created_at, student:profiles!student_id(full_name, class:classes!class_id(name))').eq('activity_id', activity)
  .order('created_at', { ascending: false })) as unknown as Promise<JoinRequest[]>
export const requestJoin = (id: string, note: string) => rpc('request_join', { p_id: id, p_note: note })
export const decideJoin = (id: string, student: string, accept: boolean) => rpc('decide_join', { p_id: id, p_student: student, p_accept: accept })
export type Match = { id: string; activity_id: string; round: string; side_a: string; side_b: string; score_a: number | null; score_b: number | null; played_on: string | null; sort: number }
export const listMatches = (activity: string) => ok(supabase.from('activity_matches').select('*').eq('activity_id', activity).order('sort').order('created_at')) as Promise<Match[]>
export const saveMatch = (m: Partial<Match> & { activity_id: string }) => ok(supabase.from('activity_matches').upsert(m))
export const removeMatch = (id: string) => ok(supabase.from('activity_matches').delete().eq('id', id))
export type Result = { id: string; activity_id: string; place: number; name: string; note: string | null }
export const listResults = (activity: string) => ok(supabase.from('activity_results').select('*').eq('activity_id', activity).order('place')) as Promise<Result[]>
export const addResult = (r: Omit<Result, 'id'>) => ok(supabase.from('activity_results').insert(r))
export const removeResult = (id: string) => ok(supabase.from('activity_results').delete().eq('id', id))
export type Certificate = { id: string; code: string; activity_id: string; student_id: string; title: string; issued_at: string
  student: { full_name: string }; activity: { title: string } }
export const listCertificates = (q: { activity?: string; student?: string }) => {
  let r = supabase.from('certificates').select('id, code, activity_id, student_id, title, issued_at, student:profiles!student_id(full_name), activity:activities(title)')
  if (q.activity) r = r.eq('activity_id', q.activity)
  if (q.student) r = r.eq('student_id', q.student)
  return ok(r.order('issued_at', { ascending: false })) as unknown as Promise<Certificate[]>
}
export const issueCertificates = (activity: string, students: string[], title: string) => rpc<number>('issue_certificates', { p_id: activity, p_students: students, p_title: title })
export type CertView = { code: string; title: string; issued_at: string; student: string; class: string | null; activity: string; type: ActivityType; issuer: string; school: string }
export const getCertificate = (code: string) => rpc<CertView | null>('get_certificate', { p_code: code })
export const setActivityFlags = (id: string, open: boolean | null, archived: boolean | null) => rpc('set_activity_flags', { p_id: id, p_open: open, p_archived: archived })
export const removeActivity = (id: string) => rpc('remove_activity', { p_id: id })
export const addParticipant = (activity: string, student: string) => ok(supabase.from('enrollments').insert({ activity_id: activity, student_id: student, waitlisted: false }))
export const removeParticipant = (activity: string, student: string) => ok(supabase.from('enrollments').delete().eq('activity_id', activity).eq('student_id', student))
export const acceptWaitlisted = (activity: string, student: string) => ok(supabase.from('enrollments').update({ waitlisted: false }).eq('activity_id', activity).eq('student_id', student))

export const createProposal = (to: 'parliament' | 'admin' | 'teacher', teacher: string | null, title: string, body: string) =>
  rpc<string>('create_proposal', { p_to: to, p_teacher: teacher, p_title: title, p_body: body })

/* ---------- surveys ---------- */
/** `peers`: the student picks classmates (sociometry); `max` picks, `sign` pos/neg, `scale` 1–5, `optional`. */
export type Question = { q: string; type: 'single' | 'multi' | 'text' | 'mbti' | 'mi' | 'holland' | 'talent' | 'peers'; options?: string[]
  max?: number; sign?: 'pos' | 'neg'; scale?: boolean; optional?: boolean }
export type PeerPick = { id: string; w: number }
export type Survey = { id: string; author_id: string; title: string; description: string | null; questions: Question[]; audience: 'all' | 'students' | 'staff' | 'class' | 'activity'
  class_id: string | null; activity_id: string | null; anonymous: boolean; closes_at: string | null; closed: boolean; created_at: string; kind: 'weekend' | null
  author: { full_name: string }; class: { name: string } | null; activity: { title: string } | null; mine: { answers: unknown[] }[] }
const SURVEY = 'id, kind, author_id, title, description, questions, audience, class_id, activity_id, anonymous, closes_at, closed, created_at, author:profiles!author_id(full_name), class:classes(name), activity:activities(title), mine:survey_responses(answers)'
export const listSurveys = () => ok(supabase.from('surveys').select(SURVEY).order('created_at', { ascending: false }).limit(100)) as unknown as Promise<Survey[]>
export const getSurvey = (id: string) => ok(supabase.from('surveys').select(SURVEY).eq('id', id).single()) as unknown as Promise<Survey>
export const createSurvey = (p: Record<string, unknown>) => rpc<string>('create_survey', { p })
export const answerSurvey = (id: string, answers: unknown[]) => rpc('answer_survey', { p_id: id, p_answers: answers })
export const closeSurvey = (id: string, closed: boolean) => rpc('close_survey', { p_id: id, p_closed: closed })
export const surveyResults = (id: string) => rpc<{ respondent: string | null; class_name: string | null; answers: unknown[]; answered_at: string }[]>('survey_results', { p_id: id })

/* ---------- an initiative's profile ---------- */
export const setActivityLook = (id: string, photo: string | null, icon: string | null, color: string | null) =>
  rpc('set_activity_look', { p_id: id, p_photo: photo, p_icon: icon, p_color: color })
export type Award = { id: string; activity_id: string; year: number; title: string; winners: string | null }
export const listAwards = (activity: string) => ok(supabase.from('activity_awards').select('id, activity_id, year, title, winners').eq('activity_id', activity).order('year', { ascending: false }).order('created_at')) as Promise<Award[]>
export const addAward = (row: Omit<Award, 'id'>) => ok(supabase.from('activity_awards').insert(row))
export const removeAward = (id: string) => ok(supabase.from('activity_awards').delete().eq('id', id))
export type Highlight = { id: string; activity_id: string; title: string; body: string | null; link: string | null; photo: string | null; sort: number }
export const listHighlights = (activity: string) => ok(supabase.from('activity_highlights').select('id, activity_id, title, body, link, photo, sort').eq('activity_id', activity).order('sort').order('created_at')) as Promise<Highlight[]>
export const addHighlight = (row: Omit<Highlight, 'id'>) => ok(supabase.from('activity_highlights').insert(row))
export const removeHighlight = (id: string) => ok(supabase.from('activity_highlights').delete().eq('id', id))

/* ---------- goals → plans → tasks, habits ---------- */
export type Goal = { id: string; parent_id: string | null; title: string; due_on: string | null; done_at: string | null; created_at: string }
export const listGoals = () => ok(supabase.from('goals').select('id, parent_id, title, due_on, done_at, created_at').order('created_at')) as Promise<Goal[]>
export const addGoal = (row: { title: string; parent_id: string | null; due_on: string | null }) => ok(supabase.from('goals').insert(row))
export const setGoalDone = (id: string, done: boolean) => ok(supabase.from('goals').update({ done_at: done ? new Date().toISOString() : null }).eq('id', id))
export const removeGoal = (id: string) => ok(supabase.from('goals').delete().eq('id', id))
export type Habit = { id: string; title: string; created_at: string; checks: { on_date: string }[] }
// shortcut: loads every tick of a habit (one row a day); filter the embed by date if a habit runs for years
export const listHabits = () => ok(supabase.from('habits').select('id, title, created_at, checks:habit_checks(on_date)').is('archived_at', null).order('created_at')) as Promise<Habit[]>
export const addHabit = (title: string) => ok(supabase.from('habits').insert({ title }))
export const archiveHabit = (id: string) => ok(supabase.from('habits').update({ archived_at: new Date().toISOString() }).eq('id', id))
export const checkHabit = (id: string, date: string, on: boolean) =>
  on ? ok(supabase.from('habit_checks').upsert({ habit_id: id, on_date: date })) : ok(supabase.from('habit_checks').delete().eq('habit_id', id).eq('on_date', date))

/* ---------- canteen menu ---------- */
export type Meal = 'breakfast' | 'brunch' | 'lunch' | 'snack' | 'dinner' | 'supper'
export type MenuDay = { day_code: string; title: string; image: string | null; items: Partial<Record<Meal, string>> }
/** The canteen's repeating 10-day menu: dishes and pictures per day and the Monday that starts week A. */
export const getMenuCycle = async () => {
  const [days, anchor] = await Promise.all([
    ok(supabase.from('menu_cycle').select('day_code, title, image, items')) as Promise<MenuDay[]>,
    ok(supabase.from('menu_cycle_anchor').select('week_a').maybeSingle()) as Promise<{ week_a: string } | null>,
  ])
  return { days, weekA: anchor?.week_a ?? null }
}
export const menuImageUrl = (path: string) => supabase.storage.from('menu').getPublicUrl(path).data.publicUrl
export type MenuFix = { meal: Meal; items: string; photo: string | null }
export const listMenu = (date: string) => ok(supabase.from('menus').select('meal, items, photo').eq('on_date', date)) as Promise<MenuFix[]>
/** A correction of one meal for the day; empty text and no photo returns it to the cycle. */
export const saveMenu = (date: string, meal: Meal, items: string, photo: string | null) =>
  items.trim() || photo ? ok(supabase.from('menus').upsert({ on_date: date, meal, items: items.trim(), photo, updated_at: new Date().toISOString() }))
    : ok(supabase.from('menus').delete().eq('on_date', date).eq('meal', meal))
export const uploadMenuPhoto = (date: string, file: File) => uploadPhoto(`day/${date}`, file, 'menu')
export const listMenuDuty = () => ok(supabase.from('menu_duty').select('weekday, students')) as Promise<{ weekday: number; students: string[] }[]>
export const setMenuDuty = (weekday: number, students: string[]) => rpc('set_menu_duty', { p_weekday: weekday, p_students: students })

/* ---------- suggestions to develop the app ---------- */
export type Feedback = { id: number; body: string; created_at: string; user_id: string; author: { full_name: string } | null }
export const sendAppFeedback = (body: string) => rpc('send_app_feedback', { p_body: body })
export const listAppFeedback = () =>
  ok(supabase.from('app_feedback').select('id, body, created_at, user_id, author:profiles!user_id(full_name)').order('created_at', { ascending: false }).limit(200)) as unknown as Promise<Feedback[]>

/* ---------- dormitory ---------- */
export type DormKind = 'bed' | 'wardrobe' | 'nightstand'
export type DormRoom = { id: string; name: string; floor: number | null; capacity: number; active: boolean; created_by: string | null }
export type DormItem = { id: string; room_id: string; kind: DormKind; no: number; code: string; state: 'ok' | 'damaged'; note: string | null }
export type DormAssign = { term: string; student_id: string; room_id: string | null; pinned: boolean; is_head: boolean
  student: { full_name: string; photo: string | null; class_id: string | null; class: { name: string } | null } }
export type DormHolder = { id: number; item_id: string; student_id: string; term: string; from_at: string; to_at: string | null; student: { full_name: string } }
export type DormSettings = { class_id: string; mode: 'auto' | 'self'; swap: 'off' | 'free' | 'confirm'; linen_days: number | null; linen_time: string; linen_last: string | null
  clean_criteria: CleanCriterion[]; period_from: string | null; period_to: string | null; weekend_move: boolean }
export type CleanCriterion = { name: string; max: number }
export type CleanScore = { room_id: string; on_date: string; score: number; max: number; details: Record<string, number> | null }
export type LinenAnswer = 'done' | 'later' | 'no'
export type DormSwap = { id: string; term: string; from_id: string; to_id: string; status: 'pending' | 'accepted' | 'declined' | 'done' | 'rejected'; created_at: string
  from: { full_name: string }; to: { full_name: string } }
export type DormReport = { id: string; item_id: string; student_id: string; body: string; created_at: string; resolved_at: string | null; student: { full_name: string } }
export type DormResident = { id: string; full_name: string; photo: string | null; dorm: boolean }
export type DormPeriod = { class_id: string; term: string; label: string | null; period_from: string | null; period_to: string | null }
export const listDormPeriods = (classId: string) => ok(supabase.from('dorm_periods').select('class_id, term, label, period_from, period_to').eq('class_id', classId).order('term')) as Promise<DormPeriod[]>
export const saveDormPeriod = (class_id: string, term: string, period_from: string | null, period_to: string | null, label: string | null) => ok(supabase.from('dorm_periods').upsert({ class_id, term, period_from, period_to, label }))

export const listDormRooms = () => ok(supabase.from('dorm_rooms').select('id, name, floor, capacity, active, created_by').order('name')) as Promise<DormRoom[]>
export const listDormItems = () => ok(supabase.from('dorm_items').select('id, room_id, kind, no, code, state, note').order('kind').order('no')) as Promise<DormItem[]>
// shortcut: every term's placement is loaded (the history for the random); filter by term in SQL once there are years of it
export const listDormAssignments = () =>
  ok(supabase.from('dorm_assignments').select('term, student_id, room_id, pinned, is_head, student:profiles!student_id(full_name, photo, class_id, class:classes!class_id(name))')) as unknown as Promise<DormAssign[]>
export const listDormHolders = (all = false) => {
  const q = supabase.from('dorm_item_holders').select('id, item_id, student_id, term, from_at, to_at, student:profiles!student_id(full_name)').order('from_at', { ascending: false })
  return ok(all ? q.limit(2000) : q.is('to_at', null)) as unknown as Promise<DormHolder[]>
}
export const dormResidents = (classId: string) =>
  ok(supabase.from('profiles').select('id, full_name, photo, dorm').eq('class_id', classId).eq('role', 'student').is('removed_at', null).order('full_name')) as Promise<DormResident[]>
export const getDormSettings = async (classId: string): Promise<DormSettings> =>
  (await ok(supabase.from('dorm_settings').select('class_id, mode, swap, linen_days, linen_time, linen_last, clean_criteria, period_from, period_to, weekend_move').eq('class_id', classId).maybeSingle()))
  ?? { class_id: classId, mode: 'self', swap: 'confirm', linen_days: null, linen_time: '18:00', linen_last: null, clean_criteria: CLEAN_DEFAULT, period_from: null, period_to: null, weekend_move: false }
export const CLEAN_DEFAULT: CleanCriterion[] = [{ name: tx('Төсек жиналған'), max: 5 }, { name: tx('Еден таза'), max: 5 }, { name: tx('Заттар орнында'), max: 5 }]
export const saveDormSettings = (s: DormSettings) =>
  rpc('save_dorm_settings', { p_class: s.class_id, p_mode: s.mode, p_swap: s.swap, p_linen_days: s.linen_days, p_linen_time: s.linen_time, p_criteria: s.clean_criteria,
    p_weekend: s.weekend_move, p_from: s.period_from || null, p_to: s.period_to || null })
export const listDormWeekend = (weekend: string) => ok(supabase.from('dorm_weekend').select('student_id, room_id').eq('weekend', weekend)) as Promise<{ student_id: string; room_id: string | null }[]>
export const setWeekendRoom = (term: string, room: string | null) => rpc<string>('set_weekend_room', { p_term: term, p_room: room })
export type DormDuty = { room_id: string; weekday: number; student_id: string | null }
export const listDormDuty = (term: string) => ok(supabase.from('dorm_duty').select('room_id, weekday, student_id').eq('term', term)) as Promise<DormDuty[]>
export const setDormDuty = (term: string, room: string, rows: { weekday: number; student: string | null }[]) => rpc<number>('set_dorm_duty', { p_term: term, p_room: room, p_rows: rows })
export const setDormResident = (student: string, on: boolean) => rpc('set_dorm_resident', { p_student: student, p_on: on })
export const publishDorm = (term: string, classId: string, rows: { student: string; room: string | null; pinned: boolean }[]) =>
  rpc<number>('dorm_publish', { p_term: term, p_class: classId, p_rows: rows })
export const setRoomHead = (term: string, room: string, student: string) => rpc('set_room_head', { p_term: term, p_room: room, p_student: student })
export const claimDormItem = (code: string, term: string) => rpc<{ kind: DormKind; no: number }>('claim_dorm_item', { p_code: code, p_term: term })
export const setItemHolder = (item: string, student: string | null, term: string) => rpc('set_item_holder', { p_item: item, p_student: student, p_term: term })
export const setItemState = (item: string, state: 'ok' | 'damaged', note: string) => rpc('set_item_state', { p_item: item, p_state: state, p_note: note })
export const addDormRoom = async (r: { name: string; floor: number | null; capacity: number }, items: Record<DormKind, number>) => {
  const room = (await ok(supabase.from('dorm_rooms').insert(r).select('id').single())) as { id: string }
  const rows = (Object.entries(items) as [DormKind, number][]).flatMap(([kind, n]) => Array.from({ length: n }, (_, i) => ({ room_id: room.id, kind, no: i + 1 })))
  if (rows.length) await ok(supabase.from('dorm_items').insert(rows))
  return room.id
}
export const updateDormRoom = (id: string, r: Partial<Pick<DormRoom, 'name' | 'floor' | 'capacity' | 'active'>>) => ok(supabase.from('dorm_rooms').update(r).eq('id', id))
export const addDormItem = (room: string, kind: DormKind, no: number) => ok(supabase.from('dorm_items').insert({ room_id: room, kind, no }))
export const removeDormItem = (id: string) => ok(supabase.from('dorm_items').delete().eq('id', id))
export const lastLinenRound = async (classId: string) =>
  (await ok(supabase.from('dorm_linen_rounds').select('id, sent_at').eq('class_id', classId).order('sent_at', { ascending: false }).limit(1).maybeSingle())) as { id: number; sent_at: string } | null
export const linenAnswers = (round: number) =>
  ok(supabase.from('dorm_linen_answers').select('student_id, answer, note, answered_at').eq('round_id', round)) as Promise<{ student_id: string; answer: LinenAnswer; note: string | null; answered_at: string }[]>
export const sendLinen = (classId: string, resend: boolean) => rpc<number>('send_linen', { p_class: classId, p_resend: resend })
export const answerLinen = (round: number, answer: LinenAnswer) => rpc('answer_linen', { p_round: round, p_answer: answer, p_note: null })
export const dormChecks = (date: string) => ok(supabase.from('dorm_checks').select('student_id, status').eq('on_date', date)) as Promise<{ student_id: string; status: 'present' | 'absent' | 'leave' }[]>
export const markDormCheck = (date: string, rows: { student: string; status: 'present' | 'absent' | 'leave' }[]) => rpc<number>('mark_dorm_check', { p_date: date, p_rows: rows })
export const dormClean = (from: string) => ok(supabase.from('dorm_clean').select('room_id, on_date, score, max, details').gte('on_date', from).order('on_date', { ascending: false })) as Promise<CleanScore[]>
/** One score a day per room: the points of every criterion and their sum out of the criteria's maximum. */
export const setDormClean = (room: string, date: string, criteria: CleanCriterion[], details: Record<string, number>) =>
  ok(supabase.from('dorm_clean').upsert({ room_id: room, on_date: date, details, max: criteria.reduce((n, c) => n + c.max, 0),
    score: criteria.reduce((n, c) => n + Math.min(c.max, details[c.name] ?? 0), 0) }))
export const listDormSwaps = () =>
  ok(supabase.from('dorm_swaps').select('id, term, from_id, to_id, status, created_at, from:profiles!from_id(full_name), to:profiles!to_id(full_name)').order('created_at', { ascending: false }).limit(100)) as unknown as Promise<DormSwap[]>
export const requestBedSwap = (to: string, term: string) => rpc('request_bed_swap', { p_to: to, p_term: term })
export const answerBedSwap = (id: string, yes: boolean) => rpc('answer_bed_swap', { p_id: id, p_ok: yes })
export const approveBedSwap = (id: string, yes: boolean) => rpc('approve_bed_swap', { p_id: id, p_ok: yes })
export const listDormReports = () =>
  ok(supabase.from('dorm_reports').select('id, item_id, student_id, body, created_at, resolved_at, student:profiles!student_id(full_name)').order('created_at', { ascending: false }).limit(200)) as unknown as Promise<DormReport[]>
export const reportDormItem = (item: string, body: string) => ok(supabase.from('dorm_reports').insert({ item_id: item, body }))
export const resolveDormReport = (id: string) => ok(supabase.from('dorm_reports').update({ resolved_at: new Date().toISOString() }).eq('id', id))

/* ---------- class council: the teacher and tutor's closed workspace ---------- */
export type CouncilNote = { id: string; author_id: string | null; body: string; student_ids: string[]; meeting_id: string | null; resolved_at: string | null; created_at: string; tags: string[]; urgent: boolean; photo: string | null }
export type CouncilMeeting = { id: string; starts_at: string; minutes: string | null; done_at: string | null }
export type CouncilTask = { id: string; title: string; status: 'todo' | 'doing' | 'done'; assignee_id: string | null; due_on: string | null; created_at: string }
export type ParentContact = { id: string; student_id: string; staff_id: string | null; on_date: string; channel: 'phone' | 'meeting' | 'chat' | 'visit'; summary: string }
export const listCouncil = async (classId: string) => {
  const [notes, meetings, tasks, contacts] = await Promise.all([
    ok(supabase.from('council_notes').select('id, author_id, body, student_ids, meeting_id, resolved_at, created_at, tags, urgent, photo').eq('class_id', classId).order('created_at', { ascending: false }).limit(300)),
    ok(supabase.from('council_meetings').select('id, starts_at, minutes, done_at').eq('class_id', classId).order('starts_at', { ascending: false }).limit(100)),
    ok(supabase.from('council_tasks').select('id, title, status, assignee_id, due_on, created_at').eq('class_id', classId).order('created_at')),
    ok(supabase.from('parent_contacts').select('id, student_id, staff_id, on_date, channel, summary').eq('class_id', classId).order('on_date', { ascending: false }).limit(300)),
  ])
  return { notes, meetings, tasks, contacts } as { notes: CouncilNote[]; meetings: CouncilMeeting[]; tasks: CouncilTask[]; contacts: ParentContact[] }
}
export const addCouncilNote = (class_id: string, body: string, student_ids: string[], extra: { tags?: string[]; urgent?: boolean; photo?: string | null } = {}) => ok(supabase.from('council_notes').insert({ class_id, body, student_ids, ...extra }))
export const setNoteUrgent = (id: string, urgent: boolean) => ok(supabase.from('council_notes').update({ urgent }).eq('id', id))
export const removeCouncilNote = (id: string) => ok(supabase.from('council_notes').delete().eq('id', id))
export const resolveCouncilNotes = (ids: string[], meeting_id: string | null) =>
  ok(supabase.from('council_notes').update({ resolved_at: new Date().toISOString(), meeting_id }).in('id', ids))
export const addCouncilMeeting = (class_id: string, starts_at: string) => ok(supabase.from('council_meetings').insert({ class_id, starts_at }))
export const finishCouncilMeeting = (id: string, minutes: string) => ok(supabase.from('council_meetings').update({ minutes, done_at: new Date().toISOString() }).eq('id', id))
export const removeCouncilMeeting = (id: string) => ok(supabase.from('council_meetings').delete().eq('id', id))
export const addCouncilTask = (row: { class_id: string; title: string; assignee_id: string | null; due_on: string | null }) => ok(supabase.from('council_tasks').insert(row))
export const setCouncilTask = (id: string, status: CouncilTask['status']) => ok(supabase.from('council_tasks').update({ status }).eq('id', id))
export const removeCouncilTask = (id: string) => ok(supabase.from('council_tasks').delete().eq('id', id))
export const addParentContact = (row: { class_id: string; student_id: string; on_date: string; channel: ParentContact['channel']; summary: string }) => ok(supabase.from('parent_contacts').insert(row))
export const removeParentContact = (id: string) => ok(supabase.from('parent_contacts').delete().eq('id', id))

/* ---------- one-on-one meetings with a student ---------- */
export type MentorMeeting = { id: string; student_id: string; staff_id: string | null; starts_at: string; topic: string; visible: boolean; actions: string | null; notes: string | null; done_at: string | null; place?: string | null; mood?: number | null; went_well?: string | null; was_hard?: string | null }
const MM = 'id, student_id, staff_id, starts_at, topic, visible, actions, notes, done_at, place, mood, went_well, was_hard'
export const classMentorMeetings = (classId: string) =>
  ok(supabase.from('mentor_meetings').select(MM).eq('class_id', classId).order('starts_at', { ascending: false }).limit(500)) as Promise<MentorMeeting[]>
const normalizeRoadmap = (raw: { goals?: RoadmapGoal[]; habits?: RoadmapHabit[]; tasks?: RoadmapTask[] } | null | undefined): StudentRoadmap => ({
  goals: Array.isArray(raw?.goals) ? raw.goals.map((g) => ({ ...g, steps: Array.isArray(g.steps) ? g.steps : [] })) : [],
  habits: Array.isArray(raw?.habits) ? raw.habits.map((h) => ({ ...h, archived: Boolean(h.archived), checks: Array.isArray(h.checks) ? h.checks : [] })) : [],
  tasks: Array.isArray(raw?.tasks) ? raw.tasks : [],
})
export const loadStudentRoadmap = async (studentId: string): Promise<StudentRoadmap> => {
  try {
    const res = (await ok(
      supabase.from('student_roadmaps').select('goals, habits, tasks').eq('student_id', studentId).maybeSingle()
    )) as { goals?: RoadmapGoal[]; habits?: RoadmapHabit[]; tasks?: RoadmapTask[] } | null
    if (res && (res.goals || res.habits || res.tasks)) {
      return normalizeRoadmap(res)
    }
  } catch {
    // If student_roadmaps table does not exist or fails, fall through to student_forms
  }
  try {
    const form = await studentForm(studentId)
    if (form?.answers?.['__roadmap']) {
      const parsed = JSON.parse(form.answers['__roadmap'])
      return normalizeRoadmap(parsed)
    }
  } catch {
    // ignore
  }
  return { goals: [], habits: [], tasks: [] }
}

export const saveStudentRoadmap = async (studentId: string, roadmap: StudentRoadmap): Promise<void> => {
  let savedToTable = false
  try {
    await ok(
      supabase.from('student_roadmaps').upsert({
        student_id: studentId,
        goals: roadmap.goals,
        habits: roadmap.habits,
        tasks: roadmap.tasks,
        updated_at: new Date().toISOString(),
      })
    )
    savedToTable = true
  } catch {
    // Table might not exist yet before migration
  }
  try {
    const existing = await studentForm(studentId)
    const answers = { ...(existing?.answers ?? {}) }
    answers['__roadmap'] = JSON.stringify(roadmap)
    await saveMyForm(studentId, answers)
  } catch (err) {
    if (!savedToTable) throw err
  }
}

/** Update only one roadmap lane so a habit check cannot overwrite a goal edit made in another tab. */
export const patchStudentRoadmap = async (
  studentId: string,
  patch: Partial<Pick<StudentRoadmap, 'goals' | 'habits' | 'tasks'>>,
): Promise<void> => {
  try {
    await rpc('patch_student_roadmap', {
      p_student_id: studentId,
      p_goals: patch.goals ?? null,
      p_habits: patch.habits ?? null,
      p_tasks: patch.tasks ?? null,
    })
    return
  } catch (e) {
    const message = String((e as { message?: string })?.message ?? e)
    if (!message.includes('patch_student_roadmap') && !message.includes('42883') && !message.includes('student_roadmaps')) throw e
  }

  // Backward-compatible fallback for environments where migration 0071 is not installed yet.
  const current = await loadStudentRoadmap(studentId)
  await saveStudentRoadmap(studentId, {
    goals: patch.goals ?? current.goals,
    habits: patch.habits ?? current.habits,
    tasks: patch.tasks ?? current.tasks,
  })
}


export type StudentProfileDetails = {
  student_id: string
  birthday?: string | null
  iin?: string | null
  document_number?: string | null
  nation?: string | null
  city?: string | null
  address?: string | null
  phone?: string | null
  tribe?: string | null
  dorm_room?: string | null
  dorm_bed?: string | null
  siblings?: StudentSibling[]
}
export type StudentSibling = { full_name: string; relationship: 'brother' | 'sister' | 'other'; birthday?: string | null; school_or_work?: string | null }
export type StudentHealthProfile = {
  student_id: string
  chronic_conditions?: string | null
  allergies?: string | null
  diet?: string | null
  needs_attention?: boolean
  extra_notes?: string | null
}
export type StudentHealthEvent = {
  id: string
  student_id: string
  on_date: string
  illness_kind: string
  started_on: string | null
  ended_on: string | null
  impact: string | null
  note: string | null
  created_at: string
  updated_at: string
}
export type StudentFamilyContact = {
  id?: string
  student_id: string
  relationship: 'father' | 'mother' | 'guardian'
  full_name?: string | null
  workplace?: string | null
  position?: string | null
  phone?: string | null
  telegram?: string | null
  whatsapp?: string | null
}
export type StudentDossier = {
  student: { id: string; full_name: string; photo: string | null; class_id?: string; olympiad: string | null; club: string | null }
  meetings: MentorMeeting[]
  tests: { type: 'mbti' | 'mi' | 'holland'; answers: number[]; answered_at: string }[]
  notes: CouncilNote[]
  contacts: ParentContact[]
  form: { answers: Record<string, string>; updated_at: string } | null
  items: MentorItem[]
  roadmap: StudentRoadmap
  profileDetails: StudentProfileDetails | null
  health: StudentHealthProfile | null
  healthEvents: StudentHealthEvent[]
  familyContacts: StudentFamilyContact[]
}
type StudentDossierRpc = Omit<StudentDossier, 'profileDetails' | 'health' | 'healthEvents' | 'familyContacts'> & {
  profile_details: StudentProfileDetails | null
  health: StudentHealthProfile | null
  health_events: StudentHealthEvent[]
  family_contacts: StudentFamilyContact[]
}

export const studentMentor = async (id: string) => {
  try {
    const [payload, trajectory] = await Promise.all([
      rpc<StudentDossierRpc>('student_dossier', { p_student: id }),
      listStudentTrajectory(id),
    ])
    return {
      student: {
        ...payload.student,
        olympiad: trajectoryTitles(trajectory, 'olympiad'),
        club: trajectoryTitles(trajectory, 'club'),
      },
      meetings: payload.meetings ?? [],
      tests: payload.tests ?? [],
      notes: payload.notes ?? [],
      contacts: payload.contacts ?? [],
      form: payload.form ?? null,
      items: payload.items ?? [],
      roadmap: payload.roadmap ?? { goals: [], habits: [], tasks: [] },
      profileDetails: payload.profile_details ?? null,
      health: payload.health ?? null,
      healthEvents: payload.health_events ?? [],
      familyContacts: payload.family_contacts ?? [],
    } satisfies StudentDossier
  } catch (e) {
    const message = String((e as { message?: string })?.message ?? e)
    if (!message.includes('student_dossier') && !message.includes('42883') && !message.includes('student_roadmaps')) throw e
    return legacyStudentMentor(id)
  }
}

const optionalQuery = async <T,>(query: () => Promise<T>, fallback: T): Promise<T> => {
  try { return await query() } catch { return fallback }
}

/** Temporary compatibility path while the structured dossier migration is being rolled out. */
const legacyStudentMentor = async (id: string): Promise<StudentDossier> => {
  const base = (await ok(supabase.from('profiles').select('id, full_name, photo, class_id').eq('id', id).single())) as { id: string; full_name: string; photo: string | null; class_id: string | null }
  const form = await studentForm(id)
  const [meetings, items, roadmap, notes, contacts, profileDetails, health, healthEvents, familyContacts, trajectory] = await Promise.all([
    optionalQuery(() => ok(supabase.from('mentor_meetings').select(MM).eq('student_id', id).order('starts_at', { ascending: false }).limit(300)) as Promise<MentorMeeting[]>, []),
    optionalQuery(() => mentorItems(id), []),
    loadStudentRoadmap(id),
    optionalQuery(() => base.class_id
      ? ok(supabase.from('council_notes').select('id, author_id, body, student_ids, meeting_id, resolved_at, created_at, tags, urgent, photo').eq('class_id', base.class_id).contains('student_ids', [id]).order('created_at', { ascending: false }).limit(100)) as Promise<CouncilNote[]>
      : Promise.resolve([] as CouncilNote[]), []),
    optionalQuery(() => base.class_id
      ? ok(supabase.from('parent_contacts').select('id, student_id, staff_id, on_date, channel, summary').eq('class_id', base.class_id).eq('student_id', id).order('on_date', { ascending: false }).limit(100)) as Promise<ParentContact[]>
      : Promise.resolve([] as ParentContact[]), []),
    optionalQuery(() => ok(supabase.from('student_profile_details').select('*').eq('student_id', id).maybeSingle()) as Promise<StudentProfileDetails | null>, null),
    optionalQuery(() => ok(supabase.from('student_health_profiles').select('*').eq('student_id', id).maybeSingle()) as Promise<StudentHealthProfile | null>, null),
    optionalQuery(() => ok(supabase.from('student_health_events').select('*').eq('student_id', id).order('started_on', { ascending: false }).limit(100)) as Promise<StudentHealthEvent[]>, []),
    optionalQuery(() => ok(supabase.from('student_family_contacts').select('*').eq('student_id', id).order('relationship')) as Promise<StudentFamilyContact[]>, []),
    optionalQuery(() => listStudentTrajectory(id), []),
  ])
  let legacySiblings: StudentSibling[] = []
  try { legacySiblings = form?.answers?.siblings ? JSON.parse(form.answers.siblings) : [] } catch { legacySiblings = [] }
  const profileWithLegacySiblings = profileDetails ?? (legacySiblings.length ? { student_id: id, siblings: legacySiblings } : null)
  return {
    student: { id: base.id, full_name: base.full_name, photo: base.photo, class_id: base.class_id ?? undefined, olympiad: trajectoryTitles(trajectory, 'olympiad'), club: trajectoryTitles(trajectory, 'club') },
    meetings, tests: [], notes, contacts, form, items, roadmap, profileDetails: profileWithLegacySiblings, health, healthEvents, familyContacts,
  }
}
export const addMentorMeeting = (row: { class_id: string; student_id: string; starts_at: string; topic: string; visible: boolean; place?: string | null }) => ok(supabase.from('mentor_meetings').insert(row))
export const finishMentorMeeting = (id: string, actions: string, notes: string) =>
  ok(supabase.from('mentor_meetings').update({ actions: actions || null, notes: notes || null, done_at: new Date().toISOString() }).eq('id', id))
/** «Кездесуді бастау» with nothing booked: a meeting that starts now (no notification, see 0080). */
export const startMentorMeeting = async (class_id: string, student_id: string, topic: string) =>
  (await ok(supabase.from('mentor_meetings').insert({ class_id, student_id, topic, visible: true, starts_at: new Date().toISOString() }).select(MM).single())) as MentorMeeting
export type MeetingReflection = { actions: string; notes: string; mood: number | null; went_well: string; was_hard: string }
export const closeMentorMeeting = (id: string, r: MeetingReflection) =>
  ok(supabase.from('mentor_meetings').update({ actions: r.actions || null, notes: r.notes || null, mood: r.mood, went_well: r.went_well || null, was_hard: r.was_hard || null, done_at: new Date().toISOString() }).eq('id', id))
export const removeMentorMeeting = (id: string) => ok(supabase.from('mentor_meetings').delete().eq('id', id))
export type MentorItem = { id: string; kind: 'task' | 'habit'; title: string; due_on: string | null; done: boolean; last7: number | null; meeting_id: string | null; created_at: string }
export const mentorItems = (student: string) => rpc<MentorItem[]>('mentor_items', { p_student: student })
export const mentorAssign = (meeting: string, kind: 'task' | 'habit', title: string, due: string | null) => rpc('mentor_assign', { p_meeting: meeting, p_kind: kind, p_title: title, p_due: due })
export const studentForm = async (id: string) =>
  ((await ok(supabase.from('student_forms').select('answers, updated_at').eq('student_id', id).maybeSingle())) ?? null) as { answers: Record<string, string>; updated_at: string } | null
export const classStudentForms = async (studentIds: string[]) => {
  if (!studentIds.length) return {}
  const res = (await ok(supabase.from('student_forms').select('student_id, answers, updated_at').in('student_id', studentIds))) as { student_id: string; answers: Record<string, string>; updated_at: string }[] | null
  const map: Record<string, Record<string, string>> = {}
  for (const r of res ?? []) {
    map[r.student_id] = r.answers ?? {}
  }
  return map
}
export const saveStudentForm = async (student_id: string, answers: Record<string, string>) => {
  try {
    await rpc('save_student_form', { p_student_id: student_id, p_answers: answers })
  } catch (e) {
    const err = e as { message?: string } | null
    if (err?.message?.includes('function save_student_form') || err?.message?.includes('42883')) {
      await ok(supabase.from('student_forms').upsert({ student_id, answers, updated_at: new Date().toISOString() }))
      return
    }
    throw e
  }
}
export const saveMyForm = saveStudentForm

export const patchStudentForm = (student_id: string, patch: Record<string, string>) =>
  rpc('patch_student_form', { p_student_id: student_id, p_patch: patch })

export const saveStudentProfileDetails = (student_id: string, data: object) =>
  rpc('save_student_profile_details', { p_student_id: student_id, p_data: data })

export const saveStudentHealthProfile = (student_id: string, data: object) =>
  rpc('save_student_health_profile', { p_student_id: student_id, p_data: data })

export const saveStudentFamilyContact = (student_id: string, relationship: StudentFamilyContact['relationship'], data: object) =>
  rpc<string>('save_student_family_contact', { p_student_id: student_id, p_relationship: relationship, p_data: data })

export const saveStudentSiblings = async (student_id: string, siblings: StudentSibling[]) => {
  try {
    await rpc('save_student_siblings', { p_student_id: student_id, p_siblings: siblings })
  } catch (e) {
    const message = String((e as { message?: string })?.message ?? e)
    if (!message.includes('save_student_siblings') && !message.includes('student_profile_details') && !message.includes('42883')) throw e
    await patchStudentForm(student_id, { siblings: JSON.stringify(siblings) })
  }
}

export const saveStudentHealthEvent = (student_id: string, event_id: string | null, data: object) =>
  rpc<string>('save_student_health_event', { p_student_id: student_id, p_event_id: event_id, p_data: data })

export type StudentTrajectoryItem = {
  id: string
  student_id: string
  kind: StudentTrajectoryKind
  title: string
  days_of_week: number[]
  start_time: string | null
  end_time: string | null
  started_on: string | null
  ended_on: string | null
  coach_or_place: string | null
  note: string | null
}
export type StudentTrajectoryDraft = Omit<StudentTrajectoryItem, 'id' | 'student_id'> & { id?: string }
export const listStudentTrajectory = async (student_id: string): Promise<StudentTrajectoryItem[]> => {
  try {
    return await ok(supabase.from('student_trajectory_items').select('id, student_id, kind, title, days_of_week, start_time, end_time, started_on, ended_on, coach_or_place, note').eq('student_id', student_id).order('kind').order('title')) as StudentTrajectoryItem[]
  } catch (e) {
    const message = String((e as { message?: string })?.message ?? e)
    if (!message.includes('started_on') && !message.includes('ended_on') && !message.includes('42703')) throw e
    const legacy = await ok(supabase.from('student_trajectory_items').select('id, student_id, kind, title, days_of_week, start_time, end_time, coach_or_place, note').eq('student_id', student_id).order('kind').order('title')) as Omit<StudentTrajectoryItem, 'started_on' | 'ended_on'>[]
    return legacy.map((item) => ({ ...item, started_on: null, ended_on: null }))
  }
}
export const saveStudentTrajectory = async (student_id: string, item: StudentTrajectoryDraft) => {
  const row = { ...item, student_id, id: item.id ?? undefined, updated_at: new Date().toISOString() }
  try {
    await ok(supabase.from('student_trajectory_items').upsert(row))
  } catch (e) {
    const message = String((e as { message?: string })?.message ?? e)
    if (!message.includes('started_on') && !message.includes('ended_on') && !message.includes('42703')) throw e
    const legacyRow = { ...row }
    delete (legacyRow as { started_on?: unknown }).started_on
    delete (legacyRow as { ended_on?: unknown }).ended_on
    await ok(supabase.from('student_trajectory_items').upsert(legacyRow))
  }
}
export const removeStudentTrajectory = (id: string) => ok(supabase.from('student_trajectory_items').delete().eq('id', id))

export const mentorEvery = async (classId: string) =>
  ((await ok(supabase.from('mentor_settings').select('every_days').eq('class_id', classId).maybeSingle())) as { every_days: number } | null)?.every_days ?? 30
export const setMentorEvery = (class_id: string, every_days: number) => ok(supabase.from('mentor_settings').upsert({ class_id, every_days }))
export const myMentorMeetings = () => rpc<{ id: string; starts_at: string; topic: string; actions: string | null; done_at: string | null; staff_name: string | null; place?: string | null }[]>('my_mentor_meetings', {})

/* ---------- class journal and calendar ---------- */
export type ClassHour = { id: string; on_date: string; direction: string; topic: string; led_by: string | null; absent: string[]; grp: string | null; note: string | null }
export type EventTypeCode = 'sport' | 'food' | 'game' | 'film' | 'cleaning' | 'walk' | 'outing' | 'trip' | 'hour_lead' | 'hour_parent' | 'meeting' | 'parent_activity' | 'visit' | 'mentor' | 'exam' | 'birthday' | 'competition' | 'other' | 'tea' | 'active_rest' | 'quiz' | 'esport' | 'challenge'
export type ClassEventStatus = 'planned' | 'passed' | 'postponed' | 'archived'
export type ClassEventParticipant = { id: string; kind: 'student' | 'group' | 'room'; student_id: string | null; label: string; student: { full_name: string } | null }
export type ClassWallet = { id: string; class_id: string; name: string; archived: boolean }
export type ClassEventExpense = { id?: string; event_id: string; wallet_id: string; amount: number; note: string | null; wallet: { name: string } }
export type ClassEventExpenseDraft = { wallet_id: string; amount: number; note: string | null }
export type ClassEvent = { id: string; class_id?: string | null; school_id?: string | null; on_date: string; at_time: string | null; end_time: string | null; kind: 'school' | 'fun' | 'parents'; type_codes: EventTypeCode[]; title: string; visible: boolean; note: string | null; place: string | null; responsible_id: string | null; linked_kind: string | null; linked_id: string | null; status: ClassEventStatus; archived_at?: string | null; participants?: ClassEventParticipant[]; expenses?: ClassEventExpense | ClassEventExpense[] | null; audience?: CalAudience; notify?: boolean }
export type ClassEventDraft = { class_id?: string | null; school_id?: string | null; on_date: string; at_time: string | null; end_time?: string | null; kind: ClassEvent['kind']; type_codes?: EventTypeCode[]; title: string; visible: boolean; note: string | null; place?: string | null; responsible_id?: string | null; linked_kind?: string | null; linked_id?: string | null; status?: ClassEventStatus; archived_at?: string | null; audience?: CalAudience; notify?: boolean }
export type ClassPhoto = { id: string; on_date: string; path: string; caption: string | null; event_id?: string | null }
export const isMissingColErr = (e: unknown) => {
  const err = e as { message?: string; details?: string } | null
  const m = String(err?.message || err?.details || e || '')
  return m.includes('does not exist') || m.includes('42703')
}

const CE_SELECT_FIELDS = 'id, class_id, on_date, at_time, end_time, kind, type_codes, title, visible, note, place, responsible_id, linked_kind, linked_id, status, archived_at, audience, notify, participants:class_event_participants(id, kind, student_id, label, student:profiles!student_id(full_name)), expenses:class_event_expenses(event_id, wallet_id, amount, note, wallet:class_wallets(name))'
const CE_SELECT_SAFE = 'id, class_id, on_date, at_time, end_time, kind, type_codes, title, visible, note, place, responsible_id, linked_kind, linked_id, status, archived_at, participants:class_event_participants(id, kind, student_id, label, student:profiles!student_id(full_name)), expenses:class_event_expenses(event_id, wallet_id, amount, note, wallet:class_wallets(name))'

export const listSchoolEvents = async (): Promise<ClassEvent[]> => {
  try {
    return (await ok(supabase.from('class_events').select(CE_SELECT_FIELDS).is('class_id', null).order('on_date').limit(1000))) as ClassEvent[]
  } catch (err: unknown) {
    if (isMissingColErr(err)) {
      return (await ok(supabase.from('class_events').select(CE_SELECT_SAFE).is('class_id', null).order('on_date').limit(1000))) as ClassEvent[]
    }
    return []
  }
}
export const listJournal = async (classId: string) => {
  if (classId === 'school') {
    const [events, staff, places] = await Promise.all([
      listSchoolEvents(),
      listStaff(),
      listResources(),
    ])
    return { hours: [], events, photos: [], meetings: [], contacts: [], plan: [], schoolEvents: events, staff, places, students: [], media: [], wallets: [] }
  }
  const fetchClassEvents = async () => {
    try {
      return (await ok(supabase.from('class_events').select(CE_SELECT_FIELDS).eq('class_id', classId).order('on_date').limit(1000))) as ClassEvent[]
    } catch (err: unknown) {
      if (isMissingColErr(err)) {
        return (await ok(supabase.from('class_events').select(CE_SELECT_SAFE).eq('class_id', classId).order('on_date').limit(1000))) as ClassEvent[]
      }
      throw err
    }
  }
  const [hours, events, photos, meetings, contacts, plan, schoolEvents] = await Promise.all([
    ok(supabase.from('class_hours').select('id, on_date, direction, topic, led_by, absent, grp, note').eq('class_id', classId).order('on_date', { ascending: false }).limit(500)),
    fetchClassEvents(),
    ok(supabase.from('class_photos').select('id, on_date, path, caption, event_id').eq('class_id', classId).order('created_at').limit(2000)),
    classMentorMeetings(classId),
    ok(supabase.from('parent_contacts').select('id, student_id, staff_id, on_date, channel, summary').eq('class_id', classId).in('channel', ['meeting', 'visit']).limit(500)),
    ok(supabase.from('class_hour_plan').select('direction, target').eq('class_id', classId)),
    listSchoolEvents().catch(() => [] as ClassEvent[]),
  ])
  return { hours, events, photos, meetings, contacts, plan, schoolEvents } as { hours: ClassHour[]; events: ClassEvent[]; photos: ClassPhoto[]; meetings: MentorMeeting[]; contacts: ParentContact[]; plan: { direction: string; target: number }[]; schoolEvents: ClassEvent[] }
}
/** Birthdays of the given students, for calendar reminders (only the date column is read). */
export const classBirthdays = async (ids: string[]) => ids.length ? (await ok(supabase.from('student_profile_details').select('student_id, birthday').in('student_id', ids).not('birthday', 'is', null))) as { student_id: string; birthday: string }[] : []
export type ClassGroup = { id: string; class_id: string; name: string; color: string | null; starts_on: string; ends_on: string | null; members: { student_id: string }[] }
export type ActivityStat = { student_id: string; events: number; mentor: number; tasks_total: number; tasks_done: number; habit_expected: number; habit_checks: number; goals_done: number; parent_visits: number; parent_meetings: number; parent_other: number }
export const listClassGroups = (classId: string) => ok<ClassGroup[]>(supabase.from('class_groups').select('*, members:class_group_members(student_id)').eq('class_id', classId).order('starts_on', { ascending: false }))
export async function saveClassGroup(g: { id?: string; class_id: string; name: string; color: string | null; starts_on: string; ends_on: string | null }, members: string[]) {
  const row = await ok<{ id: string }>(g.id ? supabase.from('class_groups').update(g).eq('id', g.id).select('id').single() : supabase.from('class_groups').insert(g).select('id').single())
  await ok(supabase.from('class_group_members').delete().eq('group_id', row.id))
  if (members.length) await ok(supabase.from('class_group_members').insert(members.map((student_id) => ({ group_id: row.id, student_id }))))
}
export const removeClassGroup = (id: string) => ok(supabase.from('class_groups').delete().eq('id', id))
export const classActivityStats = (classId: string, from: string, to: string) => ok<ActivityStat[]>(supabase.rpc('class_activity_stats', { p_class: classId, p_from: from, p_to: to }))
export type RecipeItem = { id?: string; pos?: number; name: string; amount: number | null; unit: string | null; price: number }
export type Recipe = { id: string; class_id: string; title: string; servings: number; steps: string; tags: string[]; photo: string | null; items: RecipeItem[] }
export const listRecipes = async (classId: string) => ((await ok<Recipe[]>(supabase.from('class_recipes').select('*, items:class_recipe_items(id, pos, name, amount, unit, price)').eq('class_id', classId).order('title'))) ?? [])
  .map((r) => ({ ...r, items: [...r.items].sort((a, b) => (a.pos ?? 0) - (b.pos ?? 0)) }))
export async function saveRecipe(r: { id?: string; class_id: string; title: string; servings: number; steps: string; tags: string[]; photo: string | null }, items: RecipeItem[]) {
  const row = await ok<{ id: string }>(r.id ? supabase.from('class_recipes').update(r).eq('id', r.id).select('id').single() : supabase.from('class_recipes').insert(r).select('id').single())
  await ok(supabase.from('class_recipe_items').delete().eq('recipe_id', row.id))
  if (items.length) await ok(supabase.from('class_recipe_items').insert(items.map((x, pos) => ({ recipe_id: row.id, pos, name: x.name, amount: x.amount, unit: x.unit, price: x.price }))))
  return row.id
}
export const removeRecipe = (id: string) => ok(supabase.from('class_recipes').delete().eq('id', id))
export const addClassHour = (row: Omit<ClassHour, 'id'> & { class_id: string }) => ok<{ id: string }>(supabase.from('class_hours').insert(row).select('id').single())
export const updateClassHour = (id: string, row: Partial<Omit<ClassHour, 'id'>>) => ok(supabase.from('class_hours').update(row).eq('id', id))
/** A class hour is tied to at most one event, through the event's linked_kind/linked_id. */
export async function linkHourEvent(hourId: string, eventId: string | null) {
  await ok(supabase.from('class_events').update({ linked_kind: null, linked_id: null }).eq('linked_kind', 'hour').eq('linked_id', hourId))
  if (eventId) await ok(supabase.from('class_events').update({ linked_kind: 'hour', linked_id: hourId }).eq('id', eventId))
}
export const removeClassHour = (id: string) => ok(supabase.from('class_hours').delete().eq('id', id))
export const addClassEvent = async (row: ClassEventDraft) => {
  try {
    return (await ok(supabase.from('class_events').insert(row).select('id').single())) as unknown as { id: string }
  } catch (err: unknown) {
    if (isMissingColErr(err)) {
      const { audience: _a, school_id: _s, ...safe } = row
      void _a; void _s
      return (await ok(supabase.from('class_events').insert(safe).select('id').single())) as unknown as { id: string }
    }
    throw err
  }
}
export const updateClassEvent = async (id: string, row: Partial<ClassEventDraft>) => {
  try {
    return await ok(supabase.from('class_events').update(row).eq('id', id))
  } catch (err: unknown) {
    if (isMissingColErr(err)) {
      const { audience: _a, school_id: _s, ...safe } = row
      void _a; void _s
      return await ok(supabase.from('class_events').update(safe).eq('id', id))
    }
    throw err
  }
}
export const removeClassEvent = (id: string) => ok(supabase.from('class_events').delete().eq('id', id))
export const setClassEventParticipants = async (eventId: string, rows: { kind: 'student' | 'group' | 'room'; student_id?: string | null; label: string }[]) => {
  await ok(supabase.from('class_event_participants').delete().eq('event_id', eventId))
  if (rows.length) await ok(supabase.from('class_event_participants').insert(rows.map((r) => ({ ...r, event_id: eventId }))) )
}
export const setClassEventExpenses = async (eventId: string, rows: ClassEventExpenseDraft[]) => {
  await ok(supabase.from('class_event_expenses').delete().eq('event_id', eventId))
  if (rows.length) await ok(supabase.from('class_event_expenses').insert(rows.map((row) => ({ ...row, event_id: eventId, updated_at: new Date().toISOString() }))))
}
export const setClassEventExpense = (eventId: string, walletId: string | null, amount: number | null, note: string | null) =>
  walletId && amount && Number.isFinite(amount) && amount > 0
    ? setClassEventExpenses(eventId, [{ wallet_id: walletId, amount, note: note || null }])
    : setClassEventExpenses(eventId, [])
export const listClassWallets = (classId: string) => ok(supabase.from('class_wallets').select('id, class_id, name, archived').eq('class_id', classId).order('name')) as Promise<ClassWallet[]>
export const addClassWallet = (class_id: string, name: string) => ok(supabase.from('class_wallets').insert({ class_id, name }).select('id').single()) as unknown as Promise<{ id: string }>
export const addClassPhoto = async (class_id: string, on_date: string, me: string, file: File, caption: string | null = null, event_id: string | null = null) => ok(supabase.from('class_photos').insert({ class_id, on_date, caption, event_id, path: await uploadPhoto(me, file) }))
export const setHourPlan = (class_id: string, direction: string, target: number) => ok(supabase.from('class_hour_plan').upsert({ class_id, direction, target }))
export const classEventsForMe = async (classId: string) => {
  const fetchMyEvents = async () => {
    try {
      return (await ok(supabase.from('class_events').select('id, class_id, on_date, at_time, end_time, kind, type_codes, title, visible, note, place, responsible_id, linked_kind, linked_id, status, archived_at, audience').eq('class_id', classId).gte('on_date', iso(new Date(Date.now() - 7 * 86400e3))).neq('status', 'archived').order('on_date').limit(200))) as ClassEvent[]
    } catch (err: unknown) {
      if (isMissingColErr(err)) {
        return (await ok(supabase.from('class_events').select('id, class_id, on_date, at_time, end_time, kind, type_codes, title, visible, note, place, responsible_id, linked_kind, linked_id, status, archived_at').eq('class_id', classId).gte('on_date', iso(new Date(Date.now() - 7 * 86400e3))).neq('status', 'archived').order('on_date').limit(200))) as ClassEvent[]
      }
      throw err
    }
  }
  const [classEvs, schoolEvs] = await Promise.all([
    fetchMyEvents(),
    listSchoolEvents().catch(() => [] as ClassEvent[]),
  ])
  const combined = [...classEvs, ...schoolEvs.filter((e) => e.audience === 'all' || e.audience === 'students' || !e.audience)]
  return combined.sort((a, b) => a.on_date.localeCompare(b.on_date))
}
export const removeClassPhoto = (id: string) => ok(supabase.from('class_photos').delete().eq('id', id))

/* ---------- class resources: library, film club, shopping lists, class fund ---------- */
export type MediaState = 'want' | 'doing' | 'done'
export type Media = { id: string; kind: 'book' | 'film'; title: string; author: string | null; note: string | null; cover: string | null; genre: string | null; format: string | null; seasons: number | null; pages?: number | null; year?: number | null; description?: string | null; series?: string | null; series_no?: number | null; approved: boolean; proposed_by: string | null; progress: { user_id: string; state: MediaState; review: string | null; rating: number | null; season_stars: Record<string, number>; pages_read?: number | null; finished_on?: string | null; updated_at: string }[] }
export type ClassList = { id: string; title: string; on_date: string | null; items: { id: string; name: string; price: number; qty: number; student_id: string | null; done: boolean }[] }
export type FundRow = { id: string; on_date: string; amount: number; note: string; planned: boolean; wallet_id?: string | null }
export const listClassResources = async (classId: string) => {
  const [media, lists, fund] = await Promise.all([
    ok(supabase.from('class_media').select('id, kind, title, author, note, cover, genre, format, seasons, pages, year, description, series, series_no, approved, proposed_by, progress:media_progress(user_id, state, review, rating, season_stars, pages_read, finished_on, updated_at)').eq('class_id', classId).order('created_at', { ascending: false })),
    ok(supabase.from('class_lists').select('id, title, on_date, items:class_list_items(id, name, price, qty, student_id, done)').eq('class_id', classId).order('created_at', { ascending: false })),
    ok(supabase.from('class_fund').select('id, on_date, amount, note, planned, wallet_id').eq('class_id', classId).order('on_date', { ascending: false })),
  ])
  return { media, lists, fund } as { media: Media[]; lists: ClassList[]; fund: FundRow[] }
}
export const addMedia = (row: { class_id: string; kind: Media['kind']; title: string; author: string | null; note: string | null; cover: string | null; genre: string | null; format: string | null; seasons: number | null; pages?: number | null; year?: number | null; description?: string | null; series?: string | null; series_no?: number | null; approved: boolean; proposed_by: string }) => ok<{ id: string }>(supabase.from('class_media').insert(row).select('id').single())
/** Staff set a book/film state for a student (Анкета → Медиатека); null removes it. */
export const setStudentMedia = (media_id: string, user_id: string, state: MediaState | null) => state
  ? ok(supabase.from('media_progress').upsert({ media_id, user_id, state, updated_at: new Date().toISOString() }))
  : ok(supabase.from('media_progress').delete().eq('media_id', media_id).eq('user_id', user_id))
export type MediaPatch = Partial<Pick<Media, 'title' | 'author' | 'note' | 'cover' | 'genre' | 'format' | 'seasons' | 'pages' | 'year' | 'description' | 'series' | 'series_no'>>
export const updateMedia = (id: string, patch: MediaPatch) => ok(supabase.from('class_media').update(patch).eq('id', id))
/** The day a book was read / a film watched (own, or a student's for staff). */
export const setFinishedOn = (media_id: string, user_id: string, finished_on: string) => ok(supabase.from('media_progress').update({ finished_on }).eq('media_id', media_id).eq('user_id', user_id))
export type ReadingLog = { id: string; media_id: string; user_id: string; on_date: string; pages: number }
/** Daily page entries for a class's books since `from` (optionally one user); pages_read is their sum (DB trigger). */
export const listReadingLog = async (classId: string, from: string, userId?: string) => {
  let q = supabase.from('media_reading_log').select('id, media_id, user_id, on_date, pages, media:class_media!inner(class_id)').eq('media.class_id', classId).gte('on_date', from).order('on_date', { ascending: false })
  if (userId) q = q.eq('user_id', userId)
  return ((await ok(q)) as (ReadingLog & { media: unknown })[]).map((r) => ({ id: r.id, media_id: r.media_id, user_id: r.user_id, on_date: r.on_date, pages: r.pages }))
}
export const addReadingLog = (media_id: string, on_date: string, pages: number) => ok(supabase.from('media_reading_log').insert({ media_id, on_date, pages }))
export const removeReadingLog = (id: string) => ok(supabase.from('media_reading_log').delete().eq('id', id))
/** Pages read so far; reaching the book's page count marks it read. */
export const approveMedia = (id: string) => ok(supabase.from('class_media').update({ approved: true }).eq('id', id))
export const removeMedia = (id: string) => ok(supabase.from('class_media').delete().eq('id', id))
export const setMediaProgress = (media_id: string, state: MediaState | null, review?: string | null) => state
  ? ok(supabase.from('media_progress').upsert({ media_id, state, ...(review !== undefined ? { review } : {}), updated_at: new Date().toISOString() }))
  : ok(supabase.from('media_progress').delete().eq('media_id', media_id))
/** Stars for the whole thing or per season; rating something counts as having watched or read it. */
export const rateMedia = (media_id: string, state: MediaState, patch: { rating?: number | null; season_stars?: Record<string, number> }) =>
  ok(supabase.from('media_progress').upsert({ media_id, state, ...patch, updated_at: new Date().toISOString() }))
export const logScreening = (media: string, date: string, students: string[]) => rpc('log_screening', { p_media: media, p_date: date, p_students: students })
export const addClassList = (class_id: string, title: string, on_date: string | null) => ok(supabase.from('class_lists').insert({ class_id, title, on_date }))
export const removeClassList = (id: string) => ok(supabase.from('class_lists').delete().eq('id', id))
export const addListItem = (row: { list_id: string; name: string; price: number; qty: number; student_id: string | null }) => ok(supabase.from('class_list_items').insert(row))
export const removeListItem = (id: string) => ok(supabase.from('class_list_items').delete().eq('id', id))
export const tickListItem = (id: string, done: boolean) => rpc('tick_list_item', { p_id: id, p_done: done })
export const addFund = (row: { class_id: string; on_date: string; amount: number; note: string; planned: boolean; wallet_id: string | null }) => ok(supabase.from('class_fund').insert(row))
export const removeFund = (id: string) => ok(supabase.from('class_fund').delete().eq('id', id))

/* ---------- conduct notes («Тәртіп ескертпелері») ---------- */
export type ConductCategory = 'late' | 'skip' | 'phone' | 'uniform' | 'behavior' | 'dorm' | 'damage' | 'other'
/** A note can also record a relation between students: a conflict, or good relations (born closed). */
export type Relation = 'conflict' | 'friendship'
/** `kind` is the action (lib/conductAreas.ts); the database derives `area`, `positive`, `category` and `relation` from it. */
export type ConductNote = { id: string; student_id: string; author_id: string; category: ConductCategory; severity: 1 | 2 | 3; place: string | null; note: string
  kind: string; area: string; positive: boolean; details: Record<string, string>; batch: string | null
  relation: Relation | null; with_ids: string[]; happened_at: string; resolved_at: string | null; resolve_note: string | null; created_at: string
  student: { full_name: string; class: { id: string; name: string } | null } | null; author: { full_name: string } | null }
const CONDUCT = 'id, student_id, author_id, category, severity, place, note, kind, area, positive, details, batch, relation, with_ids, happened_at, resolved_at, resolve_note, created_at, student:profiles!student_id(full_name, class:classes!class_id(id, name)), author:profiles!author_id(full_name)'
export const listConduct = (f: { student?: string; students?: string[]; since?: string; open?: boolean } = {}) => {
  let q = supabase.from('conduct_notes').select(CONDUCT).order('happened_at', { ascending: false }).limit(300)
  if (f.student) q = q.eq('student_id', f.student)
  if (f.students) q = q.in('student_id', f.students)
  if (f.since) q = q.gte('happened_at', f.since)
  if (f.open) q = q.is('resolved_at', null)
  return ok(q) as unknown as Promise<ConductNote[]>
}
/** One note, or several at once (a group: a note for each student). */
export const addConduct = (rows: { student_id: string; kind: string; details: Record<string, string>; severity: number; place: string; note: string; happened_at: string; with_ids?: string[]; batch?: string }[]) =>
  ok(supabase.from('conduct_notes').insert(rows.map((n) => ({ ...n, place: n.place.trim() || null, note: n.note.trim() }))))
export const resolveConduct = (id: string, note: string) =>
  ok(supabase.from('conduct_notes').update({ resolved_at: new Date().toISOString(), resolve_note: note.trim() || null }).eq('id', id))
export const removeConduct = (id: string) => ok(supabase.from('conduct_notes').delete().eq('id', id))

/* ---------- night duty: etude checks ---------- */
export type EtudeCheck = { id: string; class_id: string; checked_by: string; checked_at: string; present: number; tutor_present: boolean; note: string | null; checker: { full_name: string } | null }
export const listEtudeChecks = (since: string) =>
  ok(supabase.from('etude_checks').select('id, class_id, checked_by, checked_at, present, tutor_present, note, checker:profiles!checked_by(full_name)').gte('checked_at', since).order('checked_at', { ascending: false })) as unknown as Promise<EtudeCheck[]>
export const addEtudeCheck = (c: { class_id: string; present: number; tutor_present: boolean; note: string }) =>
  ok(supabase.from('etude_checks').insert({ ...c, note: c.note.trim() || null }))
export const removeEtudeCheck = (id: string) => ok(supabase.from('etude_checks').delete().eq('id', id))

/* ---------- duty rotation, swaps, covers, absences ---------- */
export const getDutyStart = async () => ((await ok(supabase.from('duty_settings').select('rotation_start').maybeSingle())) as { rotation_start: string } | null)?.rotation_start ?? '2026-11-23'
export const setDutyRotation = (weekNow: number) => rpc('set_duty_rotation', { p_week_now: weekNow })
export type DutyOverride = { id: string; duty_id: string; on_date: string; sub_user_id: string | null; sub_name: string | null; kind: 'swap' | 'cover'; status: 'pending' | 'active' | 'declined'; requested_by: string
  sub: { full_name: string } | null; requester: { full_name: string } | null }
export const listOverrides = (from: string, to: string) =>
  ok(supabase.from('duty_overrides').select('id, duty_id, on_date, sub_user_id, sub_name, kind, status, requested_by, sub:profiles!sub_user_id(full_name), requester:profiles!requested_by(full_name)')
    .gte('on_date', from).lte('on_date', to).neq('status', 'declined')) as unknown as Promise<DutyOverride[]>
export const proposeSwap = (duty: string, date: string, to: string) => rpc('propose_duty_swap', { p_duty: duty, p_date: date, p_to: to })
export const answerSwap = (id: string, accept: boolean) => rpc('answer_duty_swap', { p_id: id, p_accept: accept })
export const coverDuty = (duty: string, date: string, sub: string | null, name: string) => rpc('cover_duty', { p_duty: duty, p_date: date, p_sub: sub, p_name: name || null })
export const cancelOverride = (id: string) => ok(supabase.from('duty_overrides').delete().eq('id', id))
export type StaffAbsence = { id: string; user_id: string; from_date: string; to_date: string; from_time: string | null; to_time: string | null
  reason: string | null; status: 'pending' | 'approved' | 'declined'; decision_note: string | null; created_at: string
  user: { full_name: string } | null; decider: { full_name: string } | null }
/** Teachers' own leave requests (also «Мен болмаймын» on the duty page). */
export const listAbsences = (since: string) =>
  ok(supabase.from('staff_absences').select('id, user_id, from_date, to_date, from_time, to_time, reason, status, decision_note, created_at, user:profiles!user_id(full_name), decider:profiles!decided_by(full_name)').gte('to_date', since).order('from_date')) as unknown as Promise<StaffAbsence[]>
export const addAbsence = (from: string, to: string, reason: string, hours?: { from: string; to: string }) =>
  ok(supabase.from('staff_absences').insert({ from_date: from, to_date: to, reason: reason.trim() || null, from_time: hours?.from ?? null, to_time: hours?.to ?? null }))
export const decideStaffAbsence = (id: string, approve: boolean, note?: string) => rpc('decide_staff_absence', { p_id: id, p_approve: approve, p_note: note ?? null })
export const removeAbsence = (id: string) => ok(supabase.from('staff_absences').delete().eq('id', id))

/* ---------- class projects (0096): goal, team, stages, result; dated stages show in the class calendar ---------- */
export type ProjectMark = { student_id: string; note: string | null; done: boolean; done_at: string }
export type ProjectStage = { id: string; project_id: string; pos: number; title: string; due_on: string | null; responsible: string[]; done_at: string | null; marks: ProjectMark[] }
export type ProjectStatus = 'active' | 'done' | 'archived'
export type ClassProject = {
  id: string; class_id: string; title: string; goal: string | null; description: string | null; starts_on: string | null; ends_on: string | null
  status: ProjectStatus; result: string | null; created_at: string; members: { student_id: string; role: string | null }[]; stages: ProjectStage[]
}
export type ProjectDraft = Pick<ClassProject, 'class_id' | 'title' | 'goal' | 'description' | 'starts_on' | 'ends_on' | 'status' | 'result'> & { id?: string }
export type StageDraft = { id?: string; title: string; due_on: string | null; responsible: string[] }

export const listProjects = async (classId: string): Promise<ClassProject[]> => {
  const rows = (await ok(supabase.from('class_projects')
    .select('id, class_id, title, goal, description, starts_on, ends_on, status, result, created_at, members:class_project_members(student_id, role), stages:class_project_stages(id, project_id, pos, title, due_on, responsible, done_at, marks:class_project_marks(student_id, note, done, done_at))')
    .eq('class_id', classId).order('created_at', { ascending: false }))) as ClassProject[]
  for (const p of rows) p.stages.sort((a, b) => a.pos - b.pos)
  return rows
}

export async function saveProject(p: ProjectDraft, members: { student_id: string; role: string | null }[], stages: StageDraft[]) {
  const { id: pid, ...fields } = p
  const id = pid
    ? (await ok(supabase.from('class_projects').update(fields).eq('id', pid)), pid)
    : ((await ok(supabase.from('class_projects').insert(fields).select('id').single())) as { id: string }).id
  // team: the list given is the whole team
  const ids = members.map((m) => m.student_id)
  let gone = supabase.from('class_project_members').delete().eq('project_id', id)
  if (ids.length) gone = gone.not('student_id', 'in', `(${ids.join(',')})`)
  await ok(gone)
  if (members.length) await ok(supabase.from('class_project_members').upsert(members.map((m) => ({ ...m, project_id: id }))))
  // stages: a removed stage first loses its date, which archives its calendar event
  const old = (await ok(supabase.from('class_project_stages').select('id').eq('project_id', id))) as { id: string }[]
  for (const s of old.filter((o) => !stages.some((x) => x.id === o.id))) {
    await ok(supabase.from('class_project_stages').update({ due_on: null }).eq('id', s.id))
    await ok(supabase.from('class_project_stages').delete().eq('id', s.id))
  }
  for (const [pos, s] of stages.entries()) {
    const row = { project_id: id, pos, title: s.title, due_on: s.due_on, responsible: s.responsible }
    await ok(s.id ? supabase.from('class_project_stages').update(row).eq('id', s.id) : supabase.from('class_project_stages').insert(row))
  }
  return id
}
export const setProjectStatus = (id: string, status: ProjectStatus, result?: string | null) =>
  ok(supabase.from('class_projects').update(result === undefined ? { status } : { status, result }).eq('id', id))
export const setStageDone = (id: string, done: boolean) => ok(supabase.from('class_project_stages').update({ done_at: done ? new Date().toISOString() : null }).eq('id', id))
export const markStage = (stage: string, done: boolean, note?: string) => rpc('project_mark', { p_stage: stage, p_done: done, p_note: note ?? null })

/* ---------- evening etude roll call (0099) ---------- */
export type EtudeRow = { session: Session; student_id: string; status: EtudeStatus; late_min: number | null; reason: string | null; marked_at: string; by: { full_name: string } | null }
export type EtudeTutor = { status: 'present' | 'absent' | 'other'; substitute: string | null; marked_at: string; by: { full_name: string } | null }
export const etudeDay = async (date: string, classId: string, students: string[]) => {
  const [marks, tutor] = await Promise.all([
    students.length ? ok(supabase.from('etude_marks').select('session, student_id, status, late_min, reason, marked_at, by:profiles!marked_by(full_name)').eq('on_date', date).in('student_id', students)) as unknown as Promise<EtudeRow[]> : Promise.resolve([] as EtudeRow[]),
    ok(supabase.from('etude_tutor').select('status, substitute, marked_at, by:profiles!marked_by(full_name)').eq('on_date', date).eq('class_id', classId).maybeSingle()) as unknown as Promise<EtudeTutor | null>,
  ])
  return { marks, tutor }
}
export const saveEtude = (date: string, session: Session, marks: Record<string, EtudeMark>, by: string) => ok(supabase.from('etude_marks').upsert(
  Object.entries(marks).map(([student_id, m]) => ({ on_date: date, session, student_id, status: m.status, late_min: m.status === 'late' ? m.late_min ?? null : null,
    reason: m.status === 'excused' ? m.reason?.trim() || null : null, marked_by: by, marked_at: new Date().toISOString() }))))
export const saveEtudeTutor = (date: string, classId: string, status: EtudeTutor['status'], substitute: string, by: string) =>
  ok(supabase.from('etude_tutor').upsert({ on_date: date, class_id: classId, status, substitute: status === 'other' ? substitute.trim() || null : null, marked_by: by, marked_at: new Date().toISOString() }))

/* ---------- lesson roll call (0100) ---------- */
export const lessonById = async (id: string) => (await ok(supabase.from('timetable').select(LESSON).eq('id', id).maybeSingle())) as unknown as Lesson | null
export const lessonMarks = (lesson: string, date: string) =>
  ok(supabase.from('lesson_marks').select('student_id, status, late_min, reason, marked_at, by:profiles!marked_by(full_name)').eq('lesson_id', lesson).eq('on_date', date)) as unknown as Promise<{ student_id: string; status: EtudeStatus; late_min: number | null; reason: string | null; marked_at: string; by: { full_name: string } | null }[]>
export const saveLessonMarks = (lesson: string, date: string, marks: Record<string, EtudeMark>, by: string) => ok(supabase.from('lesson_marks').upsert(
  Object.entries(marks).map(([student_id, m]) => ({ on_date: date, lesson_id: lesson, student_id, status: m.status, late_min: m.status === 'late' ? m.late_min ?? null : null,
    reason: m.status === 'excused' ? m.reason?.trim() || null : null, marked_by: by, marked_at: new Date().toISOString() }))))
