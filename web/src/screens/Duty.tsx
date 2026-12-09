import { useState } from 'react'
import {
  addEtudeCheck, addTeacherDuty, dutyName, errText, getDutyStart, listClasses, listDuty, listEtudeChecks, listPeople, listStaff, listTeacherDuty,
  removeEtudeCheck, removeTeacherDuty, setDuty, setDutyClass, type DutyKind, type TeacherDuty,
} from '../lib/api'
import { addDays, isoDow, today } from '../lib/time'
import { useMe } from '../App'
import { Badge, Button, Card, Field, Icon, PageHead, Sheet, Skeleton, inputCls, toast, useLoad } from '../components/ui'
import { tx } from '../lib/i18n'
import { Absences, NightPlan, RotationWeek } from '../components/DutyPlanner'
import { fallsOn, dutyWeek } from '../lib/duty'

const DAYS = [tx('Дүйсенбі'), tx('Сейсенбі'), tx('Сәрсенбі'), tx('Бейсенбі'), tx('Жұма'), tx('Сенбі'), tx('Жексенбі')]
const NIGHT_FROM = 18, NIGHT_TO = 8

/** The night that is on now: it began at 18:00 today, or yesterday if it is still before 08:00. */
const currentNight = () => {
  const now = new Date()
  const start = now.getHours() < NIGHT_TO ? addDays(today(), -1) : today()
  return { start, weekday: isoDow(start), since: new Date(`${start}T${String(NIGHT_FROM).padStart(2, '0')}:00:00`).toISOString() }
}

export default function Duty() {
  const { me } = useMe()
  const deputyDuty = useLoad(listDuty, [])
  const posts = useLoad(listTeacherDuty, [])
  const staff = useLoad(listStaff, [])
  const classes = useLoad(listClasses, [])
  const startQ = useLoad(getDutyStart, [])
  const start = startQ.data ?? '2026-11-23'
  const night = currentNight()
  const [kind, setKind] = useState<DutyKind>(new Date().getHours() >= NIGHT_FROM || new Date().getHours() < NIGHT_TO ? 'night' : 'day')
  const [wd, setWd] = useState(kind === 'night' ? night.weekday : isoDow(today()))
  const [adding, setAdding] = useState(false)
  const [checking, setChecking] = useState(false)
  const canEdit = me.role === 'deputy' || me.role === 'admin'
  const deputies = (staff.data ?? []).filter((s) => s.role === 'deputy' || s.role === 'admin')
  const name = (id?: string | null) => staff.data?.find((s) => s.id === id)?.full_name
  const depId = deputyDuty.data?.find((x) => x.weekday === wd)?.deputy_id ?? ''
  const classId = deputyDuty.data?.find((x) => x.weekday === wd)?.class_id ?? ''
  const saveClass = async (v: string) => { try { await setDutyClass(wd, v || null); toast(tx('Сақталды')); deputyDuty.reload() } catch (e) { toast(errText(e)) } }
  const all = posts.data ?? []
  const dayPosts = all.filter((p) => p.weekday === wd && p.kind === kind)
  const mine = all.filter((p) => p.user_id === me.id)
  const myDeputyDays = (deputyDuty.data ?? []).filter((x) => x.deputy_id === me.id).map((x) => x.weekday)
  const onNightNow = all.some((p) => p.kind === 'night' && p.weekday === night.weekday && p.user_id === me.id)

  // day duty grouped by post: «1-қабат» → names
  const byPost = new Map<string, TeacherDuty[]>()
  for (const p of dayPosts) byPost.set(p.post, [...(byPost.get(p.post) ?? []), p])

  const saveDeputy = async (v: string) => { try { await setDuty(wd, v || null); toast(tx('Сақталды')); deputyDuty.reload() } catch (e) { toast(errText(e)) } }
  const remove = async (id: string) => { try { await removeTeacherDuty(id); posts.reload() } catch (e) { toast(errText(e)) } }

  const person = (p: TeacherDuty) => (
    <div key={p.id} className="flex items-center gap-2 min-h-11">
      <span className="flex-1 min-w-0">
        <span className="block font-medium truncate">{dutyName(p)}</span>
        {!p.user_id && <span className="block text-xs text-muted" title={tx('Аккаунт ашылғанда өзі байланысады')}>{tx('аккаунты жоқ')}</span>}
      </span>
      {p.user_id === me.id && <Badge tone="accent">{tx('Мен')}</Badge>}
      {canEdit && <button type="button" onClick={() => remove(p.id)} aria-label={tx('{0}, {1} — алып тастау', dutyName(p), p.post)} className="size-10 grid place-items-center text-muted"><Icon n="x" size={16} /></button>}
    </div>
  )

  return (
    <div className="grid gap-3 pb-6">
      <PageHead title={tx('Кезекшіліктер')} back />
      {(mine.length > 0 || myDeputyDays.length > 0) && (
        <Card className="bg-accent-soft">
          <p className="font-semibold text-accent">{tx('Менің кезекшілігім')}</p>
          <p className="text-sm">{[...myDeputyDays.map((d) => tx('{0}: кезекші орынбасар', DAYS[d - 1])),
            ...mine.filter((p) => p.kind === 'day').map((p) => `${DAYS[p.weekday - 1]}: ${p.post}`),
            ...mine.filter((p) => p.kind === 'night').map((p) => { const next = Array.from({ length: 22 }, (_, i) => addDays(night.start, i)).find((d) => fallsOn(p, d, start)); return next ? tx('Түнгі кезекші: {0}', next === night.start ? tx('бүгін түнде') : `${DAYS[isoDow(next) - 1]}, ${next.slice(8)}.${next.slice(5, 7)}`) : '' })].filter(Boolean).join(' · ')}</p>
        </Card>
      )}

      {(onNightNow || canEdit) && (
        <a href="#/etude" className="h-12 rounded-md bg-accent text-on-accent font-semibold grid place-items-center">{tx('Этюд түгендеу')}</a>
      )}

      <div role="tablist" aria-label={tx('Кезекшілік түрі')} className="grid grid-cols-2 gap-1 bg-surface-2 rounded-md p-1">
        {([['day', tx('Күндізгі'), 'sun'], ['night', tx('Түнгі'), 'clock']] as const).map(([k, l, ic]) => (
          <button key={k} type="button" role="tab" aria-selected={kind === k} onClick={() => { setKind(k); if (k === 'night') setWd(night.weekday) }}
            className={`h-11 rounded-sm text-sm font-semibold inline-flex items-center justify-center gap-2 ${kind === k ? 'bg-surface shadow-card' : 'text-muted'}`}><Icon n={ic} size={16} />{l}</button>
        ))}
      </div>

      <div role="tablist" aria-label={tx('Апта күні')} className="grid grid-cols-7 gap-1 bg-surface-2 rounded-md p-1">
        {DAYS.map((d, i) => <button key={d} type="button" role="tab" aria-selected={wd === i + 1} aria-label={d} onClick={() => setWd(i + 1)}
          className={`h-10 rounded-sm text-sm font-semibold ${wd === i + 1 ? 'bg-surface shadow-card' : 'text-muted'} ${i + 1 === (kind === 'night' ? night.weekday : isoDow(today())) ? 'underline underline-offset-4' : ''}`}>{d.slice(0, 2)}</button>)}
      </div>

      {deputyDuty.loading || posts.loading || staff.loading ? <Skeleton /> : kind === 'night' ? (
        <>
          <div className="rounded-lg p-4 bg-hero text-on-hero shadow-card grid gap-1">
            <p className="text-sm opacity-80">{tx('{0} түні', DAYS[wd - 1])}</p>
            <p className="text-2xl font-bold tabular-nums">18:00 → {tx('келесі күні')} 08:00</p>
            <p className="text-sm opacity-80">{tx('Этюд уақытында сыныптарды тексереді: неше бала отыр, тәрбиеші бар ма.')}</p>
          </div>
          {canEdit && <RotationWeek current={dutyWeek(night.start, start)} onDone={startQ.reload} />}
          <NightPlan me={me} duties={all} start={start} nightStart={night.start} canEdit={canEdit} staff={(staff.data ?? []).filter((x) => x.role !== 'student')} />
          <h2 className="text-xs font-semibold uppercase tracking-wider text-muted mt-1">{tx('{0} түндері · 3 апталық кезек', DAYS[wd - 1])}</h2>
          <Card className="p-0 divide-y divide-line">
            {!dayPosts.length ? <p className="text-sm text-muted px-4 py-3">{tx('Бұл түнге кезекші белгіленбеген.')}</p>
              : [...dayPosts].sort((a, b) => (a.rotation ?? 0) - (b.rotation ?? 0)).map((p) => (
                <div key={p.id} className="grid grid-cols-[4.5rem_minmax(0,1fr)] gap-3 px-4 py-1 items-center">
                  <span className={`text-sm font-semibold ${p.rotation === dutyWeek(night.start, start) || p.rotation == null ? 'text-accent' : 'text-muted'}`}>{p.rotation ? tx('{0}-апта', p.rotation) : tx('Әр апта')}</span>
                  {person(p)}
                </div>
              ))}
          </Card>
          {canEdit && <Button kind="secondary" onClick={() => setAdding(true)}>{tx('Түнгі кезекші қосу')}</Button>}
          <Etude classes={classes.data ?? []} since={night.since} open={checking} setOpen={setChecking} highlight={onNightNow} />
        </>
      ) : (
        <>
          <h2 className="text-xs font-semibold uppercase tracking-wider text-muted mt-1">{tx('Кезекші орынбасар · {0}', DAYS[wd - 1])}</h2>
          <Card>
            {canEdit ? (
              <Field label={tx('Орынбасар')} hint={tx('Сынып жетекшісі белгіленген уақытта жауап бермесе, сыртқа шығу өтініші осы кісіге барады')}>
                {(id, d) => <select id={id} aria-describedby={d} value={depId} onChange={(e) => saveDeputy(e.target.value)} className={inputCls}>
                  <option value="">{tx('Белгіленбеген (барлық орынбасарға)')}</option>{deputies.map((s) => <option key={s.id} value={s.id}>{s.full_name}</option>)}</select>}
              </Field>
            ) : <p className="font-semibold">{name(depId) ?? tx('Белгіленбеген')}</p>}
          </Card>

          <h2 className="text-xs font-semibold uppercase tracking-wider text-muted mt-1">{tx('Кезекші сынып · {0}', DAYS[wd - 1])}</h2>
          <Card>
            {canEdit ? (
              <Field label={tx('Сынып')}>{(id) => <select id={id} value={classId} onChange={(e) => saveClass(e.target.value)} className={inputCls}>
                <option value="">{tx('Белгіленбеген')}</option>{(classes.data ?? []).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select>}</Field>
            ) : <p className="font-semibold">{classes.data?.find((c) => c.id === classId)?.name ?? tx('Белгіленбеген')}</p>}
          </Card>

          <h2 className="text-xs font-semibold uppercase tracking-wider text-muted mt-1">{tx('Кезекші мұғалімдер · {0}', DAYS[wd - 1])}</h2>
          {!byPost.size ? <Card><p className="text-sm text-muted">{tx('Бұл күнге кезекшілік белгіленбеген.')}</p></Card> : (
            <Card className="p-0 divide-y divide-line">
              {[...byPost.entries()].map(([post, list]) => (
                <div key={post} className="grid grid-cols-[7.5rem_minmax(0,1fr)] gap-3 px-4 py-2 items-start">
                  <span className="text-sm font-semibold text-accent pt-2.5">{post}</span>
                  <div className="grid">{list.map(person)}</div>
                </div>
              ))}
            </Card>
          )}
          {canEdit && <Button kind="secondary" onClick={() => setAdding(true)}>{tx('Кезекшілік қосу')}</Button>}
        </>
      )}
      {!posts.loading && <Absences me={me} duties={all} start={start} canEdit={canEdit} staff={(staff.data ?? []).filter((x) => x.role !== 'student')} />}
      {adding && <Sheet title={kind === 'night' ? tx('Түнгі кезекші · {0}', DAYS[wd - 1]) : tx('Кезекшілік · {0}', DAYS[wd - 1])} onClose={() => setAdding(false)}>
        <AddPost wd={wd} kind={kind} staff={(staff.data ?? []).filter((s) => s.role !== 'student')} onDone={() => { setAdding(false); posts.reload() }} /></Sheet>}
    </div>
  )
}

/** Tonight's etude: for each class the latest check — how many sit there, is the tutor there. */
function Etude({ classes, since, open, setOpen, highlight }: { classes: { id: string; name: string }[]; since: string; open: boolean; setOpen: (v: boolean) => void; highlight: boolean }) {
  const { me } = useMe()
  const checks = useLoad(() => listEtudeChecks(since), [since])
  const people = useLoad(listPeople, [])
  const size = new Map<string, number>()
  for (const p of people.data ?? []) if (p.role === 'student' && p.class) size.set(p.class.name, (size.get(p.class.name) ?? 0) + 1)
  const latest = new Map<string, NonNullable<typeof checks.data>[number]>()
  for (const c of checks.data ?? []) if (!latest.has(c.class_id)) latest.set(c.class_id, c)
  const missing = [...latest.values()].filter((c) => !c.tutor_present).length
  const remove = async (id: string) => { try { await removeEtudeCheck(id); checks.reload() } catch (e) { toast(errText(e)) } }

  return (
    <>
      <div className="flex items-center justify-between mt-2">
        <h2 className="text-xs font-semibold uppercase tracking-wider text-muted">{tx('Бүгінгі этюд · {0} / {1} сынып', latest.size, classes.length)}</h2>
        {missing > 0 && <Badge tone="bad">{tx('{0} сыныпта тәрбиеші жоқ', missing)}</Badge>}
      </div>
      <Button kind={highlight ? 'primary' : 'secondary'} onClick={() => setOpen(true)}><Icon n="check" size={18} />{tx('Этюдті тексеру')}</Button>
      {checks.loading && !checks.data ? <Skeleton rows={2} /> : latest.size > 0 && (
        <Card className="p-0 divide-y divide-line">
          {classes.filter((k) => latest.has(k.id)).map((k) => {
            const c = latest.get(k.id)!
            const total = size.get(k.name)
            return (
              <div key={k.id} className="flex items-center gap-3 px-4 py-3">
                <span className="w-12 font-bold">{k.name}</span>
                <span className="flex-1 min-w-0">
                  <span className="block font-semibold tabular-nums">{total ? tx('{0} / {1} оқушы', c.present, total) : tx('{0} оқушы', c.present)}</span>
                  <span className="block text-xs text-muted truncate">{new Date(c.checked_at).toTimeString().slice(0, 5)} · {c.checker?.full_name}{c.note ? ` · ${c.note}` : ''}</span>
                </span>
                <Badge tone={c.tutor_present ? 'ok' : 'bad'}>{c.tutor_present ? tx('Тәрбиеші бар') : tx('Тәрбиеші жоқ')}</Badge>
                {c.checked_by === me.id && <button type="button" onClick={() => remove(c.id)} aria-label={tx('{0} тексерісін өшіру', k.name)} className="size-9 grid place-items-center text-muted"><Icon n="x" size={16} /></button>}
              </div>
            )
          })}
        </Card>
      )}
      {open && <Sheet title={tx('Этюдті тексеру')} onClose={() => setOpen(false)}>
        <CheckForm classes={classes} size={size} done={latest} onSaved={() => checks.reload()} />
      </Sheet>}
    </>
  )
}

function CheckForm({ classes, size, done, onSaved }: { classes: { id: string; name: string }[]; size: Map<string, number>; done: Map<string, unknown>; onSaved: () => void }) {
  const [cls, setCls] = useState(classes.find((k) => !done.has(k.id))?.id ?? classes[0]?.id ?? '')
  const k = classes.find((x) => x.id === cls)
  const [present, setPresent] = useState('')
  const [tutor, setTutor] = useState<boolean | null>(null)
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)
  const save = async () => {
    const n = Number(present)
    if (!cls || present === '' || !(n >= 0 && n <= 60)) return toast(tx('Неше бала отырғанын жазыңыз'))
    if (tutor === null) return toast(tx('Тәрбиеші бар ма — белгілеңіз'))
    setBusy(true)
    try {
      await addEtudeCheck({ class_id: cls, present: n, tutor_present: tutor, note })
      toast(tx('{0} сақталды', k?.name ?? ''))
      onSaved()
      // move on to the next class that is not checked yet
      const rest = classes.filter((x) => x.id !== cls && !done.has(x.id))
      setCls(rest[0]?.id ?? cls); setPresent(''); setTutor(null); setNote('')
    } catch (e) { toast(errText(e)) } finally { setBusy(false) }
  }
  return (
    <div className="grid gap-4">
      <div role="radiogroup" aria-label={tx('Сынып')} className="grid grid-cols-5 gap-1.5">
        {classes.map((x) => (
          <button key={x.id} type="button" role="radio" aria-checked={cls === x.id} onClick={() => setCls(x.id)}
            className={`h-11 rounded-md text-sm font-bold ${cls === x.id ? 'bg-accent text-on-accent' : done.has(x.id) ? 'bg-success-soft text-success' : 'bg-surface-2'}`}>{x.name}</button>
        ))}
      </div>
      <Field label={k && size.get(k.name) ? tx('Неше бала отыр? (сыныпта {0})', size.get(k.name)) : tx('Неше бала отыр?')}>
        {(id) => <input id={id} type="number" inputMode="numeric" min={0} max={60} value={present} onChange={(e) => setPresent(e.target.value)} className={`${inputCls} text-2xl font-bold tabular-nums`} />}
      </Field>
      <div className="grid gap-1.5">
        <p className="text-sm font-semibold">{tx('Тәрбиеші бар ма?')}</p>
        <div role="radiogroup" aria-label={tx('Тәрбиеші бар ма?')} className="grid grid-cols-2 gap-2">
          <button type="button" role="radio" aria-checked={tutor === true} onClick={() => setTutor(true)} className={`h-12 rounded-md font-semibold ${tutor === true ? 'bg-success text-white' : 'bg-surface-2'}`}>{tx('Бар')}</button>
          <button type="button" role="radio" aria-checked={tutor === false} onClick={() => setTutor(false)} className={`h-12 rounded-md font-semibold ${tutor === false ? 'bg-danger text-white' : 'bg-surface-2'}`}>{tx('Жоқ')}</button>
        </div>
      </div>
      <Field label={tx('Ескертпе (міндетті емес)')}>{(id) => <input id={id} value={note} maxLength={500} onChange={(e) => setNote(e.target.value)} className={inputCls} placeholder={tx('Мысалы: 2 бала медпунктте')} />}</Field>
      <Button block loading={busy} onClick={save}>{tx('Сақтау және келесі сынып')}</Button>
      <p className="text-xs text-muted">{tx('Тәрбиеші жоқ болса, сынып жетекшісіне хабарлама барады.')}</p>
    </div>
  )
}

function AddPost({ wd, kind, staff, onDone }: { wd: number; kind: DutyKind; staff: { id: string; full_name: string }[]; onDone: () => void }) {
  const [who, setWho] = useState('')
  const [post, setPost] = useState(kind === 'night' ? tx('Түнгі кезекші') : '')
  const [rot, setRot] = useState<number | null>(kind === 'night' ? 1 : null)
  const [busy, setBusy] = useState(false)
  const save = async () => {
    if (who.trim().length < 2 || post.trim().length < 2) return toast(tx('Мұғалім мен кезекшілік орнын толтырыңыз'))
    // a name from the staff list links to the account; any other name waits for one
    const acc = staff.find((s) => s.full_name === who.trim())
    setBusy(true)
    try { await addTeacherDuty(wd, acc ? { user_id: acc.id } : { person_name: who.trim() }, post.trim(), kind, rot); toast(tx('Қосылды')); onDone() }
    catch (e) { toast(errText(e)) } finally { setBusy(false) }
  }
  return (
    <div className="grid gap-4">
      <Field label={tx('Мұғалім')} hint={tx('Тізімнен таңдаңыз немесе аты-жөнін жазыңыз: аккаунты ашылғанда өзі байланысады')}>
        {(id, d) => <><input id={id} aria-describedby={d} list="staff-names" value={who} onChange={(e) => setWho(e.target.value)} className={inputCls} autoComplete="off" />
          <datalist id="staff-names">{staff.map((s) => <option key={s.id} value={s.full_name} />)}</datalist></>}
      </Field>
      {kind === 'night' && (
        <div role="radiogroup" aria-label={tx('Кезектің аптасы')} className="grid grid-cols-4 gap-1 bg-surface-2 rounded-md p-1">
          {[1, 2, 3, null].map((r) => <button key={String(r)} type="button" role="radio" aria-checked={rot === r} onClick={() => setRot(r)}
            className={`h-10 rounded-sm text-sm font-semibold ${rot === r ? 'bg-surface shadow-card' : 'text-muted'}`}>{r ? tx('{0}-апта', r) : tx('Әр апта')}</button>)}
        </div>
      )}
      {kind === 'day' && (
        <Field label={tx('Кезекшілік орны')}>{(id) => <><input id={id} list="posts" value={post} onChange={(e) => setPost(e.target.value)} className={inputCls} placeholder={tx('1-қабат, Асхана, Жатақхана…')} />
          <datalist id="posts">{[tx('Әкімшілік'), tx('1-қабат'), tx('2-қабат'), tx('3-қабат'), tx('4-қабат'), tx('Полдник'), tx('Түскі ас-1'), tx('Түскі ас-2')].map((p) => <option key={p} value={p} />)}</datalist></>}</Field>
      )}
      <Button block loading={busy} onClick={save}>{tx('Қосу')}</Button>
    </div>
  )
}
