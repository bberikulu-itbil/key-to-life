import { useState } from 'react'
import { roadmapLink, errText } from '../lib/api'
import { tx } from '../lib/i18n'
import { inTelegram, openExternal } from '../lib/telegram'
import { Button, Card, Icon, PageHead, toast } from '../components/ui'

/** A class-management page that moved to RoadMap: opens the same page there, already signed in. */
export default function Moved({ path }: { path: string }) {
  const [busy, setBusy] = useState(false)
  const open = async () => {
    setBusy(true)
    const win = inTelegram ? null : window.open('', '_blank')  // opened on the tap, so it is not blocked as a pop-up
    try { openExternal(await roadmapLink(path), win) } catch (e) { win?.close(); toast(errText(e)) } finally { setBusy(false) }
  }
  return (
    <div className="grid gap-4">
      <PageHead title="RoadMap" />
      <Card className="p-5 grid gap-3 max-w-[520px]">
        <span className="size-12 rounded-[12px] bg-[#16264f] text-gold grid place-items-center"><Icon n="route" size={24} /></span>
        <p className="font-semibold">{tx('Сыныпты басқару RoadMap-қа көшті')}</p>
        <p className="text-sm text-muted">{tx('Сынып, анкета, күнтізбе, ресурстар және сынып кеңесі енді RoadMap сайтында. Ол сол логинмен, қайта кірусіз ашылады.')}</p>
        <Button kind="primary" loading={busy} onClick={open}>{tx('RoadMap-та ашу')}</Button>
      </Card>
    </div>
  )
}
