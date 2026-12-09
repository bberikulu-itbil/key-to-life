import { useMemo, useState } from 'react'
import { addLesson, errText, linkTeacherName, listClasses, listLessons, listResources, listStaff, removeLesson, updateLesson, updateRoom, type Lesson, type Resource, type RoomMode } from '../lib/api'
import { RoomSettings } from './Bookings'
import TeacherCard from '../components/TeacherCard'

const MODE: Record<RoomMode, string> = { open: tx('Брондауға ашық'), request: tx('Өтінішпен'), closed: tx('Жабық бөлме') }
import { clashes, roomKey, teacherKey } from '../lib/schedule'
import { hm, isoDow, today } from '../lib/time'
import { Button, Card, Chips, Empty, ErrorBox, Field, Icon, PageHead, Sheet, Skeleton, inputCls, toast, useLoad } from '../components/ui'
import { tx } from '../lib/i18n'

/* «Кесте редакторы» (admin only): the whole school's timetable as a grid by class, teacher or room,
   with clashes (one teacher or room in two places, two lessons of a class at once) marked red. */

const DAYS = [tx('Дүйсенбі'), tx('Сейсенбі'), tx('Сәрсенбі'), tx('Бейсенбі'), tx('Жұма'), tx('Сенбі'), tx('Жексенбі')]
const BELLS: [string, string][] = [['08:30', '09:15'], ['09:20', '10:05'], ['10:35', '11:20'], ['11:25', '12:10'], ['12:15', '13:00'], ['13:50', '14:35'], ['14:40', '15:25'], ['15:30', '16:15']]
type By = 'class' | 'teacher' | 'room' | 'rules'
const WHY = { teacher: tx('мұғалім екі жерде'), room: tx('кабинет бос емес'), class: tx('сыныпта бір сабақ екі рет') }
type Draft = Partial<Lesson> & { class_id: string; weekday: number; start_time: string; end_time: string }

export default function ScheduleEditor() {
  const lessons = useLoad(() => listLessons({}), [])
  const classes = useLoad(listClasses, [])
  const staff = useLoad(listStaff, [])
  const rooms = useLoad(listResources, [])
  const [room, setRoom] = useState<Resource | null>(null)
  const [teacher, setTeacher] = useState<{ id: string | null; name: string } | null>(null)
  const [by, setBy] = useState<By>('class')
  const [wd, setWd] = useState(isoDow(today()))
  const [q, setQ] = useState('')
  const [edit, setEdit] = useState<Draft | null>(null)

  // only the lessons in force today (or not started yet) are edited here
  const all = useMemo(() => (lessons.data ?? []).filter((l) => !l.valid_to || l.valid_to >= today()), [lessons.data])
  const clash = useMemo(() => clashes(all), [all])
  // bell slots: the usual bells plus any other times already used
  const slots = useMemo(() => {
    const m = new Map(BELLS.map(([a, b]) => [`${a}-${b}`, [a, b] as [string, string]]))
    for (const l of all) m.set(`${hm(l.start_time)}-${hm(l.end_time)}`, [hm(l.start_time), hm(l.end_time)])
    return [...m.values()].sort((x, y) => (x[0] + x[1]).localeCompare(y[0] + y[1]))
  }, [all])

  if (lessons.error) return <ErrorBox text={lessons.error} retry={lessons.reload} />
  if (!lessons.data || !classes.data || !staff.data) return <Skeleton />

  const cls = new Map(classes.data.map((c) => [c.id, c.name]))
  const teacherName = (l: Lesson) => l.teacher?.full_name ?? l.teacher_name ?? ''
  const day = all.filter((l) => l.weekday === wd)
  const rows: { key: string; label: string }[] = by === 'class'
    ? classes.data.map((c) => ({ key: c.id, label: c.name }))
    : [...new Map(all.map((l) => (by === 'teacher' ? [teacherKey(l), teacherName(l)] : [roomKey(l), l.room?.trim() ?? '']) as [string | null, string])
      .filter(([k]) => k)).entries()].map(([key, label]) => ({ key: key!, label })).sort((a, b) => a.label.localeCompare(b.label, 'kk', { numeric: true }))
  if (by === 'room') for (const x of rooms.data ?? []) if (x.active && !rows.some((r) => r.key === x.name.trim().toLowerCase())) rows.push({ key: x.name.trim().toLowerCase(), label: x.name })
  if (by === 'room') rows.sort((a, b) => a.label.localeCompare(b.label, 'kk', { numeric: true }))
  const shown = rows.filter((r) => !q || r.label.toLowerCase().includes(q.toLowerCase()))
  const rowOf = (l: Lesson) => (by === 'class' ? l.class_id : by === 'teacher' ? teacherKey(l) : roomKey(l))
  const inSlot = (l: Lesson, [a, b]: [string, string]) => hm(l.start_time) < b && a < hm(l.end_time)
  const problems = [...clash.keys()].map((id) => all.find((l) => l.id === id)!).filter(Boolean)
  const unlinked = [...new Set(all.filter((l) => !l.teacher_id && l.teacher_name).map((l) => l.teacher_name!))].sort()

  return (
    <div className="grid gap-3 pb-8">
      <PageHead title={tx('Кесте редакторы')} back />

      {problems.length > 0 ? (
        <Card className="grid gap-2 border border-danger/40">
          <p className="font-semibold text-danger">{tx('{0} сабақта қақтығыс бар', problems.length)}</p>
          <ul className="grid gap-1 text-sm max-h-48 overflow-y-auto">
            {problems.sort((a, b) => a.weekday - b.weekday || a.start_time.localeCompare(b.start_time)).map((l) => (
              <li key={l.id}>
                <button type="button" onClick={() => { setWd(l.weekday); setEdit(l) }} className="text-left hover:underline">
                  {DAYS[l.weekday - 1]} {hm(l.start_time)} · {cls.get(l.class_id)} · {l.subject} — <span className="text-danger">{[...new Set(clash.get(l.id)!.map((c) => WHY[c.why]))].join(', ')}</span>
                </button>
              </li>
            ))}
          </ul>
        </Card>
      ) : <p className="text-sm text-success">{tx('Қақтығыс жоқ: әр мұғалім мен кабинет бір уақытта бір жерде.')}</p>}

      <div className="flex flex-wrap gap-2 items-center">
        <Chips label={tx('Көрініс')} value={by} onChange={setBy} items={[['class', tx('Сыныптар')], ['teacher', tx('Мұғалімдер')], ['room', tx('Кабинеттер')], ['rules', tx('Кабинет ережелері')]]} />
        <input aria-label={tx('Іздеу')} placeholder={tx('Іздеу')} value={q} onChange={(e) => setQ(e.target.value)} className={`${inputCls} h-10 w-48`} />
      </div>
      {by === 'rules' ? (
        <RulesTable rooms={(rooms.data ?? []).filter((x) => !q || `${x.name} ${x.title ?? ''}`.toLowerCase().includes(q.toLowerCase()))}
          name={(id) => staff.data!.find((s) => s.id === id)?.full_name ?? '—'} onEdit={setRoom} reload={rooms.reload} />
      ) : <>
      <div role="tablist" aria-label={tx('Апта күні')} className="grid grid-cols-7 gap-1 bg-surface-2 rounded-md p-1">
        {DAYS.map((d, i) => <button key={d} type="button" role="tab" aria-selected={wd === i + 1} onClick={() => setWd(i + 1)}
          className={`h-10 rounded-sm text-sm font-semibold ${wd === i + 1 ? 'bg-surface shadow-card' : 'text-muted'}`}><span className="sm:hidden">{d.slice(0, 2)}</span><span className="hidden sm:inline">{d}</span></button>)}
      </div>

      <Card className="p-0 overflow-x-auto">
        {!shown.length ? <Empty title={tx('Ештеңе табылмады')} /> : (
          <table className="text-sm border-collapse min-w-full">
            <thead>
              <tr className="bg-surface-2">
                <th className="sticky left-0 bg-surface-2 text-left px-3 py-2 min-w-32">{by === 'class' ? tx('Сынып') : by === 'teacher' ? tx('Мұғалім') : tx('Кабинет')}</th>
                {slots.map(([a, b], i) => <th key={a + b} className="px-2 py-2 font-semibold whitespace-nowrap text-center">{i + 1}<span className="block text-xs text-muted font-normal tabular-nums">{a}–{b}</span></th>)}
              </tr>
            </thead>
            <tbody>
              {shown.map((r) => (
                <tr key={r.key} className="border-t border-line">
                  <th scope="row" className="sticky left-0 bg-surface text-left px-3 py-2 font-semibold whitespace-nowrap align-top">
                    {by === 'teacher' ? (
                      <button type="button" className="text-left underline decoration-dotted underline-offset-4" onClick={() => { const l = day.find((x) => teacherKey(x) === r.key) ?? all.find((x) => teacherKey(x) === r.key); setTeacher({ id: l?.teacher_id ?? null, name: r.label }) }}>{r.label}</button>
                    ) : r.label}
                  </th>
                  {slots.map((s) => {
                    const here = day.filter((l) => rowOf(l) === r.key && inSlot(l, s))
                    return (
                      <td key={s.join()} className="p-1 align-top min-w-28">
                        {here.map((l) => (
                          <button key={l.id} type="button" onClick={() => setEdit(l)}
                            className={`w-full text-left rounded-sm px-2 py-1 mb-1 leading-tight ${clash.has(l.id) ? 'bg-danger/10 ring-2 ring-danger' : 'bg-accent-soft'}`}>
                            <span className="block font-semibold truncate">{by === 'class' ? l.subject : `${cls.get(l.class_id)} · ${l.subject}`}</span>
                            <span className="block text-xs text-muted truncate">{[by !== 'teacher' && teacherName(l).split(' ')[0], by !== 'room' && l.room].filter(Boolean).join(' · ')}</span>
                          </button>
                        ))}
                        {by === 'class' && !here.length && (
                          <button type="button" aria-label={tx('{0}, {1}: сабақ қосу', r.label, s[0])} onClick={() => setEdit({ class_id: r.key, weekday: wd, start_time: s[0], end_time: s[1] })}
                            className="w-full h-10 rounded-sm text-muted hover:bg-surface-2">+</button>
                        )}
                      </td>
                    )
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Card>

      </>}

      {unlinked.length > 0 && <LinkTeachers names={unlinked} staff={staff.data} onDone={lessons.reload} />}

      {teacher && <TeacherCard id={teacher.id} name={teacher.name} onClose={() => setTeacher(null)} />}
      {room && <Sheet title={room.name} onClose={() => setRoom(null)}><RoomSettings r={room} onDone={() => { setRoom(null); rooms.reload() }} /></Sheet>}
      {edit && (
        <Sheet title={edit.id ? tx('Сабақты өңдеу') : tx('Сабақ қосу')} onClose={() => setEdit(null)}>
          <LessonForm d={edit} all={all} classes={classes.data} staff={staff.data} slots={slots} onDone={() => { setEdit(null); lessons.reload() }} />
        </Sheet>
      )}
    </div>
  )
}

function LessonForm({ d, all, classes, staff, slots, onDone }: {
  d: Draft; all: Lesson[]; classes: { id: string; name: string }[]; staff: { id: string; full_name: string }[]; slots: [string, string][]; onDone: () => void
}) {
  const [f, setF] = useState({ class_id: d.class_id, weekday: d.weekday, start: hm(d.start_time), end: hm(d.end_time), subject: d.subject ?? '',
    teacher_id: d.teacher_id ?? '', teacher_name: d.teacher_id ? '' : d.teacher_name ?? '', room: d.room ?? '' })
  const [busy, setBusy] = useState(false)
  const rooms = [...new Set(all.map((l) => l.room?.trim()).filter(Boolean))].sort((a, b) => a!.localeCompare(b!, 'kk', { numeric: true }))
  const row = { class_id: f.class_id, weekday: f.weekday, start_time: f.start, end_time: f.end, subject: f.subject.trim(),
    teacher_id: f.teacher_id || null, teacher_name: f.teacher_id ? staff.find((s) => s.id === f.teacher_id)?.full_name ?? null : f.teacher_name.trim() || null, room: f.room.trim() || null }
  // warn before saving: what this lesson would clash with
  const warn = (clashes([...all.filter((l) => l.id !== d.id), { ...row, id: '_' }]).get('_') ?? [])
    .map((c) => { const o = all.find((l) => l.id === c.with)!; return `${WHY[c.why]}: ${classes.find((k) => k.id === o.class_id)?.name} · ${o.subject}` })
  const save = async () => {
    if (!row.subject) return toast(tx('Пән атауын жазыңыз'))
    if (row.end_time <= row.start_time) return toast(tx('Аяқталу уақыты басталудан кейін болуы керек'))
    setBusy(true)
    try {
      if (d.id) await updateLesson(d.id, row)
      else await addLesson({ ...row, valid_from: all[0]?.valid_from ?? null, valid_to: all[0]?.valid_to ?? null })
      toast(tx('Сақталды')); onDone()
    } catch (e) { toast(errText(e)) } finally { setBusy(false) }
  }
  const del = async () => {
    if (!d.id || !confirm(tx('Сабақты кестеден өшіресіз бе?'))) return
    try { await removeLesson(d.id); toast(tx('Өшірілді')); onDone() } catch (e) { toast(errText(e)) }
  }
  return (
    <div className="grid gap-4">
      <div className="grid grid-cols-2 gap-3">
        <Field label={tx('Сынып')}>{(id) => <select id={id} value={f.class_id} onChange={(e) => setF({ ...f, class_id: e.target.value })} className={inputCls}>{classes.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select>}</Field>
        <Field label={tx('Күні')}>{(id) => <select id={id} value={f.weekday} onChange={(e) => setF({ ...f, weekday: +e.target.value })} className={inputCls}>{DAYS.map((x, i) => <option key={x} value={i + 1}>{x}</option>)}</select>}</Field>
      </div>
      <Field label={tx('Сабақ уақыты')}>{(id) => (
        <select id={id} value={`${f.start}-${f.end}`} onChange={(e) => { const [start, end] = e.target.value.split('-'); setF({ ...f, start, end }) }} className={inputCls}>
          {slots.map(([a, b], i) => <option key={a + b} value={`${a}-${b}`}>{tx('{0}-сабақ · {1}–{2}', i + 1, a, b)}</option>)}
        </select>
      )}</Field>
      <Field label={tx('Пән')}>{(id) => <input id={id} value={f.subject} onChange={(e) => setF({ ...f, subject: e.target.value })} maxLength={80} className={inputCls} />}</Field>
      <Field label={tx('Мұғалім')}>{(id) => (
        <select id={id} value={f.teacher_id} onChange={(e) => setF({ ...f, teacher_id: e.target.value })} className={inputCls}>
          <option value="">{tx('Тізімде жоқ — атын жазамын')}</option>
          {staff.map((s) => <option key={s.id} value={s.id}>{s.full_name}</option>)}
        </select>
      )}</Field>
      {!f.teacher_id && <Field label={tx('Мұғалімнің аты')}>{(id) => <input id={id} value={f.teacher_name} onChange={(e) => setF({ ...f, teacher_name: e.target.value })} maxLength={120} className={inputCls} />}</Field>}
      <Field label={tx('Кабинет')}>{(id) => <>
        <input id={id} list="rooms" value={f.room} onChange={(e) => setF({ ...f, room: e.target.value })} maxLength={40} className={inputCls} />
        <datalist id="rooms">{rooms.map((r) => <option key={r} value={r!} />)}</datalist>
      </>}</Field>
      {warn.length > 0 && <div role="alert" className="rounded-md bg-danger/10 text-danger text-sm p-3">{tx('Қақтығыс:')} {warn.join('; ')}</div>}
      <div className="flex gap-2">
        <div className="flex-1"><Button block loading={busy} onClick={save}>{warn.length ? tx('Сонда да сақтау') : tx('Сақтау')}</Button></div>
        {d.id && <Button kind="ghost" onClick={del}>{tx('Өшіру')}</Button>}
      </div>
    </div>
  )
}

/** Lessons typed in with a teacher's name only: tie each name to an account so the teacher sees them in «Менің сабақтарым». */
function LinkTeachers({ names, staff, onDone }: { names: string[]; staff: { id: string; full_name: string }[]; onDone: () => void }) {
  const [pick, setPick] = useState<Record<string, string>>({})
  const [busy, setBusy] = useState(false)
  // suggest the account whose name starts with the same surname
  const guess = (n: string) => staff.find((s) => s.full_name.toLowerCase().startsWith(n.split(/\s+/)[0].toLowerCase()))?.id ?? ''
  const save = async () => {
    setBusy(true)
    try {
      for (const n of names) { const t = pick[n] ?? guess(n); if (t) await linkTeacherName(n, t) }
      toast(tx('Сақталды')); onDone()
    } catch (e) { toast(errText(e)) } finally { setBusy(false) }
  }
  return (
    <Card className="grid gap-3">
      <div>
        <p className="font-semibold">{tx('Аккаунтқа байланбаған мұғалімдер ({0})', names.length)}</p>
        <p className="text-sm text-muted">{tx('Кестеде тек аты жазылған. Аккаунтын таңдасаңыз, мұғалім өз сабақтарын «Менің сабақтарым» бетінен көреді.')}</p>
      </div>
      {names.map((n) => (
        <label key={n} className="grid sm:grid-cols-2 gap-1 sm:gap-3 items-center text-sm">
          <span>{n}</span>
          <select aria-label={tx('{0} — аккаунты', n)} value={pick[n] ?? guess(n)} onChange={(e) => setPick({ ...pick, [n]: e.target.value })} className={`${inputCls} h-10`}>
            <option value="">{tx('Байланыстырмау')}</option>
            {staff.map((s) => <option key={s.id} value={s.id}>{s.full_name}</option>)}
          </select>
        </label>
      ))}
      <Button kind="secondary" loading={busy} onClick={save}>{tx('Байланыстыру')}</Button>
    </Card>
  )
}

const MODE_ICON: [RoomMode, 'check' | 'inbox' | 'lock'][] = [['open', 'check'], ['request', 'inbox'], ['closed', 'lock']]

/** «Кабинет ережелері»: every room in one table — booking mode (icon buttons, saved at once), responsible people, rule, limits. */
function RulesTable({ rooms, name, onEdit, reload }: { rooms: Resource[]; name: (id: string) => string; onEdit: (r: Resource) => void; reload: () => void }) {
  return (
    <Card className="p-0 overflow-x-auto">
      {!rooms.length ? <Empty title={tx('Ештеңе табылмады')} /> : (
        <table className="text-sm border-collapse min-w-full">
          <thead>
            <tr className="bg-surface-2 text-left">
              <th className="px-3 py-2">{tx('Кабинет')}</th><th className="px-3 py-2">{tx('Брондау режимі')}</th><th className="px-3 py-2">{tx('Жауаптылар')}</th>
              <th className="px-3 py-2">{tx('Кабинет ережесі')}</th><th className="px-3 py-2">{tx('Шектеу')}</th><th className="px-3 py-2"><span className="sr-only">{tx('Өңдеу')}</span></th>
            </tr>
          </thead>
          <tbody>
            {rooms.map((r) => {
              const managers = r.managers.length ? r.managers : [r.manager_id]
              return (
                <tr key={r.id} className={`border-t border-line align-top ${r.active ? '' : 'opacity-50'}`}>
                  <td className="px-3 py-2"><span className="font-semibold">{r.name}</span>{r.title && <span className="block text-xs text-muted">{r.title}</span>}</td>
                  <td className="px-3 py-2"><ModeButtons r={r} managers={managers} reload={reload} /></td>
                  <td className="px-3 py-2 text-xs max-w-48">{managers.map(name).join(', ')}</td>
                  <td className="px-3 py-2 text-xs max-w-72 whitespace-pre-line">{r.rules || <span className="text-muted">—</span>}</td>
                  <td className="px-3 py-2 text-xs whitespace-nowrap">{[r.max_per_day && tx('күніне {0} рет', r.max_per_day), r.max_minutes && tx('{0} мин дейін', r.max_minutes)].filter(Boolean).join(', ') || <span className="text-muted">—</span>}</td>
                  <td className="px-2 py-2"><button type="button" onClick={() => onEdit(r)} title={tx('Кабинет баптаулары')} aria-label={tx('{0} — баптаулары', r.name)} className="size-9 grid place-items-center rounded-sm bg-surface-2 text-muted"><Icon n="edit" size={16} /></button></td>
                </tr>
              )
            })}
          </tbody>
        </table>
      )}
    </Card>
  )
}

function ModeButtons({ r, managers, reload }: { r: Resource; managers: string[]; reload: () => void }) {
  const [busy, setBusy] = useState(false)
  const setMode = async (mode: RoomMode) => {
    if (mode === r.mode) return
    setBusy(true)
    try {
      await updateRoom(r.id, { title: r.title ?? '', capacity: r.capacity ? String(r.capacity) : '', slot: r.slot_minutes, from: hm(r.open_from), to: hm(r.open_to), active: r.active,
        mode, audience: r.audience, hide_slots: r.hide_slots, managers, viewers: r.viewers })
      toast(MODE[mode]); reload()
    } catch (e) { toast(errText(e)) } finally { setBusy(false) }
  }
  return (
    <div role="group" aria-label={tx('Брондау режимі')} className="flex gap-1">
      {MODE_ICON.map(([m, ic]) => (
        <button key={m} type="button" disabled={busy} aria-pressed={r.mode === m} title={MODE[m]} aria-label={`${r.name}: ${MODE[m]}`} onClick={() => setMode(m)}
          className={`size-9 grid place-items-center rounded-sm ${r.mode === m ? (m === 'closed' ? 'bg-danger text-white' : m === 'request' ? 'bg-warning text-white' : 'bg-success text-white') : 'bg-surface-2 text-muted'}`}>
          <Icon n={ic} size={16} />
        </button>
      ))}
    </div>
  )
}
