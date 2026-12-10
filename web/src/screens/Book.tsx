import { useEffect, useMemo, useState } from 'react'
import { bookingsFor, createBooking, errText, listGroups, listResources, managesRoom, roomDay, type Booking, type Resource } from '../lib/api'
import { WD_SHORT, addDays, daySlots, fmtDate, hm, isoDow, parse, pickRange, today } from '../lib/time'
import Qr from '../components/Qr'
import { Button, Card, Chips, Empty, ErrorBox, Field, PageHead, Sheet, Skeleton, go, inputCls, useLoad } from '../components/ui'
import { tx } from '../lib/i18n'
import { addMinutes, roomFits } from '../lib/schedule'
import { useMe } from '../App'

const LEGEND = [['bg-surface border border-input', tx('Бос')], ['bg-warning-soft', tx('Растау күтуде')], ['bg-surface-2 text-muted line-through', tx('Бос емес')]] as const

export default function Book({ resource }: { resource?: string }) {
  const { me } = useMe()
  const groups = useLoad(listGroups, [])
  const resources = useLoad(listResources, [])
  const [group, setGroup] = useState('')
  const [resId, setResId] = useState('')
  const t = today()
  const [date, setDate] = useState(t)
  const [taken, setTaken] = useState<Booking[] | null>(null)
  const [busyRoom, setBusyRoom] = useState<{ start_time: string; end_time: string; title: string }[]>([])   // lessons, etude, olympiad prep
  const [sel, setSel] = useState<[number, number] | null>(null)
  const [purpose, setPurpose] = useState('')
  const [agree, setAgree] = useState(false)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const [done, setDone] = useState<{ code: string; pending: boolean } | null>(null)
  // opened from search: preselect that room
  useEffect(() => { const x = resources.data?.find((y) => y.id === resource); if (x) { setGroup(x.group_id); setResId(x.id) } }, [resources.data, resource])

  const g = group || groups.data?.[0]?.id || ''
  // closed rooms (offices) are bookable only by their responsible teachers
  const inGroup = (resources.data ?? []).filter((r) => r.group_id === g && r.active && (r.mode !== 'closed' || managesRoom(me, r)))
  const boss = (resources.data ?? []).some((x) => x.id === resId && managesRoom(me, x))
  const r = inGroup.find((x) => x.id === resId)
  const blind = !!r && r.hide_slots && !boss   // others' bookings are hidden: send a request for the wanted time

  const reload = () => {
    if (!r) return
    setTaken(null); bookingsFor(r.id, date).then(setTaken, (e) => setErr(errText(e)))
    roomDay(r.name, date).then(setBusyRoom, () => setBusyRoom([]))
  }
  useEffect(() => { setSel(null); setAgree(false); reload() }, [r?.id, date])   // eslint-disable-line react-hooks/exhaustive-deps

  const nowHm = new Date().toTimeString().slice(0, 5)
  const slots = useMemo(() => (r && taken ? daySlots(r, [...taken, ...busyRoom.map((x) => ({ ...x, status: 'approved' }))], date === t, nowHm) : []), [r, taken, busyRoom, date, t, nowHm])
  const days = Array.from({ length: 14 }, (_, i) => addDays(t, i))

  async function submit() {
    if (!r || !sel) return
    if (purpose.trim().length < 3) return setErr(tx('Мақсатын жазыңыз'))
    if (r.rules && !boss && !agree) return setErr(tx('Кабинет ережесімен келісіңіз'))
    setBusy(true); setErr('')
    try {
      const code = await createBooking(r.id, date, slots[sel[0]].start, slots[sel[1]].end, purpose)
      setDone({ code, pending: r.mode !== 'open' && !boss }); setSel(null); setPurpose(''); reload()
    } catch (e) { setErr(errText(e)); reload() } finally { setBusy(false) }
  }

  if (groups.loading || resources.loading) return <><PageHead title={tx('Броньдау')} back /><Skeleton /></>
  if (groups.error || resources.error) return <><PageHead title={tx('Броньдау')} back /><ErrorBox text={(groups.error || resources.error)!} /></>
  if (!groups.data?.length) return <><PageHead title={tx('Броньдау')} back /><Empty title={tx('Броньдауға орын қосылмаған')} text={tx('Орынбасар Профиль → Орындар бөлімінен аймақ пен орын қоса алады.')} /></>

  return (
    <div className="grid gap-3 pb-6">
      <PageHead title={tx('Броньдау')} back right={<Button kind="ghost" onClick={() => go('/bookings')}>{tx('Менің броньдарым')}</Button>} />

      <FreeRooms rooms={(resources.data ?? []).filter((x) => x.active && !x.hide_slots && (x.mode !== 'closed' || managesRoom(me, x)))} boss={(x) => managesRoom(me, x)}
        onBooked={setDone} onPick={(x, d) => { setGroup(x.group_id); setResId(x.id); setDate(d) }} />

      <h2 className="text-sm font-semibold">{tx('Аймақ')}</h2>
      <Chips label={tx('Аймақ')} value={g} onChange={(v) => { setGroup(v); setResId('') }} items={groups.data.map((x) => [x.id, tx(x.name)])} />

      <h2 className="text-sm font-semibold mt-1">{tx('Орын')}</h2>
      {!inGroup.length ? <p className="text-sm text-muted">{tx('Бұл аймақта ашық орын жоқ.')}</p> : (
        <div role="radiogroup" aria-label={tx('Орын')} className="grid grid-cols-2 gap-2">
          {inGroup.map((x) => (
            <button key={x.id} type="button" role="radio" aria-checked={x.id === resId} onClick={() => setResId(x.id)}
              className={`text-left rounded-md p-3 min-h-16 border ${x.id === resId ? 'border-accent bg-accent-soft' : 'border-line bg-surface'}`}>
              <span className="block font-semibold break-words">{x.name}</span>
              {x.title && <span className="block text-sm leading-snug break-words">{x.title}</span>}
              <span className="block text-xs text-muted tabular-nums">{[x.capacity && tx('{0} орын', x.capacity), x.mode === 'request' && tx('Өтінішпен'), x.mode === 'closed' && tx('Жабық бөлме')].filter(Boolean).join(' · ') || tx('{0}–{1}', hm(x.open_from), hm(x.open_to))}</span>
            </button>
          ))}
        </div>
      )}

      {r && (
        <>
          <h2 className="text-sm font-semibold mt-1">{tx('Күні')}</h2>
          <div className="flex gap-1.5 overflow-x-auto pb-1 [scrollbar-width:none]" role="group" aria-label={tx('Күні')}>
            {days.map((d) => (
              <button key={d} type="button" aria-pressed={d === date} onClick={() => setDate(d)}
                className={`shrink-0 w-12 grid justify-items-center rounded-md py-1.5 ${d === date ? 'bg-accent text-on-accent' : 'bg-surface'}`}>
                <span className={`text-xs ${d === date ? '' : 'text-muted'}`}>{WD_SHORT[isoDow(d) - 1]}</span>
                <span className="text-lg font-semibold tabular-nums">{parse(d).getDate()}</span>
              </button>
            ))}
          </div>

          <div className="flex items-baseline justify-between mt-1">
            <h2 className="text-sm font-semibold">{tx('Уақыт · {0}', fmtDate(date))}</h2>
            <span className="text-xs text-muted">{tx('Бастауын, сосын соңын басыңыз')}</span>
          </div>
          {r.rules && <p className="text-sm rounded-md bg-surface-2 px-3 py-2 whitespace-pre-line"><b>{tx('Кабинет ережесі')}:</b> {r.rules}</p>}
          {(r.max_per_day || r.max_minutes) && !boss ? <p className="text-xs text-muted">{[r.max_per_day && tx('бір адамға күніне {0} рет', r.max_per_day), r.max_minutes && tx('бір рет {0} минутқа дейін', r.max_minutes)].filter(Boolean).join(' · ')}</p> : null}
          {blind && <p className="text-sm rounded-md bg-accent-soft text-accent px-3 py-2">{tx('Бұл кабинеттің кестесі жасырын. Қалаған уақытыңызды таңдап өтініш жіберіңіз, жауапты мұғалім шешеді.')}</p>}
          <div className="flex flex-wrap gap-x-3 gap-y-1 text-xs text-muted">
            {LEGEND.map(([c, l]) => <span key={l} className="flex items-center gap-1.5"><span className={`size-3 rounded-sm ${c}`} />{l}</span>)}
          </div>
          {busyRoom.length > 0 && (
            <div className="rounded-md bg-surface-2 px-3 py-2">
              <p className="text-sm font-semibold mb-1">{tx('Бұл күні кабинетте')}</p>
              <ul className="grid gap-0.5 text-sm">
                {busyRoom.map((x, i) => <li key={i} className="flex gap-2"><span className="tabular-nums text-muted shrink-0">{hm(x.start_time)}–{hm(x.end_time)}</span><span className="min-w-0 truncate">{x.title}</span></li>)}
              </ul>
            </div>
          )}
          {!taken ? <Skeleton rows={2} /> : !slots.length ? <p className="text-sm text-muted">{tx('Слот жоқ.')}</p> : (
            <div className="grid grid-cols-3 sm:grid-cols-4 gap-1.5" role="group" aria-label={tx('Уақыт слоттары')}>
              {slots.map((s, i) => {
                const on = sel && i >= sel[0] && i <= sel[1]
                const cls = on ? 'bg-accent text-on-accent font-semibold'
                  : s.state === 'free' ? 'bg-surface border border-input'
                  : s.state === 'pending' ? 'bg-warning-soft text-warning'
                  : 'bg-surface-2 text-muted line-through'
                const why = { free: tx('бос'), pending: tx('растау күтуде'), busy: tx('бос емес'), past: tx('өтіп кеткен') }[s.state]
                return (
                  <button key={s.start} type="button" disabled={s.state !== 'free'} aria-pressed={!!on} aria-label={`${s.start}–${s.end}, ${why}`}
                    onClick={() => setSel(pickRange(slots, sel, i))}
                    className={`h-11 rounded-sm text-sm tabular-nums ${cls} disabled:cursor-not-allowed`}>{s.start}</button>
                )
              })}
            </div>
          )}

          {sel && (
            <Card className="grid gap-3 sticky bottom-[calc(72px+env(safe-area-inset-bottom))] shadow-pop">
              <p className="font-semibold tabular-nums">{r.name} · {fmtDate(date)} · {slots[sel[0]].start}–{slots[sel[1]].end}</p>
              {r.rules && !boss && (
                <label className="flex items-start gap-3 rounded-md bg-accent-soft/60 px-3 py-2 text-sm">
                  <input type="checkbox" checked={agree} onChange={(e) => setAgree(e.target.checked)} className="size-5 mt-0.5 accent-[var(--accent)] shrink-0" />
                  <span><b>{tx('Кабинет ережесі')}:</b> <span className="whitespace-pre-line">{r.rules}</span><span className="block text-xs text-muted mt-1">{tx('Ережемен келісемін')}</span></span>
                </label>
              )}
              <Field label={tx('Мақсаты')}>{(id) => <input id={id} value={purpose} maxLength={300} onChange={(e) => setPurpose(e.target.value)} className={inputCls} placeholder={tx('Волейбол жаттығуы, жоба кездесуі…')} />}</Field>
              {err && <p role="alert" className="text-sm text-danger">{err}</p>}
              <Button block loading={busy} onClick={submit}>{tx('Броньдау')}</Button>
              <p className="text-xs text-muted">{r.mode === 'open' || boss ? tx('Бронь бірден расталады.') : tx('Бронь жауапты мұғалім растаған соң жарамды болады.')}</p>
            </Card>
          )}
          {!sel && err && <p role="alert" className="text-sm text-danger">{err}</p>}
        </>
      )}

      {done && (
        <Sheet title={tx('Бронь жасалды')} onClose={() => setDone(null)}>
          <div className="grid gap-3 justify-items-center text-center">
            {done.pending ? <p className="font-semibold">{tx('Растау күтуде · {0}', done.code)}</p> : <Qr code={done.code} label={tx('Бронь')} />}
            <p className="text-sm text-muted max-w-[34ch]">{tx('Нөмір мен QR «Менің броньдарым» бөлімінде сақталады. Растау керек болса, жауапты кісінің шешімі хабарламаға келеді.')}</p>
            <Button kind="secondary" onClick={() => go('/bookings')}>{tx('Менің броньдарым')}</Button>
          </div>
        </Sheet>
      )}
    </div>
  )
}

const WHO = [['1', tx('Өзіме')], ['2', tx('2 адам')], ['group', tx('Топқа')], ['class', tx('Сыныпқа')]] as const
const DUR = [[60, tx('1 сағ')], [90, tx('1,5 сағ')], [120, tx('2 сағ')], [180, tx('3 сағ')]] as const

/** Find rooms free for a whole time range and book one right away. */
function FreeRooms({ rooms, boss, onBooked, onPick }: { rooms: Resource[]; boss: (r: Resource) => boolean
  onBooked: (x: { code: string; pending: boolean }) => void; onPick: (r: Resource, date: string) => void }) {
  const [open, setOpen] = useState(false)
  const [date, setDate] = useState(today())
  const [start, setStart] = useState('15:00')
  const [dur, setDur] = useState(120)
  const [who, setWho] = useState('1')
  const seats = who === '1' || who === '2' ? +who : null   // group or class takes the whole room
  const [used, setUsed] = useState<Record<string, number>>({})
  const [purpose, setPurpose] = useState('')
  const [found, setFound] = useState<Resource[] | null>(null)
  const [busy, setBusy] = useState(''), [err, setErr] = useState('')
  const end = addMinutes(start, dur)

  async function search() {
    setFound(null); setErr(''); setBusy('search')
    try {
      const cand = rooms.filter((r) => roomFits(r, [], start, end, boss(r)))
      // shortcut: two queries per room; fine for ~50 rooms, move to one RPC if it gets slow
      const ok = await Promise.all(cand.map(async (r) => {
        const [b, d] = await Promise.all([bookingsFor(r.id, date), roomDay(r.name, date)])
        const near = b.filter((x) => x.start_time.slice(0, 5) < end && x.end_time.slice(0, 5) > start)
        const n = near.reduce((a, x) => a + (x.seats ?? 0), 0)
        // shared seats may sit beside other shared seats up to capacity; a whole-room booking blocks everyone
        const blocking = seats ? b.filter((x) => x.seats == null) : b
        const fits = roomFits(r, [...blocking, ...d], start, end, boss(r)) && (!seats || !r.capacity || n + seats <= r.capacity)
        return fits ? [r, n] as const : null
      }))
      setUsed(Object.fromEntries(ok.filter((x) => !!x).map(([r, n]) => [r.id, n])))
      setFound(ok.flatMap((x) => (x ? [x[0]] : [])))
    } catch (e) { setErr(errText(e)) } finally { setBusy('') }
  }
  async function book(r: Resource) {
    if (r.rules && !boss(r)) return onPick(r, date)   // rules need the agreement step in the normal form
    if (purpose.trim().length < 3) return setErr(tx('Мақсатын жазыңыз'))
    setBusy(r.id); setErr('')
    try {
      const code = await createBooking(r.id, date, start, end, purpose, seats)
      onBooked({ code, pending: r.mode !== 'open' && !boss(r) }); setFound((f) => f?.filter((x) => x.id !== r.id) ?? null)
    } catch (e) { setErr(errText(e)) } finally { setBusy('') }
  }

  if (!open) return <Button kind="secondary" onClick={() => setOpen(true)}>{tx('Бос кабинет табу')}</Button>
  return (
    <Card className="grid gap-3">
      <h2 className="font-semibold">{tx('Бос кабинет табу')}</h2>
      <div className="grid grid-cols-2 gap-2">
        <Field label={tx('Күні')}>{(id) => <input id={id} type="date" min={today()} value={date} onChange={(e) => setDate(e.target.value)} className={inputCls} />}</Field>
        <Field label={tx('Басталуы')}>{(id) => <input id={id} type="time" step={300} value={start} onChange={(e) => setStart(e.target.value)} className={inputCls} />}</Field>
      </div>
      <Chips label={tx('Ұзақтығы')} value={String(dur)} onChange={(v) => setDur(+v)} items={DUR.map(([m, l]) => [String(m), l])} />
      <Chips label={tx('Кімге?')} value={who} onChange={(v) => { setWho(v); setFound(null) }} items={WHO.map(([k, l]) => [k, l])} />
      <p className="text-xs text-muted">{seats ? tx('1–2 адам: кабинетте басқалар отырса да орын алуға болады.') : tx('Топ пен сынып: кабинет толық бос болуы керек.')}</p>
      <Button loading={busy === 'search'} onClick={search}>{tx('Іздеу · {0}–{1}', start, end)}</Button>
      {found && (!found.length ? <p className="text-sm text-muted">{tx('Бұл уақытта бос кабинет жоқ.')}</p> : <>
        <Field label={tx('Мақсаты')}>{(id) => <input id={id} value={purpose} maxLength={300} onChange={(e) => setPurpose(e.target.value)} className={inputCls} placeholder={tx('Волейбол жаттығуы, жоба кездесуі…')} />}</Field>
        <ul className="grid gap-2">
          {found.map((r) => (
            <li key={r.id} className="flex items-center gap-3 rounded-md border border-line p-3">
              <span className="min-w-0 flex-1">
                <span className="block font-semibold">{r.name}{r.title && <span className="font-normal"> · {r.title}</span>}</span>
                <span className="block text-xs text-muted">{[used[r.id] ? tx('Қазір {0} адам отыр', used[r.id]) : tx('Толық бос'), r.capacity && tx('{0} орын', r.capacity), r.mode === 'request' && !boss(r) && tx('Өтінішпен'), r.rules && !boss(r) && tx('Ережесі бар')].filter(Boolean).join(' · ')}</span>
              </span>
              <Button kind="secondary" loading={busy === r.id} onClick={() => book(r)}>{tx('Брондау')}</Button>
            </li>
          ))}
        </ul>
      </>)}
      {err && <p role="alert" className="text-sm text-danger">{err}</p>}
    </Card>
  )
}
