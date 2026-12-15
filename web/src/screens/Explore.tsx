import { listActivities, listPosts } from '../lib/api'
import { useMe } from '../App'
import StoryHub from '../components/StoryHub'
import { loadContests } from '../lib/contests'
import { buildRings } from '../lib/stories'
import { TILE } from '../components/MenuArt'
import { Icon, useLoad } from '../components/ui'
import { tx } from '../lib/i18n'

/** «Шолу»: search, the stories row and the six main services. The «+» create sheet opens from the header. */
export default function Explore({ onPlus }: { onPlus: () => void }) {
  const { me } = useMe()
  const posts = useLoad(listPosts, [])
  const acts = useLoad(listActivities, [])
  const contests = useLoad(() => loadContests().catch(() => null), [])
  const cards: [string, string, string, string, string][] = [
    ['#/events', 'flash', TILE.idea, tx('Бастамалар'), tx('Үйірме, клуб, команда')],
    ['#/contests', 'trophy', TILE.cert, tx('Жарыстар'), tx('Олимпиада, конкурс')],
    ['#/lost', 'search', TILE.lost, tx('Жоғалған заттар'), tx('Жоғалды, табылды')],
    ['#/book', 'pin', TILE.book, tx('Орындар'), tx('Кабинет, спортзал')],
    ['#/leaves', 'clock', TILE.pass, tx('Рұқсаттар'), me.role === 'student' ? tx('Сыртқа шығу, сабақтан') : tx('Өтініштер, бүгінгілер')],
    ['#/surveys', 'poll', TILE.poll, tx('Сауалнамалар'), tx('Сауалнама, тест')],
  ]
  return (
    <div className="grid grid-cols-1 gap-3.5 pb-4">
      <header className="flex items-end gap-2 pt-1.5 min-h-14">
        <h1 className="flex-1 min-w-0 text-[32px] leading-[38px] font-bold tracking-tight">{tx('Шолу')}</h1>
        <button type="button" onClick={onPlus} aria-label={tx('Жасау')} className="size-10 rounded-full bg-surface text-accent grid place-items-center shadow-xs"><Icon n="plus" /></button>
      </header>
      <a href="#/search" role="search" className="h-10 rounded-xl bg-surface-2 flex items-center gap-1.5 px-2.5 text-muted text-base">
        <Icon n="search" size={18} /><span className="truncate">{tx('Қызмет, сторис, адам іздеу')}</span>
      </a>
      <StoryHub me={me} rings={buildRings(me, { contests: contests.data, acts: acts.data, posts: posts.data })} contests={contests.data} onChanged={acts.reload} />
      <h2 className="px-1 pt-1 text-xl font-bold">{tx('Басты қызметтер')}</h2>
      <nav aria-label={tx('Басты қызметтер')} className="grid grid-cols-2 gap-2.5">
        {cards.map(([href, icon, tone, title, text]) => (
          <a key={href} href={href} className={`relative h-28 rounded-[20px] p-3.5 flex flex-col justify-between overflow-hidden active:scale-[.98] transition ${tone}`}>
            <span aria-hidden className="absolute -right-3.5 -top-3.5 opacity-15"><Icon n={icon} size={84} /></span>
            <span aria-hidden className="size-[38px] rounded-[11px] bg-white/20 grid place-items-center"><Icon n={icon} size={22} /></span>
            <span><span className="block text-base leading-5 font-bold">{title}</span><span className="block text-xs leading-4 text-white/90 truncate">{text}</span></span>
          </a>
        ))}
      </nav>
      <div aria-disabled="true" className="h-16 rounded-[18px] pl-2.5 pr-3.5 bg-[#16264f] text-white flex items-center gap-3">
        <span aria-hidden className="size-11 rounded-full bg-gold text-on-gold grid place-items-center shrink-0"><Icon n="wallet" size={22} /></span>
        <span className="flex-1 min-w-0"><span className="block text-base leading-5 font-bold">{tx('Әмиян')}</span><span className="block text-xs leading-4 text-[#c8d1e6]">{tx('Bil Coin балансы, аударым')}</span></span>
        <span className="shrink-0 h-[26px] px-3 rounded-full bg-gold text-on-gold text-xs font-extrabold tracking-wide inline-flex items-center">{tx('ЖУЫРДА')}</span>
      </div>
    </div>
  )
}
