import { useEffect, useState } from 'react'
import { classStudents, errText, etudeDay, listClasses, saveEtude, saveEtudeTutor, type EtudeTutor } from '../lib/api'
import { copyMarks, type EtudeStatus, type EtudeMark, type Session } from '../lib/etude'
import { fmtDate, today } from '../lib/time'
import { useMe } from '../App'
import { Button, Empty, PageHead, Sheet, Skeleton, inputCls, toast, useLoad } from '../components/ui'
import { tx } from '../lib/i18n'

/* «Этюд түгендеу»: the evening tutor or the duty teacher marks Этюд-1, Этюд-2 and who stays in the dorm tonight.
   Any staff member can correct it; «Көшіру» carries one tab's marks to the others. */

const SESSIONS: [Session, string][] = [['e1', tx('Этюд-1')], ['e2', tx('Этюд-2')], ['dorm', tx('Жатақхана')]]
const P = {
  ok: <path d="M5 12.5l4.5 4.5L19 7" />, no: <path d="M6 6l12 12M18 6 6 18" />,
  exc: <><path d="M6 3h9l4 4v14H6z" /><path d="M9.5 12h6M9.5 16h4" /></>, late: <><circle cx="12" cy="12" r="8.5" /><path d="M12 7.5V12l3 2" /></>,
  stay: <><path d="M4 11l8-7 8 7" /><path d="M6 10v10h12V10" /></>, go: <><path d="M14 4h5v16h-5" /><path d="M10 8l-4 4 4 4M6 12h9" /></>,
  copy: <><rect x="8" y="8" width="12" height="12" rx="2" /><path d="M16 8V5a1 1 0 0 0-1-1H5a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1h3" /></>,
}
const Ic = ({ p, size = 20 }: { p: keyof typeof P; size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{P[p]}</svg>
)
// status → icon, label and colour classes (selected / idle)
const ST: Record<EtudeStatus, [keyof typeof P, string, string, string]> = {
  present: ['ok', tx('Келді'), 'bg-success text-white border-success', 'text-success'],
  absent: ['no', tx('Келмеді'), 'bg-danger text-white border-danger', 'text-danger'],
  excused: ['exc', tx('Себепті'), 'bg-accent text-on-accent border-accent', 'text-accent'],
  late: ['late', tx('Кешікті'), 'bg-warning text-white border-warning', 'text-warning'],
  stays: ['stay', tx('Қалады'), 'bg-success text-white border-success', 'text-success'],
  leaves: ['go', tx('Қалмайды'), 'bg-danger text-white border-danger', 'text-danger'],
}
const OPTIONS: Record<Session, EtudeStatus[]> = { e1: ['present', 'absent', 'excused', 'late'], e2: ['present', 'absent', 'excused', 'late'], dorm: ['stays', 'leaves'] }

export default function Etude() {
  const { me } = useMe()
  const classes = useLoad(listClasses, [])
  const mine = (classes.data ?? []).find((c) => c.tutor_id === me.id || c.teacher_id === me.id)
  const [classId, setClassId] = useState('')
  const cid = classId || mine?.id || classes.data?.[0]?.id || ''
  const [date, setDate] = useState(today())
  const [tab, setTab] = useState<Session>('e1')
  const students = useLoad(() => (cid ? classStudents(cid) : Promise.resolve([])), [cid])
  const day = useLoad(() => (cid && students.data ? etudeDay(date, cid, students.data.map((s) => s.id)) : Promise.resolve(null)), [cid, date, students.data])
  const [marks, setMarks] = useState<Record<Session, Record<string, EtudeMark>>>({ e1: {}, e2: {}, dorm: {} })
  const [tutor, setTutor] = useState<{ status: EtudeTutor['status'] | ''; substitute: string }>({ status: '', substitute: '' })
  const [dirty, setDirty] = useState(false)
  const [busy, setBusy] = useState(false)
  const [copying, setCopying] = useState(false)

  // load what is saved for the day into the editable state
  useEffect(() => {
    if (!day.data) return
    const m: Record<Session, Record<string, EtudeMark>> = { e1: {}, e2: {}, dorm: {} }
    for (const r of day.data.marks) m[r.session][r.student_id] = { status: r.status, late_min: r.late_min, reason: r.reason }
    setMarks(m)
    setTutor({ status: day.data.tutor?.status ?? '', substitute: day.data.tutor?.substitute ?? '' })
    setDirty(false)
  }, [day.data])

  const list = students.data ?? []
  const cur = marks[tab]
  const set = (id: string, m: EtudeMark | null) => {
    const next = { ...cur }
    if (m) next[id] = m; else delete next[id]
    setMarks({ ...marks, [tab]: next }); setDirty(true)
  }
  const all = () => { const s = tab === 'dorm' ? 'stays' : 'present'; setMarks({ ...marks, [tab]: Object.fromEntries(list.map((x) => [x.id, cur[x.id] ?? { status: s }])) }); setDirty(true) }
  const count = (s: EtudeStatus) => list.filter((x) => cur[x.id]?.status === s).length
  const last = day.data?.marks.filter((r) => r.session === tab).sort((a, b) => b.marked_at.localeCompare(a.marked_at))[0]

  const save = async () => {
    setBusy(true)
    try {
      for (const [s] of SESSIONS) if (Object.keys(marks[s]).length) await saveEtude(date, s, marks[s], me.id)
      if (tutor.status) await saveEtudeTutor(date, cid, tutor.status, tutor.substitute, me.id)
      toast(tx('Сақталды')); day.reload()
    } catch (e) { toast(errText(e)) } finally { setBusy(false) }
  }

  if (!classes.data) return <Skeleton />
  return (
    <div className="grid gap-3 pb-28">
      <PageHead title={tx('Этюд түгендеу')} back />
      <div className="grid grid-cols-[1fr_auto] gap-2">
        <select aria-label={tx('Сынып')} value={cid} onChange={(e) => setClassId(e.target.value)} className={inputCls}>
          {classes.data.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </select>
        <input type="date" aria-label={tx('Күні')} value={date} max={today()} onChange={(e) => setDate(e.target.value)} className={`${inputCls} w-40`} />
      </div>
      {last && <p className="text-xs text-muted">{tx('Соңғы өзгерту: {0} · {1}', new Date(last.marked_at).toTimeString().slice(0, 5), last.by?.full_name ?? '—')}</p>}

      <div role="tablist" aria-label={tx('Түгендеу')} className="grid grid-cols-3 gap-1 bg-surface-2 rounded-md p-1">
        {SESSIONS.map(([k, l]) => <button key={k} type="button" role="tab" aria-selected={tab === k} onClick={() => setTab(k)}
          className={`h-10 rounded-sm text-sm font-semibold ${tab === k ? 'bg-surface shadow-card' : 'text-muted'}`}>{l}</button>)}
      </div>

      <section className="rounded-md bg-surface p-3 grid gap-2 shadow-card">
        <p className="text-sm text-muted">{tx('Кешкі кезекші тәрбиеші')}</p>
        <div className="flex flex-wrap gap-1.5" role="group" aria-label={tx('Кешкі кезекші тәрбиеші')}>
          {([['present', tx('Бар')], ['absent', tx('Жоқ')], ['other', tx('Орнында басқа')]] as [EtudeTutor['status'], string][]).map(([k, l]) => (
            <button key={k} type="button" aria-pressed={tutor.status === k} onClick={() => { setTutor({ ...tutor, status: k }); setDirty(true) }}
              className={`h-9 px-3 rounded-full text-sm font-semibold border ${tutor.status === k ? 'bg-accent text-on-accent border-accent' : 'border-line'}`}>{l}</button>
          ))}
        </div>
        {tutor.status === 'other' && <input aria-label={tx('Кім отыр?')} placeholder={tx('Кім отыр?')} value={tutor.substitute} maxLength={120}
          onChange={(e) => { setTutor({ ...tutor, substitute: e.target.value }); setDirty(true) }} className={`${inputCls} h-10`} />}
      </section>

      <button type="button" onClick={all} className="h-11 rounded-md border border-dashed border-accent text-accent font-semibold">
        {tab === 'dorm' ? tx('Барлығын «Қалады» деп белгілеу') : tx('Барлығын «Келді» деп белгілеу')}
      </button>
      <div className="flex flex-wrap gap-x-3 gap-y-1 text-xs text-muted">
        {OPTIONS[tab].map((s) => <span key={s} className="flex items-center gap-1"><span className={ST[s][3]}><Ic p={ST[s][0]} size={16} /></span>{ST[s][1]} {count(s)}</span>)}
        <span>{tx('Белгісіз')} {list.length - Object.keys(cur).filter((id) => list.some((x) => x.id === id)).length}</span>
      </div>

      {students.loading && !students.data ? <Skeleton /> : !list.length ? <Empty title={tx('Сыныпта оқушы жоқ')} /> : (
        <ul className="rounded-md bg-surface shadow-card divide-y divide-line">
          {list.map((x) => {
            const m = cur[x.id]
            return (
              <li key={x.id} className="px-3 py-2 grid gap-1.5">
                <div className="flex items-center gap-1.5">
                  <span className="flex-1 min-w-0 truncate font-medium">{x.full_name}</span>
                  {OPTIONS[tab].map((s) => (
                    <button key={s} type="button" aria-pressed={m?.status === s} aria-label={`${x.full_name}: ${ST[s][1]}`} title={ST[s][1]}
                      onClick={() => set(x.id, m?.status === s ? null : { status: s, late_min: s === 'late' ? m?.late_min ?? 5 : null, reason: m?.reason ?? null })}
                      className={`size-11 grid place-items-center rounded-sm border ${m?.status === s ? ST[s][2] : `border-line ${ST[s][3]}`}`}><Ic p={ST[s][0]} /></button>
                  ))}
                </div>
                {m?.status === 'late' && (
                  <div className="flex items-center gap-1.5">
                    {[5, 10].map((n) => <button key={n} type="button" aria-pressed={m.late_min === n} onClick={() => set(x.id, { ...m, late_min: n })}
                      className={`h-8 px-3 rounded-full text-sm font-semibold border border-warning ${m.late_min === n ? 'bg-warning text-white' : 'text-warning'}`}>{tx('{0} мин', n)}</button>)}
                    <input inputMode="numeric" aria-label={tx('{0}: неше минут кешікті', x.full_name)} value={m.late_min && ![5, 10].includes(m.late_min) ? m.late_min : ''} placeholder="__"
                      onChange={(e) => { const n = Math.min(120, +e.target.value.replace(/\D/g, '') || 0); set(x.id, { ...m, late_min: n || null }) }} className={`${inputCls} h-8 w-16 text-center`} />
                    <span className="text-sm text-muted">{tx('мин')}</span>
                  </div>
                )}
                {m?.status === 'excused' && <input aria-label={tx('{0}: себебі', x.full_name)} placeholder={tx('Себебі')} value={m.reason ?? ''} maxLength={200}
                  onChange={(e) => set(x.id, { ...m, reason: e.target.value })} className={`${inputCls} h-9`} />}
              </li>
            )
          })}
        </ul>
      )}

      <div className="fixed inset-x-0 bottom-0 z-20 bg-surface border-t border-line px-4 pt-2 pb-[max(12px,env(safe-area-inset-bottom))]">
        <div className="mx-auto max-w-[640px] grid grid-cols-2 gap-2">
          <Button kind="secondary" onClick={() => setCopying(true)} disabled={!Object.keys(cur).length}><span className="flex items-center justify-center gap-2"><Ic p="copy" />{tx('Көшіру')}</span></Button>
          <Button loading={busy} disabled={!dirty} onClick={save}>{tx('Сақтау')}</Button>
        </div>
      </div>

      {copying && <CopySheet from={tab} marks={marks} names={Object.fromEntries(list.map((x) => [x.id, x.full_name]))}
        onClose={() => setCopying(false)} onCopy={(next) => { setMarks(next); setDirty(true); setCopying(false); toast(tx('Көшірілді. Сақтауды ұмытпаңыз.')) }} />}
      <p className="text-xs text-muted text-center">{fmtDate(date)}</p>
    </div>
  )
}

function CopySheet({ from, marks, names, onClose, onCopy }: {
  from: Session; marks: Record<Session, Record<string, EtudeMark>>; names: Record<string, string>; onClose: () => void; onCopy: (m: Record<Session, Record<string, EtudeMark>>) => void
}) {
  const targets = SESSIONS.map(([k]) => k).filter((k) => k !== from)
  const [to, setTo] = useState<Session[]>(targets)
  const [pick, setPick] = useState<Record<string, EtudeStatus>>({})   // `${session}:${student}` for excused students
  const plan = copyMarks(marks[from], 'e2'), ask = plan.ask
  const n = (ss: EtudeStatus[]) => Object.values(marks[from]).filter((m) => ss.includes(m.status)).length
  const go = () => {
    const next = { ...marks }
    for (const t of to) {
      const { marks: m } = copyMarks(marks[from], t)
      for (const id of ask) { const p = pick[`${t}:${id}`]; if (p) m[id] = { status: p } }
      next[t] = { ...marks[t], ...m }
    }
    onCopy(next)
  }
  const label = (k: Session) => SESSIONS.find(([s]) => s === k)![1]
  return (
    <Sheet title={tx('{0} белгілерін көшіру', label(from))} onClose={onClose}>
      <div className="grid gap-3">
        <fieldset className="grid gap-1.5"><legend className="text-sm text-muted mb-1">{tx('Қайда көшіреміз')}</legend>
          <div className="flex gap-2">
            {targets.map((t) => <label key={t} className="flex-1 flex items-center gap-2 h-11 px-3 rounded-md border border-accent font-semibold">
              <input type="checkbox" checked={to.includes(t)} onChange={() => setTo(to.includes(t) ? to.filter((x) => x !== t) : [...to, t])} className="size-5" />{label(t)}</label>)}
          </div>
        </fieldset>
        {from !== 'dorm' ? (
          <ul className="grid gap-1 text-sm">
            <li>{tx('Келді, кешікті ({0}) → бар, қалады', n(['present', 'late']))}</li>
            <li>{tx('Келмеді ({0}) → жоқ, қалмайды', n(['absent']))}</li>
            {ask.length > 0 && <li>{tx('Себепті ({0}) → өзіңіз таңдаңыз:', ask.length)}</li>}
          </ul>
        ) : <p className="text-sm">{tx('Қалады → келді, қалмайды → келмеді.')}</p>}
        {ask.map((id) => (
          <div key={id} className="rounded-md bg-surface-2 p-3 grid gap-2">
            <p className="text-sm font-semibold">{names[id]} <span className="font-normal text-muted">· {marks[from][id].reason || tx('себепті')}</span></p>
            {to.map((t) => (
              <div key={t} className="flex items-center gap-1.5 text-sm">
                <span className="w-24">{label(t)}</span>
                {OPTIONS[t].filter((s) => s !== 'late' && s !== 'excused').map((s) => (
                  <button key={s} type="button" aria-pressed={pick[`${t}:${id}`] === s} aria-label={`${names[id]}, ${label(t)}: ${ST[s][1]}`} title={ST[s][1]}
                    onClick={() => setPick({ ...pick, [`${t}:${id}`]: s })}
                    className={`size-11 grid place-items-center rounded-sm border ${pick[`${t}:${id}`] === s ? ST[s][2] : `border-line ${ST[s][3]}`}`}><Ic p={ST[s][0]} /></button>
                ))}
              </div>
            ))}
          </div>
        ))}
        <p className="text-xs text-muted">{tx('Белгісіз оқушы көшірілмейді. Көшірген соң кез келген белгіні өзгертуге болады.')}</p>
        <div className="grid grid-cols-[1fr_2fr] gap-2">
          <Button kind="secondary" onClick={onClose}>{tx('Бас тарту')}</Button>
          <Button disabled={!to.length} onClick={go}>{tx('Көшіру')}</Button>
        </div>
      </div>
    </Sheet>
  )
}
