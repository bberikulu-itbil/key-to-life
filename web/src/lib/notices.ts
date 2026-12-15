import { tx } from './i18n'

export type NoticeGroup = { key: string; label: string; icon: string; color: string }

/** Each kind of notification is its own chat with its own colour, like a bot account: leaves, bookings, contests, conduct, the feed… */
const G = {
  leave: { label: tx('Рұқсат сұрау'), icon: 'qr', color: '#2563eb' },
  book: { label: tx('Брондау'), icon: 'calendar', color: '#7c3aed' },
  contest: { label: tx('Жарыс'), icon: 'star', color: '#d97706' },
  conduct: { label: tx('Ескертпе'), icon: 'flag', color: '#dc2626' },
  feed: { label: tx('Лента'), icon: 'megaphone', color: '#db2777' },
  act: { label: tx('Бастамалар'), icon: 'target', color: '#ea580c' },
  survey: { label: tx('Сауалнама'), icon: 'poll', color: '#0d9488' },
  dorm: { label: tx('Жатақхана'), icon: 'sun', color: '#0284c7' },
  duty: { label: tx('Кезекшілік'), icon: 'clock', color: '#475569' },
  plan: { label: tx('Жоспар'), icon: 'list', color: '#16a34a' },
  reg: { label: tx('Тіркелу өтініштері'), icon: 'userplus', color: '#4f46e5' },
  rep: { label: tx('Чат шағымдары'), icon: 'flag', color: '#b91c1c' },
  sys: { label: 'Key To Life', icon: 'bell', color: '#16264f' },
}
const PREFIX: [string[], keyof typeof G][] = [
  [['/leaves', '/v/', '/leave'], 'leave'],
  [['/bookings', '/book'], 'book'],
  [['/contest'], 'contest'],
  [['/conduct'], 'conduct'],
  [['/p/', '/proposals', '/feed', '/?'], 'feed'],
  [['/a/', '/activities', '/events'], 'act'],
  [['/surveys'], 'survey'],
  [['/dorm'], 'dorm'],
  [['/duty'], 'duty'],
  [['/plan', '/mentor', '/class'], 'plan'],
  [['/registrations'], 'reg'],
  [['/chats/reports'], 'rep'],
]

export function noticeGroup(n: { title: string; body: string | null; link: string | null }): NoticeGroup {
  const link = n.link ?? ''
  const hit = PREFIX.find(([ps]) => ps.some((p) => link.startsWith(p)))
  const key = hit ? hit[1] : link === '/' ? 'feed' : 'sys'
  return { key, ...G[key] }
}
