import { useState } from 'react'
import { useMe } from '../App'
import ContestStories, { ContestCover } from '../components/ContestStories'
import { contestStories, fieldOf, isOpen, levelName, loadContests, regOpen, spanOf, type Contest, type ContestData } from '../lib/contests'
import { fmtDate } from '../lib/time'
import { Badge, Card, Empty, ErrorBox, Icon, PageHead, Skeleton, useLoad } from '../components/ui'
import { tx } from '../lib/i18n'

type Tab = 'next' | 'past' | 'drafts'

/** «Жарыстар»: contests on their own, apart from Бастамалар. Stories on top, then the list by field. */
export default function Contests() {
  const { me } = useMe()
  const staff = me.role !== 'student'
  const q = useLoad(loadContests, [])
  const [tab, setTab] = useState<Tab>('next')
  const [field, setField] = useState('')
  const d = q.data
  const stagesOf = (c: Contest) => (d ? d.stages.filter((s) => s.contest_id === c.id) : [])
  const mine = d ? d.contests.filter((c) => c.status !== 'published' && c.author_id === me.id) : []
  const pub = d ? d.contests.filter((c) => c.status === 'published' && (me.role !== 'student' || !c.grades.length || (me.class && c.grades.includes(me.class.grade)))) : []
  const base = tab === 'drafts' ? mine : pub.filter((c) => isOpen(c, stagesOf(c)) === (tab === 'next'))
  const fields = [...new Set(base.map((c) => c.field))]
  const list = base.filter((c) => !field || c.field === field)
  if (tab === 'past') list.reverse()
  const tabs: [Tab, string][] = [['next', tx('Алдағы')], ['past', tx('Өткен')], ...(staff && mine.length ? [['drafts', tx('Жобаларым · {0}', mine.length)] as [Tab, string]] : [])]

  return (
    <div className="grid gap-4 pb-8">
      <PageHead title={tx('Жарыстар')} back right={staff && (
        <a href="#/contest/new" className="h-10 px-4 rounded-full bg-accent text-on-accent font-semibold inline-flex items-center gap-1.5"><Icon n="plus" size={18} />{tx('Қосу')}</a>)} />
      {q.loading && !d ? <Skeleton rows={4} /> : q.error ? <ErrorBox text={q.error} retry={q.reload} /> : d && (
        <>
          <ContestStories me={me} d={d} items={contestStories(me, d)} />
          <div role="tablist" aria-label={tx('Жарыстар')} className="grid grid-flow-col auto-cols-fr gap-1 bg-surface-2 rounded-md p-1">
            {tabs.map(([k, l]) => <button key={k} type="button" role="tab" aria-selected={tab === k} onClick={() => { setTab(k); setField('') }}
              className={`h-10 rounded-sm text-sm font-semibold ${tab === k ? 'bg-surface shadow-card' : 'text-muted'}`}>{l}</button>)}
          </div>
          {fields.length > 1 && (
            <div className="flex gap-2 overflow-x-auto -mx-4 px-4 [scrollbar-width:none]">
              {['', ...fields].map((f) => <button key={f || 'all'} type="button" aria-pressed={field === f} onClick={() => setField(f)}
                className={`h-9 shrink-0 px-3 rounded-full text-sm font-medium border ${field === f ? 'bg-fg text-surface border-fg' : 'border-line bg-surface'}`}>
                {f ? `${fieldOf(f)[2]} ${fieldOf(f)[1]}` : tx('Барлығы')}</button>)}
            </div>
          )}
          {list.length ? <div className="grid gap-2 @3xl:grid-cols-2">{list.map((c) => <Row key={c.id} c={c} d={d} />)}</div>
            : <Card><Empty icon="trophy" title={tab === 'past' ? tx('Өткен жарыс жоқ') : tx('Әзірге жарыс жоқ')}
                text={staff ? tx('Бар жарысты қосыңыз немесе өз жарысыңызды ұйымдастырыңыз.') : tx('Мұғалімдер жарыс қосқанда осында шығады.')} /></Card>}
        </>
      )}
    </div>
  )
}

function Row({ c, d }: { c: Contest; d: ContestData }) {
  const [from, to] = spanOf(c, d.stages.filter((s) => s.contest_id === c.id))
  const lv = levelName(c.level)
  return (
    <a href={`#/contest/${c.id}`} className="flex gap-3 items-center rounded-lg bg-surface shadow-card p-2.5 pr-4">
      <ContestCover c={c} className="size-16 shrink-0 rounded-md overflow-hidden" />
      <span className="flex-1 min-w-0 grid gap-0.5">
        <span className="font-semibold leading-snug line-clamp-2">{c.title}</span>
        <span className="text-sm text-muted truncate tabular-nums">{[from && (from === to || !to ? fmtDate(from) : `${fmtDate(from)} – ${fmtDate(to)}`), lv, fieldOf(c.field)[1]].filter(Boolean).join(' · ')}</span>
        {(regOpen(c) || c.status !== 'published') && <span className="flex gap-1">{regOpen(c) && <Badge tone="ok">{tx('Тіркеу ашық')}</Badge>}{c.status !== 'published' && <Badge tone="muted">{tx('Жоба')}</Badge>}</span>}
      </span>
    </a>
  )
}
