import { useState } from 'react'
import { addConduct, errText, listConduct, listPeople, removeConduct, resolveConduct, type ConductCategory, type ConductNote, type Relation } from '../lib/api'
import { fmtDate } from '../lib/time'
import { useMe } from '../App'
import { Badge, Button, Card, Chips, Empty, ErrorBox, Field, Icon, PageHead, Sheet, Skeleton, inputCls, toast, useLoad, type Tone } from '../components/ui'
import { tx } from '../lib/i18n'

/** «Тәртіп ескертпелері»: any teacher writes a note about a student; the class teacher, tutor and deputies see it
 *  (the dorm head sees dorm notes). Students never see them. A note is closed once it is dealt with. */

const CONDUCT_CATEGORY: Record<ConductCategory, string> = {
  late: tx('Кешігу'), skip: tx('Сабақ қалдыру'), phone: tx('Телефон'), uniform: tx('Мектеп формасы'),
  behavior: tx('Жүріс-тұрыс'), dorm: tx('Жатақхана'), damage: tx('Мүлікке зиян'), other: tx('Басқа'),
}
const RELATION: Record<Relation, [string, Tone]> = { conflict: [tx('Конфликт'), 'bad'], friendship: [tx('Жақсы қарым-қатынас'), 'ok'] }
type Kind = ConductCategory | Relation
const isRelation = (k: string): k is Relation => k in RELATION
const kindOf = (n: ConductNote): Kind => n.relation ?? n.category
const SEVERITY: Record<number, [string, Tone]> = { 1: [tx('Жеңіл'), 'muted'], 2: [tx('Орташа'), 'warn'], 3: [tx('Маңызды'), 'bad'] }
const pad = (n: number) => String(n).padStart(2, '0')
const localNow = () => { const d = new Date(); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}` }
const at = (s: string) => `${fmtDate(s.slice(0, 10))} · ${new Date(s).toTimeString().slice(0, 5)}`

type View = 'open' | 'week' | 'month'

export default function Conduct({ openNew }: { openNew?: boolean }) {
  const { me } = useMe()
  const [view, setView] = useState<View>('open')
  const [cat, setCat] = useState<'' | Kind>('')
  const [adding, setAdding] = useState(!!openNew)
  const [closing, setClosing] = useState<ConductNote | null>(null)
  const since = view === 'week' ? new Date(Date.now() - 7 * 864e5).toISOString() : view === 'month' ? new Date(Date.now() - 30 * 864e5).toISOString() : undefined
  const data = useLoad(() => listConduct({ open: view === 'open', since }), [view])
  const list = (data.data ?? []).filter((n) => !cat || kindOf(n) === cat)
  const people = useLoad(listPeople, [])
  const nameOf = new Map((people.data ?? []).map((p) => [p.id, p.full_name]))

  // who has the most notes in the list (helps a class teacher see where to look first)
  const counts = new Map<string, { name: string; cls: string; n: number }>()
  for (const n of list.filter((x) => x.relation !== 'friendship')) {
    const c = counts.get(n.student_id) ?? { name: n.student?.full_name ?? '—', cls: n.student?.class?.name ?? '', n: 0 }
    c.n++; counts.set(n.student_id, c)
  }
  const top = [...counts.values()].filter((c) => c.n > 1).sort((a, b) => b.n - a.n).slice(0, 5)

  if (me.role === 'student') return <><PageHead title={tx('Тәртіп ескертпелері')} back /><Card><p className="text-muted">{tx('Бұл бөлім мұғалімдерге арналған.')}</p></Card></>

  const remove = async (n: ConductNote) => {
    if (!confirm(tx('Ескертпені өшіресіз бе?'))) return
    try { await removeConduct(n.id); toast(tx('Өшірілді')); data.reload() } catch (e) { toast(errText(e)) }
  }

  return (
    <div className="grid gap-3 pb-6">
      <PageHead title={tx('Тәртіп ескертпелері')} back right={<Button onClick={() => setAdding(true)}><Icon n="plus" size={16} />{tx('Жазу')}</Button>} />
      <p className="text-sm text-muted -mt-1">{tx('Кез келген мұғалім жазады. Сынып жетекшісі, тәрбиеші және орынбасар көреді, оқушыға көрінбейді. Маңызды ескертпе орынбасарға хабарлама болып барады.')}</p>
      <Chips label={tx('Кезең')} value={view} onChange={setView} items={[['open', tx('Шешілмеген')], ['week', tx('7 күн')], ['month', tx('30 күн')]]} />
      <Chips label={tx('Санат')} value={cat} onChange={setCat} items={[['', tx('Барлығы')], ...(Object.entries(RELATION).map(([k, v]) => [k, v[0]]) as [Kind, string][]), ...(Object.entries(CONDUCT_CATEGORY) as [Kind, string][])]} />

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
              {n.relation ? <Badge tone={RELATION[n.relation][1]}>{RELATION[n.relation][0]}</Badge> : <Badge tone="accent">{CONDUCT_CATEGORY[n.category]}</Badge>}
              {n.relation !== 'friendship' && <Badge tone={SEVERITY[n.severity][1]}>{SEVERITY[n.severity][0]}</Badge>}
            </div>
          </div>
          {n.with_ids.length > 0 && <p className="text-sm">{tx('Кіммен: {0}', n.with_ids.map((id) => nameOf.get(id) ?? '—').join(', '))}</p>}
          <p className="text-sm whitespace-pre-line break-words">{n.note}</p>
          {n.relation === 'friendship' ? null : n.resolved_at ? (
            <p className="text-sm text-success">{tx('Шешілді · {0}', fmtDate(n.resolved_at.slice(0, 10)))}{n.resolve_note ? ` · «${n.resolve_note}»` : ''}</p>
          ) : (
            <div className="flex gap-2 flex-wrap">
              {n.author_id !== me.id || me.role !== 'teacher' ? <Button kind="secondary" onClick={() => setClosing(n)}>{tx('Шешілді')}</Button> : null}
              {n.author_id === me.id && Date.now() - new Date(n.created_at).getTime() < 864e5 && <Button kind="ghost" onClick={() => remove(n)}>{tx('Өшіру')}</Button>}
            </div>
          )}
        </Card>
      ))}

      {adding && <Sheet title={tx('Тәртіп ескертпесі')} onClose={() => setAdding(false)}><AddNote onDone={() => { setAdding(false); data.reload() }} /></Sheet>}
      {closing && <Sheet title={tx('Ескертпені жабу')} onClose={() => setClosing(null)}><Close n={closing} onDone={() => { setClosing(null); data.reload() }} /></Sheet>}
    </div>
  )
}

function AddNote({ onDone }: { onDone: () => void }) {
  const people = useLoad(listPeople, [])
  const [q, setQ] = useState('')
  const [student, setStudent] = useState('')
  const [category, setCategory] = useState<Kind>('behavior')
  const [withIds, setWithIds] = useState<string[]>([])
  const [q2, setQ2] = useState('')
  const [severity, setSeverity] = useState(1)
  const [place, setPlace] = useState('')
  const [note, setNote] = useState('')
  const [when, setWhen] = useState(localNow())
  const [busy, setBusy] = useState(false)
  const students = (people.data ?? []).filter((p) => p.role === 'student')
  const picked = students.find((p) => p.id === student)
  const search = (text: string, skip: string[]) => text.trim().length >= 2 ? students.filter((p) => !skip.includes(p.id) && p.full_name.toLowerCase().includes(text.trim().toLowerCase())).slice(0, 8) : []
  const found = search(q, [])
  const relation = isRelation(category) ? category : null

  const save = async () => {
    if (!student) return toast(tx('Оқушыны таңдаңыз'))
    if (relation && !withIds.length) return toast(tx('Кіммен екенін таңдаңыз'))
    if (note.trim().length < 3) return toast(tx('Не болғанын қысқаша жазыңыз'))
    setBusy(true)
    try {
      await addConduct({ student_id: student, category: relation === 'friendship' ? 'other' : relation ? 'behavior' : category as ConductCategory,
        severity: relation === 'friendship' ? 1 : severity, place, note, happened_at: new Date(when).toISOString(), relation, with_ids: relation ? withIds : [] })
      toast(tx('Жазылды, сынып жетекшісіне хабарлама барды')); onDone()
    } catch (e) { toast(errText(e)) } finally { setBusy(false) }
  }

  return (
    <div className="grid gap-3">
      {picked ? (
        <div className="flex items-center gap-2 rounded-md bg-accent-soft px-3 py-2">
          <span className="flex-1 font-semibold">{picked.full_name} <span className="text-sm text-muted">{picked.class?.name}</span></span>
          <button type="button" onClick={() => { setStudent(''); setQ('') }} className="text-sm font-semibold text-accent">{tx('Өзгерту')}</button>
        </div>
      ) : (
        <>
          <Field label={tx('Оқушы')}>{(id) => <input id={id} value={q} onChange={(e) => setQ(e.target.value)} placeholder={tx('Аты-жөнін жазыңыз')} className={inputCls} autoComplete="off" />}</Field>
          {found.map((p) => <button key={p.id} type="button" onClick={() => setStudent(p.id)} className="text-left rounded-md px-3 py-2 hover:bg-surface-2 text-sm">{p.full_name} <span className="text-muted">{p.class?.name}</span></button>)}
        </>
      )}
      <Field label={tx('Санат')}>{(id) => <select id={id} value={category} onChange={(e) => setCategory(e.target.value as Kind)} className={inputCls}>
        <optgroup label={tx('Тәртіп')}>{(Object.entries(CONDUCT_CATEGORY) as [ConductCategory, string][]).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</optgroup>
        <optgroup label={tx('Қарым-қатынас')}>{(Object.entries(RELATION) as [Relation, [string, Tone]][]).map(([k, v]) => <option key={k} value={k}>{v[0]}</option>)}</optgroup>
      </select>}</Field>
      {relation && (
        <div className="grid gap-2">
          <Field label={tx('Кіммен?')}>{(id) => <input id={id} value={q2} onChange={(e) => setQ2(e.target.value)} placeholder={tx('Аты-жөнін жазыңыз')} className={inputCls} autoComplete="off" />}</Field>
          {search(q2, [student, ...withIds]).map((p) => <button key={p.id} type="button" onClick={() => { setWithIds([...withIds, p.id]); setQ2('') }} className="text-left rounded-md px-3 py-2 hover:bg-surface-2 text-sm">{p.full_name} <span className="text-muted">{p.class?.name}</span></button>)}
          {withIds.length > 0 && <div className="flex flex-wrap gap-1.5">{withIds.map((wid) => (
            <button key={wid} type="button" onClick={() => setWithIds(withIds.filter((x) => x !== wid))} aria-label={tx('{0} — алып тастау', students.find((p) => p.id === wid)?.full_name ?? '')}
              className="h-9 px-3 rounded-full bg-accent-soft text-accent text-sm font-semibold">{students.find((p) => p.id === wid)?.full_name} ×</button>))}</div>}
        </div>
      )}
      {relation !== 'friendship' && <div role="radiogroup" aria-label={tx('Деңгейі')} className="grid grid-cols-3 gap-1 bg-surface-2 rounded-md p-1">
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
      <p className="text-sm">{n.student?.full_name} · {n.relation ? RELATION[n.relation][0] : CONDUCT_CATEGORY[n.category]}</p>
      <Field label={tx('Не істелді? (міндетті емес)')}>{(id) => <textarea id={id} value={note} maxLength={500} onChange={(e) => setNote(e.target.value)} placeholder={tx('Мысалы: оқушымен сөйлестім, ата-анасына хабарладым')} className={`${inputCls} h-20 py-2`} />}</Field>
      <Button block loading={busy} onClick={save}>{tx('Жабу')}</Button>
    </div>
  )
}
