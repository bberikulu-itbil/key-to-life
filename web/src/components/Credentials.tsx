import { useState } from 'react'
import { errText, resetPassword } from '../lib/api'
import { Button, Card, Icon, toast } from './ui'
import { tx } from '../lib/i18n'

const copy = (t: string) => navigator.clipboard?.writeText(t).then(() => toast(tx('Көшірілді')), () => toast(tx('Көшіру мүмкін болмады — қолмен белгілеңіз')))

/** Login and a freshly made password, shown once: hand it to the person privately. */
export function CredentialsCard({ c }: { c: { full_name: string; iin: string; password: string } }) {
  return (
    <Card className="grid gap-2 bg-success-soft">
      <p className="font-semibold">{c.full_name}</p>
      <p className="text-sm">{tx('Кіру деректерін иесіне жеке беріңіз. Құпия сөз қайта көрсетілмейді.')}</p>
      <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 tabular-nums select-all">
        <dt className="text-muted">{tx('Логин (ЖСН)')}</dt><dd>{c.iin}</dd>
        <dt className="text-muted">{tx('Құпия сөз')}</dt><dd className="font-semibold text-lg">{c.password}</dd>
      </dl>
      <div><Button kind="secondary" onClick={() => copy(tx('ЖСН: {0}\nҚұпия сөз: {1}', c.iin, c.password))}>{tx('Көшіру')}</Button></div>
    </Card>
  )
}

/** «Жаңа құпия сөз беру»: asks once, then replaces the password and shows the new one. The old one stops working. */
export function ResetPassword({ userId }: { userId: string }) {
  const [step, setStep] = useState<'idle' | 'ask'>('idle')
  const [busy, setBusy] = useState(false)
  const [done, setDone] = useState<{ full_name: string; iin: string; password: string } | null>(null)
  if (done) return <CredentialsCard c={done} />
  if (step === 'idle') return <Button kind="secondary" onClick={() => setStep('ask')}><Icon n="lock" size={18} />{tx('Жаңа құпия сөз беру')}</Button>
  const go = async () => {
    setBusy(true)
    try { setDone(await resetPassword(userId)) } catch (e) { toast(errText(e)) } finally { setBusy(false) }
  }
  return (
    <Card className="grid gap-3">
      <p className="text-sm">{tx('Ескі құпия сөз бұдан былай жұмыс істемейді. Жаңасы бір рет көрсетіледі.')}</p>
      <div className="grid grid-cols-2 gap-2">
        <Button kind="ghost" onClick={() => setStep('idle')}>{tx('Болдырмау')}</Button>
        <Button loading={busy} onClick={go}>{tx('Ауыстыру')}</Button>
      </div>
    </Card>
  )
}
