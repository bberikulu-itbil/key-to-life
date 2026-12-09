import { tx } from './i18n'
/* Evening etude roll call (0099): Этюд-1, Этюд-2 and who stays in the dorm tonight. */
export type Session = 'e1' | 'e2' | 'dorm'
export type EtudeStatus = 'present' | 'absent' | 'excused' | 'late' | 'stays' | 'leaves'
export type EtudeMark = { status: EtudeStatus; late_min?: number | null; reason?: string | null }

/** «Көшіру»: present, late or stays → present / stays; absent or leaves → absent / leaves. Excused students are returned in `ask`
    for the person to decide; unmarked ones are left out. */
export function copyMarks(from: Record<string, EtudeMark>, to: Session): { marks: Record<string, EtudeMark>; ask: string[] } {
  const marks: Record<string, EtudeMark> = {}, ask: string[] = []
  for (const [id, m] of Object.entries(from)) {
    if (m.status === 'present' || m.status === 'late' || m.status === 'stays') marks[id] = { status: to === 'dorm' ? 'stays' : 'present' }
    else if (m.status === 'absent' || m.status === 'leaves') marks[id] = { status: to === 'dorm' ? 'leaves' : 'absent' }
    else if (m.status === 'excused') ask.push(id)
  }
  return { marks, ask }
}

// status → icon, label and colour classes (selected / idle)
export const ST: Record<EtudeStatus, [string, string, string, string]> = {
  present: ['ok', tx('Келді'), 'bg-success text-white border-success', 'text-success'],
  absent: ['no', tx('Келмеді'), 'bg-danger text-white border-danger', 'text-danger'],
  excused: ['exc', tx('Себепті'), 'bg-accent text-on-accent border-accent', 'text-accent'],
  late: ['late', tx('Кешікті'), 'bg-warning text-white border-warning', 'text-warning'],
  stays: ['stay', tx('Қалады'), 'bg-success text-white border-success', 'text-success'],
  leaves: ['go', tx('Қалмайды'), 'bg-danger text-white border-danger', 'text-danger'],
}

/** What to suggest when a staff member opens the app: the roll call of the lesson they are teaching now,
    else, in the evening etude window (19:00–21:00), the etude roll call for tutors and tonight's duty teacher. */
export function rollSuggestion<L extends { id: string; weekday: number; start_time: string; end_time: string; subject?: string }>(
  now: string, weekday: number, myLessons: L[], etudeRole: boolean,
): { kind: 'lesson'; lesson: L } | { kind: 'etude' } | null {
  const lesson = myLessons.find((l) => l.weekday === weekday && l.start_time.slice(0, 5) <= now && now < l.end_time.slice(0, 5) && !/^этюд/i.test(l.subject ?? ''))
  if (lesson) return { kind: 'lesson', lesson }
  if (etudeRole && now >= '19:00' && now < '21:00') return { kind: 'etude' }
  return null
}
