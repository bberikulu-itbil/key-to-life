import { useCallback, useEffect, useRef, useState } from 'react'
import { errText, joinActivity, likePost, photoUrl, type Me } from '../lib/api'
import { currentStage, levelName, regOpen, spanOf, type ContestData } from '../lib/contests'
import { likeStory, loadLikes, type Likes, type Ring, type StoryItem } from '../lib/stories'
import { TYPE_LABEL, chatTime, fmtDate, scheduleLabel } from '../lib/time'
import { ActivityAvatar } from './ActivityProfile'
import { ContestCover, FieldIcon } from './ContestArt'
import { Icon, go, toast } from './ui'
import { tx } from '../lib/i18n'

const SHOW_MS = 7000
const GRADIENT = 'linear-gradient(45deg,#f5b730,#e2583e,#c03a8f)'
const GREEN = '#1fbf5a'
/** Inside the school: our own contests and school-level ones, initiatives, the school's announcements. Shown with a green ring, like Close Friends. */
const internal = (x: StoryItem) => x.kind !== 'contest' || x.c.kind === 'own' || x.c.level === 'school' || !!x.c.per_class
const seenKey = (me: Me) => `ll-story-seen-${me.id}`
const readSeen = (me: Me): string[] => { try { return JSON.parse(localStorage.getItem(seenKey(me)) ?? '[]') } catch { return [] } }

function RingAvatar({ r, size }: { r: Ring; size: number }) {
  if ('field' in r.avatar) return <FieldIcon field={r.avatar.field} size={size} className="!rounded-full" />
  if ('activity' in r.avatar) return <ActivityAvatar a={r.avatar.activity} size={size} />
  return <span aria-hidden className="rounded-full grid place-items-center bg-accent text-on-accent shrink-0" style={{ width: size, height: size }}><Icon n="megaphone" size={size * 0.45} /></span>
}

/** One row of round «accounts»: contest directions, initiatives, the school. A ring with stories not yet seen is coloured. */
export default function StoryHub({ me, rings, contests, onChanged }: { me: Me; rings: Ring[]; contests?: ContestData | null; onChanged?: () => void }) {
  const [seen, setSeen] = useState(() => readSeen(me))
  // the ring order is frozen while the viewer is open: watching a ring would otherwise move it and shift the indexes
  const [open, setOpen] = useState<{ at: number; list: Ring[] } | null>(null)
  const markSeen = useCallback((k: string) => setSeen((s) => {
    if (s.includes(k)) return s
    const next = [...s, k].slice(-400)
    try { localStorage.setItem(seenKey(me), JSON.stringify(next)) } catch { /* private mode: rings stay coloured */ }
    return next
  }), [me])
  const fresh = (r: Ring) => r.items.some((x) => !seen.includes(x.key))
  // unseen first, then pinned (mandatory contests, followed directions), as Instagram does
  const list = [...rings].sort((a, b) => Number(fresh(b)) - Number(fresh(a)) || Number(!!b.pinned) - Number(!!a.pinned))
  if (!list.length) return null
  return (
    <>
      <div className="flex gap-3 overflow-x-auto -mx-4 px-4 pb-1 [scrollbar-width:none]" role="list" aria-label={tx('Сторис')}>
        {list.map((r, i) => (
          <button key={r.key} type="button" role="listitem" onClick={() => setOpen({ at: i, list })} className="shrink-0 w-[74px] grid justify-items-center gap-1 text-center">
            <span className="size-[70px] rounded-full p-[3px] grid" style={{ background: !fresh(r) ? 'var(--border)' : r.items.every(internal) ? GREEN : GRADIENT }}>
              <span className="rounded-full border-[3px] border-surface overflow-hidden grid place-items-center bg-surface"><RingAvatar r={r} size={58} /></span>
            </span>
            <span className="text-xs leading-tight truncate w-full">{r.title}</span>
          </button>
        ))}
      </div>
      {open && <Viewer me={me} rings={open.list} start={open.at} contests={contests} seen={seen} onSeen={markSeen} onClose={() => setOpen(null)} onChanged={onChanged} />}
    </>
  )
}

function Viewer({ me, rings, start, contests, seen, onSeen, onClose, onChanged }: {
  me: Me; rings: Ring[]; start: number; contests?: ContestData | null; seen: string[]; onSeen: (k: string) => void; onClose: () => void; onChanged?: () => void }) {
  const [ri, setRi] = useState(start)
  // open a ring at its first story not seen yet
  const firstNew = (r: Ring) => Math.max(0, r.items.findIndex((x) => !seen.includes(x.key)))
  const [ii, setIi] = useState(() => firstNew(rings[start]))
  const [paused, setPaused] = useState(false)
  const [likes, setLikes] = useState<Likes>({})
  const [busy, setBusy] = useState(false)
  const t0 = useRef(Date.now())
  const [, tick] = useState(0)
  const ring = rings[ri], item = ring.items[ii]
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches

  const goto = useCallback((r: number, i: number) => { setRi(r); setIi(i); t0.current = Date.now() }, [])
  const next = useCallback(() => {
    if (ii < ring.items.length - 1) goto(ri, ii + 1)
    else if (ri < rings.length - 1) goto(ri + 1, 0)
    else onClose()
  }, [ii, ri, ring.items.length, rings.length, goto, onClose])
  const prev = () => { if (ii > 0) goto(ri, ii - 1); else if (ri > 0) goto(ri - 1, rings[ri - 1].items.length - 1) }
  useEffect(() => { onSeen(item.key) }, [item.key, onSeen])
  useEffect(() => { loadLikes(me.id, ring.items.map((x) => x.key)).then((l) => setLikes((o) => ({ ...o, ...l })), () => {}) }, [ring.key]) // eslint-disable-line react-hooks/exhaustive-deps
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

  // likes: a post story uses the post's own likes
  const postLike = item.kind === 'post' ? { n: item.p.votes.filter((v) => v.value === 1).length, mine: item.p.votes.some((v) => v.user_id === me.id && v.value === 1) } : null
  const like = likes[item.key] ?? postLike ?? { n: 0, mine: false }
  const toggleLike = async () => {
    const on = !like.mine
    setLikes((o) => ({ ...o, [item.key]: { n: like.n + (on ? 1 : -1), mine: on } }))
    try { if (item.kind === 'post') await likePost(item.p.id, on); else await likeStory(item.key, on) }
    catch (e) { setLikes((o) => ({ ...o, [item.key]: like })); toast(errText(e)) }
  }
  const open = (path: string) => { onClose(); go(path) }
  const join = async (id: string) => {
    setBusy(true); setPaused(true)
    try { const ok = await joinActivity(id); toast(ok ? tx('Жазылдыңыз') : tx('Орын толы — күту тізіміне жазылдыңыз')); onChanged?.(); next() }
    catch (e) { toast(errText(e)) } finally { setBusy(false); setPaused(false) }
  }

  return (
    <div className="fixed inset-0 z-50 bg-black grid place-items-center" role="dialog" aria-modal="true" aria-label={ring.title}>
      <div className="relative w-full max-w-[480px] h-dvh sm:h-[92dvh] sm:rounded-lg overflow-hidden bg-black text-white"
        onPointerDown={() => setPaused(true)} onPointerUp={() => setPaused(false)} onPointerLeave={() => setPaused(false)}>
        <Body item={item} />
        <span aria-hidden className="absolute inset-0 bg-[linear-gradient(180deg,rgba(0,0,0,.55)_0%,rgba(0,0,0,0)_20%,rgba(0,0,0,0)_45%,rgba(0,0,0,.85)_80%)]" />
        <div className="absolute inset-x-0 top-0 flex gap-1 p-3 pt-[max(12px,env(safe-area-inset-top))]">
          {ring.items.map((x, k) => (
            <span key={x.key} className="h-1 flex-1 rounded-full bg-white/35 overflow-hidden"><span className="block h-full bg-white" style={{ width: `${k < ii ? 100 : k === ii ? pct : 0}%` }} /></span>
          ))}
        </div>
        {/* the «account» line, as in Instagram: avatar, name, when */}
        <div className="absolute left-3 right-14 top-[max(24px,calc(env(safe-area-inset-top)+16px))] flex items-center gap-2.5">
          <span className="rounded-full overflow-hidden border-2 border-white/80 grid"><RingAvatar r={ring} size={34} /></span>
          <span className="min-w-0"><span className="block text-sm font-semibold truncate">{ring.title}</span>
            <span className="flex items-center gap-1.5 text-xs min-w-0">
              {internal(item) && <span className="shrink-0 rounded-full px-1.5 py-px font-semibold text-white" style={{ background: GREEN }}>{tx('Мектепішілік')}</span>}
              <span className="opacity-80 truncate">{label(item)}</span></span></span>
        </div>
        <button type="button" onClick={onClose} aria-label={tx('Жабу')} className="absolute right-2 top-[max(18px,calc(env(safe-area-inset-top)+8px))] size-11 grid place-items-center"><Icon n="x" size={24} /></button>
        <button type="button" aria-label={tx('Алдыңғы')} onClick={prev} className="absolute left-0 top-24 bottom-56 w-1/3" />
        <button type="button" aria-label={tx('Келесі')} onClick={next} className="absolute right-0 top-24 bottom-56 w-2/3" />

        <div className="absolute inset-x-0 bottom-0 p-5 pb-[max(20px,env(safe-area-inset-bottom))] grid gap-3">
          <Caption item={item} contests={contests} />
          <div className="flex items-center gap-2">
            <div className="flex-1 grid grid-flow-col auto-cols-fr gap-2"><Actions item={item} me={me} busy={busy} open={open} join={join} /></div>
            <button type="button" onClick={toggleLike} aria-pressed={like.mine} aria-label={tx('Ұнады')} className="h-12 min-w-12 px-2 rounded-md grid place-items-center">
              <span className="flex flex-col items-center leading-none">
                <svg width="28" height="28" viewBox="0 0 24 24" fill={like.mine ? '#ff3b5c' : 'none'} stroke={like.mine ? '#ff3b5c' : '#fff'} strokeWidth="2" strokeLinejoin="round"><path d="M12 20s-7-4.4-9-9.2C1.6 7.2 4 4 7.2 4c2 0 3.6 1.2 4.8 2.8C13.2 5.2 14.8 4 16.8 4 20 4 22.4 7.2 21 10.8 19 15.6 12 20 12 20z" /></svg>
                {like.n > 0 && <span className="text-xs mt-0.5 tabular-nums">{like.n}</span>}
              </span>
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}

const label = (x: StoryItem) =>
  x.kind === 'post' ? chatTime(x.p.created_at) : x.kind === 'activity' ? TYPE_LABEL[x.a.type] : x.c.per_class ? tx('Міндетті жарыс') : tx('Жарыс')

/** The picture behind the story. */
function Body({ item }: { item: StoryItem }) {
  if (item.kind === 'contest') return <ContestCover c={item.c} big className="absolute inset-0 size-full" />
  if (item.kind === 'post' && item.p.photo) return <img src={photoUrl(item.p.photo)} alt="" className="absolute inset-0 size-full object-contain bg-black" />
  const hue = item.kind === 'activity' ? 230 : 210
  return (
    <span aria-hidden className="absolute inset-0 grid place-items-center" style={{ background: `linear-gradient(160deg, hsl(${hue} 60% 38%), hsl(${hue + 40} 55% 22%))` }}>
      {item.kind === 'activity' ? <ActivityAvatar a={item.a} size={160} /> : <Icon n="megaphone" size={120} />}
    </span>
  )
}

/** The words over the picture. */
function Caption({ item, contests }: { item: StoryItem; contests?: ContestData | null }) {
  if (item.kind === 'contest') {
    const st = contests ? contests.stages.filter((s) => s.contest_id === item.c.id) : []
    const [from, to] = spanOf(item.c, st), stage = currentStage(st), lv = levelName(item.c.level ?? stage?.level ?? null)
    return (
      <div className="grid gap-2">
        <h2 className="text-[28px] font-bold leading-tight text-balance break-words">{item.c.title}</h2>
        <div className="flex flex-wrap gap-1.5 text-sm">
          {lv && <span className="rounded-full bg-white/18 backdrop-blur px-3 py-1">{lv}</span>}
          {from && <span className="rounded-full bg-white/18 backdrop-blur px-3 py-1 tabular-nums">{from === to || !to ? fmtDate(from) : `${fmtDate(from)} – ${fmtDate(to)}`}</span>}
          {stage && <span className="rounded-full bg-white/18 backdrop-blur px-3 py-1">{tx('Кезең')}: {stage.name}</span>}
          {regOpen(item.c) && item.c.reg_deadline && <span className="rounded-full bg-[#f5b730] text-[#16264f] font-semibold px-3 py-1">{tx('Тіркеу {0} дейін', fmtDate(item.c.reg_deadline))}</span>}
        </div>
      </div>
    )
  }
  if (item.kind === 'activity') {
    const a = item.a, seats = a.capacity === null ? null : a.capacity - a.enrollments.filter((e) => !e.waitlisted).length
    return (
      <div className="grid gap-1.5">
        <h2 className="text-[28px] font-bold leading-tight text-balance break-words">{a.title}</h2>
        <p className="text-sm opacity-90">{[scheduleLabel(a), a.place, a.supervisor.full_name].filter(Boolean).join(' · ')}</p>
        {seats !== null && <p className="text-sm font-semibold">{tx('{0} бос орын', seats)}</p>}
        {a.description && <p className="text-sm opacity-85 line-clamp-3">{a.description}</p>}
      </div>
    )
  }
  return (
    <div className="grid gap-1.5">
      <h2 className="text-[26px] font-bold leading-tight text-balance break-words">{item.p.title}</h2>
      {item.p.body && <p className="text-[15px] opacity-90 line-clamp-5 whitespace-pre-line">{item.p.body}</p>}
      <p className="text-xs opacity-75">{item.p.author.full_name}</p>
    </div>
  )
}

/** The buttons under a story: the only part that differs between kinds. */
function Actions({ item, me, busy, open, join }: { item: StoryItem; me: Me; busy: boolean; open: (p: string) => void; join: (id: string) => void }) {
  const primary = 'h-12 rounded-md font-semibold bg-accent text-on-accent disabled:opacity-60'
  const white = 'h-12 rounded-md font-semibold bg-white text-[#16264f]'
  const gold = 'h-12 rounded-md font-semibold bg-[#f5b730] text-[#16264f]'
  if (item.kind === 'contest') {
    const c = item.c
    return <>
      {c.per_class ? <button type="button" className={gold} onClick={() => open(`/contest/${c.id}`)}>{tx('Әр сыныптан {0} команда', c.per_class)}</button>
        : me.role === 'student' && regOpen(c) ? <button type="button" className={primary} onClick={() => open(`/contest/${c.id}?apply=1`)}>{tx('Қатысамын')}</button> : null}
      <button type="button" className={white} onClick={() => open(`/contest/${c.id}`)}>{tx('Толығырақ')}</button>
    </>
  }
  if (item.kind === 'activity') return <>
    {me.role === 'student' && <button type="button" className={primary} disabled={busy} onClick={() => join(item.a.id)}>{tx('Қосыламын')}</button>}
    <button type="button" className={white} onClick={() => open(`/a/${item.a.id}`)}>{tx('Толығырақ')}</button>
  </>
  return <button type="button" className={white} onClick={() => open(`/p/${item.p.id}`)}>{tx('Ашу')}</button>
}
