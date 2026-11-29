import type { LeaveApproval } from './api'
import { tx } from './i18n'

/** The rule options for who gives an outside leave, with what each means. */
export const APPROVAL: [LeaveApproval, string, string][] = [
  ['class_teacher', tx('Сынып жетекшісі жеткілікті'), tx('Сынып жетекшісі рұқсат берсе, болды. Уақытында жауап бермесе, кезекші орынбасарға өтеді.')],
  ['both', tx('Сынып жетекшісі + орынбасар'), tx('Сынып жетекшісі келіседі, кезекші орынбасар растайды.')],
  ['deputy', tx('Кезекші орынбасар'), tx('Өтініш бірден кезекші орынбасарға барады; сынып жетекшісіне хабарлама ғана барады.')],
]
