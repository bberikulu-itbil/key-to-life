import { useState } from 'react'
import {
  addAbsence, answerSwap, cancelOverride, coverDuty, dutyName, errText, listAbsences, listOverrides, proposeSwap, removeAbsence, setDutyRotation,
  type DutyOverride, type Me, type TeacherDuty,
} from '../lib/api'
import { addDays, fmtDate, isoDow, today } from '../lib/time'
import { tx } from '../lib/i18n'
import { fallsOn, onDuty, dutyWeek } from '../lib/duty'
import { Badge, Button, Card, Field, Icon, Sheet, inputCls, toast, useLoad } from './ui'

/** Night duty on a 3-week rotation, hand-overs between colleagues, covers set by a deputy, and «I'll be away». */

const DAYS = [tx('Дүйсенбі'), tx('Сейсенбі'), tx('Сәрсенбі'), tx('Бейсенбі'), tx('Жұма'), tx('Сенбі'), tx('Жексенбі')]
const short = (date: string) => `${DAYS[isoDow(date) - 1].slice(0, 2)} · ${fmtDate(date)}`

type Staff = { id: string; full_name: string }

/** The next nights, one person each, with hand-over and cover actions. */
export function NightPlan({ me, duties, start, nightStart, canEdit, staff, horizon = 21 }: {
  me: Me; duties: TeacherDuty[]; start: string; nightStart: string; canEdit: boolean; staff: Staff[]; horizon?: number
}) {
  const to = addDays(nightStart, horizon - 1)
  const ov = useLoad(() => listOverrides(nightStart, to), [nightStart, to])
  const [act, setAct] = useState<{ d: TeacherDuty; date: string; mode: 'swap' | 'cover' } | null>(null)
  const nights = Array.from({ length: horizon }, (_, i) => addDays(nightStart, i))
  const night = duties.filter((d) => d.kind === 'night')
  const list = ov.data ?? []
  const incoming = list.filter((o) => o.status === 'pending' && o.sub_user_id === me.id)

  const answer = async (o: DutyOverride, yes: boolean) => { try { await answerSwap(o.id, yes); toast(yes ? tx('Кезекшілік сізге ауысты') : tx('Бас тарттыңыз')); ov.reload() } catch (e) { toast(errText(e)) } }
  const cancel = async (o: DutyOverride) => { try { await cancelOverride(o.id); ov.reload() } catch (e) { toast(errText(e)) } }

  return (
    <>
      {incoming.map((o) => {
        const d = night.find((x) => x.id === o.duty_id)
        return (
          <Card key={o.id} className="bg-warning-soft grid gap-2">
            <p className="font-semibold">{tx('{0} сізге {1} кезекшілігін береді', o.requester?.full_name ?? '', short(o.on_date))}</p>
            {d && <p className="text-sm text-muted">{d.post}</p>}
            <div className="flex gap-2"><Button onClick={() => answer(o, true)}>{tx('Қабылдау')}</Button><Button kind="ghost" onClick={() => answer(o, false)}>{tx('Бас тарту')}</Button></div>
          </Card>
        )
      })}

      <h2 className="text-xs font-semibold uppercase tracking-wider text-muted mt-1">{tx('Алдағы түндер · {0}-апта қазір', dutyWeek(nightStart, start))}</h2>
      <Card className="p-0 divide-y divide-line">
        {nights.map((date, i) => {
          const ds = night.filter((d) => fallsOn(d, date, start))
          return (
            <div key={date} className={`flex items-center gap-3 px-4 py-2.5 ${i === 0 ? 'bg-accent-soft/50' : ''} ${isoDow(date) === 1 && i > 0 ? 'border-t-2 border-t-line' : ''}`}>
              <span className="w-24 shrink-0 text-sm tabular-nums"><span className="block font-semibold">{i === 0 ? tx('Бүгін түнде') : short(date)}</span>{i === 0 && <span className="block text-xs text-muted">{short(date)}</span>}</span>
              <div className="flex-1 min-w-0 grid gap-1">
                {!ds.length ? <span className="text-sm text-muted">{tx('Белгіленбеген')}</span> : ds.map((d) => {
                  const w = onDuty(d, date, list)
                  const mine = d.user_id === me.id
                  return (
                    <div key={d.id} className="flex items-center gap-2 flex-wrap">
                      <span className={`font-medium ${w.userId === me.id ? 'text-accent' : ''}`}>{w.name}</span>
                      {w.o?.status === 'active' && <Badge tone={w.o.kind === 'cover' ? 'warn' : 'accent'}>{w.o.kind === 'cover' ? tx('орнына · {0}', dutyName(d)) : tx('ауысты · {0}', dutyName(d))}</Badge>}
                      {w.o?.status === 'pending' && <Badge tone="muted">{tx('{0} күтуде', w.o.sub?.full_name ?? '')}</Badge>}
                      {!d.user_id && !w.o && <span className="text-xs text-muted">{tx('аккаунты жоқ')}</span>}
                      <span className="flex-1" />
                      {w.o && (w.o.requested_by === me.id || canEdit) && <button type="button" onClick={() => cancel(w.o!)} className="text-xs font-semibold text-muted underline">{tx('Болдырмау')}</button>}
                      {!w.o && mine && <button type="button" onClick={() => setAct({ d, date, mode: 'swap' })} className="h-8 px-3 rounded-full bg-surface-2 text-xs font-semibold text-accent">{tx('Ауысу')}</button>}
                      {!w.o && canEdit && <button type="button" onClick={() => setAct({ d, date, mode: 'cover' })} className="h-8 px-3 rounded-full bg-surface-2 text-xs font-semibold">{tx('Орнына қою')}</button>}
                    </div>
                  )
                })}
              </div>
            </div>
          )
        })}
      </Card>
      {act && <Sheet title={act.mode === 'swap' ? tx('Кезекшілікті беру · {0}', short(act.date)) : tx('Орнына қою · {0}', short(act.date))} onClose={() => setAct(null)}>
        <Assign mode={act.mode} d={act.d} date={act.date} staff={staff.filter((s) => s.id !== act.d.user_id)} onDone={() => { setAct(null); ov.reload() }} />
      </Sheet>}
    </>
  )
}

function Assign({ mode, d, date, staff, onDone }: { mode: 'swap' | 'cover'; d: TeacherDuty; date: string; staff: Staff[]; onDone: () => void }) {
  const [who, setWho] = useState('')
  const [busy, setBusy] = useState(false)
  const save = async () => {
    const acc = staff.find((s) => s.full_name === who.trim())
    if (mode === 'swap' && !acc) return toast(tx('Әріптесті тізімнен таңдаңыз'))
    if (who.trim().length < 2) return toast(tx('Кімді қоятыныңызды таңдаңыз'))
    setBusy(true)
    try {
      if (mode === 'swap') { await proposeSwap(d.id, date, acc!.id); toast(tx('Ұсыныс жіберілді. Әріптесіңіз қабылдаса, кезекшілік ауысады.')) }
      else { await coverDuty(d.id, date, acc?.id ?? null, acc ? '' : who.trim()); toast(tx('Тағайындалды')) }
      onDone()
    } catch (e) { toast(errText(e)) } finally { setBusy(false) }
  }
  return (
    <div className="grid gap-4">
      <p className="text-sm text-muted">{d.post} · {dutyName(d)}</p>
      <Field label={mode === 'swap' ? tx('Кімге бересіз?') : tx('Кім кезекші болады?')} hint={mode === 'swap' ? tx('Әріптесіңізге хабарлама барады; ол қабылдаса, кезекшілік ауысады.') : tx('Аккаунты жоқ болса, аты-жөнін жаза беріңіз.')}>
        {(id, h) => <><input id={id} aria-describedby={h} list="assign-staff" value={who} onChange={(e) => setWho(e.target.value)} className={inputCls} autoComplete="off" />
          <datalist id="assign-staff">{staff.map((s) => <option key={s.id} value={s.full_name} />)}</datalist></>}
      </Field>
      <Button block loading={busy} onClick={save}>{mode === 'swap' ? tx('Ұсыну') : tx('Тағайындау')}</Button>
    </div>
  )
}

/** Deputy: which week of the cycle is now. */
export function RotationWeek({ current, onDone }: { current: number; onDone: () => void }) {
  const set = async (w: number) => { try { await setDutyRotation(w); toast(tx('Сақталды')); onDone() } catch (e) { toast(errText(e)) } }
  return (
    <Card className="grid gap-2 @lg:flex @lg:items-center">
      <span className="text-sm font-semibold @lg:flex-1">{tx('Осы апта — кезектің қай аптасы?')}</span>
      <div role="radiogroup" aria-label={tx('Апта')} className="grid grid-cols-3 gap-1 bg-surface-2 rounded-md p-1">
        {[1, 2, 3].map((w) => <button key={w} type="button" role="radio" aria-checked={current === w} onClick={() => set(w)}
          className={`h-9 px-4 rounded-sm text-sm font-semibold ${current === w ? 'bg-surface shadow-card' : 'text-muted'}`}>{tx('{0}-апта', w)}</button>)}
      </div>
    </Card>
  )
}

/** «Мен болмаймын» and, for deputies, the duties that need someone else on those days. */
export function Absences({ me, duties, start, canEdit, staff }: { me: Me; duties: TeacherDuty[]; start: string; canEdit: boolean; staff: Staff[] }) {
  const t0 = today()
  const abs = useLoad(() => listAbsences(t0), [t0])
  const last = (abs.data ?? []).reduce((m, a) => (a.to_date > m ? a.to_date : m), t0)
  const ov = useLoad(() => listOverrides(t0, last), [t0, last])
  const [open, setOpen] = useState(false)
  const [cover, setCover] = useState<{ d: TeacherDuty; date: string } | null>(null)
  const list = (abs.data ?? []).filter((a) => canEdit || a.user_id === me.id)
  const remove = async (id: string) => { try { await removeAbsence(id); abs.reload() } catch (e) { toast(errText(e)) } }

  return (
    <>
      <Button kind="secondary" onClick={() => setOpen(true)}><Icon n="calendar" size={18} />{tx('Мен болмаймын')}</Button>
      {list.map((a) => {
        const hit: { d: TeacherDuty; date: string }[] = []
        for (let date = a.from_date > t0 ? a.from_date : t0; date <= a.to_date; date = addDays(date, 1))
          for (const d of duties) if (d.user_id === a.user_id && fallsOn(d, date, start)) hit.push({ d, date })
        return (
          <Card key={a.id} className="grid gap-2 border-l-4 border-l-warning">
            <div className="flex items-start gap-2">
              <div className="flex-1 min-w-0">
                <p className="font-semibold">{a.user?.full_name} · {fmtDate(a.from_date)}{a.to_date !== a.from_date ? `–${fmtDate(a.to_date)}` : ''}</p>
                {a.reason && <p className="text-sm text-muted">{a.reason}</p>}
              </div>
              {(a.user_id === me.id || canEdit) && <button type="button" onClick={() => remove(a.id)} aria-label={tx('Өшіру')} className="size-9 grid place-items-center text-muted"><Icon n="x" size={16} /></button>}
            </div>
            {!hit.length ? <p className="text-sm text-muted">{tx('Бұл күндері кезекшілігі жоқ.')}</p> : hit.map(({ d, date }) => {
              const w = onDuty(d, date, ov.data ?? [])
              const covered = w.o?.status === 'active'
              return (
                <div key={d.id + date} className="flex items-center gap-2 text-sm flex-wrap">
                  <span className="w-24 tabular-nums">{short(date)}</span>
                  <span className="font-medium">{d.kind === 'night' ? tx('Түнгі кезекші') : d.post}</span>
                  <span className="flex-1" />
                  {covered ? <Badge tone="ok">{tx('Орнына: {0}', w.name)}</Badge>
                    : canEdit ? <button type="button" onClick={() => setCover({ d, date })} className="h-8 px-3 rounded-full bg-accent text-on-accent text-xs font-semibold">{tx('Орнына қою')}</button>
                    : <Badge tone="warn">{tx('Орынбасар қояды')}</Badge>}
                </div>
              )
            })}
          </Card>
        )
      })}
      {open && <Sheet title={tx('Мен болмаймын')} onClose={() => setOpen(false)}><AwayForm onDone={() => { setOpen(false); abs.reload() }} /></Sheet>}
      {cover && <Sheet title={tx('Орнына қою · {0}', short(cover.date))} onClose={() => setCover(null)}>
        <Assign mode="cover" d={cover.d} date={cover.date} staff={staff.filter((s) => s.id !== cover.d.user_id)} onDone={() => { setCover(null); ov.reload() }} />
      </Sheet>}
    </>
  )
}

function AwayForm({ onDone }: { onDone: () => void }) {
  const [from, setFrom] = useState(today())
  const [to, setTo] = useState(today())
  const [reason, setReason] = useState('')
  const [busy, setBusy] = useState(false)
  const save = async () => {
    if (to < from) return toast(tx('Соңғы күн бірінші күннен кейін болуы керек'))
    setBusy(true)
    try { await addAbsence(from, to, reason); toast(tx('Орынбасарға хабарлама барды')); onDone() } catch (e) { toast(errText(e)) } finally { setBusy(false) }
  }
  return (
    <div className="grid gap-4">
      <div className="grid grid-cols-2 gap-3">
        <Field label={tx('Қай күннен')}>{(id) => <input id={id} type="date" value={from} min={today()} onChange={(e) => { setFrom(e.target.value); if (to < e.target.value) setTo(e.target.value) }} className={inputCls} />}</Field>
        <Field label={tx('Қай күнге дейін')}>{(id) => <input id={id} type="date" value={to} min={from} onChange={(e) => setTo(e.target.value)} className={inputCls} />}</Field>
      </div>
      <Field label={tx('Себебі (міндетті емес)')}>{(id) => <input id={id} value={reason} maxLength={300} onChange={(e) => setReason(e.target.value)} className={inputCls} placeholder={tx('Мысалы: семинар, ауырып қалдым')} />}</Field>
      <p className="text-xs text-muted">{tx('Орынбасарға хабарлама барады: ол сол күндердегі кезекшілігіңізге басқа мұғалімді қояды.')}</p>
      <Button block loading={busy} onClick={save}>{tx('Жіберу')}</Button>
    </div>
  )
}
