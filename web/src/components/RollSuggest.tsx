import { useState } from 'react'
import { getDutyStart, listLessons, listTeacherDuty, type Lesson } from '../lib/api'
import { fallsOn } from '../lib/duty'
import { rollSuggestion } from '../lib/etude'
import { hm, isoDow, today } from '../lib/time'
import { useMe } from '../App'
import { Button, Sheet, go, useLoad } from './ui'
import { tx } from '../lib/i18n'

/** On opening the app: «Сабақ түгендеу» for the lesson a teacher is teaching now, or «Этюд түгендеу» 19:00–21:00
    for tutors and tonight's duty teacher. Shown once per lesson / evening on this device. */
export default function RollSuggest() {
  const { me } = useMe()
  const [closed, setClosed] = useState(false)
  const s = useLoad(async () => {
    const date = today(), now = new Date().toTimeString().slice(0, 5)
    const [lessons, duty, start] = await Promise.all([listLessons({ teacher: me.id }), now >= '19:00' ? listTeacherDuty() : Promise.resolve([]), now >= '19:00' ? getDutyStart() : Promise.resolve(null)])
    const night = duty.some((p) => p.kind === 'night' && p.user_id === me.id && fallsOn(p, date, start ?? '2026-11-23'))
    const inForce = lessons.filter((l) => (!l.valid_from || l.valid_from <= date) && (!l.valid_to || l.valid_to >= date))
    const r = rollSuggestion(now, isoDow(date), inForce, me.staff_kind === 'tutor' || night)
    const key = r && `roll-suggest:${date}:${r.kind === 'lesson' ? r.lesson.id : 'etude'}`
    try { if (key && localStorage.getItem(key)) return null } catch { /* storage may be blocked */ }
    return r && { ...r, key: key! }
  }, [me.id])
  const r = s.data
  if (!r || closed) return null
  const done = (path?: string) => { try { localStorage.setItem(r.key, '1') } catch { /* ignore */ } setClosed(true); if (path) go(path) }
  const l: Lesson | null = r.kind === 'lesson' ? r.lesson : null
  return (
    <Sheet title={l ? tx('Сабақ түгендеу') : tx('Этюд түгендеу')} onClose={() => done()}>
      <div className="grid gap-4">
        <p>{l ? tx('Қазір сабағыңыз: {0} · {1} ({2}–{3}). Оқушыларды түгендейсіз бе?', l.class.name, l.subject, hm(l.start_time), hm(l.end_time))
          : tx('Кешкі этюд уақыты. Оқушыларды түгендейсіз бе?')}</p>
        <div className="grid grid-cols-[1fr_2fr] gap-2">
          <Button kind="secondary" onClick={() => done()}>{tx('Кейін')}</Button>
          <Button onClick={() => done(l ? `/lesson/${l.id}` : '/etude')}>{tx('Түгендеу')}</Button>
        </div>
      </div>
    </Sheet>
  )
}
