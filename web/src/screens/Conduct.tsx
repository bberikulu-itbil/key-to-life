import { useState } from 'react'
import { addConduct, errText, listConduct, listPeople, removeConduct, resolveConduct, type ConductNote } from '../lib/api'
import { fmtDate } from '../lib/time'
import { useMe } from '../App'
import { Badge, Button, Card, Chips, Empty, ErrorBox, Field, Icon, PageHead, Sheet, Skeleton, inputCls, toast, useLoad, type Tone } from '../components/ui'
import { tx } from '../lib/i18n'
import { AREAS, KINDS, areaOf, kindOf, paramsFor, type Area } from '../lib/conductAreas'

/** «Тәртіп ескертпелері»: any teacher records what they saw — 8 areas, an action, optional parameters
 *  (lib/conductAreas.ts). The class teacher, tutor and deputies see it (the dorm head sees dorm notes); students never do.
 *  A problem note is closed once it is dealt with; a good note (help, achievement, interest…) is born closed. */

const SEVERITY: Record<number, [string, Tone]> = { 1: [tx('Жеңіл'), 'muted'], 2: [tx('Орташа'), 'warn'], 3: [tx('Маңызды'), 'bad'] }
const pad = (n: number) => String(n).padStart(2, '0')
const localNow = () => { const d = new Date(); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}` }
const at = (s: string) => `${fmtDate(s.slice(0, 10))} · ${new Date(s).toTimeString().slice(0, 5)}`
const label = (n: ConductNote) => kindOf(n.kind)?.label ?? n.kind

type View = 'open' | 'week' | 'month'

/** RoadMap embeds it: `area` fixes the area, `students` limits it to a class, `embedded` drops the page header. */
export default function Conduct({ openNew, area, students, embedded }: { openNew?: boolean; area?: Area; students?: string[]; embedded?: boolean }) {
  const { me } = useMe()
  const [view, setView] = useState<View>(area ? 'month' : 'open')
  const [cat, setCat] = useState<'' | Area>(area ?? '')
  const [adding, setAdding] = useState(!!openNew)
  const [closing, setClosing] = useState<ConductNote | null>(null)
  const since = view === 'week' ? new Date(Date.now() - 7 * 864e5).toISOString() : view === 'month' ? new Date(Date.now() - 30 * 864e5).toISOString() : undefined
  const data = useLoad(() => listConduct({ open: view === 'open', since, students }), [view, students?.join()])
  const list = (data.data ?? []).filter((n) => !cat || n.area === cat)
  const people = useLoad(listPeople, [])
  const nameOf = new Map((people.data ?? []).map((p) => [p.id, p.full_name]))

  // who has the most problem notes in the list (helps a class teacher see where to look first)
  const counts = new Map<string, { name: string; cls: string; n: number }>()
  for (const n of list.filter((x) => !x.positive)) {
    const c = counts.get(n.student_id) ?? { name: n.student?.full_name ?? '—', cls: n.student?.class?.name ?? '', n: 0 }
    c.n++; counts.set(n.student_id, c)
  }
  const top = [...counts.values()].filter((c) => c.n > 1).sort((a, b) => b.n - a.n).slice(0, 5)

  if (me.role === 'student') return <><PageHead title={tx('Тәртіп ескертпелері')} back /><Card><p className="text-muted">{tx('Бұл бөлім мұғалімдерге арналған.')}</p></Card></>

  const remove = async (n: ConductNote) => {
    if (!confirm(tx('Ескертпені өшіресіз бе?'))) return
    try { await removeConduct(n.id); toast(tx('Өшірілді')); data.reload() } catch (e) { toast(errText(e)) }
  }
  const write = <Button onClick={() => setAdding(true)}><Icon n="plus" size={16} />{tx('Жазу')}</Button>

  return (
    <div className="grid gap-3 pb-6">
      {embedded ? <div className="flex justify-end">{write}</div> : <>
        <PageHead title={tx('Тәртіп ескертпелері')} back right={write} />
        <p className="text-sm text-muted -mt-1">{tx('Кез келген мұғалім жазады. Сынып жетекшісі, тәрбиеші және орынбасар көреді, оқушыға көрінбейді. Маңызды ескертпе орынбасарға хабарлама болып барады.')}</p>
      </>}
      <Chips label={tx('Кезең')} value={view} onChange={setView} items={[['open', tx('Шешілмеген')], ['week', tx('7 күн')], ['month', tx('30 күн')]]} />
      {!area && <Chips label={tx('Санат')} value={cat} onChange={setCat} items={[['', tx('Барлығы')], ...AREAS.map((a) => [a.key, a.short] as [Area, string])]} />}

      {top.length > 0 && (
        <Card className="grid gap-1.5">
          <p className="text-xs font-semibold uppercase tracking-wider text-muted">{tx('Бірнеше ескертпесі барлар')}</p>
          {top.map((c) => <p key={c.name + c.cls} className="text-sm flex justify-between gap-2"><span>{c.name} <span className="text-muted">{c.cls}</span></span><b className="tabular-nums">{c.n}</b></p>)}
        </Card>
      )}

      {data.loading && !data.data ? <Skeleton rows={3} /> : data.error ? <ErrorBox text={data.error} retry={data.reload} /> : !list.length ? (
        <Empty icon="flag" title={view === 'open' ? tx('Шешілмеген ескертпе жоқ') : tx('Ескертпе жоқ')} text={tx('Оқушының тәртібіне қатысты жағдайды осы жерге тіркеңіз.')} />
      ) : list.map((n) => (
        <Card key={n.id} className="grid gap-2">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <p className="font-semibold">{n.student?.full_name} <span className="text-sm text-muted">{n.student?.class?.name}</span></p>
              <p className="text-xs text-muted tabular-nums">{at(n.happened_at)}{n.place ? ` · ${n.place}` : ''} · {n.author?.full_name}</p>
            </div>
            <div className="flex gap-1 shrink-0 flex-wrap justify-end">
              <Badge tone={n.positive ? 'ok' : n.area === 'social' ? 'bad' : 'accent'}>{label(n)}</Badge>
              {!n.positive && <Badge tone={SEVERITY[n.severity][1]}>{SEVERITY[n.severity][0]}</Badge>}
            </div>
          </div>
          {n.with_ids.length > 0 && <p className="text-sm">{tx('Кіммен: {0}', n.with_ids.map((id) => nameOf.get(id) ?? '—').join(', '))}</p>}
          {Object.keys(n.details ?? {}).length > 0 && <p className="text-xs text-muted">{Object.values(n.details).join(' · ')}</p>}
          <p className="text-sm whitespace-pre-line break-words">{n.note}</p>
          {n.positive ? null : n.resolved_at ? (
            <p className="text-sm text-success">{tx('Шешілді · {0}', fmtDate(n.resolved_at.slice(0, 10)))}{n.resolve_note ? ` · «${n.resolve_note}»` : ''}</p>
          ) : (
            <div className="flex gap-2 flex-wrap">
              {n.author_id !== me.id || me.role !== 'teacher' ? <Button kind="secondary" onClick={() => setClosing(n)}>{tx('Шешілді')}</Button> : null}
              {n.author_id === me.id && Date.now() - new Date(n.created_at).getTime() < 864e5 && <Button kind="ghost" onClick={() => remove(n)}>{tx('Өшіру')}</Button>}
            </div>
          )}
        </Card>
      ))}

      {adding && <Sheet title={tx('Жазба')} onClose={() => setAdding(false)}><AddNote area={area} onDone={() => { setAdding(false); data.reload() }} /></Sheet>}
      {closing && <Sheet title={tx('Ескертпені жабу')} onClose={() => setClosing(null)}><Close n={closing} onDone={() => { setClosing(null); data.reload() }} /></Sheet>}
    </div>
  )
}

function AddNote({ area: fixed, onDone }: { area?: Area; onDone: () => void }) {
  const people = useLoad(listPeople, [])
  const [area, setArea] = useState<Area>(fixed ?? 'duty')
  const [kind, setKind] = useState(KINDS.find((k) => k.area === (fixed ?? 'duty'))!.key)
  const [details, setDetails] = useState<Record<string, string>>({})
  const [q, setQ] = useState('')
  const [ids, setIds] = useState<string[]>([])
  const [withIds, setWithIds] = useState<string[]>([])
  const [q2, setQ2] = useState('')
  const [severity, setSeverity] = useState(1)
  const [place, setPlace] = useState('')
  const [note, setNote] = useState('')
  const [when, setWhen] = useState(localNow())
  const [busy, setBusy] = useState(false)
  const k = kindOf(kind)!
  const students = (people.data ?? []).filter((p) => p.role === 'student')
  const nameOf = (id: string) => students.find((p) => p.id === id)?.full_name ?? ''
  const search = (text: string, skip: string[]) => text.trim().length >= 2 ? students.filter((p) => !skip.includes(p.id) && p.full_name.toLowerCase().includes(text.trim().toLowerCase())).slice(0, 8) : []
  const pickArea = (a: Area) => { setArea(a); setKind(KINDS.find((x) => x.area === a)!.key); setDetails({}) }
  const chip = (on: boolean) => `h-9 px-3 rounded-full text-sm border ${on ? 'bg-accent text-on-accent border-accent font-semibold' : 'bg-surface border-line'}`

  const save = async () => {
    if (!ids.length) return toast(tx('Оқушыны таңдаңыз'))
    if (note.trim().length < 3) return toast(tx('Не болғанын қысқаша жазыңыз'))
    setBusy(true)
    const base = { kind, details, severity: k.positive ? 1 : severity, place, note, happened_at: new Date(when).toISOString() }
    try {
      // a linked action (conflict, help, copying…) names the others in one note; otherwise each student gets their own
      await addConduct(k.link && withIds.length ? ids.map((id) => ({ ...base, student_id: id, with_ids: withIds })) : ids.map((id) => ({ ...base, student_id: id })))
      toast(tx('Жазылды, сынып жетекшісіне хабарлама барды')); onDone()
    } catch (e) { toast(errText(e)) } finally { setBusy(false) }
  }
  const picker = (label: string, hint: string, value: string[], set: (v: string[]) => void, text: string, setText: (v: string) => void, skip: string[]) => (
    <div className="grid gap-2">
      <Field label={label} hint={hint}>{(id, d) => <input id={id} aria-describedby={d} value={text} onChange={(e) => setText(e.target.value)} placeholder={tx('Аты-жөнін жазыңыз')} className={inputCls} autoComplete="off" disabled={value.length >= 30} />}</Field>
      {search(text, [...value, ...skip]).map((p) => <button key={p.id} type="button" onClick={() => { set([...value, p.id]); setText('') }} className="text-left rounded-md px-3 py-2 hover:bg-surface-2 text-sm">{p.full_name} <span className="text-muted">{p.class?.name}</span></button>)}
      {value.length > 0 && <div className="flex flex-wrap gap-1.5">{value.map((sid) => (
        <button key={sid} type="button" onClick={() => set(value.filter((x) => x !== sid))} aria-label={tx('{0} — алып тастау', nameOf(sid))}
          className="h-9 px-3 rounded-full bg-accent-soft text-accent text-sm font-semibold">{nameOf(sid)} ×</button>))}</div>}
    </div>
  )

  return (
    <div className="grid gap-3">
      {!fixed && <Field label={tx('Санат')}>{(id) => <select id={id} value={area} onChange={(e) => pickArea(e.target.value as Area)} className={inputCls}>
        {AREAS.map((a) => <option key={a.key} value={a.key}>{a.label}</option>)}</select>}</Field>}
      {fixed && <p className="text-sm font-semibold">{areaOf(fixed)?.label}</p>}
      <div role="radiogroup" aria-label={tx('Әрекет')} className="flex flex-wrap gap-1.5">
        {KINDS.filter((x) => x.area === area).map((x) => (
          <button key={x.key} type="button" role="radio" aria-checked={kind === x.key} onClick={() => { setKind(x.key); setDetails({}) }}
            className={`${chip(kind === x.key)} ${x.positive && kind !== x.key ? 'text-success' : ''}`}>{x.positive ? '+ ' : ''}{x.label}</button>
        ))}
      </div>
      {picker(tx('Оқушылар'), ids.length > 1 ? tx('{0} оқушыға жеке-жеке жазылады', ids.length) : tx('Бір оқушы немесе бір топ: әрқайсысына жеке жазба түседі.'), ids, setIds, q, setQ, [])}
      {k.link && picker(tx('Кіммен?'), k.area === 'study' ? tx('Кімнен көшірді немесе кімге берді (міндетті емес)') : tx('Екінші жақ: кіммен (міндетті емес). Қарым-қатынас графына түседі.'), withIds, setWithIds, q2, setQ2, ids)}
      {paramsFor(k).map((p) => (
        <div key={p.key} className="grid gap-1.5">
          <p className="text-sm font-semibold">{p.label} <span className="font-normal text-muted">{tx('(міндетті емес)')}</span></p>
          <div role="radiogroup" aria-label={p.label} className="flex flex-wrap gap-1.5">
            {p.options.map((o) => <button key={o} type="button" role="radio" aria-checked={details[p.key] === o}
              onClick={() => setDetails(details[p.key] === o ? Object.fromEntries(Object.entries(details).filter(([key]) => key !== p.key)) : { ...details, [p.key]: o })}
              className={chip(details[p.key] === o)}>{o}</button>)}
          </div>
        </div>
      ))}
      {!k.positive && <div role="radiogroup" aria-label={tx('Деңгейі')} className="grid grid-cols-3 gap-1 bg-surface-2 rounded-md p-1">
        {[1, 2, 3].map((v) => <button key={v} type="button" role="radio" aria-checked={severity === v} onClick={() => setSeverity(v)}
          className={`h-10 rounded-sm text-sm font-semibold ${severity === v ? (v === 3 ? 'bg-danger text-on-accent' : 'bg-surface shadow-card') : 'text-muted'}`}>{SEVERITY[v][0]}</button>)}
      </div>}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <Field label={tx('Уақыты')}>{(id) => <input id={id} type="datetime-local" value={when} onChange={(e) => setWhen(e.target.value)} className={inputCls} />}</Field>
        <Field label={tx('Орны (міндетті емес)')}>{(id) => <input id={id} value={place} maxLength={100} onChange={(e) => setPlace(e.target.value)} placeholder={tx('Мысалы: асхана, 2-қабат')} className={inputCls} />}</Field>
      </div>
      <Field label={tx('Не болды?')}>{(id) => <textarea id={id} value={note} maxLength={1000} onChange={(e) => setNote(e.target.value)} className={`${inputCls} h-24 py-2`} />}</Field>
      <Button block loading={busy} onClick={save}>{tx('Сақтау')}</Button>
    </div>
  )
}

function Close({ n, onDone }: { n: ConductNote; onDone: () => void }) {
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)
  const save = async () => {
    setBusy(true)
    try { await resolveConduct(n.id, note); toast(tx('Ескертпе жабылды')); onDone() } catch (e) { toast(errText(e)) } finally { setBusy(false) }
  }
  return (
    <div className="grid gap-3">
      <p className="text-sm">{n.student?.full_name} · {label(n)}</p>
      <Field label={tx('Не істелді? (міндетті емес)')}>{(id) => <textarea id={id} value={note} maxLength={500} onChange={(e) => setNote(e.target.value)} placeholder={tx('Мысалы: оқушымен сөйлестім, ата-анасына хабарладым')} className={`${inputCls} h-20 py-2`} />}</Field>
      <Button block loading={busy} onClick={save}>{tx('Жабу')}</Button>
    </div>
  )
}
