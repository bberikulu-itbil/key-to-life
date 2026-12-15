import { listBookings, listLeaves, listResources } from '../lib/api'
import { loadAgenda, onDay, type Item } from '../lib/agenda'
import { fmtDate, hm, today } from '../lib/time'
import { useMe, isApprover } from '../App'
import { needsMyDecision } from './Activities'
import { waitsForMe } from './Leaves'
import { TILE } from '../components/MenuArt'
import { Card, Icon, useLoad } from '../components/ui'
import { tx } from '../lib/i18n'

const hhmm = (d: Date) => d.toTimeString().slice(0, 5)

/** «Бүгін»: what is on now and next, what waits for me, today's booking, a row of services. */
export default function Today() {
  const { me } = useMe()
  const t = today()
  const staff = me.role !== 'student'
  const ag = useLoad(() => loadAgenda(me, t, t), [me.id, t])
  const leaves = useLoad(() => (staff ? listLeaves({ pending: true }) : listLeaves({ student: me.id, pending: true })), [me.id])
  const books = useLoad(async () => {
    const [res, bs] = await Promise.all([staff ? listResources() : Promise.resolve([]), listBookings({ from: t })])
    const mine = new Set(res.filter((r) => r.manager_id === me.id || me.role === 'deputy' || me.role === 'admin').map((r) => r.id))
    return {
      review: bs.filter((b) => b.status === 'pending' && mine.has(b.resource_id)).length,
      own: bs.filter((b) => b.user_id === me.id && b.on_date === t && (b.status === 'approved' || b.status === 'pending')).sort((a, b) => a.start_time.localeCompare(b.start_time))[0],
    }
  }, [me.id, t])

  const now = new Date()
  const timed = (ag.data?.items ?? []).filter((i) => onDay(i, t) && !i.allDay).sort((a, b) => a.start.getTime() - b.start.getTime())
  const cur = timed.find((i) => i.start <= now && i.end > now)
  const next = timed.find((i) => i.start > now)

  const acts = ag.data?.activities ?? []
  const pending = isApprover(me) ? acts.filter((a) => needsMyDecision(me, a)).length : 0
  const myPending = acts.filter((a) => a.author_id === me.id && a.status.startsWith('pending')).length
  const leaveCount = staff ? (leaves.data ?? []).filter((l) => waitsForMe(me, l)).length : 0
  const myLeaves = staff ? 0 : (leaves.data ?? []).length
  const waits: [string, string, string, string][] = [
    ...(pending > 0 ? [['#/activities/review', 'file', 'bg-warning-soft text-warning', tx('{0} ұсыныс сіздің шешіміңізді күтуде', pending)] as [string, string, string, string]] : []),
    ...(leaveCount > 0 ? [['#/leaves', 'clock', 'bg-danger-soft text-danger', tx('{0} рұқсат сұрауы шешіміңізді күтуде', leaveCount)] as [string, string, string, string]] : []),
    ...((books.data?.review ?? 0) > 0 ? [['#/bookings/review', 'grid', 'bg-warning-soft text-warning', tx('{0} бронь сұрауы растауды күтуде', books.data!.review)] as [string, string, string, string]] : []),
    ...(myLeaves > 0 ? [['#/leaves', 'clock', 'bg-accent-soft text-accent', tx('{0} рұқсат сұрауыңыз қаралып жатыр', myLeaves)] as [string, string, string, string]] : []),
    ...(myPending > 0 ? [['#/activities/mine', 'clock', 'bg-accent-soft text-accent', tx('{0} ұсынысыңыз қаралып жатыр', myPending)] as [string, string, string, string]] : []),
  ]
  const own = books.data?.own
  const services: [string, string, string, string][] = [
    ['#/events', 'flash', TILE.idea, tx('Бастама')], ['#/contests', 'trophy', TILE.cert, tx('Жарыс')], ['#/lost', 'search', TILE.lost, tx('Жоғалған зат')],
    ['#/book', 'pin', TILE.book, tx('Орындар')], ['#/surveys', 'poll', TILE.poll, tx('Сауалнама')],
  ]

  return (
    <div className="grid grid-cols-1 gap-3.5 pb-4">
      <header className="flex items-end gap-2 pt-1.5 min-h-14">
        <div className="flex-1 min-w-0">
          <p className="text-[13px] leading-[18px] font-semibold text-muted uppercase tracking-wide">{fmtDate(t)}</p>
          <h1 className="text-[32px] leading-[38px] font-bold tracking-tight">{tx('Бүгін')}</h1>
        </div>
        <a href="#/v/" aria-label={tx('QR тексеру')} className="size-10 rounded-full bg-surface text-accent grid place-items-center shadow-xs"><Icon n="qr" /></a>
        <a href="#/profile" aria-label={tx('Мен')} className="size-10 rounded-full bg-accent-soft text-accent grid place-items-center text-sm font-bold">{me.full_name.split(' ').map((w) => w[0]).slice(0, 2).join('')}</a>
      </header>

      <section aria-label={tx('Қазір және келесі')} className="rounded-[22px] bg-hero text-white p-4 grid gap-2.5">
        {cur ? <NowBlock i={cur} now={now} /> : (
          <p className="text-lg font-semibold">{ag.loading ? tx('Жүктелуде…') : next ? tx('Қазір бос уақыт') : tx('Бүгін басқа жоспар жоқ')}</p>
        )}
        {next && <a href={next.link ? `#${next.link}` : '#/plan'} className="flex items-center gap-2 min-h-11 border-t border-white/20 text-[15px]">
          <span className="text-[#c8d1e6]">{tx('Келесі')}</span>
          <span className="flex-1 min-w-0 font-semibold truncate">{hhmm(next.start)} {next.title}{next.place ? ` · ${next.place}` : ''}</span><Icon n="chev" size={18} />
        </a>}
      </section>

      {waits.length > 0 && <>
        <h2 className="px-1 pt-1 text-xl font-bold">{tx('Сізден күтеді')}</h2>
        <Card className="divide-y divide-line overflow-hidden">
          {waits.map(([href, icon, tone, text]) => (
            <a key={href + text} href={href} className="flex items-center gap-3 min-h-15 px-3.5 py-2.5">
              <span className={`size-8 shrink-0 rounded-[9px] grid place-items-center ${tone}`}><Icon n={icon} size={18} /></span>
              <span className="flex-1 min-w-0">{text}</span><Icon n="chev" size={18} className="text-muted" />
            </a>
          ))}
        </Card>
      </>}

      <div className="grid grid-cols-2 gap-2.5">
        <a href="#/menu" className={`${own ? '' : 'col-span-2'} rounded-2xl bg-surface shadow-card px-3.5 py-3 grid gap-0.5`}>
          <span className="text-xs font-bold text-[#b8392d] tracking-wide">{tx('АСХАНА')}</span>
          <span className="font-semibold">{tx('Бүгінгі мәзір')}</span>
        </a>
        {own && <a href="#/bookings" className="rounded-2xl bg-surface shadow-card px-3.5 py-3 grid gap-0.5">
          <span className="text-xs font-bold text-[#5443bd] tracking-wide">{tx('БРОНЬ · {0}', hm(own.start_time))}</span>
          <span className="font-semibold truncate">{own.resource.name}</span>
        </a>}
      </div>

      <nav aria-label={tx('Сервистер')} className="grid grid-cols-5 gap-1">
        {services.map(([href, icon, tone, label]) => (
          <a key={href} href={href} className="grid justify-items-center gap-1.5 text-[11px] leading-[13px] text-center">
            <span aria-hidden className={`size-[54px] rounded-2xl grid place-items-center ${tone}`}><Icon n={icon} size={24} /></span>{label}
          </a>
        ))}
      </nav>

      <a href="#/feed" className="flex items-center gap-3 rounded-2xl bg-surface shadow-card px-3.5 min-h-14">
        <Icon n="megaphone" className="text-accent" /><span className="flex-1 font-semibold">{tx('Мектеп жаңалықтары')}</span><Icon n="chev" size={18} className="text-muted" />
      </a>
    </div>
  )
}

function NowBlock({ i, now }: { i: Item; now: Date }) {
  const pct = Math.round(((now.getTime() - i.start.getTime()) / (i.end.getTime() - i.start.getTime())) * 100)
  return <>
    <div className="flex items-center gap-2">
      <span className="h-[22px] px-2 rounded-full bg-gold text-on-gold text-xs font-bold inline-flex items-center">{tx('ҚАЗІР')}</span>
      <span className="text-[13px] text-[#c8d1e6]">{hhmm(i.start)}–{hhmm(i.end)}</span>
      <span className="ml-auto text-[13px] font-semibold">{tx('{0} мин қалды', Math.ceil((i.end.getTime() - now.getTime()) / 60000))}</span>
    </div>
    <a href={i.link ? `#${i.link}` : '#/plan'}>
      <p className="text-[22px] leading-7 font-bold">{i.title}</p>
      {(i.place || i.responsible) && <p className="text-sm text-[#c8d1e6]">{[i.place, i.responsible].filter(Boolean).join(' · ')}</p>}
    </a>
    <div aria-hidden className="h-[5px] rounded-full bg-white/20"><div className="h-[5px] rounded-full bg-gold" style={{ width: `${pct}%` }} /></div>
  </>
}
