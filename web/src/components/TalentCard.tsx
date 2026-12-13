import { useState } from 'react'
import { TALENT_DOMAINS, TALENT_TRAITS, talentLayout, talentName, talentPrompt, type TalentLang, talentRank, talentScore, talentSummary } from '../lib/talentmap'
import { Button, Card, Chips, toast } from './ui'
import { lang as appLang, tx } from '../lib/i18n'

type Row = { respondent: string | null; class_name: string | null; answers: unknown[] }

/** One person's TalentMap: the 34 traits in 4 domain columns (top 10 filled), a short summary, and a text for an AI report. */
export function TalentCard({ name, sub, who, ans }: { name: string; sub?: string | null; who: string; ans: number[] }) {
  const s = talentScore(ans), rank = talentRank(s)
  const pos = Object.fromEntries(rank.map((k, j) => [k, j + 1]))
  const [l, setL] = useState<TalentLang>(appLang === 'ru' || appLang === 'en' ? appLang : 'kk')
  const copy = async () => {
    try { await navigator.clipboard.writeText(talentPrompt(name, who, s)); toast(tx('Көшірілді: енді ЖИ чатына қойыңыз')) } catch { toast(tx('Көшіру мүмкін болмады')) }
  }
  return (
    <Card className="grid gap-3">
      <span className="min-w-0"><span className="block font-semibold truncate">{name}</span>{sub && <span className="block text-xs text-muted">{sub}</span>}</span>
      <Chips label={tx('Атаулар тілі')} value={l} onChange={setL} items={[['kk', 'Қазақша'], ['en', 'English'], ['ru', 'Русский'], ['gallup', tx('Gallup аналогы')]]} />
      {l === 'gallup' && <p className="text-xs rounded-md bg-warning-soft text-warning px-3 py-2">{tx('Бұл — Gallup CliftonStrengths-тегі мағынасы жақын тақырыптардың атауы, салыстыру үшін ғана. TalentMap Gallup тесті емес, нәтижесі Gallup нәтижесімен сәйкес келмеуі мүмкін.')}</p>}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        {TALENT_DOMAINS.map((d) => (
          <section key={d.key} aria-label={d[l === 'gallup' ? 'en' : l]} className="grid gap-1 content-start">
            <h3 className="text-[11px] font-bold tracking-wide uppercase text-center truncate">{d[l === 'gallup' ? 'en' : l]}</h3>
            <div className="h-1 rounded-full" style={{ background: d.color }} />
            <div className="grid grid-cols-2 grid-flow-col gap-1" style={{ gridTemplateRows: `repeat(${Math.ceil(talentLayout(d.key).length / 2)}, auto)` }}>
              {talentLayout(d.key).map((k) => (
                <div key={k} title={`${pos[k]}. ${talentName(k, l)} · ${s[k]}%`}
                  className="min-h-16 rounded-sm px-1 py-1.5 grid content-center justify-items-center text-center gap-0.5"
                  style={pos[k] <= 10 ? { background: d.color, color: '#fff' } : { background: d.soft, color: '#1f2937' }}>
                  <span className={`tabular-nums leading-none ${pos[k] <= 10 ? 'text-2xl font-light' : 'text-xs'}`}>{pos[k]}</span>
                  <span className="text-[10px] leading-tight break-words">{talentName(k, l)}</span>
                </div>
              ))}
            </div>
          </section>
        ))}
      </div>
      <div className="grid gap-1.5 rounded-md bg-surface-2 p-3 text-sm">
        <p className="font-semibold">{tx('Қорытынды')}</p>
        {talentSummary(s).map((x, i) => <p key={i}>{x}</p>)}
      </div>
      <Button kind="secondary" onClick={copy}>{tx('ЖИ-ға арналған мәтінді көшіру')}</Button>
      <p className="text-xs text-muted">{tx('Мәтінді кез келген ЖИ чатына (Claude, ChatGPT, Gemini) қойсаңыз, ол сізге жеке қорытынды есеп файлын жасап береді.')}</p>
    </Card>
  )
}

/** Author's view: every respondent's card and the traits most often in the top 5. */
export function TalentResults({ rows, at }: { rows: Row[]; at: number }) {
  const list = rows.map((r) => ({ ...r, ans: (r.answers[at] ?? []) as number[] }))
  const inTop = Array(TALENT_TRAITS.length).fill(0)
  for (const r of list) for (const k of talentRank(talentScore(r.ans)).slice(0, 5)) inTop[k]++
  const common = talentRank(inTop).filter((k) => inTop[k]).slice(0, 10)
  return (
    <div className="grid grid-cols-1 gap-3">
      <Card className="grid gap-2">
        <p className="font-semibold">{tx('Жиі кездесетін Top 5 қасиеттер')}</p>
        <div className="flex flex-wrap gap-2">{common.map((k) => (
          <span key={k} className="h-8 px-3 rounded-full bg-accent-soft text-accent font-semibold text-sm grid place-items-center tabular-nums">{talentName(k, appLang === 'ru' || appLang === 'en' ? appLang : 'kk')} · {inTop[k]}</span>
        ))}</div>
        <p className="text-xs text-muted">{tx('TalentMap — пилоттық нұсқа, ғылыми тексерілмеген. Нәтижені адаммен әңгімелесу үшін қолданыңыз, белгі ретінде емес.')}</p>
      </Card>
      {list.map((r, k) => <TalentCard key={k} name={r.respondent ?? tx('Аноним')} sub={r.class_name} who={r.class_name ? tx('{0} сынып оқушысы', r.class_name) : tx('мектеп қызметкері')} ans={r.ans} />)}
    </div>
  )
}
