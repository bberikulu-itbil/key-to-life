import { supabase } from './api'
import { tx } from './i18n'
import { today } from './time'
import type { Me } from './api'

/* Жарыстар: the same tables as ClassFlow's contest catalog (cf_contests …, supabase/052–055 in the classflow repo),
   so a contest added in either app shows in both. Security lives in their RLS and RPCs (cf_contest_apply, cf_contest_decide,
   cf_contest_set_categories). shortcut: stages and responsible teachers are replaced (delete + insert), as ClassFlow does. */

/** Known fields: [value, label, emoji, hue]. A contest's field may also be any text the teacher typed. */
export const FIELDS: [string, string, string, number][] = [
  ['general', tx('Жалпы'), '🏆', 42], ['robotics', tx('Робототехника'), '🤖', 215], ['informatics', tx('Информатика'), '💻', 255],
  ['programming', tx('Бағдарламалау'), '⌨️', 255], ['ai', tx('Жасанды интеллект'), '🧠', 285], ['stem', tx('STEM және инженерия'), '⚙️', 200],
  ['math', tx('Математика'), '➗', 235], ['physics', tx('Физика'), '⚛️', 190], ['chemistry', tx('Химия'), '🧪', 165], ['biology', tx('Биология'), '🧬', 145],
  ['ecology', tx('Экология'), '🌿', 120], ['startup', tx('Бизнес және стартап'), '🚀', 18], ['art', tx('Өнер және дизайн'), '🎨', 330],
  ['languages', tx('Тілдер'), '🗣️', 175], ['humanities', tx('Гуманитарлық'), '📚', 28], ['sport', tx('Спорт'), '🏅', 8], ['teachers', tx('Мұғалімдерге'), '🎓', 250],
]
export const fieldOf = (v: string) => FIELDS.find((x) => x[0] === v) ?? ([v, v, '🏆', 42] as [string, string, string, number])
export const LEVELS: [string, string][] = [['school', tx('Мектепішілік')], ['city', tx('Қалалық')], ['region', tx('Облыстық')], ['republic', tx('Республикалық')], ['international', tx('Халықаралық')]]
export const levelName = (v: string | null) => LEVELS.find((x) => x[0] === v)?.[1] ?? ''
export const FORMATS: [string, string][] = [['quiz', tx('Викторина')], ['coding', tx('Кодтау жарысы')], ['tournament', tx('Турнир')]]
export const KNOWN_CATS = ['FLL', 'FTC', 'VEX IQ', 'VEX V5', 'Robot Game', 'Innovation Project', 'Drone Soccer', 'Arduino Hackathon', 'AI Programming', 'Startup',
  'Python', 'Алгоритмдер', 'Веб-дизайн', 'Ойын жасау', 'Жеке қатысу', 'Командалық қатысу']

export type ContestStatus = 'draft' | 'rules_locked' | 'published'
export type Contest = {
  id: string; author_id: string; title: string; kind: 'own' | 'external'; format: string | null; field: string; level: string | null
  organizer: string | null; url: string | null; description: string | null; starts_on: string | null; ends_on: string | null; grades: number[]
  teacher_only: boolean; status: ContestStatus; rules_text: string; rules_version: number; rules_locked: boolean
  reg_open: boolean; reg_from: string | null; reg_deadline: string | null; needs_approval: boolean
  location: string | null; map_url: string | null; is_online: boolean; team_size: string | null; fee_text: string | null; cover_url: string | null
}
export type Stage = { id?: string; contest_id?: string; pos?: number; name: string; on_date: string | null; format: string | null; level: string | null; location: string | null }
export type Category = { id?: string; contest_id?: string; pos?: number; name: string; rules_url: string | null; rules_text: string; grades: number[] }
export type ContestApp = { id: string; contest_id: string; student_id: string; teacher_id: string; message: string; status: 'pending' | 'approved' | 'rejected'; created_at: string; category_id: string | null }
export type Person = { id: string; full_name: string; class_name: string; grade: number | null; staff: boolean }
export type ContestData = { contests: Contest[]; stages: Stage[]; categories: Category[]; teachers: { contest_id: string; teacher_id: string }[]; apps: ContestApp[]; people: Record<string, Person> }

const fail = (e: { message: string } | null) => { if (e) throw new Error(e.message) }
const blank = (s: string | null | undefined) => (s ?? '').trim() || null

export async function loadContests(): Promise<ContestData> {
  const [c, s, t, a, p, k, g] = await Promise.all([
    supabase.from('cf_contests').select('*').order('starts_on', { ascending: true, nullsFirst: false }),
    supabase.from('cf_contest_stages').select('*').order('pos'),
    supabase.from('cf_contest_teachers').select('contest_id, teacher_id'),
    supabase.from('cf_contest_apps').select('id, contest_id, student_id, teacher_id, message, status, created_at, category_id').order('created_at', { ascending: false }),
    supabase.from('profiles').select('id, full_name, class_id, role').is('removed_at', null),
    supabase.from('classes').select('id, name, grade'),
    supabase.from('cf_contest_categories').select('*').order('pos')])
  for (const r of [c, s, t, a, p, k, g]) fail(r.error)
  const cls = new Map((k.data as { id: string; name: string; grade: number }[]).map((x) => [x.id, x]))
  const people: Record<string, Person> = {}
  for (const x of p.data as { id: string; full_name: string; class_id: string | null; role: string }[]) {
    const kk = x.class_id ? cls.get(x.class_id) : undefined
    people[x.id] = { id: x.id, full_name: x.full_name, class_name: kk?.name ?? '', grade: kk?.grade ?? null, staff: x.role !== 'student' }
  }
  return { contests: c.data as Contest[], stages: s.data as Stage[], categories: g.data as Category[], teachers: t.data as ContestData['teachers'], apps: a.data as ContestApp[], people }
}

/** First and last known date (own dates and stage dates). */
export function spanOf(c: Contest, st: Stage[]): [string | null, string | null] {
  const ds = [c.starts_on, c.ends_on, ...st.map((s) => s.on_date)].filter((x): x is string => !!x).sort()
  return [ds[0] ?? null, ds[ds.length - 1] ?? null]
}
/** Not over yet: its last date is today or later, or it has no dates at all. */
export const isOpen = (c: Contest, st: Stage[]) => { const e = spanOf(c, st)[1]; return !e || e >= today() }
export const regOpen = (c: Contest) => c.status === 'published' && c.reg_open && (!c.reg_deadline || c.reg_deadline >= today()) && (!c.reg_from || c.reg_from <= today())
/** The stage that is on now or next; after the last one, the last. */
export const currentStage = (st: Stage[]) => st.find((s) => s.on_date && s.on_date >= today()) ?? st[st.length - 1]

/* ---------- form ---------- */
export type ContestForm = {
  id?: string; kind: 'own' | 'external'; format: string; title: string; field: string; level: string; organizer: string; url: string; description: string
  starts_on: string; ends_on: string; grades: number[]; teacher_only: boolean; rules_text: string; rules_locked: boolean; status: ContestStatus
  reg_open: boolean; reg_from: string; reg_deadline: string; needs_approval: boolean; stages: Stage[]; categories: Category[]; teacher_ids: string[]
  location: string; map_url: string; is_online: boolean; team_size: string; fee_text: string; cover_url: string
}
export const emptyContest = (me: string, kind: 'own' | 'external'): ContestForm => ({
  kind, format: kind === 'own' ? 'quiz' : '', title: '', field: 'general', level: 'school', organizer: '', url: '', description: '', starts_on: '', ends_on: '', grades: [],
  teacher_only: false, rules_text: '', rules_locked: false, status: 'draft', reg_open: true, reg_from: '', reg_deadline: '', needs_approval: true,
  stages: [], categories: [], teacher_ids: [me], location: '', map_url: '', is_online: false, team_size: '', fee_text: '', cover_url: '',
})
export function formOf(d: ContestData, id: string): ContestForm | undefined {
  const c = d.contests.find((x) => x.id === id)
  if (!c) return
  return {
    id: c.id, kind: c.kind, format: c.format ?? '', title: c.title, field: c.field, level: c.level ?? '', organizer: c.organizer ?? '', url: c.url ?? '', description: c.description ?? '',
    starts_on: c.starts_on ?? '', ends_on: c.ends_on ?? '', grades: c.grades, teacher_only: c.teacher_only, rules_text: c.rules_text, rules_locked: c.rules_locked, status: c.status,
    reg_open: c.reg_open, reg_from: c.reg_from ?? '', reg_deadline: c.reg_deadline ?? '', needs_approval: c.needs_approval,
    stages: d.stages.filter((s) => s.contest_id === id), categories: d.categories.filter((x) => x.contest_id === id),
    teacher_ids: d.teachers.filter((t) => t.contest_id === id).map((t) => t.teacher_id),
    location: c.location ?? '', map_url: c.map_url ?? '', is_online: c.is_online, team_size: c.team_size ?? '', fee_text: c.fee_text ?? '', cover_url: c.cover_url ?? '',
  }
}

/** The step a problem belongs to, so the wizard can jump there. */
export function checkContest(f: ContestForm, publish: boolean): [number, string] | null {
  if (!f.title.trim()) return [1, tx('Жарыстың атауын жазыңыз')]
  if (!f.field.trim()) return [1, tx('Саланы таңдаңыз')]
  if (f.starts_on && f.ends_on && f.ends_on < f.starts_on) return [1, tx('Аяқталу күні басталу күнінен бұрын болмауы керек')]
  if (f.url.trim() && !/^https?:\/\//i.test(f.url.trim())) return [1, tx('Сілтеме https:// деп басталуы керек')]
  if (f.stages.some((s) => !s.name.trim())) return [2, tx('Әр кезеңнің атауын жазыңыз')]
  if (f.categories.some((c) => !c.name.trim())) return [3, tx('Әр санаттың атауын жазыңыз')]
  if (f.categories.some((c) => c.rules_url?.trim() && !/^https?:\/\//i.test(c.rules_url.trim()))) return [3, tx('Ереже сілтемесі https:// деп басталуы керек')]
  if (f.reg_from && f.reg_deadline && f.reg_deadline < f.reg_from) return [4, tx('Тіркеу мерзімі басталу күнінен бұрын болмауы керек')]
  if (publish && !f.teacher_only && !f.teacher_ids.length) return [4, tx('Кемінде бір жауапты мұғалімді таңдаңыз')]
  return null
}

/** Saves the form and returns the contest id. publish: true publishes (an own contest's rules are fixed then), false keeps a draft. */
export async function saveContest(me: { id: string; school_id: string }, f: ContestForm, publish: boolean): Promise<string> {
  const bad = checkContest(f, publish); if (bad) throw new Error(bad[1])
  const lock = f.rules_locked || (publish && f.kind === 'own')
  const row = {
    title: f.title.trim(), kind: f.kind, format: f.kind === 'own' ? f.format || 'quiz' : null, field: f.field.trim(), level: f.stages.length ? null : f.level || null,
    organizer: blank(f.organizer), url: blank(f.url), description: blank(f.description), starts_on: f.starts_on || null, ends_on: f.ends_on || f.starts_on || null,
    grades: f.grades, teacher_only: f.teacher_only, rules_text: f.rules_text, reg_open: f.reg_open, reg_from: f.reg_from || null, reg_deadline: f.reg_deadline || null,
    needs_approval: f.needs_approval, location: blank(f.location), map_url: blank(f.map_url), is_online: f.is_online, team_size: blank(f.team_size), fee_text: blank(f.fee_text),
    cover_url: blank(f.cover_url),
  }
  const status: ContestStatus = publish ? 'published' : f.status === 'published' ? 'published' : f.status
  const stages = f.stages.map((s, i) => ({ pos: i, name: s.name.trim(), on_date: s.on_date || null, format: blank(s.format), level: s.level || null, location: blank(s.location) }))
  const cats = f.categories.map((c, i) => ({ id: c.id, pos: i, name: c.name.trim(), rules_url: blank(c.rules_url), rules_text: c.rules_text, grades: c.grades }))
  const teacher_ids = f.teacher_ids.length ? f.teacher_ids : [me.id]
  let id = f.id
  if (!id) {
    const { data, error } = await supabase.from('cf_contests').insert({ ...row, school_id: me.school_id, author_id: me.id }).select('id').single()
    fail(error); id = (data as { id: string }).id
  }
  fail((await supabase.rpc('cf_contest_set_categories', { p_contest: id, p_rows: cats })).error)
  fail((await supabase.from('cf_contests').update({ ...row, rules_locked: lock, status }).eq('id', id)).error)
  fail((await supabase.from('cf_contest_stages').delete().eq('contest_id', id)).error)
  if (stages.length) fail((await supabase.from('cf_contest_stages').insert(stages.map((s) => ({ ...s, contest_id: id }))).select('id')).error)
  fail((await supabase.from('cf_contest_teachers').delete().eq('contest_id', id)).error)
  fail((await supabase.from('cf_contest_teachers').insert(teacher_ids.map((t) => ({ contest_id: id, teacher_id: t }))).select('contest_id')).error)
  return id!
}

export const applyContest = async (c: Contest, teacher: string, message: string, category: string | null) =>
  fail((await supabase.rpc('cf_contest_apply', { p_contest: c.id, p_teacher: teacher, p_message: message.trim(), p_category: category })).error)
export const decideContestApp = async (id: string, status: 'approved' | 'rejected') =>
  fail((await supabase.rpc('cf_contest_decide', { p_app: id, p_status: status })).error)

/** Published contests that are not over and fit this person (a student: their grade). Registration open first. */
export function contestStories(me: Me, d: ContestData): Contest[] {
  return d.contests.filter((c) => c.status === 'published' && isOpen(c, d.stages.filter((s) => s.contest_id === c.id))
    && (me.role !== 'student' || !c.grades.length || (me.class && c.grades.includes(me.class.grade))))
    .sort((a, b) => Number(regOpen(b)) - Number(regOpen(a))).slice(0, 20)
}
