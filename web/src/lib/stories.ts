import { supabase, type Activity, type Me, type Post } from './api'
import { contestStories, fieldOf, type Contest, type ContestData } from './contests'
import { lastDay, today } from './time'
import { tx } from './i18n'

/* Stories, Instagram-like: a ring is one «account» — a contest direction (STEM, robotics…), an initiative (a club, an olympiad)
   or the school's announcements — and holds that account's stories, played one after another. */

export type StoryItem =
  | { kind: 'contest'; key: string; c: Contest }
  | { kind: 'activity'; key: string; a: Activity }
  | { kind: 'post'; key: string; p: Post }
export type Ring = { key: string; title: string; avatar: { field: string } | { activity: Activity } | { school: true }; items: StoryItem[]; pinned?: boolean }

const WEEK_AGO = () => new Date(Date.now() - 7 * 864e5).toISOString()

/** Open initiatives this person could still join. */
export function joinable(me: Me, list: Activity[]) {
  const t = today()
  return list.filter((a) => !a.class_plan && a.status === 'approved' && lastDay(a) >= t && a.author_id !== me.id && (
    me.role !== 'student' || (!a.enrollments.some((e) => e.student_id === me.id)
      && (!a.audience_grades.length || (me.class && a.audience_grades.includes(me.class.grade)))
      && (a.capacity === null || a.enrollments.filter((e) => !e.waitlisted).length < a.capacity))))
}

/** Every ring for this person. Contest directions: mandatory and followed ones first. */
export function buildRings(me: Me, src: { contests?: ContestData | null; acts?: Activity[] | null; posts?: Post[] | null }): Ring[] {
  const rings: Ring[] = []
  const since = WEEK_AGO()
  const news = (src.posts ?? []).filter((p) => p.kind === 'announcement' && p.visibility === 'public' && p.created_at >= since)

  const school = news.filter((p) => !p.activity_id)
  if (school.length) rings.push({ key: 'school', title: tx('Хабарландыру'), avatar: { school: true }, items: school.map((p) => ({ kind: 'post', key: `post:${p.id}`, p })) })

  if (src.contests) {
    const list = contestStories(me, src.contests)
    for (const field of [...new Set(list.map((c) => c.field))]) {
      const items = list.filter((c) => c.field === field)
      rings.push({ key: `field:${field}`, title: fieldOf(field)[1], avatar: { field }, items: items.map((c) => ({ kind: 'contest', key: `contest:${c.id}`, c })),
        pinned: items.some((c) => c.per_class) || src.contests.follows.includes(field) })
    }
  }

  if (src.acts) {
    const open = joinable(me, src.acts)
    const ids = [...new Set([...open.map((a) => a.id), ...news.filter((p) => p.activity_id).map((p) => p.activity_id!)])]
    for (const id of ids) {
      const a = src.acts.find((x) => x.id === id)
      if (!a) continue
      const items: StoryItem[] = [
        ...(open.includes(a) ? [{ kind: 'activity' as const, key: `activity:${a.id}`, a }] : []),
        ...news.filter((p) => p.activity_id === id).map((p) => ({ kind: 'post' as const, key: `post:${p.id}`, p })),
      ]
      rings.push({ key: `act:${a.id}`, title: a.title, avatar: { activity: a }, items })
    }
  }
  return rings
}

export type Likes = Record<string, { n: number; mine: boolean }>
/** Like counts for contest and initiative stories (post stories count the post's own likes). */
export async function loadLikes(me: string, keys: string[]): Promise<Likes> {
  const ids = keys.filter((k) => !k.startsWith('post:')).map((k) => k.split(':')[1])
  if (!ids.length) return {}
  const { data, error } = await supabase.from('story_likes').select('item_kind, item_id, user_id').in('item_id', ids)
  if (error) throw new Error(error.message)
  const out: Likes = {}
  for (const r of data as { item_kind: string; item_id: string; user_id: string }[]) {
    const k = `${r.item_kind}:${r.item_id}`
    out[k] = { n: (out[k]?.n ?? 0) + 1, mine: (out[k]?.mine ?? false) || r.user_id === me }
  }
  return out
}
export async function likeStory(key: string, on: boolean) {
  const [kind, id] = key.split(':')
  const r = on ? await supabase.from('story_likes').insert({ item_kind: kind, item_id: id }) : await supabase.from('story_likes').delete().eq('item_kind', kind).eq('item_id', id).eq('user_id', (await supabase.auth.getUser()).data.user?.id ?? '')
  if (r.error && !r.error.message.includes('duplicate')) throw new Error(r.error.message)
}
