import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'
import type { Session } from '@supabase/supabase-js'
import { getMe, rememberAccount, listActivities, myChatFlags, myChats, myRoles, myRegistration, setMyLang, supabase, tgLink, unreadCount, type Me, type Registration } from './lib/api'
import Registrations from './screens/Registrations'
import { Pending } from './screens/Register'
import { chosen, lang, rememberLang, setLang } from './lib/i18n'
import { FirstRunLang } from './components/LangPicker'
import { inTelegram, syncBackButton, tg } from './lib/telegram'
import Feed, { PostPage } from './screens/Feed'
import Search from './screens/Search'
import Surveys, { SurveyNew, SurveyTry, SurveyView } from './screens/Surveys'
import { Icon, PageHead, Sheet, Toaster, go, useLoad, usePath } from './components/ui'
import { ledActivities } from './components/FeedCard'
import Login from './screens/Login'
import Plan from './screens/Plan'
import Chats, { Reports } from './screens/Chats'
import ChatRoom from './screens/ChatRoom'
import Activities from './screens/Activities'
import ActivityDetail from './screens/ActivityDetail'
import ActivityForm from './screens/ActivityForm'
import ActivitySettings from './screens/ActivitySettings'
import Notifications from './screens/Notifications'
import Profile from './screens/Profile'
import Book from './screens/Book'
import Bookings from './screens/Bookings'
import LeaveForm from './screens/LeaveForm'
import Leaves from './screens/Leaves'
import Verify from './screens/Verify'
import Duty from './screens/Duty'
import Calendars from './screens/Calendars'
import Timetable from './screens/Timetable'
import MyActivities from './screens/MyActivities'
import Dorm from './screens/Dorm'
import Moved from './screens/Moved'
import Conduct from './screens/Conduct'
import Mentor from './screens/Mentor'
import Journal from './screens/Journal'
import Resources from './screens/Resources'
import Projects from './screens/Projects'
import ScheduleEditor from './screens/ScheduleEditor'
import Etude from './screens/Etude'
import LessonRoll from './screens/LessonRoll'
import RollSuggest from './components/RollSuggest'
import AddUser from './screens/AddUser'
import Feedback from './screens/Feedback'
import About from './screens/About'
import Certificate, { MyCertificates } from './screens/Certificate'
import { MenuCard } from './components/HomeWidgets'
import { GoalForm, HabitForm } from './components/Goals'
import { TILE, Tile } from './components/MenuArt'
import { tx } from './lib/i18n'
import Contests from './screens/Contests'
import Explore from './screens/Explore'
import Today from './screens/Today'
import ContestDetail from './screens/ContestDetail'
import ContestForm from './screens/ContestForm'

// the canteen's Google Form for feedback
const CANTEEN_FORM = 'https://docs.google.com/forms/d/e/1FAIpQLSc4BWrq8LtQ3axHfn2gw2xrMQqmjfVLRgIlzYW6Uc9zVzFqxQ/viewform'

const Ctx = createContext<{ me: Me; refreshBadge: () => void }>(null!)
export const useMe = () => useContext(Ctx)

export const isApprover = (me: Me) => me.role === 'deputy' || me.role === 'admin' || me.role === 'class_teacher'
// class teachers add students to their own class (checked by the server); deputies add anyone
export const canAddUsers = (me: Me) => me.role !== 'student'

export default function App() {
  const [session, setSession] = useState<Session | null | undefined>(undefined)
  const [me, setMe] = useState<Me | null>(null)
  const [err, setErr] = useState('')
  const [reg, setReg] = useState<Registration | null>(null)

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setSession(data.session))
    const { data } = supabase.auth.onAuthStateChange((_e, s) => { setSession(s); if (s) rememberAccount(s) })
    return () => data.subscription.unsubscribe()
  }, [])
  useEffect(() => {
    if (!session) { setMe(null); return }
    // no profile yet: a self sign-up waiting for approval
    getMe(session.user.id).then(setMe, async (e) => {
      const r = await myRegistration(session.user.id).catch(() => null)
      if (r) setReg(r); else setErr(String(e.message ?? e))
    })
  }, [session?.user.id])
  // a language picked on another device follows the account; one picked here is saved to it (the bot uses it)
  useEffect(() => { if (me && session) rememberAccount(session, me) }, [me, session])
  useEffect(() => {
    if (!me) return
    // same language as now: just keep it, no reload
    if (!chosen && me.lang) { if (me.lang === lang) rememberLang(me.lang); else setLang(me.lang) }
    else if (chosen && me.lang !== chosen) setMyLang(chosen).catch(() => {})
  }, [me])

  if (session === undefined || (session && !me && !err && !reg)) return <div className="min-h-dvh grid place-items-center text-muted">{tx('Жүктелуде…')}</div>
  if (!session) return <><Login /><Toaster /></>
  if (!me && reg) return <Pending name={reg.full_name} status={reg.status} note={reg.note} onCheck={() => location.reload()} onSignOut={() => { setReg(null); supabase.auth.signOut() }} />
  if (!me) return <div className="p-6 text-danger" role="alert">{tx('Профиль табылмады:')}{' '}{err}. <button className="underline" onClick={() => supabase.auth.signOut()}>{tx('Шығу')}</button></div>
  if (!chosen && !me.lang) return <><FirstRunLang signedIn /><Toaster /></>
  if (!chosen && me.lang !== lang) return <div className="min-h-dvh grid place-items-center text-muted">{tx('Жүктелуде…')}</div>
  return <Shell me={me} />
}

function Shell({ me }: { me: Me }) {
  const path = usePath()
  const [badge, setBadge] = useState(0)
  const [sheet, setSheet] = useState<null | 'menu' | 'adduser' | 'goal' | 'habit'>(null)
  const [planKey, setPlanKey] = useState(0)
  // who may write in the feed: staff, parliament, and students who lead an initiative or hold a role in one
  const voice = useLoad(async () => me.role !== 'student' || me.parliament ? true
    : Promise.all([myRoles(me.id), listActivities()]).then(([r, a]) => r.length > 0 || ledActivities(me, a).length > 0), [me.id])
  const [collapsed, setCollapsed] = useState(() => {
    try { return localStorage.getItem('desktop_nav_collapsed') === '1' }
    catch { return false }
  })
  const toggleCollapse = () => {
    setCollapsed((prev) => {
      const next = !prev
      try { localStorage.setItem('desktop_nav_collapsed', next ? '1' : '0') } catch { /* ignore */ }
      return next
    })
  }
  const toPlan = () => { setSheet(null); setPlanKey(planKey + 1); go('/plan') }
  // notifications + unread chat messages; shortcut: polled on navigation, add realtime for the badge if it feels stale
  // muted and archived chats do not count
  const refreshBadge = () => { Promise.all([unreadCount(), myChats().catch(() => []), myChatFlags().catch(() => [])]).then(([n, c, f]) => {
    const quiet = new Set(f.map((x) => x.chat_id))
    setBadge(n + c.reduce((s, x) => s + (quiet.has(x.id) ? 0 : x.unread), 0))
  }) }
  useEffect(refreshBadge, [path])
  useEffect(() => syncBackButton(['/', '/plan', '/explore', '/chats', '/profile'].includes(path) ), [path])
  // signed in with ЖСН inside Telegram → remember this Telegram account
  useEffect(() => { if (inTelegram && tg) tgLink(tg.initData).catch(() => {}) }, [me.id])

  const [, seg, id] = path.split('?')[0].split('/')
  let screen
  if (seg === 'a' && id === 'new') screen = <ActivityForm />
  else if (seg === 'a' && id === 'copy') screen = <ActivityForm key={path} copyOf={path.split('/')[3]} />
  else if (seg === 'a' && path.endsWith('/settings')) screen = <ActivitySettings id={id} />
  else if (seg === 'a' && path.endsWith('/edit')) screen = <ActivityForm id={id} />
  else if (seg === 'a' && id) screen = <ActivityDetail id={id} />
  else if (seg === 'activities' && (id === 'mine' || id === 'review' || id === 'archive')) screen = <Activities tab={id} />
  else if (seg === 'contests') screen = <Contests />
  else if (seg === 'contest' && id === 'new') screen = <ContestForm key="new" />
  else if (seg === 'contest' && path.split('?')[0].endsWith('/edit')) screen = <ContestForm key={path} id={id} />
  else if (seg === 'contest' && id) screen = <ContestDetail key={id} id={id} apply={path.includes('apply=1')} />
  else if (seg === 'book') screen = <Book key={path} resource={id || undefined} />
  else if (seg === 'search') screen = <Search />
  else if (seg === 'bookings') screen = <Bookings tab={(id as 'mine' | 'review' | 'places') || 'mine'} />
  else if (seg === 'leave') screen = <LeaveForm />
  else if (seg === 'leaves') screen = <Leaves />
  else if (seg === 'v') screen = <Verify code={id || undefined} />
  else if (seg === 'duty') screen = <Duty />
  else if (seg === 'calendars') screen = <Calendars />
  else if (seg === 'timetable') screen = <Timetable classId={id} />
  // class management moved to RoadMap; students keep their own анкета, calendar and resources here
  else if (seg === 'class' || seg === 'council' || (me.role !== 'student' && (seg === 'mentor' || seg === 'journal' || seg === 'resources' || seg === 'projects'))) screen = <Moved path={path} />
  else if (seg === 'mentor') screen = <Mentor key={path} studentId={id} classId={new URLSearchParams(path.split('?')[1] ?? '').get('class') ?? undefined} />
  else if (seg === 'resources') screen = <Resources key={path} classId={id} />
  else if (seg === 'projects') screen = <Projects />
  else if (seg === 'journal') screen = <Journal key={path} classId={id} />
  else if (seg === 'conduct') screen = <Conduct key={path} openNew={path.includes('new=1')} />
  else if (seg === 'dorm') screen = <Dorm key={path} sub={id} arg={path.split('?')[0].split('/')[3]} />
  else if (seg === 'my') screen = <MyActivities kind={id} />
  else if (seg === 'chats' && id === 'system') screen = <Notifications key={path} group={new URLSearchParams(path.split('?')[1] ?? '').get('g') ?? undefined} />
  else if (seg === 'chats' && id === 'reports') screen = <Reports />
  else if (seg === 'chats') screen = <Chats />
  else if (seg === 'c' && id) screen = <ChatRoom key={id} id={id} />
  else if (seg === 'notifications') screen = <Notifications />
  else if (seg === 'plan') screen = <Plan key={planKey} />
  else if (seg === 'explore') screen = <Explore onPlus={() => setSheet('menu')} />
  else if (seg === 'lost') screen = <Feed key="lost" query="" page="lost" />
  else if (seg === 'events') screen = <Feed key="events" query="" page="events" />
  else if (seg === 'proposals') screen = <Feed key="proposals" query="" page="proposals" />
  else if (seg === 'p' && id) screen = <PostPage key={id} id={id} />
  else if (seg === 'menu') screen = <div className="grid gap-3 pb-6"><PageHead title={tx('Асхана')} back /><MenuCard me={me} />
    <a href={CANTEEN_FORM} target="_blank" rel="noopener" onClick={(e) => { if (inTelegram && tg?.openLink) { e.preventDefault(); tg.openLink(CANTEEN_FORM) } }}
      className="h-12 rounded-md bg-accent-soft text-accent font-semibold inline-flex items-center justify-center gap-2"><Icon n="chat" size={20} />{tx('Асхана туралы пікір жазу')}</a></div>
  else if (seg === 'feedback') screen = <Feedback />
  else if (seg === 'registrations') screen = <Registrations />
  else if (seg === 'schedule' && me.role === 'admin') screen = <ScheduleEditor />
  else if (seg === 'etude' && me.role !== 'student') screen = <Etude />
  else if (seg === 'lesson' && id && me.role !== 'student') screen = <LessonRoll key={id} id={id} />
  else if (seg === 'surveys' && id === 'new') screen = <SurveyNew />
  else if (seg === 'surveys' && id?.startsWith('try-')) screen = <SurveyTry type={id.slice(4)} />
  else if (seg === 'surveys' && id) screen = <SurveyView key={id} id={id} />
  else if (seg === 'surveys') screen = <Surveys />
  else if (seg === 'profile') screen = <Profile />
  else if (seg === 'adduser') screen = <div className="grid gap-3 pb-6"><PageHead title={tx('Пайдаланушы қосу')} back /><AddUser /></div>
  else if (seg === 'certs') screen = <MyCertificates />
  else if (seg === 'cert' && id) screen = <Certificate key={id} code={id} />
  else if (seg === 'about') screen = <About tab={id === 'tips' ? 'tips' : 'news'} />
  // old links (/?t=…) still open the feed
  else if (seg === 'feed' || path.startsWith('/?')) screen = <Feed query={path.split('?')[1] ?? ''} />
  else screen = <Today />

  const tabs = [['/', 'sun', tx('Бүгін')], ['/plan', 'calendar', tx('Жоспар')], ['/explore', 'compass', tx('Шолу')], ['/chats', 'chat', tx('Чаттар')], ['/profile', 'user', tx('Мен')]] as const
  // the sections opened from Шолу keep the Шолу tab lit
  const active = (p: string) => (p === '/profile' ? ['profile', 'adduser', 'about', 'feedback', 'certs', 'cert', 'dorm'].includes(seg) : p === '/' ? path === '/' || path.startsWith('/?') || ['p', 'menu', 'feed'].includes(seg)
    : p === '/explore' ? ['explore', 'a', 'activities', 'lost', 'events', 'proposals', 'surveys', 'book', 'bookings', 'search', 'contests', 'contest', 'leave', 'leaves'].includes(seg)
    : p === '/chats' ? seg === 'chats' || seg === 'c' || seg === 'notifications' : path.startsWith(p))

  return (
    <Ctx.Provider value={{ me, refreshBadge }}>
      <SideNav me={me} seg={seg} active={active} badge={badge} onPlus={() => setSheet('menu')} collapsed={collapsed} onToggleCollapse={toggleCollapse} />
      <div className={`min-h-dvh pb-[calc(80px+env(safe-area-inset-bottom))] lg:pb-8 ${collapsed ? 'lg:pl-[72px]' : 'lg:pl-72'} transition-[padding] duration-200`}>
        <main className={`mx-auto ${['council', 'mentor', 'journal', 'resources', 'calendars', 'class', 'hub', 'schedule'].includes(seg) ? (collapsed ? 'max-w-[640px] lg:max-w-[1380px]' : 'max-w-[640px] lg:max-w-[1140px]') : 'max-w-[640px]'} pt-[max(8px,env(safe-area-inset-top))] pl-[max(16px,env(safe-area-inset-left))] pr-[max(16px,env(safe-area-inset-right))]`}>{screen}{me.role !== 'student' && <RollSuggest />}</main>
      </div>
      <nav aria-label={tx('Негізгі мәзір')} className="print:hidden lg:hidden fixed inset-x-0 bottom-0 z-30 bg-surface border-t border-line pb-[env(safe-area-inset-bottom)]">
        <div className="mx-auto max-w-[640px] grid grid-cols-5 h-16 items-center">
          {tabs.map(([p, icon, label]) => (
              <a key={p} href={`#${p}`} aria-current={active(p) ? 'page' : undefined}
                className={`relative grid justify-items-center gap-0.5 text-[11px] h-14 content-center ${active(p) ? 'text-accent font-semibold' : 'text-muted'}`}>
                <span className={`h-7 w-12 rounded-full grid place-items-center ${active(p) ? 'bg-accent-soft' : ''}`}><Icon n={icon} size={21} /></span>{label}
                {p === '/chats' && badge > 0 && <span className="absolute top-1.5 left-1/2 ml-1.5 min-w-5 h-5 px-1 rounded-full bg-danger text-white text-xs font-semibold grid place-items-center" aria-label={tx('{0} оқылмаған', badge)}>{badge > 9 ? '9+' : badge}</span>}
              </a>
          ))}
        </div>
      </nav>

      {sheet === 'menu' && (
        <Sheet title={tx('Не істейміз?')} onClose={() => setSheet(null)}>
          <div className="grid grid-cols-6 gap-3">
            <Tile art="qr" size="big" className={`col-span-6 h-32 ${TILE.qr}`} title={tx('QR тексеру')} text={tx('Рұқсат, бронь, сертификат, жатақхана заты')} onClick={() => { setSheet(null); go('/v/') }} />
            <Tile art="pass" className={`col-span-3 h-36 ${TILE.pass}`} title={tx('Рұқсат сұрау')} text={me.role === 'student' ? tx('Сыртқа шығу, сабақтан') : tx('Өтініштер, бүгінгілер')} onClick={() => { setSheet(null); go(me.role === 'student' ? '/leave/new' : '/leaves') }} />
            <Tile art="book" className={`col-span-3 h-36 ${TILE.book}`} title={tx('Броньдау')} text={tx('Кабинет, спортзал, шай бөлмесі')} onClick={() => { setSheet(null); go('/book') }} />
            {voice.data && <Tile art="feed" className={`col-span-3 h-36 ${TILE.feed}`} title={tx('Лента жазу')} text={tx('Жаңалық, хабарландыру')} onClick={() => { setSheet(null); go('/feed?new=1') }} />}
            <Tile art="idea" className={`${voice.data ? 'col-span-3 h-36' : 'col-span-6 h-28'} ${TILE.idea}`} title={tx('Бастама ұсыну')} text={tx('Үйірме, клуб, команда')} onClick={() => { setSheet(null); go('/a/new') }} />
            {me.role !== 'student' && <Tile art="cert" className={`col-span-6 h-28 ${TILE.cert}`} title={tx('Жарыс қосу')} text={tx('Бар жарыс не өз жарысыңыз: мұқаба, кезеңдер, ереже')} onClick={() => { setSheet(null); go('/contest/new') }} />}
            {(() => {
              const span = me.role === 'student' || me.role === 'admin' ? 'col-span-3' : 'col-span-2'   // 2, 4 or 3 small tiles
              return <>
                <Tile art="plan" size="small" className={`${span} ${TILE.plan}`} title={tx('Жаңа жоспар')} beta onClick={() => setSheet('goal')} />
                <Tile art="habit" size="small" className={`${span} ${TILE.habit}`} title={tx('Жаңа әдет')} beta onClick={() => setSheet('habit')} />
                {me.role === 'admin' && <Tile art="user" size="small" className={`${span} ${TILE.user}`} title={tx('Пайдаланушы қосу')} onClick={() => setSheet('adduser')} />}
                {me.role !== 'student' && <Tile art="pass" size="small" className={`${span} ${TILE.pass}`} title={tx('Ескертпе жазу')} onClick={() => { setSheet(null); go('/conduct?new=1') }} />}
              </>
            })()}
          </div>
        </Sheet>
      )}
      {sheet === 'goal' && <Sheet title={tx('Жаңа жоспар')} onClose={() => setSheet(null)}><GoalForm parent={null} pick onDone={toPlan} /></Sheet>}
      {sheet === 'habit' && <Sheet title={tx('Жаңа әдет')} onClose={() => setSheet(null)}><HabitForm onDone={toPlan} /></Sheet>}
      {sheet === 'adduser' && <Sheet title={tx('Пайдаланушы қосу')} onClose={() => setSheet(null)}><AddUser /></Sheet>}
      <Toaster />
    </Ctx.Provider>
  )
}



/** Wide screens: the main tabs and, for staff, the class management sections on the left. */
function SideNav({
  me,
  seg,
  active,
  badge,
  onPlus,
  collapsed,
  onToggleCollapse,
}: {
  me: Me
  seg: string
  active: (p: string) => boolean
  badge: number
  onPlus: () => void
  collapsed: boolean
  onToggleCollapse: () => void
}) {
  const link = (href: string, icon: string, label: string, on: boolean, extra?: ReactNode) => {
    if (collapsed) {
      return (
        <a
          key={href}
          href={`#${href}`}
          aria-current={on ? 'page' : undefined}
          title={label}
          aria-label={label}
          className={`relative size-11 mx-auto rounded-xl grid place-items-center transition-colors ${
            on ? 'bg-accent-soft text-accent' : 'text-muted hover:text-base hover:bg-surface-2'
          }`}
        >
          <Icon n={icon} size={20} />
          {extra}
        </a>
      )
    }
    return (
      <a
        key={href}
        href={`#${href}`}
        aria-current={on ? 'page' : undefined}
        className={`flex items-center gap-3 h-11 px-3 rounded-xl text-sm transition-colors ${
          on ? 'bg-accent-soft text-accent font-semibold' : 'hover:bg-surface-2'
        }`}
      >
        <Icon n={icon} size={20} />
        <span className="flex-1 truncate">{label}</span>
        {extra}
      </a>
    )
  }

  const chatBadge = badge > 0 ? (
    collapsed ? (
      <span
        className="absolute top-1 right-1 min-w-4 h-4 px-1 rounded-full bg-danger text-white text-[10px] font-semibold grid place-items-center ring-2 ring-surface"
        aria-label={tx('{0} оқылмаған', badge)}
      >
        {badge > 9 ? '9+' : badge}
      </span>
    ) : (
      <span
        className="min-w-5 h-5 px-1 rounded-full bg-danger text-white text-xs font-semibold grid place-items-center"
        aria-label={tx('{0} оқылмаған', badge)}
      >
        {badge > 9 ? '9+' : badge}
      </span>
    )
  ) : null

  return (
    <aside
      aria-label={tx('Бүйір мәзір')}
      className={`print:hidden hidden lg:flex fixed inset-y-0 left-0 z-30 ${
        collapsed ? 'w-[72px] px-2 py-3' : 'w-72 p-3'
      } flex-col gap-1 overflow-x-hidden overflow-y-auto border-r border-line bg-surface transition-[width] duration-200`}
    >
      {collapsed ? (
        <div className="flex flex-col items-center gap-2 mb-2">
          <button
            type="button"
            onClick={onToggleCollapse}
            title={tx('Мәзірді ашу')}
            aria-label={tx('Мәзірді ашу')}
            className="size-10 rounded-xl grid place-items-center text-muted hover:text-base hover:bg-surface-2 transition"
          >
            <Icon n="chev" size={20} />
          </button>
          <button
            type="button"
            onClick={onPlus}
            title={tx('Әрекет')}
            aria-label={tx('Әрекет')}
            className="size-11 rounded-xl bg-hero text-gold grid place-items-center shadow-xs hover:opacity-95 transition"
          >
            <Icon n="plus" size={22} />
          </button>
        </div>
      ) : (
        <>
          <div className="flex items-center justify-between px-3 py-2 mb-1">
            <span className="text-lg font-bold tracking-tight">Key To Life</span>
            <button
              type="button"
              onClick={onToggleCollapse}
              title={tx('Мәзірді жиыру')}
              aria-label={tx('Мәзірді жиыру')}
              className="p-1.5 rounded-lg text-muted hover:text-base hover:bg-surface-2 transition"
            >
              <Icon n="back" size={18} />
            </button>
          </div>
          <button
            type="button"
            onClick={onPlus}
            className="mb-2 flex items-center justify-center gap-2 h-11 w-full rounded-xl bg-hero text-gold font-semibold shadow-xs hover:opacity-95 transition"
          >
            <Icon n="plus" size={20} />
            {tx('Әрекет')}
          </button>
        </>
      )}

      {link('/', 'sun', tx('Бүгін'), active('/'))}
      {link('/plan', 'calendar', tx('Жоспар'), active('/plan'))}
      {link('/explore', 'compass', tx('Шолу'), active('/explore'))}
      {link('/chats', 'chat', tx('Чаттар'), active('/chats'), chatBadge)}
      {link('/profile', 'user', tx('Мен'), active('/profile') && seg !== 'dorm')}
      {me.role === 'admin' && link('/schedule', 'clock', tx('Кесте редакторы'), seg === 'schedule')}
      {me.role === 'student' && me.class && link('/resources', 'book', tx('Сынып ресурстары'), seg === 'resources')}
      {me.role === 'student' && me.class && link('/journal', 'calendar', tx('Сынып күнтізбесі'), seg === 'journal')}
      {me.role === 'student' && me.class && link('/projects', 'flag', tx('Сынып жобалары'), seg === 'projects')}
      {me.role !== 'student' && (
        <>
          {collapsed ? (
            <div className="my-2.5 mx-auto w-8 h-px bg-line" title={tx('Сыныпты басқару')} />
          ) : (
            <p className="mt-4 px-3 pb-1 text-xs font-semibold uppercase tracking-wider text-muted">
              {tx('Сыныпты басқару')}
            </p>
          )}
          {me.role !== 'teacher' && link('/class', 'route', 'RoadMap', seg === 'class')}
          {link('/dorm', 'home', tx('Жатақхана'), seg === 'dorm')}
          {link('/conduct', 'flag', tx('Тәртіп ескертпелері'), seg === 'conduct')}
        </>
      )}
    </aside>
  )
}
