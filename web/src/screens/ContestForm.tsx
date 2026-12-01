import { useEffect, useRef, useState } from 'react'
import { useMe } from '../App'
import { ContestCover, FieldIcon } from '../components/ContestStories'
import { FIELDS, FORMATS, KNOWN_CATS, LEVELS, checkContest, coverPrompt, emptyContest, formOf, loadContests, saveContest, type ContestForm as Form, type Stage } from '../lib/contests'
import { errText, photoUrl, uploadPhoto } from '../lib/api'
import { Button, ErrorBox, Field, Icon, PageHead, Skeleton, Switch, go, inputCls, toast, useLoad } from '../components/ui'
import { tx } from '../lib/i18n'

const GRADES = [7, 8, 9, 10, 11]
const STEPS = [tx('Негізгі'), tx('Кезеңдер'), tx('Ережелер'), tx('Тіркеу')]

/** Add or edit a contest, one light step at a time: kind → basics and cover → stages → categories and rules → registration. */
export default function ContestForm({ id }: { id?: string }) {
  const { me } = useMe()
  const q = useLoad(loadContests, [id])
  const [f, setF] = useState<Form | null>(null)
  const [step, setStep] = useState(id ? 1 : 0)
  const [busy, setBusy] = useState(false)
  const top = useRef<HTMLDivElement>(null)
  useEffect(() => { if (id && q.data && !f) setF(formOf(q.data, id) ?? null) }, [q.data]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { top.current?.scrollIntoView({ block: 'start' }) }, [step])
  const set = (p: Partial<Form>) => setF((o) => (o ? { ...o, ...p } : o))

  if (q.loading && !q.data) return <><PageHead title={tx('Жарыс')} back /><Skeleton rows={5} /></>
  if (q.error) return <><PageHead title={tx('Жарыс')} back /><ErrorBox text={q.error} retry={q.reload} /></>
  if (step === 0 || !f) return <KindStep onPick={(k) => { setF(emptyContest(me.id, k)); setStep(1) }} />

  const save = async (publish: boolean) => {
    const bad = checkContest(f, publish)
    if (bad) { setStep(bad[0]); return toast(bad[1]) }
    setBusy(true)
    try { const sid = await saveContest(me, f, publish); toast(publish ? tx('Жарияланды') : tx('Жоба сақталды')); go(`/contest/${sid}`) }
    catch (e) { toast(errText(e)) } finally { setBusy(false) }
  }
  const last = step === STEPS.length

  return (
    <div ref={top} className="grid gap-4 pb-24 scroll-mt-4">
      <PageHead title={id ? tx('Жарысты өзгерту') : f.kind === 'own' ? tx('Жарыс ұйымдастыру') : tx('Бар жарысты қосу')} back />
      <ol className="grid grid-cols-4 gap-1.5" aria-label={tx('Қадамдар')}>
        {STEPS.map((s, i) => (
          <li key={s}><button type="button" onClick={() => setStep(i + 1)} aria-current={step === i + 1 ? 'step' : undefined} className="w-full grid gap-1.5 text-left">
            <span className={`h-1.5 rounded-full ${i + 1 <= step ? 'bg-accent' : 'bg-line'}`} />
            <span className={`text-xs ${step === i + 1 ? 'font-semibold' : 'text-muted'}`}>{s}</span>
          </button></li>
        ))}
      </ol>

      {step === 1 && <Basics f={f} set={set} me={me.id} />}
      {step === 2 && <Stages f={f} set={set} />}
      {step === 3 && <Rules f={f} set={set} />}
      {step === 4 && <Registration f={f} set={set} people={q.data ? Object.values(q.data.people).filter((p) => p.staff) : []} />}

      <div className="fixed inset-x-0 z-20 bottom-[calc(3.5rem+env(safe-area-inset-bottom))] lg:bottom-0 lg:left-[var(--side-w,0px)] bg-surface/95 backdrop-blur border-t border-line p-3">
        <div className="max-w-2xl mx-auto grid grid-cols-[auto_1fr] gap-2">
          <Button kind="secondary" onClick={() => (step > 1 ? setStep(step - 1) : history.back())}>{tx('Артқа')}</Button>
          {last
            ? <div className="grid grid-cols-2 gap-2">
                <Button kind="secondary" loading={busy} onClick={() => save(false)}>{f.status === 'published' ? tx('Сақтау') : tx('Жоба')}</Button>
                <Button loading={busy} onClick={() => save(true)}>{f.status === 'published' ? tx('Жаңарту') : tx('Жариялау')}</Button>
              </div>
            : <Button onClick={() => setStep(step + 1)}>{tx('Келесі')}</Button>}
        </div>
      </div>
    </div>
  )
}

function KindStep({ onPick }: { onPick: (k: 'own' | 'external') => void }) {
  const card = (k: 'own' | 'external', emoji: string, title: string, text: string) => (
    <button type="button" onClick={() => onPick(k)} className="text-left rounded-lg bg-surface shadow-card p-5 grid gap-2 border-2 border-transparent hover:border-accent focus-visible:border-accent">
      <span className="text-4xl" aria-hidden>{emoji}</span><span className="text-lg font-bold">{title}</span><span className="text-sm text-muted">{text}</span>
    </button>)
  return (
    <div className="grid gap-4 pb-8">
      <PageHead title={tx('Жарыс қосу')} back />
      <div className="grid gap-3 @lg:grid-cols-2">
        {card('external', '🌍', tx('Бар жарысты қосу'), tx('Сырттағы олимпиада не жарыс: ұйымдастырушысы, кезеңдері, ресми сілтемесі. Оқушылар көріп, өтінім береді.'))}
        {card('own', '🏁', tx('Жарыс ұйымдастыру'), tx('Мектеп ішінде өзіңіз өткізесіз: ереже, санаттар, тіркеу. Жариялағанда ереже бекітіледі.'))}
      </div>
    </div>
  )
}

const chip = (on: boolean) => `min-h-10 px-3 rounded-full border text-sm font-medium ${on ? 'bg-accent-soft border-accent text-accent' : 'border-line bg-surface'}`

function Basics({ f, set, me }: { f: Form; set: (p: Partial<Form>) => void; me: string }) {
  const [up, setUp] = useState(false)
  const [more, setMore] = useState(!!(f.location || f.team_size || f.fee_text || f.is_online))
  const known = FIELDS.some((x) => x[0] === f.field)
  const [other, setOther] = useState(!known)
  const [allFields, setAllFields] = useState(false)
  // seven common fields first; the rest behind «Тағы»
  const shown = allFields ? FIELDS : FIELDS.filter((x, i) => i < 7 || x[0] === f.field)
  const cover = async (file?: File) => {
    if (!file) return
    setUp(true)
    try { set({ cover_url: photoUrl(await uploadPhoto(`${me}/contest`, file)) }) } catch (e) { toast(errText(e)) } finally { setUp(false) }
  }
  return (
    <div className="grid gap-4">
      <div className="relative rounded-lg overflow-hidden h-44 bg-surface-2">
        <ContestCover c={f} big className="absolute inset-0 size-full" />
        <div className="absolute inset-x-3 bottom-3 flex gap-2">
          <label className="h-10 px-4 rounded-full bg-black/55 text-white backdrop-blur text-sm font-semibold inline-flex items-center gap-2 cursor-pointer">
            <Icon n="image" size={18} />{up ? tx('Жүктелуде…') : f.cover_url ? tx('Мұқабаны ауыстыру') : tx('Мұқаба қою')}
            <input type="file" accept="image/*" className="sr-only" disabled={up} onChange={(e) => { cover(e.target.files?.[0]); e.target.value = '' }} />
          </label>
          {f.cover_url && <button type="button" onClick={() => set({ cover_url: '' })} aria-label={tx('Мұқабаны алып тастау')} className="size-10 rounded-full bg-black/55 text-white grid place-items-center"><Icon n="trash" size={18} /></button>}
        </div>
      </div>
      <Field label={tx('Атауы')}>{(i) => <input id={i} value={f.title} maxLength={120} onChange={(e) => set({ title: e.target.value })} className={inputCls} placeholder={f.kind === 'own' ? tx('Мысалы: Python кубогы') : tx('Мысалы: FIRST LEGO League')} />}</Field>
      <fieldset className="grid gap-2"><legend className="text-sm font-semibold mb-2">{tx('Сала')}</legend>
        <div className="flex flex-wrap gap-1.5">
          {shown.map(([v, l]) => <button key={v} type="button" aria-pressed={f.field === v && !other} onClick={() => { setOther(false); set({ field: v }) }} className={`${chip(f.field === v && !other)} inline-flex items-center gap-2 pl-1.5`}><FieldIcon field={v} size={26} />{l}</button>)}
          {!allFields && <button type="button" onClick={() => setAllFields(true)} className={chip(false)}>{tx('Тағы…')}</button>}
          <button type="button" aria-pressed={other} onClick={() => { setOther(true); set({ field: known ? '' : f.field }) }} className={chip(other)}>✏️ {tx('Басқа')}</button>
        </div>
        {other && <input aria-label={tx('Сала атауы')} value={f.field} maxLength={60} onChange={(e) => set({ field: e.target.value })} className={inputCls} placeholder={tx('Саланы жазыңыз')} />}
      </fieldset>
      {f.kind === 'own' && <fieldset className="grid gap-2"><legend className="text-sm font-semibold mb-2">{tx('Түрі')}</legend>
        <div className="flex flex-wrap gap-1.5">{FORMATS.map(([v, l]) => <button key={v} type="button" aria-pressed={f.format === v} onClick={() => set({ format: v })} className={chip(f.format === v)}>{l}</button>)}</div></fieldset>}
      {!f.stages.length && <fieldset className="grid gap-2"><legend className="text-sm font-semibold mb-2">{tx('Деңгейі')}</legend>
        <div className="flex flex-wrap gap-1.5">{LEVELS.map(([v, l]) => <button key={v} type="button" aria-pressed={f.level === v} onClick={() => set({ level: v })} className={chip(f.level === v)}>{l}</button>)}</div></fieldset>}
      <div className="grid grid-cols-2 gap-3">
        <Field label={tx('Басталуы')}>{(i) => <input id={i} type="date" value={f.starts_on} onChange={(e) => set({ starts_on: e.target.value })} className={inputCls} />}</Field>
        <Field label={tx('Аяқталуы')}>{(i) => <input id={i} type="date" value={f.ends_on} min={f.starts_on || undefined} onChange={(e) => set({ ends_on: e.target.value })} className={inputCls} />}</Field>
      </div>
      {f.kind === 'external' && <>
        <Field label={tx('Ұйымдастырушы')}>{(i) => <input id={i} value={f.organizer} onChange={(e) => set({ organizer: e.target.value })} className={inputCls} />}</Field>
        <Field label={tx('Ресми сілтеме')}>{(i) => <input id={i} type="url" inputMode="url" value={f.url} onChange={(e) => set({ url: e.target.value })} className={inputCls} placeholder="https://" />}</Field>
      </>}
      <Field label={tx('Қысқаша сипаттама')}>{(i) => <textarea id={i} value={f.description} onChange={(e) => set({ description: e.target.value })} className={`${inputCls} h-24 py-2`} />}</Field>
      <button type="button" aria-expanded={more} onClick={() => setMore(!more)} className="justify-self-start text-sm font-semibold text-accent">{more ? '−' : '+'} {tx('Орны, команда, құны')}</button>
      {more && <div className="grid gap-3">
        <Switch label={tx('Онлайн өтеді')} on={f.is_online} onChange={(v) => set({ is_online: v })} />
        {!f.is_online && <Field label={tx('Қай жерде өтеді')}>{(i) => <input id={i} value={f.location} onChange={(e) => set({ location: e.target.value })} className={inputCls} />}</Field>}
        <div className="grid grid-cols-2 gap-3">
          <Field label={tx('Командада неше адам')}>{(i) => <input id={i} value={f.team_size} onChange={(e) => set({ team_size: e.target.value })} className={inputCls} placeholder="1–3" />}</Field>
          <Field label={tx('Қатысу құны')}>{(i) => <input id={i} value={f.fee_text} onChange={(e) => set({ fee_text: e.target.value })} className={inputCls} placeholder={tx('Тегін')} />}</Field>
        </div>
      </div>}
    </div>
  )
}

function Stages({ f, set }: { f: Form; set: (p: Partial<Form>) => void }) {
  const upd = (i: number, p: Partial<Stage>) => set({ stages: f.stages.map((s, j) => (j === i ? { ...s, ...p } : s)) })
  const add = (name = '', level: string | null = null) => set({ stages: [...f.stages, { name, on_date: null, format: null, level, location: null }] })
  const unused = LEVELS.filter(([v]) => !f.stages.some((s) => s.level === v))
  return (
    <div className="grid gap-3">
      <p className="text-sm text-muted">{tx('Жарыс бірнеше кезеңнен өтсе, қосыңыз: мектеп, қала, облыс… Кезеңі жоқ болса, бұл қадамды өткізіп жіберіңіз.')}</p>
      {f.stages.map((s, i) => (
        <div key={i} className="rounded-lg bg-surface shadow-card p-3 grid gap-2">
          <div className="flex gap-2 items-center">
            <span className="size-7 shrink-0 rounded-full bg-accent text-on-accent grid place-items-center text-sm font-bold">{i + 1}</span>
            <input aria-label={tx('Кезең атауы')} value={s.name} onChange={(e) => upd(i, { name: e.target.value })} className={inputCls} placeholder={tx('Кезең атауы')} />
            <button type="button" aria-label={tx('Өшіру')} onClick={() => set({ stages: f.stages.filter((_, j) => j !== i) })} className="size-11 shrink-0 grid place-items-center text-muted"><Icon n="trash" size={18} /></button>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <input type="date" aria-label={tx('Күні')} value={s.on_date ?? ''} onChange={(e) => upd(i, { on_date: e.target.value || null })} className={inputCls} />
            <select aria-label={tx('Деңгейі')} value={s.level ?? ''} onChange={(e) => upd(i, { level: e.target.value || null })} className={inputCls}>
              <option value="">{tx('Деңгейі')}</option>{LEVELS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
            </select>
          </div>
          <input aria-label={tx('Өту тәртібі немесе орны')} value={s.format ?? ''} onChange={(e) => upd(i, { format: e.target.value || null })} className={inputCls} placeholder={tx('Онлайн / қатысып, қай жерде')} />
        </div>
      ))}
      <div className="flex flex-wrap gap-1.5">
        {unused.map(([v, l]) => <button key={v} type="button" onClick={() => add(l, v)} className={chip(false)}>+ {l}</button>)}
        <button type="button" onClick={() => add()} className={chip(false)}>+ {tx('Басқа кезең')}</button>
      </div>
    </div>
  )
}

function Rules({ f, set }: { f: Form; set: (p: Partial<Form>) => void }) {
  const upd = (i: number, p: Partial<Form['categories'][number]>) => set({ categories: f.categories.map((c, j) => (j === i ? { ...c, ...p } : c)) })
  return (
    <div className="grid gap-3">
      <p className="text-sm text-muted">{tx('Жарыс ішінде бөлімдер болса (мысалы, FLL, Drone Soccer), әрқайсысын санат етіп қосып, ережесін жазыңыз. Оқушы өтінімде санатты таңдайды.')}</p>
      <datalist id="cats">{KNOWN_CATS.map((c) => <option key={c} value={c} />)}</datalist>
      {f.categories.map((c, i) => (
        <div key={c.id ?? i} className="rounded-lg bg-surface shadow-card p-3 grid gap-2">
          <div className="flex gap-2">
            <input list="cats" aria-label={tx('Санат атауы')} value={c.name} onChange={(e) => upd(i, { name: e.target.value })} className={inputCls} placeholder={tx('Санат атауы')} />
            <button type="button" aria-label={tx('Өшіру')} onClick={() => set({ categories: f.categories.filter((_, j) => j !== i) })} className="size-11 shrink-0 grid place-items-center text-muted"><Icon n="trash" size={18} /></button>
          </div>
          <textarea aria-label={tx('Санат ережесі')} value={c.rules_text} onChange={(e) => upd(i, { rules_text: e.target.value })} className={`${inputCls} h-24 py-2`} placeholder={tx('Ережесі')} />
          <input aria-label={tx('Ереже файлының сілтемесі')} type="url" value={c.rules_url ?? ''} onChange={(e) => upd(i, { rules_url: e.target.value || null })} className={inputCls} placeholder={tx('Ереже файлы: https://…')} />
        </div>
      ))}
      <button type="button" onClick={() => set({ categories: [...f.categories, { name: '', rules_url: null, rules_text: '', grades: [] }] })} className={`${chip(false)} justify-self-start`}>+ {tx('Санат қосу')}</button>
      <Field label={tx('Жалпы ережелер')}>{(i) => <textarea id={i} value={f.rules_text} onChange={(e) => set({ rules_text: e.target.value })} className={`${inputCls} h-36 py-2`} placeholder={tx('1. …\n2. …')} />}</Field>
      {f.kind === 'own' && <p className="text-xs text-muted">{tx('Жариялағанда ереже бекітіледі. Кейін өзгертсеңіз, жаңа нұсқа болып сақталады.')}</p>}
    </div>
  )
}

function Registration({ f, set, people }: { f: Form; set: (p: Partial<Form>) => void; people: { id: string; full_name: string }[] }) {
  const [q, setQ] = useState('')
  const chosen = f.teacher_ids.map((id) => people.find((p) => p.id === id)).filter((p): p is { id: string; full_name: string } => !!p)
  const found = q.trim().length >= 2 ? people.filter((p) => !f.teacher_ids.includes(p.id) && p.full_name.toLowerCase().includes(q.trim().toLowerCase())).slice(0, 6) : []
  return (
    <div className="grid gap-4">
      <fieldset className="grid gap-2"><legend className="text-sm font-semibold mb-2">{tx('Қай сыныптарға (таңдамасаңыз, бәріне)')}</legend>
        <div className="flex flex-wrap gap-1.5">{GRADES.map((g) => { const on = f.grades.includes(g); return <button key={g} type="button" aria-pressed={on} onClick={() => set({ grades: on ? f.grades.filter((x) => x !== g) : [...f.grades, g].sort((a, b) => a - b) })} className={`${chip(on)} min-w-12`}>{g}</button> })}</div>
      </fieldset>
      {f.kind === 'own' && <div className="grid gap-2">
        <Switch label={tx('Міндетті: әр сынып команда шығарады')} hint={tx('Мысалы, сыныптар арасындағы хор. Сынып жетекшілеріне хабарлама барады, команданы олар тіркейді.')}
          on={!!f.per_class} onChange={(v) => set({ per_class: v ? 1 : null, reg_open: v ? false : f.reg_open })} />
        {f.per_class && <div className="flex items-center gap-2"><span className="text-sm">{tx('Әр сыныптан')}</span>
          {[1, 2, 3].map((n) => <button key={n} type="button" aria-pressed={f.per_class === n} onClick={() => set({ per_class: n })} className={`${chip(f.per_class === n)} min-w-11`}>{n}</button>)}
          <span className="text-sm">{tx('команда')}</span></div>}
      </div>}
      <Switch label={tx('Тек мұғалімдерге')} hint={tx('Оқушылар көрмейді')} on={f.teacher_only} onChange={(v) => set({ teacher_only: v })} />
      {!f.teacher_only && <>
        <Switch label={tx('Тіркеу ашық')} on={f.reg_open} onChange={(v) => set({ reg_open: v })} />
        {f.reg_open && <>
          <div className="grid grid-cols-2 gap-3">
            <Field label={tx('Тіркеу басталуы')}>{(i) => <input id={i} type="date" value={f.reg_from} onChange={(e) => set({ reg_from: e.target.value })} className={inputCls} />}</Field>
            <Field label={tx('Өтінім мерзімі')}>{(i) => <input id={i} type="date" value={f.reg_deadline} min={f.reg_from || undefined} onChange={(e) => set({ reg_deadline: e.target.value })} className={inputCls} />}</Field>
          </div>
          <Switch label={tx('Өтінімді жауапты мұғалім растайды')} on={f.needs_approval} onChange={(v) => set({ needs_approval: v })} />
        </>}
      </>}
      <div className="grid gap-2">
        <p className="text-sm font-semibold">{tx('Жауапты мұғалімдер')}</p>
        <div className="flex flex-wrap gap-1.5">
          {chosen.map((p) => <span key={p.id} className="inline-flex items-center gap-1 h-9 pl-3 pr-1 rounded-full bg-accent-soft text-sm">{p.full_name}
            <button type="button" aria-label={tx('{0} — алып тастау', p.full_name)} onClick={() => set({ teacher_ids: f.teacher_ids.filter((x) => x !== p.id) })} className="size-7 grid place-items-center text-muted"><Icon n="x" size={14} /></button></span>)}
        </div>
        <input aria-label={tx('Мұғалімді іздеу')} value={q} onChange={(e) => setQ(e.target.value)} className={inputCls} placeholder={tx('Мұғалімді іздеу')} />
        {found.map((p) => <button key={p.id} type="button" onClick={() => { set({ teacher_ids: [...f.teacher_ids, p.id] }); setQ('') }} className="text-left rounded-md px-3 py-2 hover:bg-surface-2 text-sm flex items-center gap-2"><Icon n="plus" size={14} className="text-accent" />{p.full_name}</button>)}
        <p className="text-xs text-muted">{tx('Оқушы өтінімді осы мұғалімдердің біріне жібереді.')}</p>
      </div>
      <CoverPrompt f={f} />
    </div>
  )
}

/** The last step: a ready prompt for an image tool, to make a cover if there is none yet. */
function CoverPrompt({ f }: { f: Form }) {
  const text = coverPrompt(f)
  const copy = () => navigator.clipboard?.writeText(text).then(() => toast(tx('Промпт көшірілді')), () => toast(tx('Көшіру мүмкін болмады — қолмен белгілеңіз')))
  return (
    <div className="rounded-lg border-2 border-dashed border-line p-4 grid gap-3">
      <div className="flex items-center gap-3"><Icon n="image" size={22} className="text-accent" /><p className="font-semibold flex-1">{f.cover_url ? tx('Жаңа мұқаба керек пе?') : tx('Мұқаба жасау промпты')}</p></div>
      <p className="text-sm text-muted">{tx('Көшіріп, ChatGPT, Gemini не Canva-ға қойыңыз. Шыққан суретті «Негізгі» қадамында мұқаба етіп жүктейсіз.')}</p>
      <p className="text-sm rounded-md bg-surface-2 p-3 select-all">{text}</p>
      <Button kind="secondary" onClick={copy}>{tx('Промптты көшіру')}</Button>
    </div>
  )
}
