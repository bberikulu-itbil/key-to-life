import type { ReactNode } from 'react'
import { ST, type EtudeMark, type EtudeStatus } from '../lib/etude'
import { inputCls } from './ui'
import { tx } from '../lib/i18n'

/* Roll-call rows with icon buttons, shared by «Этюд түгендеу» and «Сабақ түгендеу». */
const P: Record<string, ReactNode> = {
  ok: <path d="M5 12.5l4.5 4.5L19 7" />, no: <path d="M6 6l12 12M18 6 6 18" />,
  exc: <><path d="M6 3h9l4 4v14H6z" /><path d="M9.5 12h6M9.5 16h4" /></>, late: <><circle cx="12" cy="12" r="8.5" /><path d="M12 7.5V12l3 2" /></>,
  stay: <><path d="M4 11l8-7 8 7" /><path d="M6 10v10h12V10" /></>, go: <><path d="M14 4h5v16h-5" /><path d="M10 8l-4 4 4 4M6 12h9" /></>,
  copy: <><rect x="8" y="8" width="12" height="12" rx="2" /><path d="M16 8V5a1 1 0 0 0-1-1H5a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1h3" /></>,
}
export const Ic = ({ p, size = 20 }: { p: string; size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{P[p]}</svg>
)

export default function RollRows({ students, marks, options, onChange }: {
  students: { id: string; full_name: string }[]; marks: Record<string, EtudeMark>; options: EtudeStatus[]; onChange: (id: string, m: EtudeMark | null) => void
}) {
  return (
    <ul className="rounded-md bg-surface shadow-card divide-y divide-line">
      {students.map((x) => {
        const m = marks[x.id]
        const set = onChange.bind(null, x.id)
        return (
          <li key={x.id} className="px-3 py-2 grid gap-1.5">
            <div className="flex items-center gap-1.5">
              <span className="flex-1 min-w-0 truncate font-medium">{x.full_name}</span>
              {options.map((s) => (
                <button key={s} type="button" aria-pressed={m?.status === s} aria-label={`${x.full_name}: ${ST[s][1]}`} title={ST[s][1]}
                  onClick={() => set(m?.status === s ? null : { status: s, late_min: s === 'late' ? m?.late_min ?? 5 : null, reason: m?.reason ?? null })}
                  className={`size-11 grid place-items-center rounded-sm border ${m?.status === s ? ST[s][2] : `border-line ${ST[s][3]}`}`}><Ic p={ST[s][0]} /></button>
              ))}
            </div>
            {m?.status === 'late' && (
              <div className="flex items-center gap-1.5">
                {[5, 10].map((n) => <button key={n} type="button" aria-pressed={m.late_min === n} onClick={() => set({ ...m, late_min: n })}
                  className={`h-8 px-3 rounded-full text-sm font-semibold border border-warning ${m.late_min === n ? 'bg-warning text-white' : 'text-warning'}`}>{tx('{0} мин', n)}</button>)}
                <input inputMode="numeric" aria-label={tx('{0}: неше минут кешікті', x.full_name)} value={m.late_min && ![5, 10].includes(m.late_min) ? m.late_min : ''} placeholder="__"
                  onChange={(e) => { const n = Math.min(120, +e.target.value.replace(/\D/g, '') || 0); set({ ...m, late_min: n || null }) }} className={`${inputCls} h-8 w-16 text-center`} />
                <span className="text-sm text-muted">{tx('мин')}</span>
              </div>
            )}
            {m?.status === 'excused' && <input aria-label={tx('{0}: себебі', x.full_name)} placeholder={tx('Себебі')} value={m.reason ?? ''} maxLength={200}
              onChange={(e) => set({ ...m, reason: e.target.value })} className={`${inputCls} h-9`} />}
          </li>
        )
      })}
    </ul>
  )
}
