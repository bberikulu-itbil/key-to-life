import { useEffect, useState } from 'react'
import { classStudents, errText, lessonById, lessonMarks, saveLessonMarks } from '../lib/api'
import { ST, type EtudeMark } from '../lib/etude'
import { hm, today } from '../lib/time'
import { useMe } from '../App'
import { Button, Empty, PageHead, Skeleton, toast, useLoad } from '../components/ui'
import RollRows, { Ic } from '../components/RollRows'
import { tx } from '../lib/i18n'

/* «Сабақ түгендеу»: the teacher marks who came to this timetable lesson today (0100). */
const OPTIONS = ['present', 'absent', 'excused', 'late'] as const

export default function LessonRoll({ id }: { id: string }) {
  const { me } = useMe()
  const date = today()
  const lesson = useLoad(() => lessonById(id), [id])
  const students = useLoad(() => (lesson.data ? classStudents(lesson.data.class_id) : Promise.resolve([])), [lesson.data?.class_id])
  const saved = useLoad(() => lessonMarks(id, date), [id, date])
  const [marks, setMarks] = useState<Record<string, EtudeMark>>({})
  const [dirty, setDirty] = useState(false)
  const [busy, setBusy] = useState(false)
  useEffect(() => {
    if (saved.data) { setMarks(Object.fromEntries(saved.data.map((r) => [r.student_id, { status: r.status, late_min: r.late_min, reason: r.reason }]))); setDirty(false) }
  }, [saved.data])

  if (lesson.loading && !lesson.data) return <Skeleton />
  const l = lesson.data
  if (!l) return <><PageHead title={tx('Сабақ түгендеу')} back /><Empty title={tx('Сабақ табылмады')} /></>
  const list = students.data ?? []
  const set = (sid: string, m: EtudeMark | null) => { const n = { ...marks }; if (m) n[sid] = m; else delete n[sid]; setMarks(n); setDirty(true) }
  const last = (saved.data ?? []).slice().sort((a, b) => b.marked_at.localeCompare(a.marked_at))[0]
  const save = async () => {
    setBusy(true)
    try { await saveLessonMarks(id, date, marks, me.id); toast(tx('Сақталды')); saved.reload() } catch (e) { toast(errText(e)) } finally { setBusy(false) }
  }
  return (
    <div className="grid gap-3 pb-28">
      <PageHead title={tx('Сабақ түгендеу')} back />
      <p className="font-semibold">{l.class.name} · {l.subject} <span className="font-normal text-muted tabular-nums">· {hm(l.start_time)}–{hm(l.end_time)}{l.room ? tx(' · {0}-каб.', l.room) : ''}</span></p>
      {last && <p className="text-xs text-muted">{tx('Соңғы өзгерту: {0} · {1}', new Date(last.marked_at).toTimeString().slice(0, 5), last.by?.full_name ?? '—')}</p>}
      <button type="button" onClick={() => { setMarks(Object.fromEntries(list.map((x) => [x.id, marks[x.id] ?? { status: 'present' as const }]))); setDirty(true) }}
        className="h-11 rounded-md border border-dashed border-accent text-accent font-semibold">{tx('Барлығын «Келді» деп белгілеу')}</button>
      <div className="flex flex-wrap gap-x-3 gap-y-1 text-xs text-muted">
        {OPTIONS.map((s) => <span key={s} className="flex items-center gap-1"><span className={ST[s][3]}><Ic p={ST[s][0]} size={16} /></span>{ST[s][1]} {list.filter((x) => marks[x.id]?.status === s).length}</span>)}
      </div>
      {students.loading && !students.data ? <Skeleton /> : !list.length ? <Empty title={tx('Сыныпта оқушы жоқ')} />
        : <RollRows students={list} marks={marks} options={[...OPTIONS]} onChange={set} />}
      <div className="fixed inset-x-0 bottom-0 z-20 bg-surface border-t border-line px-4 pt-2 pb-[max(12px,env(safe-area-inset-bottom))]">
        <div className="mx-auto max-w-[640px]"><Button block loading={busy} disabled={!dirty} onClick={save}>{tx('Сақтау')}</Button></div>
      </div>
    </div>
  )
}
