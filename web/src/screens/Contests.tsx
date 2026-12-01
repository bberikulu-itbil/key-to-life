import { useState } from 'react'
import { useMe } from '../App'
import { ContestCover, FieldIcon } from '../components/ContestArt'
import StoryHub from '../components/StoryHub'
import { buildRings } from '../lib/stories'
import { classesFor, fieldOf, followField, isOpen, levelName, loadContests, regOpen, spanOf, type Contest, type ContestData } from '../lib/contests'
import { errText } from '../lib/api'
import { fmtDate } from '../lib/time'
import { Badge, Card, Empty, ErrorBox, Icon, PageHead, Skeleton, toast, useLoad } from '../components/ui'
import { tx } from '../lib/i18n'

type Tab = 'next' | 'past' | 'drafts'
const SHOWN = 3

/** «Жарыстар»: contests on their own, apart from Бастамалар. Stories, the mandatory class contests, then contests grouped by direction;
 *  directions a person follows come first. */
export default function Contests() {
  const { me } = useMe()
  const staff = me.role !== 'student'
  const q = useLoad(loadContests, [])
  const [tab, setTab] = useState<Tab>('next')
  const [busy, setBusy] = useState('')
  const [follows, setFollows] = useState<string[] | null>(null)
  const d = q.data
  const followed = follows ?? d?.follows ?? []
  const stagesOf = (c: Contest) => (d ? d.stages.filter((s) => s.contest_id === c.id) : [])
  const mine = d ? d.contests.filter((c) => c.status !== 'published' && c.author_id === me.id) : []
  const pub = d ? d.contests.filter((c) => c.status === 'published' && (me.role !== 'student' || !c.grades.length || (me.class && c.grades.includes(me.class.grade)))) : []
  const base = tab === 'drafts' ? mine : pub.filter((c) => isOpen(c, stagesOf(c)) === (tab === 'next'))
  if (tab === 'past') base.reverse()
  const mandatory = tab === 'next' ? base.filter((c) => c.per_class) : []
  const rest = base.filter((c) => !mandatory.includes(c))
  const groups = [...new Set(rest.map((c) => c.field))]
    .map((f) => ({ field: f, items: rest.filter((c) => c.field === f) }))
    .sort((a, b) => Number(followed.includes(b.field)) - Number(followed.includes(a.field)) || b.items.length - a.items.length)
  const tabs: [Tab, string][] = [['next', tx('Алдағы')], ['past', tx('Өткен')], ...(staff && mine.length ? [['drafts', tx('Жобаларым · {0}', mine.length)] as [Tab, string]] : [])]

  const follow = async (field: string) => {
    const on = !followed.includes(field)
    setBusy(field)
    try { await followField(field, on); setFollows(on ? [...followed, field] : followed.filter((x) => x !== field)); toast(on ? tx('Бағытқа жазылдыңыз: алдыңғы қатарда көрінеді') : tx('Жазылымнан шықтыңыз')) }
    catch (e) { toast(errText(e)) } finally { setBusy('') }
  }

  return (
    <div className="grid gap-4 pb-8">
      <PageHead title={tx('Жарыстар')} back right={staff && (
        <a href="#/contest/new" className="h-10 px-4 rounded-full bg-accent text-on-accent font-semibold inline-flex items-center gap-1.5"><Icon n="plus" size={18} />{tx('Қосу')}</a>)} />
      {q.loading && !d ? <Skeleton rows={4} /> : q.error ? <ErrorBox text={q.error} retry={q.reload} /> : d && (
        <>
          <StoryHub me={me} rings={buildRings(me, { contests: { ...d, follows: followed } })} contests={d} />
          <div role="tablist" aria-label={tx('Жарыстар')} className="grid grid-flow-col auto-cols-fr gap-1 bg-surface-2 rounded-md p-1">
            {tabs.map(([k, l]) => <button key={k} type="button" role="tab" aria-selected={tab === k} onClick={() => setTab(k)}
              className={`h-10 rounded-sm text-sm font-semibold ${tab === k ? 'bg-surface shadow-card' : 'text-muted'}`}>{l}</button>)}
          </div>

          {mandatory.length > 0 && (
            <section className="grid gap-2">
              <h2 className="text-sm font-semibold flex items-center gap-2"><span className="size-2.5 rounded-full bg-[#f5b730]" />{tx('Мектепішілік міндетті жарыстар')}</h2>
              {mandatory.map((c) => <Row key={c.id} c={c} d={d} mandatory />)}
            </section>
          )}

          {groups.map((g) => <Group key={g.field} field={g.field} items={g.items} d={d} followed={followed.includes(g.field)} busy={busy === g.field} onFollow={() => follow(g.field)} />)}

          {!mandatory.length && !groups.length && <Card><Empty icon="trophy" title={tab === 'past' ? tx('Өткен жарыс жоқ') : tx('Әзірге жарыс жоқ')}
            text={staff ? tx('Бар жарысты қосыңыз немесе өз жарысыңызды ұйымдастырыңыз.') : tx('Мұғалімдер жарыс қосқанда осында шығады.')} /></Card>}
        </>
      )}
    </div>
  )
}

function Group({ field, items, d, followed, busy, onFollow }: { field: string; items: Contest[]; d: ContestData; followed: boolean; busy: boolean; onFollow: () => void }) {
  const [all, setAll] = useState(false)
  const [, name] = fieldOf(field)
  return (
    <section className="grid gap-2" aria-label={name}>
      <div className="flex items-center gap-3">
        <FieldIcon field={field} size={40} />
        <span className="flex-1 min-w-0"><span className="block font-semibold truncate">{name}</span><span className="block text-xs text-muted">{tx('{0} жарыс', items.length)}</span></span>
        <button type="button" onClick={onFollow} disabled={busy} aria-pressed={followed}
          className={`h-9 px-3.5 rounded-full text-sm font-semibold inline-flex items-center gap-1.5 shrink-0 ${followed ? 'bg-accent-soft text-accent' : 'border border-line bg-surface'}`}>
          {followed ? <><Icon n="check" size={16} />{tx('Жазылдым')}</> : <><Icon n="star" size={16} />{tx('Жазылу')}</>}
        </button>
      </div>
      <div className="grid gap-2 @3xl:grid-cols-2">{(all ? items : items.slice(0, SHOWN)).map((c) => <Row key={c.id} c={c} d={d} />)}</div>
      {items.length > SHOWN && !all && <button type="button" onClick={() => setAll(true)} className="justify-self-start text-sm font-semibold text-accent">{tx('Тағы {0}', items.length - SHOWN)} →</button>}
    </section>
  )
}

function Row({ c, d, mandatory }: { c: Contest; d: ContestData; mandatory?: boolean }) {
  const [from, to] = spanOf(c, d.stages.filter((s) => s.contest_id === c.id))
  const lv = levelName(c.level)
  const need = mandatory ? classesFor(c, d) : []
  const done = mandatory ? need.filter((k) => d.teams.some((t) => t.contest_id === c.id && t.class_id === k.id)).length : 0
  return (
    <a href={`#/contest/${c.id}`} className={`flex gap-3 items-center rounded-lg bg-surface shadow-card p-2.5 pr-4 ${mandatory ? 'border-l-4 border-l-[#f5b730]' : ''}`}>
      <ContestCover c={c} className="size-16 shrink-0 rounded-md overflow-hidden" />
      <span className="flex-1 min-w-0 grid gap-0.5">
        <span className="font-semibold leading-snug line-clamp-2">{c.title}</span>
        <span className="text-sm text-muted truncate tabular-nums">{[from && (from === to || !to ? fmtDate(from) : `${fmtDate(from)} – ${fmtDate(to)}`), lv].filter(Boolean).join(' · ')}</span>
        <span className="flex gap-1 flex-wrap">
          {mandatory && <Badge tone={done === need.length ? 'ok' : 'warn'}>{tx('Сыныптар: {0} / {1}', done, need.length)}</Badge>}
          {!mandatory && regOpen(c) && <Badge tone="ok">{tx('Тіркеу ашық')}</Badge>}
          {c.status !== 'published' && <Badge tone="muted">{tx('Жоба')}</Badge>}
        </span>
      </span>
    </a>
  )
}
