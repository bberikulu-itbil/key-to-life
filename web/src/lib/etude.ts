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
