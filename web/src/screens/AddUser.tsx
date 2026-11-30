import { useState, type FormEvent } from 'react'
import { DEPUTY_LABEL, addUser, errText, listClasses, type DeputyKind, type Role } from '../lib/api'
import { CredentialsCard } from '../components/Credentials'
import { useMe } from '../App'
import { Button, Card, Field, inputCls, useLoad } from '../components/ui'
import { tx } from '../lib/i18n'

type Pick = 'student' | 'teacher' | 'deputy_academic' | 'deputy_upbringing'
const ROLES: [Pick, string][] = [['student', tx('Оқушы')], ['teacher', tx('Мұғалім')], ['deputy_academic', DEPUTY_LABEL.academic], ['deputy_upbringing', DEPUTY_LABEL.upbringing]]

export default function AddUser() {
  const { me } = useMe()
  const deputy = me.role === 'deputy' || me.role === 'admin'
  const classes = useLoad(listClasses, [])
  const myClasses = (classes.data ?? []).filter((c) => deputy || c.teacher_id === me.id)
  const [f, setF] = useState({ full_name: '', iin: '', role: 'student' as Pick, class_id: '', title: '' })
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const [done, setDone] = useState<{ full_name: string; iin: string; password: string } | null>(null)

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (f.full_name.trim().length < 2) return setErr(tx('Аты-жөнін жазыңыз'))
    if (!/^\d{12}$/.test(f.iin)) return setErr(tx('ЖСН 12 саннан тұрады'))
    const class_id = f.class_id || myClasses[0]?.id
    if (f.role === 'student' && !class_id) return setErr(tx('Сыныпты таңдаңыз'))
    setBusy(true); setErr('')
    const deputyKind: DeputyKind | undefined = f.role === 'deputy_academic' ? 'academic' : f.role === 'deputy_upbringing' ? 'upbringing' : undefined
    const role: Role = deputyKind ? 'deputy' : f.role as Role
    try { setDone(await addUser({ ...f, role, deputy_kind: deputyKind, class_id })); setF({ ...f, full_name: '', iin: '' }) } catch (x) { setErr(errText(x)) } finally { setBusy(false) }
  }

  if (done) return (
    <div className="grid gap-4">
      <CredentialsCard c={done} />
      <Button kind="ghost" onClick={() => setDone(null)}>{tx('Тағы біреуін қосу')}</Button>
    </div>
  )
  if (!deputy && classes.data && !myClasses.length) return <Card><p className="text-sm">{tx('Оқушыны сынып жетекшісі өз сыныбына қосады. Сізге сынып бекітілмеген: орынбасарға жазыңыз.')}</p></Card>

  return (
    <form onSubmit={submit} noValidate className="grid gap-4">
      {deputy && (
        <Field label={tx('Рөлі')}>
          {(id) => <select id={id} value={f.role} onChange={(e) => setF({ ...f, role: e.target.value as Pick })} className={inputCls}>
            {ROLES.filter(([k]) => me.role === 'admin' || !k.startsWith('deputy')).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>}
        </Field>
      )}
      <Field label={tx('Аты-жөні')}>{(id) => <input id={id} value={f.full_name} onChange={(e) => setF({ ...f, full_name: e.target.value })} className={inputCls} placeholder={tx('Тегі Аты')} />}</Field>
      <Field label={tx('ЖСН')} hint={tx('Кіру логині болады. Басқа пайдаланушыларға көрінбейді.')}>
        {(id, d) => <input id={id} aria-describedby={d} inputMode="numeric" maxLength={12} value={f.iin} onChange={(e) => setF({ ...f, iin: e.target.value.replace(/\D/g, '') })} className={`${inputCls} tabular-nums`} />}
      </Field>
      {f.role === 'student' ? (
        <Field label={tx('Сыныбы')}>
          {(id) => <select id={id} value={f.class_id || myClasses[0]?.id || ''} onChange={(e) => setF({ ...f, class_id: e.target.value })} className={inputCls}>
            {myClasses.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select>}
        </Field>
      ) : (
        <Field label={tx('Лауазымы / пәні')}>{(id) => <input id={id} value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} className={inputCls} placeholder={tx('Физика пәнінің мұғалімі')} />}</Field>
      )}
      {err && <p role="alert" className="text-sm text-danger">{err}</p>}
      <Button type="submit" block loading={busy}>{tx('Тіркеу және құпия сөз жасау')}</Button>
    </form>
  )
}
