import { useState } from 'react'
import { classStudents, type PeerPick, type Question } from '../lib/api'
import { tx } from '../lib/i18n'
import { useMe } from '../App'
import Avatar from './Avatar'
import { Card, inputCls, useLoad } from './ui'

/** A sociometry question: pick up to `max` classmates, each with a 1–5 weight when the question has a scale. */
export function PeersAnswer({ q, n, classId, value, onChange, disabled }: {
  q: Question; n: number; classId: string; value: PeerPick[]; onChange: (v: PeerPick[]) => void; disabled?: boolean
}) {
  const { me } = useMe()
  const kids = useLoad(() => classStudents(classId), [classId])
  const [find, setFind] = useState('')
  const others = (kids.data ?? []).filter((k) => k.id !== me.id)
  const name = (id: string) => others.find((k) => k.id === id)
  const max = q.max ?? 3
  const found = others.filter((k) => !value.some((v) => v.id === k.id) && (!find.trim() || k.full_name.toLowerCase().includes(find.trim().toLowerCase())))
  return (
    <Card className="grid gap-2">
      <p className="font-semibold">{n}. {tx(q.q)}</p>
      <p className="text-sm text-muted">{q.optional ? tx('{0} адамға дейін, міндетті емес', max) : tx('{0} адамға дейін', max)}{q.scale ? tx(' · әрқайсысына 1–5 балл') : ''}</p>
      {value.map((v) => (
        <div key={v.id} className="flex flex-wrap items-center gap-2 rounded-md bg-accent-soft px-3 py-2">
          <Avatar name={name(v.id)?.full_name ?? '?'} photo={name(v.id)?.photo} size={32} />
          <span className="flex-1 min-w-[120px] font-semibold">{name(v.id)?.full_name ?? '…'}</span>
          {q.scale && (
            <div role="radiogroup" aria-label={tx('{0} — балл', name(v.id)?.full_name ?? '')} className="flex gap-1">
              {[1, 2, 3, 4, 5].map((w) => (
                <button key={w} type="button" role="radio" aria-checked={v.w === w} disabled={disabled}
                  onClick={() => onChange(value.map((x) => (x.id === v.id ? { ...x, w } : x)))}
                  className={`size-9 rounded-md text-sm font-bold ${v.w === w ? 'bg-accent text-on-accent' : 'bg-surface'}`}>{w}</button>
              ))}
            </div>
          )}
          <button type="button" disabled={disabled} onClick={() => onChange(value.filter((x) => x.id !== v.id))} aria-label={tx('{0} — алып тастау', name(v.id)?.full_name ?? '')} className="size-9 grid place-items-center text-muted">×</button>
        </div>
      ))}
      {value.length < max && !disabled && (
        <>
          <input aria-label={tx('Сыныптасты іздеу')} value={find} onChange={(e) => setFind(e.target.value)} placeholder={tx('Сыныптасты іздеу')} className={inputCls} />
          <div className="flex flex-wrap gap-1.5">
            {found.slice(0, 40).map((k) => (
              <button key={k.id} type="button" onClick={() => { onChange([...value, { id: k.id, w: q.scale ? 3 : 1 }]); setFind('') }}
                className="h-9 px-3 rounded-full bg-surface-2 text-sm">{k.full_name}</button>
            ))}
          </div>
        </>
      )}
    </Card>
  )
}

/** Who chose whom is read in RoadMap only (class teacher and tutor). */
export const PeersResultNote = ({ q, n }: { q: Question; n: number }) => (
  <Card className="grid gap-1">
    <p className="font-semibold">{n}. {tx(q.q)}</p>
    <p className="text-sm text-muted">{tx('Социометрия нәтижесі RoadMap-та: «Анализдер → Социометрия». Оны сынып жетекшісі мен тәрбиеші ғана көреді.')}</p>
  </Card>
)
