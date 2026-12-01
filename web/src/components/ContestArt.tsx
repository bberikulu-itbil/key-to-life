import { FIELD_ICON, fieldOf, type Contest } from '../lib/contests'

/** A direction's icon on its own colour: the same mark everywhere a direction is named. */
export function FieldIcon({ field, size = 40, className = '' }: { field: string; size?: number; className?: string }) {
  const hue = fieldOf(field)[3]
  return (
    <span aria-hidden className={`grid place-items-center shrink-0 ${className}`} style={{ width: size, height: size, borderRadius: size * 0.3, background: `linear-gradient(150deg, hsl(${hue} 80% 60%), hsl(${hue} 72% 42%))` }}>
      <svg width={size * 0.55} height={size * 0.55} viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d={FIELD_ICON[field] ?? FIELD_ICON.general} /></svg>
    </span>
  )
}

/** A cover: the uploaded picture, or the field's colour and emoji. */
export function ContestCover({ c, className = '', big }: { c: Pick<Contest, 'cover_url' | 'field' | 'title'>; className?: string; big?: boolean }) {
  const [, , emoji, hue] = fieldOf(c.field)
  if (c.cover_url) return <img src={c.cover_url} alt="" loading="lazy" className={`object-cover ${className}`} />
  return <span aria-hidden className={`grid place-items-center ${className}`} style={{ background: `linear-gradient(150deg, hsl(${hue} 75% 62%), hsl(${hue} 70% 38%))` }}>
    <span className={big ? 'text-[96px]' : 'text-3xl'}>{emoji}</span></span>
}
