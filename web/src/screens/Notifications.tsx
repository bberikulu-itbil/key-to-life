import { useEffect, useRef, useState } from 'react'
import { errText, listNotifications, markNoticesRead, noticeDone, photoUrl, submitBookingReport, supabase, uploadPhoto, type Notice, type NoticeAction } from '../lib/api'
import { noticeGroup } from '../lib/notices'
import { useMe } from '../App'
import { Empty, ErrorBox, Icon, Skeleton, go, toast, useLoad } from '../components/ui'
import { fmtDate, iso } from '../lib/time'
import { tx, txTitle } from '../lib/i18n'

// functions a notification button may call; anything else in the data is ignored
const ALLOWED_RPC = new Set(['decide_leave'])
const hhmm = (s: string) => new Date(s).toLocaleTimeString('kk-KZ', { hour: '2-digit', minute: '2-digit' })

/** A notification chat, like a bot account: coloured header, messages as bubbles grouped by day, buttons inside the message. */
export default function Notifications({ group }: { group?: string }) {
  const { me, refreshBadge } = useMe()
  const all = useLoad(listNotifications, [])
  const { error, loading, reload } = all
  const data = group ? all.data?.filter((n) => noticeGroup(n).key === group) : all.data
  const g = data?.[0] ? noticeGroup(data[0]) : { label: 'Key To Life', icon: 'bell', color: '#16264f' }
  const end = useRef<HTMLDivElement>(null)
  // mark this chat's notices as read once they are on screen; unread dots stay for this visit
  useEffect(() => {
    const ids = (data ?? []).filter((n) => !n.read_at).map((n) => n.id)
    if (ids.length) markNoticesRead(ids).then(refreshBadge)
    end.current?.scrollIntoView({ block: 'end' })
  }, [all.data, group]) // eslint-disable-line react-hooks/exhaustive-deps

  // oldest first, as in a chat
  const list = [...(data ?? [])].reverse()
  let day = ''

  return (
    <div className="grid gap-3 pb-6">
      <header className="sticky top-0 z-10 -mx-4 px-4 py-2.5 flex items-center gap-3 bg-bg/90 backdrop-blur border-b border-line">
        <button type="button" onClick={() => history.back()} aria-label={tx('Артқа')} className="size-10 -ml-2 grid place-items-center"><Icon n="back" /></button>
        <span className="size-10 rounded-full grid place-items-center text-white shrink-0" style={{ background: g.color }}><Icon n={g.icon} size={20} /></span>
        <span className="min-w-0"><span className="block font-semibold truncate">{g.label}</span><span className="block text-xs text-muted">{tx('Жүйелік чат')}</span></span>
      </header>
      {loading && !data ? <Skeleton /> : error ? <ErrorBox text={error} retry={reload} />
        : !list.length ? <Empty icon="bell" title={tx('Хабарлама жоқ')} text={tx('Ұсыныстарыңыз расталғанда, рұқсат берілгенде немесе орын босағанда осында жазамыз.')} />
        : (
          <div className="grid gap-2">
            {list.map((n) => {
              const d = iso(new Date(n.created_at))
              const sep = d !== day ? (day = d) : null
              return (
                <div key={n.id} className="grid gap-2">
                  {sep && <p className="justify-self-center text-xs text-muted bg-surface-2 rounded-full px-3 py-1">{fmtDate(sep)}</p>}
                  <Bubble n={n} color={g.color} icon={g.icon} meId={me.id} onChange={reload} />
                </div>
              )
            })}
            <div ref={end} />
          </div>
        )}
    </div>
  )
}

function Bubble({ n, color, icon, meId, onChange }: { n: Notice; color: string; icon: string; meId: string; onChange: () => void }) {
  const [busy, setBusy] = useState('')
  const [done, setDone] = useState(n.done_label ?? null)
  const file = useRef<HTMLInputElement>(null)
  const photoRef = useRef('')
  const acts = (n.actions ?? []).filter((a) => a.kind !== 'rpc' || ALLOWED_RPC.has(a.fn))
  const finish = async (label: string) => { setDone(label); try { await noticeDone(n.id, label) } catch { /* the result is shown anyway */ } onChange() }

  const run = async (a: NoticeAction) => {
    if (a.kind === 'link') return go(a.to)
    if (a.kind === 'photo') { photoRef.current = a.ref; return file.current?.click() }
    setBusy(a.label)
    try { const { error } = await supabase.rpc(a.fn, a.args); if (error) throw new Error(error.message); toast(tx('Орындалды')); await finish(a.label) }
    catch (e) { const m = errText(e); toast(m); if (m.includes('шешіліп қойған')) await finish(tx('Бұрын шешілген')) } finally { setBusy('') }
  }
  const sendPhoto = async (f?: File) => {
    if (!f) return
    const [kind, id] = photoRef.current.split(':')
    setBusy('photo')
    try {
      const path = await uploadPhoto(`${meId}/report`, f)
      if (kind === 'booking') await submitBookingReport(id, path)
      toast(tx('Фото есеп жіберілді')); await finish(tx('Фото жіберілді'))
    } catch (e) { toast(errText(e)) } finally { setBusy('') }
  }

  return (
    <div className="flex gap-2 items-end max-w-[92%]">
      <span className="size-7 rounded-full shrink-0 grid place-items-center text-white" style={{ background: color }} aria-hidden><Icon n={icon} size={14} /></span>
      <div className={`rounded-2xl rounded-bl-md bg-surface shadow-card overflow-hidden min-w-0 ${n.read_at ? '' : 'ring-2 ring-accent/30'}`}>
        {n.photo && <img src={photoUrl(n.photo)} alt="" loading="lazy" className="w-full max-h-80 object-cover bg-surface-2" />}
        <div className="px-3.5 pt-2.5 pb-2 grid gap-0.5">
          <p className="font-semibold leading-snug">{txTitle(n.title)}</p>
          {n.body && <p className="text-[15px] break-words whitespace-pre-line">{n.body}</p>}
          <p className="text-[11px] text-muted justify-self-end tabular-nums">{hhmm(n.created_at)}</p>
        </div>
        {done ? (
          <p className="border-t border-line px-3.5 py-2 text-sm font-semibold flex items-center gap-1.5" style={{ color }}><Icon n="check" size={16} />{done}</p>
        ) : acts.length > 0 ? (
          <div className="border-t border-line grid grid-flow-col auto-cols-fr divide-x divide-line">
            {acts.map((a) => (
              <button key={a.label} type="button" disabled={!!busy} onClick={() => run(a)} className="min-h-11 px-3 text-sm font-semibold inline-flex items-center justify-center gap-1.5 disabled:opacity-50" style={{ color }}>
                {a.kind === 'photo' && <Icon n="image" size={16} />}{busy === a.label || (a.kind === 'photo' && busy === 'photo') ? '…' : txTitle(a.label)}
              </button>
            ))}
          </div>
        ) : n.link ? (
          <a href={`#${n.link}`} className="border-t border-line min-h-11 px-3.5 text-sm font-semibold flex items-center justify-between" style={{ color }}>{tx('Ашу')}<Icon n="chev" size={16} /></a>
        ) : null}
        <input ref={file} type="file" accept="image/*" capture="environment" className="sr-only" onChange={(e) => { sendPhoto(e.target.files?.[0]); e.target.value = '' }} />
      </div>
    </div>
  )
}
