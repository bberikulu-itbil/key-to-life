import { useState } from 'react'
import { classStudents, errText, listProjects, markStage, saveProject, setProjectStatus, setStageDone, type ClassProject, type ProjectStage, type StageDraft, type Student } from '../lib/api'
import { fmtDate } from '../lib/time'
import { useMe } from '../App'
import { Badge, Button, Card, Chips, Empty, ErrorBox, Field, PageHead, Sheet, Skeleton, inputCls, toast, useLoad } from '../components/ui'
import { tx } from '../lib/i18n'

/* «Сынып жобалары» — goal, team, stages, result. Dated stages appear in the class calendar (0096 trigger).
   The class teacher and tutor create and lead projects (RoadMap); students see them and mark their own part (Key To Life). */

type Filter = 'active' | 'done' | 'archived'

export default function Projects({ classId, council }: { classId?: string; council?: boolean }) {
  const { me } = useMe()
  const cid = classId ?? me.class?.id
  const [filter, setFilter] = useState<Filter>('active')
  const [editing, setEditing] = useState<ClassProject | 'new' | null>(null)
  const data = useLoad(async () => (cid ? Promise.all([listProjects(cid), classStudents(cid)]) : null), [cid])
  if (!cid) return <><PageHead title={tx('Сынып жобалары')} back /><Empty icon="flag" title={tx('Сынып бекітілмеген')} /></>
  const [projects, students] = data.data ?? [[], []]
  const name = (id: string) => students.find((s) => s.id === id)?.full_name ?? '—'
  const list = projects.filter((p) => p.status === filter)
  return (
    <div className="grid gap-3 pb-6">
      <PageHead title={tx('Сынып жобалары')} back={!council} right={council ? <Button onClick={() => setEditing('new')}>{tx('Жаңа жоба')}</Button> : undefined} />
      <Chips label={tx('Күйі')} value={filter} onChange={setFilter} items={[['active', tx('Жүріп жатыр')], ['done', tx('Аяқталған')], ...(council ? [['archived', tx('Мұрағат')]] as [Filter, string][] : [])]} />
      {data.loading && !data.data ? <Skeleton /> : data.error ? <ErrorBox text={data.error} retry={data.reload} />
        : !list.length ? <Empty icon="flag" title={tx('Жоба жоқ')} text={council ? tx('Мақсат, команда және кезеңдер қойыңыз. Мерзімі бар кезеңдер сынып күнтізбесіне түседі.') : undefined} />
        : list.map((p) => <ProjectCard key={p.id} p={p} name={name} council={!!council} meId={me.id} onEdit={() => setEditing(p)} reload={data.reload} />)}
      {editing && <ProjectForm classId={cid} p={editing === 'new' ? null : editing} students={students} onClose={() => setEditing(null)} onDone={() => { setEditing(null); data.reload() }} />}
    </div>
  )
}

function ProjectCard({ p, name, council, meId, onEdit, reload }: { p: ClassProject; name: (id: string) => string; council: boolean; meId: string; onEdit: () => void; reload: () => void }) {
  const done = p.stages.filter((s) => s.done_at).length
  const mine = p.members.some((m) => m.student_id === meId)
  const [result, setResult] = useState(p.result ?? '')
  const [busy, setBusy] = useState(false)
  const status = async (s: ClassProject['status'], r?: string | null) => {
    setBusy(true)
    try { await setProjectStatus(p.id, s, r); reload() } catch (e) { toast(errText(e)) } finally { setBusy(false) }
  }
  return (
    <Card className="grid gap-3">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="font-semibold">{p.title}</p>
          {(p.starts_on || p.ends_on) && <p className="text-xs text-muted tabular-nums">{p.starts_on ? fmtDate(p.starts_on) : '…'} — {p.ends_on ? fmtDate(p.ends_on) : '…'}</p>}
        </div>
        {mine && <Badge tone="accent">{tx('Командадамын')}</Badge>}
      </div>
      {p.goal && <p className="text-sm"><span className="font-semibold">{tx('Мақсаты:')}</span> {p.goal}</p>}
      {p.description && <p className="text-sm text-muted whitespace-pre-line">{p.description}</p>}
      {p.stages.length > 0 && (
        <div className="grid gap-1">
          <div className="flex justify-between text-xs text-muted"><span>{tx('Кезеңдер')}</span><span className="tabular-nums">{done}/{p.stages.length}</span></div>
          <div className="h-2 rounded-full bg-surface-2 overflow-hidden" role="progressbar" aria-valuemin={0} aria-valuemax={p.stages.length} aria-valuenow={done}>
            <div className="h-full bg-accent" style={{ width: `${(100 * done) / p.stages.length}%` }} />
          </div>
        </div>
      )}
      {p.members.length > 0 && (
        <div className="flex flex-wrap gap-1.5" aria-label={tx('Команда')}>
          {p.members.map((m) => <span key={m.student_id} className="text-xs rounded-full bg-surface-2 px-2.5 py-1">{name(m.student_id)}{m.role ? ` · ${m.role}` : ''}</span>)}
        </div>
      )}
      <ol className="grid gap-2">
        {p.stages.map((s, i) => <Stage key={s.id} s={s} n={i + 1} name={name} council={council} canMark={!council && p.status === 'active' && (mine || s.responsible.includes(meId))} meId={meId} reload={reload} />)}
      </ol>
      {p.result && !council && <p className="text-sm"><span className="font-semibold">{tx('Нәтижесі:')}</span> {p.result}</p>}
      {council && (
        <div className="grid gap-2 border-t border-line pt-3">
          <Field label={tx('Нәтижесі')}>{(id) => <textarea id={id} value={result} onChange={(e) => setResult(e.target.value)} maxLength={4000} rows={2} className={`${inputCls} h-auto py-2`} />}</Field>
          <div className="flex flex-wrap gap-2">
            <Button kind="secondary" onClick={onEdit}>{tx('Өңдеу')}</Button>
            {p.status === 'active' && <Button kind="ghost" loading={busy} onClick={() => status('done', result.trim() || null)}>{tx('Аяқтау')}</Button>}
            {p.status !== 'active' && <Button kind="ghost" loading={busy} onClick={() => status('active', result.trim() || null)}>{tx('Қайта ашу')}</Button>}
            {p.status === 'done' && result !== (p.result ?? '') && <Button kind="ghost" loading={busy} onClick={() => status('done', result.trim() || null)}>{tx('Сақтау')}</Button>}
            {p.status !== 'archived' && <Button kind="ghost" loading={busy} onClick={() => status('archived')}>{tx('Мұрағатқа')}</Button>}
          </div>
        </div>
      )}
    </Card>
  )
}

function Stage({ s, n, name, council, canMark, meId, reload }: { s: ProjectStage; n: number; name: (id: string) => string; council: boolean; canMark: boolean; meId: string; reload: () => void }) {
  const my = s.marks.find((m) => m.student_id === meId && m.done)
  const marked = s.marks.filter((m) => m.done)
  const [note, setNote] = useState(my?.note ?? '')
  const [busy, setBusy] = useState(false)
  const run = async (f: () => Promise<unknown>) => {
    setBusy(true)
    try { await f(); reload() } catch (e) { toast(errText(e)) } finally { setBusy(false) }
  }
  return (
    <li className="rounded-md bg-surface-2 px-3 py-2 grid gap-1.5">
      <div className="flex items-start justify-between gap-2">
        <p className={`text-sm font-semibold ${s.done_at ? 'line-through text-muted' : ''}`}>{n}. {s.title}</p>
        {s.due_on && <span className="text-xs text-muted tabular-nums shrink-0">{fmtDate(s.due_on)}</span>}
      </div>
      {s.responsible.length > 0 && <p className="text-xs text-muted">{tx('Жауапты: {0}', s.responsible.map(name).join(', '))}</p>}
      {marked.length > 0 && <p className="text-xs">✓ {marked.map((m) => name(m.student_id) + (m.note ? ` («${m.note}»)` : '')).join(', ')}</p>}
      {council && (
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={!!s.done_at} disabled={busy} onChange={(e) => run(() => setStageDone(s.id, e.target.checked))} className="size-5 accent-[var(--color-accent)]" />
          {tx('Кезең орындалды')}
        </label>
      )}
      {canMark && (
        <div className="flex flex-wrap gap-2 items-center">
          <input aria-label={tx('Не істедім (міндетті емес)')} placeholder={tx('Не істедім (міндетті емес)')} value={note} onChange={(e) => setNote(e.target.value)} maxLength={500} className={`${inputCls} h-10 flex-1 min-w-40`} />
          <Button kind={my ? 'ghost' : 'secondary'} loading={busy} onClick={() => run(() => markStage(s.id, !my || note !== (my.note ?? ''), note))}>
            {my ? (note !== (my.note ?? '') ? tx('Сақтау') : tx('Белгіні алу')) : tx('Орындадым')}
          </Button>
        </div>
      )}
    </li>
  )
}

function ProjectForm({ classId, p, students, onClose, onDone }: { classId: string; p: ClassProject | null; students: Student[]; onClose: () => void; onDone: () => void }) {
  const [title, setTitle] = useState(p?.title ?? '')
  const [goal, setGoal] = useState<string>(p?.goal ?? '')
  const [description, setDescription] = useState<string>(p?.description ?? '')
  const [starts, setStarts] = useState<string>(p?.starts_on ?? '')
  const [ends, setEnds] = useState<string>(p?.ends_on ?? '')
  const [team, setTeam] = useState<Record<string, string>>(Object.fromEntries((p?.members ?? []).map((m) => [m.student_id, m.role ?? ''])))
  const [stages, setStages] = useState<StageDraft[]>(p?.stages.map(({ id, title, due_on, responsible }) => ({ id, title, due_on, responsible })) ?? [{ title: '', due_on: null, responsible: [] }])
  const [busy, setBusy] = useState(false)
  const set = (i: number, v: Partial<StageDraft>) => setStages(stages.map((s, j) => (j === i ? { ...s, ...v } : s)))
  const ids = Object.keys(team)
  const valid = title.trim().length >= 2 && stages.every((s) => s.title.trim().length >= 2)
  const save = async () => {
    setBusy(true)
    try {
      await saveProject(
        { id: p?.id, class_id: classId, title: title.trim(), goal: goal.trim() || null, description: description.trim() || null, starts_on: starts || null, ends_on: ends || null, status: p?.status ?? 'active', result: p?.result ?? null },
        ids.map((id) => ({ student_id: id, role: team[id].trim() || null })),
        stages.map((s) => ({ ...s, title: s.title.trim(), responsible: s.responsible.filter((r) => ids.includes(r)) })),
      )
      toast(tx('Сақталды')); onDone()
    } catch (e) { toast(errText(e)) } finally { setBusy(false) }
  }
  return (
    <Sheet title={p ? tx('Жобаны өңдеу') : tx('Жаңа жоба')} onClose={onClose}>
      <div className="grid gap-4">
        <Field label={tx('Атауы')}>{(id) => <input id={id} value={title} onChange={(e) => setTitle(e.target.value)} maxLength={120} className={inputCls} />}</Field>
        <Field label={tx('Мақсаты')}>{(id) => <textarea id={id} value={goal} onChange={(e) => setGoal(e.target.value)} maxLength={1000} rows={2} className={`${inputCls} h-auto py-2`} />}</Field>
        <Field label={tx('Сипаттама (міндетті емес)')}>{(id) => <textarea id={id} value={description} onChange={(e) => setDescription(e.target.value)} maxLength={4000} rows={3} className={`${inputCls} h-auto py-2`} />}</Field>
        <div className="grid grid-cols-2 gap-2">
          <Field label={tx('Басталуы')}>{(id) => <input id={id} type="date" value={starts} onChange={(e) => setStarts(e.target.value)} className={inputCls} />}</Field>
          <Field label={tx('Аяқталуы')}>{(id) => <input id={id} type="date" value={ends} onChange={(e) => setEnds(e.target.value)} className={inputCls} />}</Field>
        </div>
        <fieldset className="grid gap-2">
          <legend className="text-sm font-semibold mb-1">{tx('Команда')}</legend>
          <div className="flex flex-wrap gap-1.5">
            {students.map((s) => {
              const on = s.id in team
              return (
                <button key={s.id} type="button" aria-pressed={on} onClick={() => { const t = { ...team }; if (on) delete t[s.id]; else t[s.id] = ''; setTeam(t) }}
                  className={`h-9 rounded-full px-3 text-sm ${on ? 'bg-accent text-on-accent' : 'bg-surface-2'}`}>{s.full_name}</button>
              )
            })}
          </div>
          {ids.map((id) => (
            <label key={id} className="flex items-center gap-2 text-sm">
              <span className="w-40 shrink-0 truncate">{students.find((s) => s.id === id)?.full_name}</span>
              <input aria-label={tx('{0} — рөлі', students.find((s) => s.id === id)?.full_name ?? '')} placeholder={tx('рөлі (міндетті емес)')}
                value={team[id]} onChange={(e) => setTeam({ ...team, [id]: e.target.value })} maxLength={80} className={`${inputCls} h-10 flex-1`} />
            </label>
          ))}
        </fieldset>
        <fieldset className="grid gap-2">
          <legend className="text-sm font-semibold mb-1">{tx('Кезеңдер')} <span className="font-normal text-muted">{tx('(мерзімі барлары сынып күнтізбесіне түседі)')}</span></legend>
          {stages.map((s, i) => (
            <div key={s.id ?? `new${i}`} className="grid gap-2 rounded-md bg-surface-2 p-3">
              <div className="flex gap-2">
                <input aria-label={tx('Кезең {0}', i + 1)} placeholder={tx('Кезең {0}', i + 1)} value={s.title} onChange={(e) => set(i, { title: e.target.value })} maxLength={160} className={`${inputCls} flex-1`} />
                <input aria-label={tx('Мерзімі')} type="date" value={s.due_on ?? ''} onChange={(e) => set(i, { due_on: e.target.value || null })} className={`${inputCls} w-40`} />
              </div>
              {ids.length > 0 && (
                <div className="flex flex-wrap gap-1.5" role="group" aria-label={tx('Жауапты')}>
                  <span className="text-xs text-muted self-center">{tx('Жауапты:')}</span>
                  {ids.map((id) => {
                    const on = s.responsible.includes(id)
                    return <button key={id} type="button" aria-pressed={on} onClick={() => set(i, { responsible: on ? s.responsible.filter((r) => r !== id) : [...s.responsible, id] })}
                      className={`h-8 rounded-full px-2.5 text-xs ${on ? 'bg-accent text-on-accent' : 'bg-surface'}`}>{students.find((x) => x.id === id)?.full_name}</button>
                  })}
                </div>
              )}
              <div className="flex gap-2">
                {i > 0 && <Button kind="ghost" onClick={() => setStages([...stages.slice(0, i - 1), s, stages[i - 1], ...stages.slice(i + 1)])}>{tx('Жоғары')}</Button>}
                <Button kind="ghost" onClick={() => setStages(stages.filter((_, j) => j !== i))}>{tx('Алып тастау')}</Button>
              </div>
            </div>
          ))}
          <div><Button kind="secondary" onClick={() => setStages([...stages, { title: '', due_on: null, responsible: [] }])}>{tx('Кезең қосу')}</Button></div>
        </fieldset>
        <Button block loading={busy} disabled={!valid} onClick={save}>{tx('Сақтау')}</Button>
      </div>
    </Sheet>
  )
}
