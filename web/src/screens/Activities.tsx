import { useMemo, useState } from 'react'
import { isInitiative, listActivities, type Activity, type Me } from '../lib/api'
import { TYPE_GROUPS, lastDay, nextSession, today } from '../lib/time'
import { useMe, isApprover } from '../App'
import ActivityCard from '../components/ActivityCard'
import StoryHub from '../components/StoryHub'
import { buildRings } from '../lib/stories'
import { Button, Chips, Empty, ErrorBox, Icon, PageHead, Skeleton, go, inputCls, useLoad } from '../components/ui'
import { tx } from '../lib/i18n'

type Tab = 'all' | 'mine' | 'review' | 'archive'

/** Activities waiting for *this* person's decision. */
export const needsMyDecision = (me: Me, a: Activity) =>
  me.role === 'deputy' || me.role === 'admin'
    ? a.status === 'pending_deputy' || a.status === 'pending_class_teacher'
    : a.status === 'pending_class_teacher' && a.author.class?.teacher_id === me.id

export default function Activities({ tab, feed, embedded }: { tab: Tab; feed?: boolean; embedded?: boolean }) {
  const { me } = useMe()
  const { data, error, loading, reload } = useLoad(listActivities, [])
  const [group, setGroup] = useState('all')   // 'all' or the index of a TYPE_GROUPS entry
  const [q, setQ] = useState('')

  const list = useMemo(() => {
    const all = (data ?? []).filter(isInitiative)
    const t = today()
    const involved = (a: Activity) => a.author_id === me.id || a.supervisor_id === me.id || a.enrollments.some((e) => e.student_id === me.id)
    // archive: returned, stopped, archived or already over
    const old = (a: Activity) => a.status === 'rejected' || a.status === 'cancelled' || !!a.archived_at || lastDay(a) < t
    let l =
      tab === 'review' ? all.filter((a) => needsMyDecision(me, a))
      : tab === 'mine' ? all.filter((a) => involved(a) && !old(a))
      : tab === 'archive' ? all.filter((a) => involved(a) && old(a))
      : all.filter((a) => a.status === 'approved' && !a.archived_at && lastDay(a) >= t)
          .map((a) => [a, nextSession(a, t, 120) ?? '9999'] as const).sort((x, y) => x[1].localeCompare(y[1])).map(([a]) => a)
    if (group !== 'all') l = l.filter((a) => TYPE_GROUPS[+group][1].includes(a.type))
    if (q.trim()) l = l.filter((a) => (a.title + a.place + a.supervisor.full_name).toLowerCase().includes(q.trim().toLowerCase()))
    return l
  }, [data, tab, group, q, me])

  const reviewCount = (data ?? []).filter((a) => isInitiative(a) && needsMyDecision(me, a)).length
  const tabs: [Tab, string][] = [['mine', tx('Менікі')], ...(isApprover(me) ? [['review', tx('Растау{0}', reviewCount ? ` · ${reviewCount}` : '')] as [Tab, string]] : []), ['archive', tx('Архив')]]

  return (
    <div className="grid gap-3 pb-4">
      {!embedded && <PageHead title={feed ? tx('Лента') : tab === 'review' ? tx('Растау күтуде') : tx('Менің бастамаларым')} back={!feed} right={<Button kind="secondary" onClick={() => go('/a/new')}>{tx('Ұсыну')}</Button>} />}
      {!feed && <div role="tablist" aria-label={tx('Тізім')} className="grid grid-flow-col auto-cols-fr bg-surface-2 rounded-md p-1 gap-1">
        {tabs.map(([k, label]) => (
          <a key={k} role="tab" aria-selected={tab === k} href={`#/activities/${k}`}
            className={`h-10 rounded-sm grid place-items-center text-sm font-semibold ${tab === k ? 'bg-surface shadow-card' : 'text-muted'}`}>{label}</a>
        ))}
      </div>}
      {tab === 'all' && !embedded && data && <StoryHub me={me} rings={buildRings(me, { acts: data })} onChanged={reload} />}
      {tab !== 'review' && (
        <>
          <label className="relative">
            <span className="sr-only">{tx('Іздеу')}</span>
            <Icon n="search" className="absolute left-3 top-3.5 text-muted" />
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={tx('Атауы, орны немесе мұғалім')} className={`${inputCls} pl-10`} />
          </label>
          <Chips label={tx('Түрі')} value={group} onChange={setGroup} items={[['all', tx('Барлығы')], ...TYPE_GROUPS.map(([g], i) => [String(i), g] as [string, string])]} />
        </>
      )}
      {loading && !data ? <Skeleton /> : error ? <ErrorBox text={error} retry={reload} />
        : list.length === 0 ? (
          tab === 'review' ? <Empty icon="check" title={tx('Растайтын өтініш жоқ')} text={tx('Жаңа ұсыныс түскенде осында және хабарламада көресіз.')} />
          : tab === 'archive' ? <Empty icon="file" title={tx('Архив бос')} text={tx('Аяқталған, тоқтатылған немесе қайтарылған бастамалар осында сақталады.')} />
          : tab === 'mine' ? <Empty title={tx('Әзірге бос')} text={tx('Жазылған, ұсынған немесе жауапты болған бастамаларыңыз осында шығады.')} action={<Button kind="secondary" onClick={() => go('/')}>{tx('Барлығын қарау')}</Button>} />
          : <Empty title={q || group !== 'all' ? tx('Ештеңе табылмады') : tx('Әзірге бастама жоқ')} text={tx('Өз идеяңыз бар ма? Ұсыныңыз — растаған соң барлығына көрінеді.')} action={<Button onClick={() => go('/a/new')}>{tx('Бастама ұсыну')}</Button>} />
        ) : (
          <div className="grid gap-3">{list.map((a) => <ActivityCard key={a.id} a={a} showStatus={tab !== 'all'} />)}</div>
        )}
    </div>
  )
}
