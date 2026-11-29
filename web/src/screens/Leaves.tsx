import { useState } from 'react'
import { cancelLeave, decideLeave, errText, getLeaveSettings, listLeaves, setLeaveApproval, setLeaveSettings, type Leave, type LeaveApproval, type LeaveSettings, type LeaveStatus, type Me } from '../lib/api'
import { fmtDate, iso } from '../lib/time'
import { useMe } from '../App'
import { LEAVE_CATEGORY } from './LeaveForm'
import LivePass from '../components/LivePass'
import { StaffLeaveSection } from '../components/StaffLeave'
import { APPROVAL } from '../lib/leave'
import { Badge, Button, Card, Empty, ErrorBox, Field, PageHead, Sheet, Skeleton, go, inputCls, toast, useLoad, type Tone } from '../components/ui'
import { tx } from '../lib/i18n'

export const LEAVE_STATUS: Record<LeaveStatus, [string, Tone]> = {
  pending_class_teacher: [tx('Сынып жетекшісінде'), 'warn'], pending_deputy: [tx('Орынбасарда'), 'warn'], pending_teacher: [tx('Пән мұғалімінде'), 'warn'],
  approved: [tx('Рұқсат берілді'), 'ok'], rejected: [tx('Рұқсат берілмеді'), 'bad'], cancelled: [tx('Тоқтатылды'), 'muted'],
}
const t2 = (s: string) => new Date(s).toTimeString().slice(0, 5)
export const when = (l: Pick<Leave, 'starts_at' | 'ends_at'>) => {
  const a = new Date(l.starts_at), b = new Date(l.ends_at)
  return iso(a) === iso(b) ? `${fmtDate(iso(a))} · ${t2(l.starts_at)}–${t2(l.ends_at)}` : `${fmtDate(iso(a))} ${t2(l.starts_at)} – ${fmtDate(iso(b))} ${t2(l.ends_at)}`
}

/** Is this request waiting for *me*? Deputies may decide at any step. */
export const waitsForMe = (me: Me, l: Leave) =>
  l.status.startsWith('pending') && (me.role === 'deputy' || me.role === 'admin'
    || (l.status === 'pending_class_teacher' && l.class_teacher_id === me.id)
    || (l.status === 'pending_teacher' && l.teacher_id === me.id))

export default function Leaves() {
  const { me } = useMe()
  return me.role === 'student' ? <StudentLeaves /> : <StaffLeaves />
}

function LeaveCard({ l, children, showStudent }: { l: Leave; children?: React.ReactNode; showStudent?: boolean }) {
  return (
    <Card className="grid gap-2">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          {showStudent && <p className="font-semibold">{l.student.full_name} <span className="text-sm text-muted">{l.student.class?.name}</span></p>}
          <p className={showStudent ? 'text-sm' : 'font-semibold'}>{l.kind === 'outside' ? tx('Сыртқа шығу') : tx('Сабақтан · {0}', l.teacher?.full_name ?? '')}</p>
          <p className="text-sm text-muted tabular-nums">{when(l)}</p>
        </div>
        <Badge tone={LEAVE_STATUS[l.status][1]}>{LEAVE_STATUS[l.status][0]}</Badge>
      </div>
      <p className="text-sm break-words"><b>{LEAVE_CATEGORY[l.category]}:</b> {l.reason}</p>
      {l.created_by && l.created_by !== l.student_id && l.creator && <p className="text-sm text-muted">{tx('Оқушы атынан сұраған: {0}', l.creator.full_name)}</p>}
      {l.escalated && <p className="text-sm text-warning">{tx('Сынып жетекшісі уақытында жауап бермеді — орынбасарға өтті.')}</p>}
      {l.ct_opinion !== null && <p className="text-sm">{tx('Сынып жетекшісі:')}{' '}<b>{l.ct_opinion ? tx('келіседі') : tx('келіспейді')}</b>{l.ct_note && ` · «${l.ct_note}»`}</p>}
      {l.decision_note && <p className="text-sm text-muted">{l.decider?.full_name}: «{l.decision_note}»</p>}
      {children}
    </Card>
  )
}

function StudentLeaves() {
  const { me } = useMe()
  const { data, error, loading, reload } = useLoad(() => listLeaves({ student: me.id }), [me.id])
  const [qr, setQr] = useState<Leave | null>(null)
  const cancel = async (l: Leave) => { try { await cancelLeave(l.id); toast(tx('Өтініш тоқтатылды')); reload() } catch (e) { toast(errText(e)) } }
  const live = (l: Leave) => new Date(l.ends_at) > new Date()
  return (
    <div className="grid gap-3 pb-6">
      <PageHead title={tx('Рұқсаттарым')} back right={<Button kind="secondary" onClick={() => go('/leave/new')}>{tx('Сұрау')}</Button>} />
      {loading && !data ? <Skeleton /> : error ? <ErrorBox text={error} retry={reload} /> : !data?.length
        ? <Empty title={tx('Өтініш жоқ')} text={tx('Сыртқа шығу немесе сабақтан сұрану керек болса, осы жерден сұраңыз.')} action={<Button onClick={() => go('/leave/new')}>{tx('Рұқсат сұрау')}</Button>} />
        : data.map((l) => (
          <LeaveCard key={l.id} l={l}>
            {live(l) && (l.status === 'approved' || l.status.startsWith('pending')) && (
              <div className="flex gap-2 flex-wrap">
                {l.status === 'approved' && <Button onClick={() => setQr(l)}>{tx('QR көрсету')}</Button>}
                <Button kind="ghost" onClick={() => cancel(l)}>{tx('Тоқтату')}</Button>
              </div>
            )}
          </LeaveCard>
        ))}
      {qr && <LivePass l={qr} me={me} onClose={() => setQr(null)} />}
    </div>
  )
}

function StaffLeaves() {
  const { me, refreshBadge } = useMe()
  const now = new Date()
  const endOfDay = new Date(now); endOfDay.setHours(23, 59, 59)
  const pending = useLoad(() => listLeaves({ pending: true }), [])
  const today = useLoad(() => listLeaves({ since: now.toISOString(), until: endOfDay.toISOString() }), [])
  const [deciding, setDeciding] = useState<{ l: Leave; ok: boolean } | null>(null)
  const [rulesOpen, setRulesOpen] = useState(false)
  const [asking, setAsking] = useState(false)
  const settings = useLoad(getLeaveSettings, [])
  const ctFinal = settings.data?.approval === 'class_teacher'
  const mine = (pending.data ?? []).filter((l) => waitsForMe(me, l))
  const granted = (today.data ?? []).filter((l) => l.status === 'approved')

  return (
    <div className="grid gap-3 pb-6">
      <PageHead title={tx('Рұқсаттар')} back right={<Button kind="secondary" onClick={() => go('/v/')}>{tx('QR тексеру')}</Button>} />
      <div className="grid grid-cols-2 gap-2">
        <Button onClick={() => go('/leave/new')}>{tx('Оқушылар атынан')}</Button>
        <Button kind="secondary" onClick={() => setAsking(true)}>{tx('Өзім үшін')}</Button>
      </div>
      <button type="button" onClick={() => setRulesOpen(true)} className="justify-self-start text-sm font-semibold text-accent -mt-1">{tx('Рұқсат ережелері')} →</button>
      <StaffLeaveSection me={me} asking={asking} setAsking={setAsking} />
      <h2 className="text-xs font-semibold uppercase tracking-wider text-muted">{tx('Шешіміңізді күтуде · {0}', mine.length)}</h2>
      {pending.loading && !pending.data ? <Skeleton rows={2} /> : pending.error ? <ErrorBox text={pending.error} retry={pending.reload} />
        : !mine.length ? <Card><p className="text-sm text-muted">{tx('Күтіп тұрған өтініш жоқ.')}</p></Card>
        : mine.map((l) => {
          const ctStep = l.status === 'pending_class_teacher' && l.class_teacher_id === me.id && me.role !== 'deputy' && me.role !== 'admin' && !ctFinal
          const left = l.deadline_at ? Math.max(0, Math.round((new Date(l.deadline_at).getTime() - Date.now()) / 60000)) : null
          return (
            <LeaveCard key={l.id} l={l} showStudent>
              {ctStep && left !== null && <p className="text-sm text-warning">{tx('{0} минуттан кейін кезекші орынбасарға өтеді. Сіздің жауабыңыз орынбасарға бірге жіберіледі.', left)}</p>}
              <div className="flex gap-2 flex-wrap">
                <Button onClick={() => setDeciding({ l, ok: true })}>{ctStep ? tx('Келісемін') : tx('Рұқсат беру')}</Button>
                <Button kind="danger" onClick={() => setDeciding({ l, ok: false })}>{ctStep ? tx('Келіспеймін') : tx('Бермеу')}</Button>
              </div>
            </LeaveCard>
          )
        })}

      <h2 className="text-xs font-semibold uppercase tracking-wider text-muted mt-3">{tx('Бүгін рұқсат берілгендер · {0}', granted.length)}</h2>
      {today.loading && !today.data ? <Skeleton rows={2} /> : !granted.length ? <Card><p className="text-sm text-muted">{tx('Бүгін ешкімге рұқсат берілмеген.')}</p></Card> : (
        <Card className="p-0 divide-y divide-line">
          {granted.map((l) => {
            const active = new Date(l.starts_at) <= now && now <= new Date(l.ends_at)
            return (
              <div key={l.id} className="flex items-center gap-2 px-4 py-3">
                <div className="flex-1 min-w-0">
                  <p className="font-medium truncate">{l.student.full_name} <span className="text-sm text-muted">{l.student.class?.name}</span></p>
                  <p className="text-sm text-muted tabular-nums">{l.kind === 'outside' ? tx('Сыртта') : tx('Сабақтан')} · {when(l)} · {l.code}</p>
                </div>
                {l.category === 'illness' && <Badge tone="bad">{tx('Ауырып')}</Badge>}
                {active && <Badge tone="ok">{tx('Қазір')}</Badge>}
              </div>
            )
          })}
        </Card>
      )}

      {rulesOpen && <Sheet title={tx('Рұқсат ережелері')} onClose={() => setRulesOpen(false)}><Rules canEdit={me.role === 'deputy' || me.role === 'admin'} onDone={() => setRulesOpen(false)} /></Sheet>}
      {deciding && (
        <Sheet title={deciding.ok ? tx('Рұқсат беру') : tx('Бас тарту')} onClose={() => setDeciding(null)}>
          <Decide l={deciding.l} ok={deciding.ok} onDone={() => { setDeciding(null); pending.reload(); today.reload(); refreshBadge() }} />
        </Sheet>
      )}
    </div>
  )
}

function Decide({ l, ok, onDone }: { l: Leave; ok: boolean; onDone: () => void }) {
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)
  const go_ = async () => {
    if (!ok && note.trim().length < 3) return toast(tx('Себебін жазыңыз'))
    setBusy(true)
    try {
      const st = await decideLeave(l.id, ok, note)
      toast(st === 'pending_deputy' ? tx('Жауабыңыз орынбасарға жіберілді') : ok ? tx('Рұқсат берілді') : tx('Рұқсат берілмеді'))
      onDone()
    } catch (e) { toast(errText(e)) } finally { setBusy(false) }
  }
  return (
    <div className="grid gap-4">
      <p>{l.student.full_name} · <span className="tabular-nums">{when(l)}</span></p>
      <Field label={ok ? tx('Түсініктеме (міндетті емес)') : tx('Себебі')}>{(id) => <textarea id={id} value={note} onChange={(e) => setNote(e.target.value)} className={`${inputCls} h-24 py-2`} />}</Field>
      <Button block kind={ok ? 'primary' : 'danger'} loading={busy} onClick={go_}>{ok ? tx('Растау') : tx('Бас тарту')}</Button>
    </div>
  )
}

/** Deputies set the school's leave rules; everyone else reads them. */
function Rules({ canEdit, onDone }: { canEdit: boolean; onDone: () => void }) {
  const cur = useLoad(getLeaveSettings, [])
  const v: LeaveSettings = cur.data ?? { out_from: null, out_to: null, ct_minutes: 20, week_limit: null, rules: null }
  const [f, setF] = useState<{ from: string; to: string; minutes: string; limit: string; rules: string } | null>(null)
  const form = f ?? { from: v.out_from?.slice(0, 5) ?? '', to: v.out_to?.slice(0, 5) ?? '', minutes: String(v.ct_minutes), limit: v.week_limit ? String(v.week_limit) : '', rules: v.rules ?? '' }
  const set = (p: Partial<typeof form>) => setF({ ...form, ...p })
  const [busy, setBusy] = useState(false)
  const [mode, setMode] = useState<LeaveApproval | null>(null)
  const approval = mode ?? v.approval ?? 'both'
  if (cur.loading && !cur.data) return <Skeleton rows={3} />
  if (!canEdit) return (
    <div className="grid gap-2 text-sm">
      <p>{tx('Сыртқа шығуға кім рұқсат береді')}: <b>{APPROVAL.find((a) => a[0] === (v.approval ?? 'both'))![1]}</b></p>
      <p>{tx('Сыртқа шығу уақыты')}: <b>{v.out_from || v.out_to ? `${v.out_from?.slice(0, 5) ?? '…'}–${v.out_to?.slice(0, 5) ?? '…'}` : tx('шектелмеген')}</b></p>
      <p>{tx('Сынып жетекшісі жауап беретін уақыт')}: <b>{tx('{0} минут', v.ct_minutes)}</b></p>
      <p>{tx('Аптасына шектеу')}: <b>{v.week_limit ?? tx('жоқ')}</b></p>
      {v.rules && <p className="whitespace-pre-line text-muted">{v.rules}</p>}
      <p className="text-xs text-muted">{tx('Ережені директор орынбасарлары өзгертеді.')}</p>
    </div>
  )
  const save = async () => {
    const minutes = Number(form.minutes)
    if (!(minutes >= 5 && minutes <= 240)) return toast(tx('Жауап уақыты 5–240 минут болуы керек'))
    setBusy(true)
    try {
      await setLeaveSettings({ from: form.from, to: form.to, minutes, limit: form.limit ? Number(form.limit) : null, rules: form.rules })
      if (approval !== (v.approval ?? 'both')) await setLeaveApproval(approval)
      toast(tx('Сақталды')); onDone()
    }
    catch (e) { toast(errText(e)) } finally { setBusy(false) }
  }
  return (
    <div className="grid gap-3">
      <fieldset className="grid gap-2">
        <legend className="text-sm font-semibold mb-1">{tx('Сыртқа шығуға кім рұқсат береді')}</legend>
        {APPROVAL.map(([k, l, d]) => (
          <button key={k} type="button" role="radio" aria-checked={approval === k} onClick={() => setMode(k)}
            className={`text-left rounded-md border-2 px-3 py-2 grid gap-0.5 ${approval === k ? 'border-accent bg-accent-soft' : 'border-line'}`}>
            <span className="font-semibold text-sm">{l}</span><span className="text-xs text-muted">{d}</span>
          </button>
        ))}
        <p className="text-xs text-muted">{tx('Кез келген орынбасар кез келген кезеңде рұқсат бере алады. Мұғалім оқушы атынан жазғанда рұқсат тек тіркеледі: сынып жетекшісі жеткілікті болса, сынып жетекшісінің жазғаны бірден беріледі, әйтпесе орынбасардың растауын күтеді.')}</p>
      </fieldset>
      <div className="grid grid-cols-2 gap-3">
        <Field label={tx('Сыртқа шығу: бастап')}>{(id) => <input id={id} type="time" value={form.from} onChange={(e) => set({ from: e.target.value })} className={inputCls} />}</Field>
        <Field label={tx('Қайту: дейін')}>{(id) => <input id={id} type="time" value={form.to} onChange={(e) => set({ to: e.target.value })} className={inputCls} />}</Field>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <Field label={tx('Жетекші жауабы, минут')}>{(id) => <input id={id} type="number" min={5} max={240} value={form.minutes} onChange={(e) => set({ minutes: e.target.value })} className={inputCls} />}</Field>
        <Field label={tx('Аптасына шектеу')}>{(id) => <input id={id} type="number" min={1} max={21} value={form.limit} placeholder={tx('жоқ')} onChange={(e) => set({ limit: e.target.value })} className={inputCls} />}</Field>
      </div>
      <Field label={tx('Ереже мәтіні (оқушы өтініш алдында оқиды)')}>{(id) => <textarea id={id} value={form.rules} maxLength={3000} onChange={(e) => set({ rules: e.target.value })} className={`${inputCls} h-28 py-2`} />}</Field>
      <p className="text-xs text-muted">{tx('Уақытты бос қалдырсаңыз, шектелмейді. Ереже тек оқушының өз өтінішіне қолданылады; мұғалім оқушы атынан сұрағанда шектелмейді.')}</p>
      <Button block loading={busy} onClick={save}>{tx('Сақтау')}</Button>
    </div>
  )
}
