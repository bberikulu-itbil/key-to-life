import { useCallback, useEffect, useRef, useState } from 'react'
import type { Me } from '../lib/api'
import { currentStage, fieldOf, levelName, regOpen, spanOf, type Contest, type ContestData } from '../lib/contests'
import { fmtDate } from '../lib/time'
import { Button, Icon, go } from './ui'
import { tx } from '../lib/i18n'

const SHOW_MS = 7000

/** A cover: the uploaded picture, or the field's colour and emoji. */
export function ContestCover({ c, className = '', big }: { c: Pick<Contest, 'cover_url' | 'field' | 'title'>; className?: string; big?: boolean }) {
  const [, , emoji, hue] = fieldOf(c.field)
  if (c.cover_url) return <img src={c.cover_url} alt="" loading="lazy" className={`object-cover ${className}`} />
  return <span aria-hidden className={`grid place-items-center ${className}`} style={{ background: `linear-gradient(150deg, hsl(${hue} 75% 62%), hsl(${hue} 70% 38%))` }}>
    <span className={big ? 'text-[96px]' : 'text-3xl'}>{emoji}</span></span>
}

const seenKey = (me: Me) => `ll-contest-seen-${me.id}`
const readSeen = (me: Me): string[] => { try { return JSON.parse(localStorage.getItem(seenKey(me)) ?? '[]') } catch { return [] } }

export default function ContestStories({ me, d, items }: { me: Me; d: ContestData; items: Contest[] }) {
  const [seen, setSeen] = useState(() => readSeen(me))
  const [open, setOpen] = useState<number | null>(null)
  const markSeen = useCallback((id: string) => setSeen((s) => {
    if (s.includes(id)) return s
    const next = [...s, id].slice(-300)
    try { localStorage.setItem(seenKey(me), JSON.stringify(next)) } catch { /* private mode */ }
    return next
  }), [me])
  if (!items.length) return null
  return (
    <>
      <div className="flex gap-3 overflow-x-auto -mx-4 px-4 pb-1 [scrollbar-width:none]" role="list" aria-label={tx('Жарыстар')}>
        {items.map((c, i) => (
          <button key={c.id} type="button" role="listitem" onClick={() => setOpen(i)} className="shrink-0 w-[76px] grid justify-items-center gap-1 text-center">
            <span className="size-[72px] rounded-full p-[3px] grid" style={{ background: seen.includes(c.id) ? 'var(--border)' : regOpen(c) ? 'linear-gradient(45deg,#f5b730,#e2583e,#c03a8f)' : 'var(--accent)' }}>
              <span className="rounded-full border-2 border-surface overflow-hidden grid"><ContestCover c={c} className="size-full" /></span>
            </span>
            <span className="text-xs leading-tight line-clamp-2 break-words w-full">{c.title}</span>
          </button>
        ))}
      </div>
      {open !== null && <Viewer d={d} items={items} start={open} onSeen={markSeen} onClose={() => setOpen(null)} student={me.role === 'student'} />}
    </>
  )
}

function Viewer({ d, items, start, onSeen, onClose, student }: { d: ContestData; items: Contest[]; start: number; onSeen: (id: string) => void; onClose: () => void; student: boolean }) {
  const [i, setI] = useState(start)
  const [paused, setPaused] = useState(false)
  const t0 = useRef(Date.now())
  const [, tick] = useState(0)
  const c = items[i]
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches
  const next = useCallback(() => { if (i < items.length - 1) { setI(i + 1); t0.current = Date.now() } else onClose() }, [i, items.length, onClose])
  const prev = () => { if (i > 0) { setI(i - 1); t0.current = Date.now() } }
  useEffect(() => { onSeen(c.id) }, [c.id, onSeen])
  useEffect(() => {
    if (paused || reduce) return
    const h = setInterval(() => { if (Date.now() - t0.current >= SHOW_MS) next(); else tick((n) => n + 1) }, 100)
    return () => clearInterval(h)
  }, [paused, next, reduce])
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); if (e.key === 'ArrowRight') next(); if (e.key === 'ArrowLeft') prev() }
    addEventListener('keydown', k); return () => removeEventListener('keydown', k)
  })
  const pct = reduce ? 100 : Math.min(100, ((Date.now() - t0.current) / SHOW_MS) * 100)
  const st = d.stages.filter((s) => s.contest_id === c.id)
  const [from, to] = spanOf(c, st)
  const stage = currentStage(st)
  const [, field, emoji] = fieldOf(c.field)
  const level = levelName(c.level ?? stage?.level ?? null)
  const open = (q = '') => { onClose(); go(`/contest/${c.id}${q}`) }

  return (
    <div className="fixed inset-0 z-50 bg-black grid place-items-center" role="dialog" aria-modal="true" aria-label={tx('Жарыс: {0}', c.title)}>
      <div className="relative w-full max-w-[480px] h-dvh sm:h-[92dvh] sm:rounded-lg overflow-hidden bg-black text-white"
        onPointerDown={() => setPaused(true)} onPointerUp={() => setPaused(false)} onPointerLeave={() => setPaused(false)}>
        <ContestCover c={c} big className="absolute inset-0 size-full" />
        <span aria-hidden className="absolute inset-0 bg-[linear-gradient(180deg,rgba(0,0,0,.55)_0%,rgba(0,0,0,0)_22%,rgba(0,0,0,0)_40%,rgba(0,0,0,.85)_78%)]" />
        <div className="absolute inset-x-0 top-0 flex gap-1 p-3 pt-[max(12px,env(safe-area-inset-top))]">
          {items.map((x, k) => (
            <span key={x.id} className="h-1 flex-1 rounded-full bg-white/35 overflow-hidden"><span className="block h-full bg-white" style={{ width: `${k < i ? 100 : k === i ? pct : 0}%` }} /></span>
          ))}
        </div>
        <p className="absolute left-4 top-[max(28px,calc(env(safe-area-inset-top)+20px))] text-sm font-semibold">{emoji} {field}{level && ` · ${level}`}</p>
        <button type="button" onClick={onClose} aria-label={tx('Жабу')} className="absolute right-2 top-[max(16px,calc(env(safe-area-inset-top)+6px))] size-11 grid place-items-center"><Icon n="x" size={24} /></button>
        {/* tap zones: left third back, the rest forward */}
        <button type="button" aria-label={tx('Алдыңғы')} onClick={prev} className="absolute left-0 top-20 bottom-56 w-1/3" />
        <button type="button" aria-label={tx('Келесі')} onClick={next} className="absolute right-0 top-20 bottom-56 w-2/3" />
        <div className="absolute inset-x-0 bottom-0 p-5 pb-[max(20px,env(safe-area-inset-bottom))] grid gap-3">
          <div className="grid gap-1">
            {c.organizer && <p className="text-sm opacity-85">{c.organizer}</p>}
            <h2 className="text-[28px] font-bold leading-tight text-balance break-words">{c.title}</h2>
          </div>
          <div className="flex flex-wrap gap-1.5 text-sm">
            {from && <span className="rounded-full bg-white/18 backdrop-blur px-3 py-1 tabular-nums">{from === to || !to ? fmtDate(from) : `${fmtDate(from)} – ${fmtDate(to)}`}</span>}
            {stage && <span className="rounded-full bg-white/18 backdrop-blur px-3 py-1">{tx('Кезең')}: {stage.name}</span>}
            {regOpen(c) && c.reg_deadline && <span className="rounded-full bg-[#f5b730] text-[#16264f] font-semibold px-3 py-1">{tx('Тіркеу {0} дейін', fmtDate(c.reg_deadline))}</span>}
          </div>
          <div className="grid grid-cols-2 gap-2">
            {student && regOpen(c)
              ? <Button onClick={() => open('?apply=1')}>{tx('Қатысамын')}</Button>
              : null}
            <button type="button" onClick={() => open()} className={`h-12 rounded-md font-semibold bg-white text-[#16264f] ${student && regOpen(c) ? '' : 'col-span-2'}`}>{tx('Толығырақ')}</button>
          </div>
        </div>
      </div>
    </div>
  )
}
