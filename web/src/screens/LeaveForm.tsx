import { useState } from 'react'
import { createLeave, createLeaveFor, errText, getLeaveSettings, listPeople, listStaff } from '../lib/api'
import { iso } from '../lib/time'
import { useMe } from '../App'
import AbsenceForm from './AbsenceForm'
import { APPROVAL } from '../lib/leave'
import { Button, Card, Field, Icon, PageHead, Sheet, go, inputCls, useLoad } from '../components/ui'
import { tx } from '../lib/i18n'

export const LEAVE_CATEGORY: Record<string, string> = { illness: tx('Денсаулық (ауырып қалдым)'), family: tx('Отбасылық жағдай'), documents: tx('Құжат, ресми іс'), competition: tx('Жарыс, олимпиада'), other: tx('Басқа себеп') }
type Kind = 'outside' | 'lesson' | 'activity'
const KINDS: [Kind, string, string][] = [
  ['outside', tx('Сыртқа шығу'), tx('Лицей аумағынан белгілі уақытқа шығу. Алдымен сынып жетекшісі, кейін кезекші орынбасар шешеді.')],
  ['lesson', tx('Сабақтан'), tx('Бір сабақтан сұрану. Пән мұғалімі шешеді, сынып жетекшісі хабардар болады.')],
  ['activity', tx('Бастамадан'), tx('Олимпиада дайындығы, үйірме немесе курстан. Жауапты мұғалім мен жауапты оқушыға барады.')],
]

const pad = (n: number) => String(n).padStart(2, '0')
const localDT = (d: Date) => `${iso(d)}T${pad(d.getHours())}:${pad(d.getMinutes())}`

export default function LeaveForm() {
  const { me } = useMe()
  const staff = useLoad(listStaff, [])
  const isStaff = me.role !== 'student'
  // a teacher asks on a student's behalf: pick the student first
  const people = useLoad(() => (isStaff ? listPeople() : Promise.resolve([])), [isStaff])
  const rules = useLoad(getLeaveSettings, [])
  const [chosen, setChosen] = useState<string[]>([])
  const [failed, setFailed] = useState<[string, string][]>([])
  const [done, setDone] = useState(0)
  const [q, setQ] = useState('')
  const now = new Date(); now.setMinutes(Math.ceil(now.getMinutes() / 5) * 5, 0, 0)
  const [kind, setKind] = useState<Kind>('outside')
  const [from, setFrom] = useState(localDT(now))
  const [to, setTo] = useState(localDT(new Date(now.getTime() + 2 * 3600e3)))
  const [cat, setCat] = useState('documents')
  const [reason, setReason] = useState('')
  const [teacher, setTeacher] = useState('')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const [code, setCode] = useState('')

  const students = (people.data ?? []).filter((p) => p.role === 'student')
  const picked = chosen.map((id) => students.find((p) => p.id === id)).filter((p): p is (typeof students)[number] => !!p)
  const found = q.trim().length >= 2 ? students.filter((p) => !chosen.includes(p.id) && p.full_name.toLowerCase().includes(q.trim().toLowerCase())).slice(0, 8) : []
  const classNames = [...new Set(students.map((p) => p.class?.name).filter((n): n is string => !!n))].sort((a, b) => a.localeCompare(b, 'kk', { numeric: true }))
  const add = (ids: string[]) => { setChosen((c) => [...c, ...ids.filter((id) => !c.includes(id))]); setQ(''); setErr('') }
  const kinds = isStaff ? KINDS.filter(([k]) => k !== 'activity') : KINDS
  const st = rules.data
  const hm = (t: string | null) => (t ? t.slice(0, 5) : '')

  async function submit() {
    const s = new Date(from), e = new Date(to)
    if (!(e > s)) return setErr(tx('Қайту уақыты шығу уақытынан кейін болуы керек'))
    if (isStaff && !chosen.length) return setErr(tx('Оқушыны таңдаңыз'))
    if (kind === 'lesson' && !teacher) return setErr(tx('Пән мұғалімін таңдаңыз'))
    if (reason.trim().length < 5) return setErr(tx('Себебін қысқаша жазыңыз'))
    setBusy(true); setErr('')
    if (isStaff) {
      // one request per student: a weekly limit or a wrong time stops only that student
      const bad: [string, string][] = []; let n = 0, last = ''
      for (const p of picked) {
        try { last = await createLeaveFor(p.id, kind as 'outside' | 'lesson', s.toISOString(), e.toISOString(), cat, reason, kind === 'lesson' ? teacher : undefined); n++ }
        catch (x) { bad.push([p.full_name, errText(x)]) }
      }
      setBusy(false)
      if (!n) return setErr(bad[0] ? `${bad[0][0]}: ${bad[0][1]}` : '')
      setDone(n); setFailed(bad); setCode(last); return
    }
    try { setCode(await createLeave(kind as 'outside' | 'lesson', s.toISOString(), e.toISOString(), cat, reason, kind === 'lesson' ? teacher : undefined)) }
    catch (x) { setErr(errText(x)) } finally { setBusy(false) }
  }

  return (
    <div className="grid gap-4 pb-6">
      <PageHead title={isStaff ? tx('Оқушылар атынан рұқсат') : tx('Рұқсат сұрау')} back />
      {isStaff && (
        <Card className="grid gap-2">
          <p className="text-sm text-muted">{kind === 'lesson' || st?.approval === 'class_teacher'
            ? tx('Сынып жетекшісі, тәрбиеші, орынбасар немесе жатақхана меңгерушісі жазса, рұқсат бірден беріледі. Басқа мұғалімнің жазғаны ереже бойынша қаралады.')
            : tx('Мұғалім жазғанда рұқсат тіркеледі. Ереже бойынша сыртқа шығуды кезекші орынбасар растайды (орынбасардың өзі жазса, бірден беріледі).')}</p>
          <p className="text-sm text-muted">{tx('Бір оқушыны немесе бірнешеуін таңдаңыз: жарысқа, дайындыққа, сыртқа бірге шығатындар.')}</p>
          <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-2 items-end">
            <Field label={tx('Оқушы')}>{(id) => <input id={id} value={q} onChange={(e) => setQ(e.target.value)} placeholder={tx('Аты-жөнін жазыңыз')} className={inputCls} autoComplete="off" />}</Field>
            <select aria-label={tx('Сыныпты түгел қосу')} value="" onChange={(e) => add(students.filter((p) => p.class?.name === e.target.value).map((p) => p.id))} className={`${inputCls} w-auto`}>
              <option value="">{tx('+ Сынып')}</option>{classNames.map((n) => <option key={n} value={n}>{n}</option>)}
            </select>
          </div>
          {found.map((p) => (
            <button key={p.id} type="button" onClick={() => add([p.id])} className="text-left rounded-md px-3 py-2 hover:bg-surface-2 text-sm flex items-center gap-2"><Icon n="plus" size={14} className="text-accent" />{p.full_name} <span className="text-muted">{p.class?.name}</span></button>
          ))}
          {picked.length > 0 && (
            <div className="grid gap-2">
              <div className="flex items-center gap-2">
                <p className="text-sm font-semibold flex-1">{tx('Таңдалды: {0}', picked.length)}</p>
                <button type="button" onClick={() => setChosen([])} className="text-sm font-semibold text-accent">{tx('Тазалау')}</button>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {picked.map((p) => (
                  <span key={p.id} className="inline-flex items-center gap-1 h-8 pl-3 pr-1 rounded-full bg-accent-soft text-sm">
                    {p.full_name} <span className="text-muted text-xs">{p.class?.name}</span>
                    <button type="button" onClick={() => setChosen((c) => c.filter((x) => x !== p.id))} aria-label={tx('{0} — алып тастау', p.full_name)} className="size-7 grid place-items-center text-muted"><Icon n="x" size={14} /></button>
                  </span>
                ))}
              </div>
            </div>
          )}
        </Card>
      )}
      {!isStaff && st && (st.rules || st.out_from || st.out_to || st.week_limit) && (
        <Card className="grid gap-1.5 bg-accent-soft/50">
          <p className="font-semibold flex items-center gap-2"><Icon n="flag" size={16} className="text-accent" />{tx('Мектеп ережесі')}</p>
          {(st.out_from || st.out_to) && <p className="text-sm">{tx('Сыртқа шығу уақыты: {0}–{1}', hm(st.out_from) || '…', hm(st.out_to) || '…')}</p>}
          {st.week_limit && <p className="text-sm">{tx('Аптасына {0} реттен артық емес', st.week_limit)}</p>}
          {st.rules && <p className="text-sm whitespace-pre-line text-muted">{st.rules}</p>}
        </Card>
      )}
      <div role="radiogroup" aria-label={tx('Түрі')} className={`grid ${isStaff ? 'grid-cols-2' : 'grid-cols-3'} gap-1 bg-surface-2 rounded-md p-1`}>
        {kinds.map(([k, l]) => <button key={k} type="button" role="radio" aria-checked={kind === k} onClick={() => { setKind(k); setErr('') }}
          className={`h-10 rounded-sm text-sm font-semibold ${kind === k ? 'bg-surface shadow-card' : 'text-muted'}`}>{l}</button>)}
      </div>
      <p className="text-sm text-muted -mt-2">{kind === 'outside' && st?.approval && st.approval !== 'both' ? APPROVAL.find((a) => a[0] === st.approval)![2] : KINDS.find((k) => k[0] === kind)![2]}</p>

      {kind === 'activity' ? <Card><AbsenceForm onDone={() => go('/leaves')} /></Card> : (
        <Card className="grid gap-4">
          {kind === 'lesson' && (
            <Field label={tx('Пән мұғалімі')}>{(id) => <select id={id} value={teacher} onChange={(e) => setTeacher(e.target.value)} className={inputCls}>
              <option value="">{tx('Таңдаңыз')}</option>{(staff.data ?? []).map((s) => <option key={s.id} value={s.id}>{s.full_name}</option>)}</select>}</Field>
          )}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Field label={kind === 'outside' ? tx('Шығу уақыты') : tx('Басталуы')}>{(id) => <input id={id} type="datetime-local" value={from} onChange={(e) => setFrom(e.target.value)} className={inputCls} />}</Field>
            <Field label={kind === 'outside' ? tx('Қайту уақыты') : tx('Аяқталуы')}>{(id) => <input id={id} type="datetime-local" value={to} min={from} onChange={(e) => setTo(e.target.value)} className={inputCls} />}</Field>
          </div>
          <Field label={tx('Себеп')}>{(id) => <select id={id} value={cat} onChange={(e) => setCat(e.target.value)} className={inputCls}>{Object.entries(LEAVE_CATEGORY).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>}</Field>
          <Field label={tx('Толығырақ')}>{(id) => <textarea id={id} value={reason} maxLength={1000} onChange={(e) => setReason(e.target.value)} className={`${inputCls} h-24 py-2`} placeholder={kind === 'outside' ? tx('Қайда, кіммен барасыз') : tx('Неге сұранып тұрсыз')} />}</Field>
          {err && <p role="alert" className="text-sm text-danger">{err}</p>}
          <Button block loading={busy} onClick={submit}>{tx('Өтінішті жіберу')}</Button>
        </Card>
      )}

      {code && (
        <Sheet title={isStaff ? tx('Сақталды') : tx('Өтініш жіберілді')} onClose={() => go('/leaves')}>
          <div className="grid gap-3 justify-items-center text-center">
            <span className="size-14 rounded-full bg-accent-soft text-accent grid place-items-center"><Icon n="clock" size={28} /></span>
            {isStaff && <p className="font-semibold">{tx('{0} оқушыға сақталды', done)}</p>}
            <p className="text-sm text-muted max-w-[36ch]">{isStaff ? tx('Рұқсат берілсе, оқушыларға хабарлама барады, QR коды әрқайсысының «Рұқсаттарым» бөлімінде шығады.') : tx('Рұқсат берілгенде QR коды «Рұқсаттарым» бөлімінде шығады. Шешім хабарламаға келеді.')}</p>
            {failed.length > 0 && (
              <div className="w-full text-left rounded-md bg-danger-soft p-3 grid gap-1">
                <p className="text-sm font-semibold text-danger">{tx('Сақталмады: {0}', failed.length)}</p>
                {failed.map(([n, m]) => <p key={n} className="text-sm">{n} — {m}</p>)}
              </div>
            )}
            <Button kind="secondary" onClick={() => go('/leaves')}>{isStaff ? tx('Рұқсаттар') : tx('Рұқсаттарым')}</Button>
          </div>
        </Sheet>
      )}
    </div>
  )
}
