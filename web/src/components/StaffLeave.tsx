import { useState } from 'react'
import { addAbsence, decideStaffAbsence, errText, listAbsences, removeAbsence, type Me, type StaffAbsence } from '../lib/api'
import { today } from '../lib/time'
import { absenceSpan } from '../lib/duty'
import { Badge, Button, Card, Field, Sheet, inputCls, toast, useLoad, type Tone } from './ui'
import { tx } from '../lib/i18n'

const STATUS: Record<StaffAbsence['status'], [string, Tone]> = {
  pending: [tx('Орынбасар қарауда'), 'warn'],
  approved: [tx('Рұқсат берілді'), 'ok'],
  declined: [tx('Рұқсат берілмеді'), 'bad'],
}
export const AbsenceStatus = ({ a }: { a: StaffAbsence }) => <Badge tone={STATUS[a.status][1]}>{STATUS[a.status][0]}</Badge>

/** A teacher asks for leave: whole days or a few hours. Deputies are notified. */
export function AwayForm({ onDone }: { onDone: () => void }) {
  const [hours, setHours] = useState(false)
  const [from, setFrom] = useState(today())
  const [to, setTo] = useState(today())
  const [t1, setT1] = useState('09:00')
  const [t2, setT2] = useState('12:00')
  const [reason, setReason] = useState('')
  const [busy, setBusy] = useState(false)
  const save = async () => {
    if (to < from) return toast(tx('Соңғы күн бірінші күннен кейін болуы керек'))
    if (hours && from === to && t2 <= t1) return toast(tx('Аяқталу уақыты басталудан кейін болуы керек'))
    setBusy(true)
    try { await addAbsence(from, hours ? from : to, reason, hours ? { from: t1, to: t2 } : undefined); toast(tx('Орынбасарға хабарлама барды')); onDone() }
    catch (e) { toast(errText(e)) } finally { setBusy(false) }
  }
  return (
    <div className="grid gap-4">
      <div role="radiogroup" aria-label={tx('Ұзақтығы')} className="grid grid-cols-2 gap-1 bg-surface-2 rounded-md p-1">
        {([[false, tx('Күні бойы')], [true, tx('Бірнеше сағат')]] as const).map(([v, l]) => (
          <button key={l} type="button" role="radio" aria-checked={hours === v} onClick={() => setHours(v)}
            className={`h-10 rounded-sm text-sm font-semibold ${hours === v ? 'bg-surface shadow-card' : 'text-muted'}`}>{l}</button>
        ))}
      </div>
      {hours ? (
        <div className="grid grid-cols-2 gap-3">
          <div className="col-span-2"><Field label={tx('Күні')}>{(id) => <input id={id} type="date" value={from} min={today()} onChange={(e) => { setFrom(e.target.value); setTo(e.target.value) }} className={inputCls} />}</Field></div>
          <Field label={tx('Басталуы')}>{(id) => <input id={id} type="time" value={t1} onChange={(e) => setT1(e.target.value)} className={inputCls} />}</Field>
          <Field label={tx('Аяқталуы')}>{(id) => <input id={id} type="time" value={t2} onChange={(e) => setT2(e.target.value)} className={inputCls} />}</Field>
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-3">
          <Field label={tx('Қай күннен')}>{(id) => <input id={id} type="date" value={from} min={today()} onChange={(e) => { setFrom(e.target.value); if (to < e.target.value) setTo(e.target.value) }} className={inputCls} />}</Field>
          <Field label={tx('Қай күнге дейін')}>{(id) => <input id={id} type="date" value={to} min={from} onChange={(e) => setTo(e.target.value)} className={inputCls} />}</Field>
        </div>
      )}
      <Field label={tx('Себебі')}>{(id) => <input id={id} value={reason} maxLength={300} onChange={(e) => setReason(e.target.value)} className={inputCls} placeholder={tx('Мысалы: семинар, ауырып қалдым')} />}</Field>
      <p className="text-xs text-muted">{tx('Орынбасарға хабарлама барады. Ол рұқсат береді және сол күндердегі кезекшілігіңізге басқа мұғалімді қояды.')}</p>
      <Button block loading={busy} onClick={save}>{tx('Жіберу')}</Button>
    </div>
  )
}

/** «Рұқсаттар» page for staff: my own requests and, for deputies, the teachers' requests to answer. */
export function StaffLeaveSection({ me, asking, setAsking }: { me: Me; asking: boolean; setAsking: (v: boolean) => void }) {
  const t0 = today()
  const list = useLoad(() => listAbsences(t0), [t0])
  const [decline, setDecline] = useState<StaffAbsence | null>(null)
  const isDeputy = me.role === 'deputy' || me.role === 'admin'
  const mine = (list.data ?? []).filter((a) => a.user_id === me.id)
  const waiting = isDeputy ? (list.data ?? []).filter((a) => a.status === 'pending' && a.user_id !== me.id) : []
  const decide = async (a: StaffAbsence, ok: boolean, note?: string) => {
    try { await decideStaffAbsence(a.id, ok, note); toast(ok ? tx('Рұқсат берілді') : tx('Жауап жіберілді')); setDecline(null); list.reload() } catch (e) { toast(errText(e)) }
  }
  const remove = async (a: StaffAbsence) => { try { await removeAbsence(a.id); list.reload() } catch (e) { toast(errText(e)) } }

  return (
    <>
      {waiting.length > 0 && (
        <>
          <h2 className="text-xs font-semibold uppercase tracking-wider text-muted">{tx('Мұғалімдердің өтініштері · {0}', waiting.length)}</h2>
          {waiting.map((a) => (
            <Card key={a.id} className="grid gap-2 border-l-4 border-l-warning">
              <p className="font-semibold">{a.user?.full_name}</p>
              <p className="text-sm tabular-nums">{absenceSpan(a)}</p>
              {a.reason && <p className="text-sm text-muted">{a.reason}</p>}
              <div className="flex gap-2 flex-wrap">
                <Button onClick={() => decide(a, true)}>{tx('Рұқсат беру')}</Button>
                <Button kind="danger" onClick={() => setDecline(a)}>{tx('Бермеу')}</Button>
              </div>
            </Card>
          ))}
        </>
      )}
      {mine.length > 0 && (
        <>
          <h2 className="text-xs font-semibold uppercase tracking-wider text-muted mt-1">{tx('Менің өтініштерім')}</h2>
          <Card className="p-0 divide-y divide-line">
            {mine.map((a) => (
              <div key={a.id} className="flex items-start gap-2 px-4 py-3">
                <div className="flex-1 min-w-0 grid gap-1">
                  <p className="font-medium tabular-nums">{absenceSpan(a)}</p>
                  {a.reason && <p className="text-sm text-muted">{a.reason}</p>}
                  {a.decision_note && <p className="text-sm">{a.decider?.full_name}: {a.decision_note}</p>}
                  <span><AbsenceStatus a={a} /></span>
                </div>
                {a.status === 'pending' && <Button kind="ghost" onClick={() => remove(a)}>{tx('Болдырмау')}</Button>}
              </div>
            ))}
          </Card>
        </>
      )}
      {asking && <Sheet title={tx('Өзім үшін рұқсат')} onClose={() => setAsking(false)}><AwayForm onDone={() => { setAsking(false); list.reload() }} /></Sheet>}
      {decline && <Sheet title={tx('Бас тарту')} onClose={() => setDecline(null)}><DeclineForm onSend={(n) => decide(decline, false, n)} /></Sheet>}
    </>
  )
}

function DeclineForm({ onSend }: { onSend: (note: string) => Promise<void> }) {
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)
  return (
    <div className="grid gap-4">
      <Field label={tx('Себебі (міндетті емес)')}>{(id) => <input id={id} value={note} maxLength={300} onChange={(e) => setNote(e.target.value)} className={inputCls} />}</Field>
      <Button kind="danger" block loading={busy} onClick={async () => { setBusy(true); await onSend(note); setBusy(false) }}>{tx('Бермеу')}</Button>
    </div>
  )
}
