import { useState } from 'react'
import { errText, listLessons, openDirect, setStaffPhone, staffPhone, supabase, type Lesson } from '../lib/api'
import { withinHour } from '../lib/schedule'
import { hm, isoDow, today } from '../lib/time'
import { useMe } from '../App'
import Avatar from './Avatar'
import { Button, Field, Sheet, Skeleton, go, inputCls, toast, useLoad } from './ui'
import { tx } from '../lib/i18n'

const DAYS = [tx('Дүйсенбі'), tx('Сейсенбі'), tx('Сәрсенбі'), tx('Бейсенбі'), tx('Жұма'), tx('Сенбі'), tx('Жексенбі')]

/** A teacher's card: what they teach in the coming hour, a message button, and for staff the phone with WhatsApp / Telegram.
    Admins also see the whole week. `id` is null for a teacher who is in the timetable but has no account yet. */
export default function TeacherCard({ id, name, onClose }: { id: string | null; name: string; onClose: () => void }) {
  const { me } = useMe()
  const staff = me.role !== 'student'
  const admin = me.role === 'admin' || me.role === 'deputy'
  const data = useLoad(async () => {
    const [person, lessons, phone] = await Promise.all([
      id ? supabase.from('profiles').select('full_name, photo, subject, title').eq('id', id).maybeSingle().then((r) => r.data as { full_name: string; photo: string | null; subject: string | null; title: string | null } | null) : null,
      listLessons(id ? { teacher: id } : { teacherName: name }),
      id && staff ? staffPhone(id) : null,
    ])
    return { person, lessons: lessons.filter((l) => !l.valid_to || l.valid_to >= today()), phone }
  }, [id, name])
  const now = new Date().toTimeString().slice(0, 5)
  const d = data.data
  const soon = d ? withinHour(d.lessons.filter((l) => l.weekday === isoDow(today())), now) : []
  const digits = d?.phone?.replace(/\D/g, '') ?? ''

  const message = async () => {
    if (!id) return
    try { go(`/c/${await openDirect(id)}`); onClose() } catch (e) { toast(errText(e)) }
  }
  const where = (l: Lesson) => [l.class?.name, l.subject, l.room && tx('{0}-каб.', l.room)].filter(Boolean).join(' · ')

  return (
    <Sheet title={d?.person?.full_name ?? name} onClose={onClose}>
      {!d ? <Skeleton rows={3} /> : (
        <div className="grid gap-4">
          <div className="flex items-center gap-3">
            <Avatar name={d.person?.full_name ?? name} photo={d.person?.photo} size={56} />
            <div className="min-w-0">
              <p className="font-semibold">{d.person?.full_name ?? name}</p>
              <p className="text-sm text-muted">{d.person?.subject || d.person?.title || [...new Set(d.lessons.map((l) => l.subject))].slice(0, 3).join(', ')}</p>
              {!id && <p className="text-xs text-muted">{tx('Key To Life-та әлі тіркелмеген')}</p>}
            </div>
          </div>

          <section className="rounded-md bg-surface-2 p-3 grid gap-1">
            <p className="text-sm font-semibold">{tx('Қазір және келесі бір сағатта')}</p>
            {soon.length ? soon.map((l) => (
              <p key={l.id} className="text-sm"><span className="tabular-nums text-muted">{hm(l.start_time)}–{hm(l.end_time)}</span> · {where(l)}</p>
            )) : <p className="text-sm text-muted">{tx('Сабағы жоқ')}</p>}
          </section>

          <div className="flex flex-wrap gap-2">
            {id && id !== me.id && <Button onClick={message}>{tx('Хабарлама жазу')}</Button>}
            {staff && digits && <>
              <a href={`tel:+${digits}`} className="h-11 px-4 rounded-md bg-surface-2 font-semibold grid place-items-center">{tx('Қоңырау')}</a>
              <a href={`https://wa.me/${digits}`} target="_blank" rel="noopener noreferrer" className="h-11 px-4 rounded-md bg-[#25d366] text-white font-semibold grid place-items-center">WhatsApp</a>
              <a href={`https://t.me/+${digits}`} target="_blank" rel="noopener noreferrer" className="h-11 px-4 rounded-md bg-[#229ed9] text-white font-semibold grid place-items-center">Telegram</a>
            </>}
          </div>
          {staff && d.phone && <p className="text-sm">{tx('Телефон')}: <a href={`tel:+${digits}`} className="font-semibold tabular-nums">{d.phone}</a></p>}
          {id && (admin || id === me.id) && <PhoneEdit id={id} phone={d.phone} onDone={data.reload} />}

          {admin && d.lessons.length > 0 && (
            <section className="grid gap-2">
              <p className="text-sm font-semibold">{tx('Апталық кестесі ({0} сабақ)', d.lessons.length)}</p>
              {DAYS.map((day, i) => {
                const ls = d.lessons.filter((l) => l.weekday === i + 1)
                return ls.length ? (
                  <div key={day}>
                    <p className="text-xs font-semibold text-muted uppercase">{day}</p>
                    {ls.map((l) => <p key={l.id} className="text-sm"><span className="tabular-nums text-muted">{hm(l.start_time)}</span> · {where(l)}</p>)}
                  </div>
                ) : null
              })}
            </section>
          )}
        </div>
      )}
    </Sheet>
  )
}

function PhoneEdit({ id, phone, onDone }: { id: string; phone: string | null; onDone: () => void }) {
  const [v, setV] = useState(phone ?? '')
  const [busy, setBusy] = useState(false)
  const save = async () => {
    if (v && !/^\+?[0-9 ()-]{7,20}$/.test(v.trim())) return toast(tx('Нөмірді +7 700 000 00 00 түрінде жазыңыз'))
    setBusy(true)
    try { await setStaffPhone(id, v.trim()); toast(tx('Сақталды')); onDone() } catch (e) { toast(errText(e)) } finally { setBusy(false) }
  }
  return (
    <div className="flex gap-2 items-end">
      <div className="flex-1"><Field label={tx('Телефон (тек мұғалімдерге көрінеді)')}>{(fid) => <input id={fid} type="tel" inputMode="tel" value={v} onChange={(e) => setV(e.target.value)} placeholder="+7 700 000 00 00" className={inputCls} />}</Field></div>
      {v.trim() !== (phone ?? '') && <Button kind="secondary" loading={busy} onClick={save}>{tx('Сақтау')}</Button>}
    </div>
  )
}
