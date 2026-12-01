import { useEffect, useState } from 'react'
import { useMe } from '../App'
import { ContestCover } from '../components/ContestStories'
import { applyContest, classesFor, currentStage, decideContestApp, fieldOf, levelName, loadContests, regOpen, removeClassTeam, saveClassTeam, spanOf, type ClassRow, type ClassTeam, type Contest, type ContestData } from '../lib/contests'
import { errText } from '../lib/api'
import { fmtDate, today } from '../lib/time'
import { Badge, Button, Card, ErrorBox, Field, Icon, PageHead, Sheet, Skeleton, inputCls, toast, useLoad } from '../components/ui'
import { tx } from '../lib/i18n'

const APP: Record<string, [string, 'warn' | 'ok' | 'bad']> = { pending: [tx('Күтуде'), 'warn'], approved: [tx('Расталды'), 'ok'], rejected: [tx('Бас тартылды'), 'bad'] }

export default function ContestDetail({ id, apply }: { id: string; apply?: boolean }) {
  const { me } = useMe()
  const q = useLoad(loadContests, [id])
  const [asking, setAsking] = useState(false)
  useEffect(() => { if (apply) setAsking(true) }, [apply])
  const d = q.data
  const c = d?.contests.find((x) => x.id === id)
  if (q.loading && !d) return <><PageHead title={tx('Жарыс')} back /><Skeleton rows={5} /></>
  if (q.error || !d || !c) return <><PageHead title={tx('Жарыс')} back /><ErrorBox text={q.error ?? tx('Табылмады')} retry={q.reload} /></>

  const st = d.stages.filter((s) => s.contest_id === id)
  const cats = d.categories.filter((x) => x.contest_id === id)
  const teachers = d.teachers.filter((t) => t.contest_id === id).map((t) => d.people[t.teacher_id]).filter(Boolean)
  const [from, to] = spanOf(c, st)
  const [, field, emoji] = fieldOf(c.field)
  const now = currentStage(st)
  const canEdit = me.role !== 'student' && (c.author_id === me.id || me.role === 'deputy' || me.role === 'admin')
  const myApp = d.apps.find((a) => a.contest_id === id && a.student_id === me.id)
  const apps = me.role === 'student' ? [] : d.apps.filter((a) => a.contest_id === id)
  const facts: [string, string][] = [
    ['calendar', from ? (from === to || !to ? fmtDate(from) : `${fmtDate(from)} – ${fmtDate(to)}`) : ''],
    ['pin', c.is_online ? tx('Онлайн') : c.location ?? ''],
    ['users', c.team_size ? tx('Командада {0}', c.team_size) : ''],
    ['user', c.grades.length ? tx('{0} сыныптар', c.grades.join(', ')) : ''],
    ['wallet', c.fee_text ?? ''],
  ]

  return (
    <div className="grid gap-4 pb-8">
      <div className="relative -mx-4 -mt-4 @lg:mx-0 @lg:mt-0 @lg:rounded-lg overflow-hidden h-60 text-white">
        <ContestCover c={c} big className="absolute inset-0 size-full" />
        <span aria-hidden className="absolute inset-0 bg-[linear-gradient(180deg,rgba(0,0,0,.45),rgba(0,0,0,0)_35%,rgba(0,0,0,.8))]" />
        <button type="button" onClick={() => history.back()} aria-label={tx('Артқа')} className="absolute left-2 top-[max(8px,env(safe-area-inset-top))] size-11 grid place-items-center"><Icon n="back" size={24} /></button>
        {canEdit && <a href={`#/contest/${c.id}/edit`} className="absolute right-3 top-[max(12px,env(safe-area-inset-top))] h-9 px-3 rounded-full bg-black/40 backdrop-blur text-sm font-semibold inline-flex items-center gap-1"><Icon n="edit" size={16} />{tx('Өзгерту')}</a>}
        <div className="absolute inset-x-4 bottom-4 grid gap-1">
          <p className="text-sm font-semibold opacity-90">{emoji} {field}{levelName(c.level) && ` · ${levelName(c.level)}`}{c.status !== 'published' && ` · ${tx('Жоба')}`}</p>
          <h1 className="text-[26px] font-bold leading-tight text-balance">{c.title}</h1>
          {c.organizer && <p className="text-sm opacity-85">{c.organizer}</p>}
        </div>
      </div>

      {c.per_class && <ClassTeams c={c} d={d} reload={q.reload} />}

      {me.role === 'student' && !c.per_class && (myApp
        ? <Card className="flex items-center gap-3"><span className="flex-1 font-semibold">{tx('Өтініміңіз')}</span><Badge tone={APP[myApp.status][1]}>{APP[myApp.status][0]}</Badge></Card>
        : regOpen(c) ? <Button block onClick={() => setAsking(true)}>{tx('Қатысамын')}{c.reg_deadline ? ` · ${tx('{0} дейін', fmtDate(c.reg_deadline))}` : ''}</Button>
        : <p className="text-sm text-muted text-center">{tx('Тіркеу жабық')}</p>)}

      <Card className="grid gap-2">
        {facts.filter((f) => f[1]).map(([icon, text]) => <p key={icon} className="flex gap-2.5 items-center"><Icon n={icon} size={18} className="text-muted shrink-0" />{text}</p>)}
        {c.url && <a href={c.url} target="_blank" rel="noopener" className="flex gap-2.5 items-center text-accent font-semibold"><Icon n="link" size={18} className="shrink-0" />{tx('Ресми сайт')}</a>}
        {c.description && <p className="text-muted whitespace-pre-line mt-1">{c.description}</p>}
      </Card>

      {st.length > 0 && (
        <section className="grid gap-2">
          <h2 className="font-semibold">{tx('Кезеңдер')}</h2>
          <ol className="grid">
            {st.map((s, i) => {
              const past = !!s.on_date && s.on_date < today(), cur = s === now
              return (
                <li key={s.id ?? i} className="grid grid-cols-[20px_1fr] gap-3">
                  <span className="grid justify-items-center">
                    <span className={`size-3.5 rounded-full mt-1.5 border-2 ${cur ? 'bg-accent border-accent' : past ? 'bg-muted border-muted' : 'border-accent bg-surface'}`} />
                    {i < st.length - 1 && <span className="w-0.5 flex-1 bg-line" />}
                  </span>
                  <span className={`pb-4 ${past ? 'text-muted' : ''}`}>
                    <span className="font-semibold">{s.name}</span>{cur && <span className="ml-2"><Badge tone="accent">{tx('Қазір')}</Badge></span>}
                    <span className="block text-sm text-muted tabular-nums">{[s.on_date && fmtDate(s.on_date), levelName(s.level), s.format, s.location].filter(Boolean).join(' · ')}</span>
                  </span>
                </li>
              )
            })}
          </ol>
        </section>
      )}

      {(cats.length > 0 || c.rules_text) && (
        <section className="grid gap-2">
          <h2 className="font-semibold">{cats.length ? tx('Санаттар мен ережелер') : tx('Ережелер')}</h2>
          {cats.map((x) => (
            <details key={x.id} className="rounded-lg bg-surface shadow-card p-4 group">
              <summary className="font-semibold cursor-pointer list-none flex items-center gap-2"><span className="flex-1">{x.name}</span><Icon n="chev" size={18} className="text-muted group-open:rotate-90 transition-transform" /></summary>
              {x.rules_text && <p className="whitespace-pre-line text-sm mt-2">{x.rules_text}</p>}
              {x.rules_url && <a href={x.rules_url} target="_blank" rel="noopener" className="text-sm text-accent font-semibold mt-2 inline-block">{tx('Ереже файлы')} →</a>}
            </details>
          ))}
          {c.rules_text && <details className="rounded-lg bg-surface shadow-card p-4 group" open={!cats.length}>
            <summary className="font-semibold cursor-pointer list-none flex items-center gap-2"><span className="flex-1">{tx('Жалпы ережелер')}</span><Icon n="chev" size={18} className="text-muted group-open:rotate-90 transition-transform" /></summary>
            <p className="whitespace-pre-line text-sm mt-2">{c.rules_text}</p></details>}
        </section>
      )}

      {teachers.length > 0 && <p className="text-sm text-muted">{tx('Жауапты мұғалімдер')}: {teachers.map((t) => t.full_name).join(', ')}</p>}

      {apps.length > 0 && <Apps d={d} apps={apps} reload={q.reload} />}
      {asking && me.role === 'student' && !c.per_class && !myApp && regOpen(c) && <Sheet title={tx('Қатысуға өтінім')} onClose={() => setAsking(false)}><ApplyForm c={c} d={d} onDone={() => { setAsking(false); q.reload() }} /></Sheet>}
    </div>
  )
}

function ApplyForm({ c, d, onDone }: { c: Contest; d: ContestData; onDone: () => void }) {
  const teachers = d.teachers.filter((t) => t.contest_id === c.id).map((t) => d.people[t.teacher_id]).filter(Boolean)
  const cats = d.categories.filter((x) => x.contest_id === c.id)
  const [teacher, setTeacher] = useState(teachers.length === 1 ? teachers[0].id : '')
  const [cat, setCat] = useState(cats.length === 1 ? cats[0].id ?? '' : '')
  const [msg, setMsg] = useState('')
  const [agree, setAgree] = useState(false)
  const [busy, setBusy] = useState(false)
  const rules = !!c.rules_text || cats.some((x) => x.rules_text || x.rules_url)
  const send = async () => {
    if (cats.length && !cat) return toast(tx('Санатты таңдаңыз'))
    if (!teacher) return toast(tx('Мұғалімді таңдаңыз'))
    if (rules && !agree) return toast(tx('Ережемен танысқаныңызды белгілеңіз'))
    setBusy(true)
    try { await applyContest(c, teacher, msg, cat || null); toast(c.needs_approval ? tx('Өтінім жіберілді') : tx('Тіркелдіңіз')); onDone() }
    catch (e) { toast(errText(e)) } finally { setBusy(false) }
  }
  const pick = (v: string, cur: string, set: (v: string) => void, label: string) => (
    <button key={v} type="button" role="radio" aria-checked={cur === v} onClick={() => set(v)}
      className={`min-h-11 px-4 rounded-full border-2 text-sm font-semibold ${cur === v ? 'border-accent bg-accent-soft text-accent' : 'border-line'}`}>{label}</button>)
  return (
    <div className="grid gap-4">
      {cats.length > 0 && <div className="grid gap-2"><p className="text-sm font-semibold">{tx('Санат')}</p>
        <div role="radiogroup" className="flex flex-wrap gap-2">{cats.map((x) => pick(x.id!, cat, setCat, x.name))}</div></div>}
      <div className="grid gap-2"><p className="text-sm font-semibold">{tx('Қай мұғалімге')}</p>
        <div role="radiogroup" className="flex flex-wrap gap-2">{teachers.map((t) => pick(t.id, teacher, setTeacher, t.full_name))}</div></div>
      <Field label={tx('Хабарлама (міндетті емес)')}>{(i) => <textarea id={i} value={msg} maxLength={500} onChange={(e) => setMsg(e.target.value)} className={`${inputCls} h-24 py-2`} placeholder={tx('Мысалы: былтыр да қатыстым')} />}</Field>
      {rules && <label className="flex items-center gap-3 min-h-11"><input type="checkbox" checked={agree} onChange={(e) => setAgree(e.target.checked)} className="size-5 accent-[var(--accent)]" />{tx('Ережемен таныстым')}</label>}
      <Button block loading={busy} onClick={send}>{tx('Жіберу')}</Button>
    </div>
  )
}

function Apps({ d, apps, reload }: { d: ContestData; apps: ContestData['apps']; reload: () => void }) {
  const decide = async (id: string, s: 'approved' | 'rejected') => { try { await decideContestApp(id, s); reload() } catch (e) { toast(errText(e)) } }
  return (
    <section className="grid gap-2">
      <h2 className="font-semibold">{tx('Өтінімдер · {0}', apps.length)}</h2>
      <Card className="p-0 divide-y divide-line">
        {apps.map((a) => {
          const p = d.people[a.student_id], cat = d.categories.find((x) => x.id === a.category_id)
          return (
            <div key={a.id} className="px-4 py-3 grid gap-1">
              <div className="flex items-center gap-2"><span className="flex-1 font-semibold">{p?.full_name ?? '—'} <span className="text-sm text-muted font-normal">{p?.class_name}</span></span><Badge tone={APP[a.status][1]}>{APP[a.status][0]}</Badge></div>
              {(cat || a.message) && <p className="text-sm text-muted">{[cat?.name, a.message].filter(Boolean).join(' · ')}</p>}
              {a.status === 'pending' && <div className="flex gap-2 mt-1"><Button onClick={() => decide(a.id, 'approved')}>{tx('Растау')}</Button><Button kind="danger" onClick={() => decide(a.id, 'rejected')}>{tx('Бас тарту')}</Button></div>}
            </div>
          )
        })}
      </Card>
    </section>
  )
}

/** A mandatory class contest: each class of its grades fields a team. The class teacher, the tutor or a deputy registers it. */
function ClassTeams({ c, d, reload }: { c: Contest; d: ContestData; reload: () => void }) {
  const { me } = useMe()
  const deputy = me.role === 'deputy' || me.role === 'admin'
  const [edit, setEdit] = useState<ClassRow | null>(null)
  const list = classesFor(c, d)
  const teamOf = (k: ClassRow) => d.teams.find((t) => t.contest_id === c.id && t.class_id === k.id)
  const done = list.filter(teamOf).length
  const mineFirst = [...list].sort((a, b) => Number(b.teacher_id === me.id || b.tutor_id === me.id) - Number(a.teacher_id === me.id || a.tutor_id === me.id))
  return (
    <section className="grid gap-2">
      <Card className="grid gap-1 border-l-4 border-l-[#f5b730]">
        <p className="font-semibold">{tx('Мектепішілік міндетті жарыс')}</p>
        <p className="text-sm text-muted">{tx('Әр сынып {0} команда шығарады. Команданы сынып жетекшісі тіркейді.', c.per_class!)}</p>
        <div className="h-2 rounded-full bg-surface-2 overflow-hidden mt-2"><div className="h-full bg-success" style={{ width: `${list.length ? (done / list.length) * 100 : 0}%` }} /></div>
        <p className="text-sm tabular-nums">{tx('Тіркелген сыныптар: {0} / {1}', done, list.length)}</p>
      </Card>
      <Card className="p-0 divide-y divide-line">
        {mineFirst.map((k) => {
          const t = teamOf(k), can = deputy || k.teacher_id === me.id || k.tutor_id === me.id
          return (
            <div key={k.id} className="flex items-center gap-3 px-4 py-2.5">
              <span className="size-10 rounded-md bg-accent-soft text-accent font-bold grid place-items-center shrink-0 text-sm">{k.name}</span>
              <span className="flex-1 min-w-0">
                <span className="block font-medium truncate">{t ? t.name || tx('Команда тіркелді') : tx('Тіркелмеген')}</span>
                {t && <span className="block text-xs text-muted truncate">{tx('{0} оқушы', t.member_ids.length)}{t.note ? ` · ${t.note}` : ''}</span>}
              </span>
              {can ? <button type="button" onClick={() => setEdit(k)} className={`h-9 px-3 rounded-full text-sm font-semibold shrink-0 ${t ? 'border border-line' : 'bg-accent text-on-accent'}`}>{t ? tx('Өзгерту') : tx('Тіркеу')}</button>
                : <Badge tone={t ? 'ok' : 'warn'}>{t ? tx('Дайын') : tx('Күтуде')}</Badge>}
            </div>
          )
        })}
      </Card>
      {edit && <Sheet title={tx('{0} сыныбының командасы', edit.name)} onClose={() => setEdit(null)}><TeamForm c={c} k={edit} d={d} team={teamOf(edit)} onDone={() => { setEdit(null); reload() }} /></Sheet>}
    </section>
  )
}

function TeamForm({ c, k, d, team, onDone }: { c: Contest; k: ClassRow; d: ContestData; team?: ClassTeam; onDone: () => void }) {
  const students = Object.values(d.people).filter((p) => !p.staff && p.class_name === k.name).sort((a, b) => a.full_name.localeCompare(b.full_name, 'kk'))
  const [name, setName] = useState(team?.name ?? `${k.name}`)
  const [members, setMembers] = useState<string[]>(team?.member_ids ?? [])
  const [note, setNote] = useState(team?.note ?? '')
  const [busy, setBusy] = useState(false)
  const save = async () => {
    setBusy(true)
    try { await saveClassTeam(c.id, k.id, { name, member_ids: members, note }, team?.id); toast(tx('Команда тіркелді')); onDone() } catch (e) { toast(errText(e)) } finally { setBusy(false) }
  }
  const remove = async () => { if (!team) return; setBusy(true); try { await removeClassTeam(team.id); onDone() } catch (e) { toast(errText(e)) } finally { setBusy(false) } }
  return (
    <div className="grid gap-4">
      <Field label={tx('Команда атауы')}>{(i) => <input id={i} value={name} maxLength={80} onChange={(e) => setName(e.target.value)} className={inputCls} />}</Field>
      <div className="grid gap-2">
        <div className="flex items-center"><p className="text-sm font-semibold flex-1">{tx('Қатысушылар · {0}', members.length)}</p>
          <button type="button" onClick={() => setMembers(members.length === students.length ? [] : students.map((p) => p.id))} className="text-sm font-semibold text-accent">{members.length === students.length ? tx('Тазалау') : tx('Бәрін белгілеу')}</button></div>
        <div className="flex flex-wrap gap-1.5">
          {students.map((p) => { const on = members.includes(p.id); return (
            <button key={p.id} type="button" aria-pressed={on} onClick={() => setMembers(on ? members.filter((x) => x !== p.id) : [...members, p.id])}
              className={`min-h-9 px-3 rounded-full border text-sm ${on ? 'bg-accent-soft border-accent text-accent font-semibold' : 'border-line'}`}>{p.full_name}</button>) })}
          {!students.length && <p className="text-sm text-muted">{tx('Бұл сыныпта оқушы тізімі жоқ')}</p>}
        </div>
      </div>
      <Field label={tx('Ескертпе (міндетті емес)')}>{(i) => <input id={i} value={note} maxLength={300} onChange={(e) => setNote(e.target.value)} className={inputCls} placeholder={tx('Мысалы: ән — «Менің Қазақстаным»')} />}</Field>
      <Button block loading={busy} onClick={save}>{tx('Сақтау')}</Button>
      {team && <Button kind="ghost" onClick={remove}><span className="text-danger">{tx('Тіркеуді алып тастау')}</span></Button>}
    </div>
  )
}
