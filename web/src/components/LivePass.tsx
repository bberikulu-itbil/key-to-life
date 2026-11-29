import { useEffect, useState } from 'react'
import QRCode from 'qrcode'
import type { Leave, Me } from '../lib/api'
import { fmtDate } from '../lib/time'
import { tx } from '../lib/i18n'
import Avatar from './Avatar'
import { verifyUrl } from './Qr'
import { Icon } from './ui'

/** The student's leave pass, shown to the duty teacher. It is alive on purpose: a seconds clock, a sheen running
 *  across the card, a turning ring round the photo and the QR. A screenshot or a photo of someone else's pass stands
 *  still; the duty teacher scans the QR, which opens the check page with the student's photo from the server. */

const hm = (d: Date) => d.toTimeString().slice(0, 5)
const left = (ms: number) => {
  const m = Math.max(0, Math.round(ms / 60000))
  return m >= 60 ? tx('{0} сағ {1} мин', Math.floor(m / 60), m % 60) : tx('{0} мин', m)
}

export default function LivePass({ l, me, onClose }: { l: Leave; me: Me; onClose: () => void }) {
  const [now, setNow] = useState(() => new Date())
  const [svg, setSvg] = useState('')
  useEffect(() => { const t = setInterval(() => setNow(new Date()), 1000); return () => clearInterval(t) }, [])
  useEffect(() => { QRCode.toString(verifyUrl(l.code), { type: 'svg', margin: 1, color: { dark: '#000000', light: '#ffffff' } }).then(setSvg) }, [l.code])
  // keep the screen on while the pass is open (where the browser allows it)
  useEffect(() => {
    let lock: { release: () => Promise<void> } | null = null
    const nav = navigator as Navigator & { wakeLock?: { request: (t: 'screen') => Promise<{ release: () => Promise<void> }> } }
    nav.wakeLock?.request('screen').then((x) => { lock = x }, () => {})
    return () => { lock?.release().catch(() => {}) }
  }, [])
  useEffect(() => { const k = (e: KeyboardEvent) => e.key === 'Escape' && onClose(); addEventListener('keydown', k); return () => removeEventListener('keydown', k) }, [onClose])

  const start = new Date(l.starts_at), end = new Date(l.ends_at)
  const state: 'early' | 'live' | 'over' = now < new Date(start.getTime() - 15 * 60000) ? 'early' : now > end ? 'over' : 'live'
  const live = state === 'live'
  const sameDay = start.toDateString() === end.toDateString()
  const status = live
    ? { text: tx('Жарамды · қайтуға {0} қалды', left(end.getTime() - now.getTime())), dot: 'bg-emerald-400', chip: 'bg-emerald-400/15 text-emerald-200' }
    : state === 'early'
      ? { text: tx('{0} басталады', `${fmtDate(l.starts_at.slice(0, 10))} ${hm(start)}`), dot: 'bg-amber-300', chip: 'bg-amber-300/15 text-amber-100' }
      : { text: tx('Мерзімі өтті'), dot: 'bg-white/50', chip: 'bg-white/10 text-white/70' }

  return (
    <div role="dialog" aria-modal="true" aria-label={tx('Рұқсат QR')} className="fixed inset-0 z-50 overflow-y-auto bg-[#0b1430] text-white">
      {/* slow drifting glow behind the card */}
      <div aria-hidden className="pointer-events-none fixed -top-24 -left-24 size-80 rounded-full bg-[var(--gold)]/20 blur-3xl pass-drift" />
      <div aria-hidden className="pointer-events-none fixed -bottom-32 -right-24 size-96 rounded-full bg-sky-400/15 blur-3xl pass-drift" style={{ animationDelay: '-3s' }} />

      <div className="relative mx-auto max-w-sm min-h-full px-4 pt-[max(16px,env(safe-area-inset-top))] pb-[max(24px,env(safe-area-inset-bottom))] grid content-start gap-4">
        <div className="flex items-center justify-between">
          <p className="text-sm font-semibold tracking-wide text-white/70">{tx('Рұқсат')}</p>
          <button type="button" onClick={onClose} aria-label={tx('Жабу')} className="size-11 grid place-items-center rounded-full bg-white/10 hover:bg-white/20"><Icon n="x" size={20} /></button>
        </div>

        <article className="relative overflow-hidden rounded-[28px] bg-gradient-to-b from-[#1b2f63] to-[#121f45] ring-1 ring-white/10 shadow-2xl">
          {/* the sheen: a light band that keeps crossing the card */}
          {live && <div aria-hidden className="pointer-events-none absolute inset-y-0 left-0 w-1/3 bg-gradient-to-r from-transparent via-white/15 to-transparent pass-sheen" />}

          <header className="relative px-5 pt-5 flex items-center gap-2.5">
            <img src={`${import.meta.env.BASE_URL}logo-192.png`} alt="" className="size-9 rounded-[10px] ring-1 ring-[var(--gold)]/60" />
            <p className="text-[11px] font-bold tracking-[0.18em] text-[var(--gold)]">{tx('БІЛІМ-ИННОВАЦИЯ ЛИЦЕЙІ')}</p>
          </header>

          <div className="relative px-5 pt-4 flex items-end justify-between gap-3">
            <div>
              <p className="text-[11px] uppercase tracking-widest text-white/50">{tx('Қазір')}</p>
              <p className="text-4xl font-extrabold tabular-nums leading-none" aria-live="off">{now.toTimeString().slice(0, 8)}</p>
            </div>
            <span className={`inline-flex items-center gap-2 rounded-full px-3 py-1.5 text-xs font-semibold ${status.chip}`}>
              <span className="relative flex size-2.5">
                {live && <span className={`absolute inset-0 rounded-full ${status.dot} pass-ping`} />}
                <span className={`relative size-2.5 rounded-full ${status.dot}`} />
              </span>
              {status.text}
            </span>
          </div>

          <div className="relative px-5 pt-6 flex items-center gap-4">
            {/* a turning ring round the photo */}
            <div className="relative size-[104px] shrink-0 grid place-items-center">
              <div aria-hidden className={`absolute inset-0 rounded-full ${live ? 'pass-spin' : ''}`}
                style={{ background: live ? 'conic-gradient(from 0deg, var(--gold), #7dd3fc, #34d399, var(--gold))' : 'rgba(255,255,255,.2)' }} />
              <div className="relative rounded-full ring-4 ring-[#16264f] bg-[#16264f]"><Avatar name={me.full_name} photo={me.photo} size={92} /></div>
            </div>
            <div className="min-w-0">
              <p className="text-xl font-bold leading-tight break-words">{me.full_name}</p>
              {me.class && <p className="text-sm text-white/70">{tx('{0} сынып', me.class.name)}</p>}
              <p className="mt-1.5 inline-flex rounded-md bg-white/10 px-2 py-0.5 text-xs font-semibold">{l.kind === 'outside' ? tx('Сыртқа шығу') : tx('Сабақтан · {0}', l.teacher?.full_name ?? '')}</p>
            </div>
          </div>

          <div className="relative mx-5 mt-5 grid grid-cols-2 rounded-2xl bg-white/5 ring-1 ring-white/10 text-center">
            <div className="py-3 border-r border-white/10">
              <p className="text-[11px] uppercase tracking-widest text-white/50">{l.kind === 'outside' ? tx('Шығу') : tx('Басталуы')}</p>
              <p className="text-2xl font-bold tabular-nums">{hm(start)}</p>
              <p className="text-xs text-white/60">{fmtDate(l.starts_at.slice(0, 10))}</p>
            </div>
            <div className="py-3">
              <p className="text-[11px] uppercase tracking-widest text-white/50">{l.kind === 'outside' ? tx('Қайту') : tx('Аяқталуы')}</p>
              <p className="text-2xl font-bold tabular-nums">{hm(end)}</p>
              <p className="text-xs text-white/60">{sameDay ? tx('сол күні') : fmtDate(l.ends_at.slice(0, 10))}</p>
            </div>
          </div>

          {/* the QR inside a turning frame; the frame sits outside the code's quiet zone so scanning is unaffected */}
          <div className="relative px-5 pt-6 pb-2 grid justify-items-center">
            <div className="relative p-[5px] rounded-[22px] overflow-hidden">
              <div aria-hidden className={`absolute -inset-1/2 ${live ? 'pass-spin' : ''}`}
                style={{ background: live ? 'conic-gradient(from 0deg, transparent 0 60%, var(--gold) 75%, #7dd3fc 85%, transparent 100%)' : 'transparent' }} />
              <div role="img" aria-label={tx('{0} QR коды', tx('Рұқсат'))}
                className={`relative w-56 aspect-square rounded-[18px] bg-white p-2.5 [&_svg]:w-full [&_svg]:h-full ${live ? '' : 'opacity-40 grayscale'}`}
                dangerouslySetInnerHTML={{ __html: svg }} />
            </div>
            <p className="mt-3 text-xl font-bold tracking-[0.25em] tabular-nums select-all">{l.code}</p>
          </div>

          <footer className="relative mt-3 px-5 py-4 border-t border-dashed border-white/15 grid gap-1">
            {l.decider && <p className="text-xs text-white/60">{tx('Рұқсат берген: {0}', l.decider.full_name)}</p>}
            <p className="text-xs text-white/60">{tx('Кезекшіге көрсетіңіз. Сағат жүріп, жарық жолақ қозғалып тұрса — бұл нағыз рұқсат, скриншот емес.')}</p>
          </footer>
        </article>
      </div>
    </div>
  )
}
