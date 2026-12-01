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
  ['languages', tx('Тілдер'), '🗣️', 175], ['humanities', tx('Гуманитарлық'), '📚', 28], ['sport', tx('Спорт'), '🏅', 8], ['patriotic', tx('Патриоттық'), '🇰🇿', 195], ['music', tx('Музыка және хор'), '🎵', 300],
  ['teachers', tx('Мұғалімдерге'), '🎓', 250],
]
/** A line icon per direction (24×24 strokes); a typed-in direction gets the cup. */
export const FIELD_ICON: Record<string, string> = {
  general: 'M8 21h8M12 17v4M7 4h10v5a5 5 0 0 1-10 0zM7 6H4a3 3 0 0 0 3 4M17 6h3a3 3 0 0 1-3 4',
  robotics: 'M8 8h8a3 3 0 0 1 3 3v5a3 3 0 0 1-3 3H8a3 3 0 0 1-3-3v-5a3 3 0 0 1 3-3zM12 4v4M9.5 13h.01M14.5 13h.01M2 13v2M22 13v2',
  informatics: 'M3 5h18v11H3zM8 20h8M12 16v4',
  programming: 'M8 8l-4 4 4 4M16 8l4 4-4 4M13.5 6l-3 12',
  ai: 'M12 3l1.8 4.7 4.7 1.8-4.7 1.8L12 16l-1.8-4.7-4.7-1.8 4.7-1.8zM19 15l.8 2.2 2.2.8-2.2.8L19 21l-.8-2.2-2.2-.8 2.2-.8z',
  stem: 'M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6zM12 2v3M12 19v3M4.9 4.9 7 7M17 17l2.1 2.1M2 12h3M19 12h3M4.9 19.1 7 17M17 7l2.1-2.1',
  math: 'M7 4v6M4 7h6M14 7h6M4.5 15.5l5 5M9.5 15.5l-5 5M14 16h6M14 20h6',
  physics: 'M12 11.5v1M3.5 7.5c2-3.5 9-1.5 14 3s6 8.5 3 10-9 1.5-14-3-5.5-6.5-3-10zM20.5 7.5c-2-3.5-9-1.5-14 3s-6 8.5-3 10 9 1.5 14-3 5.5-6.5 3-10z',
  chemistry: 'M9 3h6M10 3v6l-5 9a2 2 0 0 0 2 3h10a2 2 0 0 0 2-3l-5-9V3M7.5 15h9',
  biology: 'M7 3c0 6 10 6 10 12s-10 6-10 6M17 3c0 6-10 6-10 12M8 7h8M8 17h8',
  ecology: 'M5 19c0-9 6-14 15-15-1 9-6 15-15 15zM5 19l8-8',
  startup: 'M12 15l-3-3c1-5 4-8 9-9-1 5-4 8-9 9M9 12l-4 1-2 3 4 1M12 15l-1 4 3 2 1-4M7 17l-3 4',
  art: 'M12 3a9 9 0 1 0 0 18c1.5 0 2-1 2-2s-1-2 0-3 2-1 3-1a4 4 0 0 0 4-4c0-4.5-4-8-9-8zM7.5 11h.01M10 7h.01M15 7h.01',
  languages: 'M4 5h16v11H9l-5 4zM9 13l3-6 3 6M10 11h4',
  humanities: 'M4 19V5a2 2 0 0 1 2-2h13v16H6a2 2 0 0 0-2 2 2 2 0 0 0 2 2h13M8 7h7',
  sport: 'M8 3l4 6 4-6M12 21a5 5 0 1 0 0-10 5 5 0 0 0 0 10zM12 14v4',
  patriotic: 'M5 21V4M5 4h12l-2 4 2 4H5',
  music: 'M9 18V5l11-2v13M9 18a3 3 0 1 1-6 0 3 3 0 0 1 6 0zM20 16a3 3 0 1 1-6 0 3 3 0 0 1 6 0z',
  teachers: 'M2 9l10-5 10 5-10 5zM6 11v5c3 2 9 2 12 0v-5M22 9v6',
}
/** English words for the cover prompt (image tools read English best). */
const FIELD_EN: Record<string, string> = { general: 'general knowledge', robotics: 'robotics', informatics: 'computer science', programming: 'programming', ai: 'artificial intelligence',
  stem: 'STEM and engineering', math: 'mathematics', physics: 'physics', chemistry: 'chemistry', biology: 'biology', ecology: 'ecology and nature', startup: 'business and startups',
  art: 'art and design', languages: 'languages', humanities: 'history and literature', sport: 'sport', patriotic: 'patriotic, Kazakhstan national symbols', music: 'music and choir', teachers: 'teaching' }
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
  /** a mandatory school contest: every class of its grades fields this many teams */
  per_class: number | null
}
export type Stage = { id?: string; contest_id?: string; pos?: number; name: string; on_date: string | null; format: string | null; level: string | null; location: string | null }
export type Category = { id?: string; contest_id?: string; pos?: number; name: string; rules_url: string | null; rules_text: string; grades: number[] }
export type ContestApp = { id: string; contest_id: string; student_id: string; teacher_id: string; message: string; status: 'pending' | 'approved' | 'rejected'; created_at: string; category_id: string | null }
export type Person = { id: string; full_name: string; class_name: string; grade: number | null; staff: boolean }
export type ClassRow = { id: string; name: string; grade: number; teacher_id: string | null; tutor_id: string | null }
export type ClassTeam = { id: string; contest_id: string; class_id: string; name: string; member_ids: string[]; note: string; registered_by: string }
export type ContestData = { contests: Contest[]; stages: Stage[]; categories: Category[]; teachers: { contest_id: string; teacher_id: string }[]; apps: ContestApp[]; people: Record<string, Person>
  classes: ClassRow[]; teams: ClassTeam[]; follows: string[] }

const fail = (e: { message: string } | null) => { if (e) throw new Error(e.message) }
const blank = (s: string | null | undefined) => (s ?? '').trim() || null

export async function loadContests(): Promise<ContestData> {
  const [c, s, t, a, p, k, g, tm, fo] = await Promise.all([
    supabase.from('cf_contests').select('*').order('starts_on', { ascending: true, nullsFirst: false }),
    supabase.from('cf_contest_stages').select('*').order('pos'),
    supabase.from('cf_contest_teachers').select('contest_id, teacher_id'),
    supabase.from('cf_contest_apps').select('id, contest_id, student_id, teacher_id, message, status, created_at, category_id').order('created_at', { ascending: false }),
    supabase.from('profiles').select('id, full_name, class_id, role').is('removed_at', null),
    supabase.from('classes').select('id, name, grade, teacher_id, tutor_id').order('grade').order('name'),
    supabase.from('cf_contest_categories').select('*').order('pos'),
    supabase.from('contest_class_teams').select('id, contest_id, class_id, name, member_ids, note, registered_by'),
    supabase.from('contest_follows').select('field')])
  for (const r of [c, s, t, a, p, k, g, tm, fo]) fail(r.error)
  const cls = new Map((k.data as ClassRow[]).map((x) => [x.id, x]))
  const people: Record<string, Person> = {}
  for (const x of p.data as { id: string; full_name: string; class_id: string | null; role: string }[]) {
    const kk = x.class_id ? cls.get(x.class_id) : undefined
    people[x.id] = { id: x.id, full_name: x.full_name, class_name: kk?.name ?? '', grade: kk?.grade ?? null, staff: x.role !== 'student' }
  }
  return { contests: c.data as Contest[], stages: s.data as Stage[], categories: g.data as Category[], teachers: t.data as ContestData['teachers'], apps: a.data as ContestApp[], people,
    classes: k.data as ClassRow[], teams: tm.data as ClassTeam[], follows: (fo.data as { field: string }[]).map((x) => x.field) }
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
  location: string; map_url: string; is_online: boolean; team_size: string; fee_text: string; cover_url: string; per_class: number | null
}
export const emptyContest = (me: string, kind: 'own' | 'external'): ContestForm => ({
  kind, format: kind === 'own' ? 'quiz' : '', title: '', field: 'general', level: 'school', organizer: '', url: '', description: '', starts_on: '', ends_on: '', grades: [],
  teacher_only: false, rules_text: '', rules_locked: false, status: 'draft', reg_open: true, reg_from: '', reg_deadline: '', needs_approval: true,
  stages: [], categories: [], teacher_ids: [me], location: '', map_url: '', is_online: false, team_size: '', fee_text: '', cover_url: '', per_class: null,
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
    location: c.location ?? '', map_url: c.map_url ?? '', is_online: c.is_online, team_size: c.team_size ?? '', fee_text: c.fee_text ?? '', cover_url: c.cover_url ?? '', per_class: c.per_class ?? null,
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
    cover_url: blank(f.cover_url), per_class: f.kind === 'own' ? f.per_class : null,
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
/** Follow or unfollow a direction: followed directions come first. */
export const followField = async (field: string, on: boolean) =>
  fail((on ? await supabase.from('contest_follows').insert({ field }) : await supabase.from('contest_follows').delete().eq('field', field)).error)

/** A class's team for a mandatory contest: one row per class, replaced on save. */
export async function saveClassTeam(contest: string, cls: string, t: { name: string; member_ids: string[]; note: string }, id?: string) {
  const row = { name: t.name.trim(), member_ids: t.member_ids, note: t.note.trim() }
  fail((id ? await supabase.from('contest_class_teams').update(row).eq('id', id) : await supabase.from('contest_class_teams').insert({ ...row, contest_id: contest, class_id: cls })).error)
}
export const removeClassTeam = async (id: string) => fail((await supabase.from('contest_class_teams').delete().eq('id', id)).error)
/** The classes a mandatory contest asks a team from: its grades, or every class. */
export const classesFor = (c: Contest, d: ContestData) => d.classes.filter((k) => !c.grades.length || c.grades.includes(k.grade))

/** A ready prompt for an image tool (ChatGPT, Gemini, Canva…): a vertical cover with no text in it. */
export function coverPrompt(f: Pick<ContestForm, 'title' | 'field' | 'level' | 'description' | 'kind' | 'per_class'>) {
  const field = FIELD_EN[f.field] ?? f.field
  const level = ({ school: 'school', city: 'city', region: 'regional', republic: 'national', international: 'international' } as Record<string, string>)[f.level] ?? ''
  const about = f.description.trim() ? ` Idea of the event: ${f.description.trim().slice(0, 240)}.` : ''
  return `Vertical 9:16 cover illustration for a ${level} school ${f.per_class ? 'class-vs-class ' : ''}competition in ${field}, titled "${f.title.trim() || 'Competition'}".${about} `
    + 'Modern flat vector style, bold simple shapes, bright friendly colours, clean uncluttered background, teenagers aged 12–17 as the audience, '
    + 'leave empty space in the lower third for a title. No letters, words, numbers or logos anywhere in the image.'
}

export const decideContestApp = async (id: string, status: 'approved' | 'rejected') =>
  fail((await supabase.rpc('cf_contest_decide', { p_app: id, p_status: status })).error)

/** Published contests that are not over and fit this person (a student: their grade). Registration open first. */
/** Stories show only what is still ahead: a contest whose last date (its own or a stage's) is today or later.
 *  One with no dates at all stays in the list but not in stories, unless it is a mandatory class contest. */
export function contestStories(me: Me, d: ContestData): Contest[] {
  const ahead = (c: Contest) => { const end = spanOf(c, d.stages.filter((s) => s.contest_id === c.id))[1]; return end ? end >= today() : !!c.per_class }
  return d.contests.filter((c) => c.status === 'published' && ahead(c)
    && (me.role !== 'student' || !c.grades.length || (me.class && c.grades.includes(me.class.grade))))
    .sort((a, b) => rank(b, d) - rank(a, d)).slice(0, 20)
}

/** Mandatory first, then followed directions, then open registration. */
const rank = (c: Contest, d: ContestData) => (c.per_class ? 4 : 0) + (d.follows.includes(c.field) ? 2 : 0) + (regOpen(c) ? 1 : 0)
