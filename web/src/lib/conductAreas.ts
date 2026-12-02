import { tx } from './i18n'

/* The observation system for conduct notes (Action Research): 8 areas, the actions in each, and optional
   recording parameters. A note keeps its `kind`; the database derives `area`, `positive` and the old `category`. */

export type Area = 'duty' | 'care' | 'study' | 'digital' | 'order' | 'social' | 'interest' | 'other'
/** link: the note can name other students (`with_ids`); for `social` it also draws the relation graph. */
export type Kind = { key: string; area: Area; label: string; positive?: boolean; link?: boolean }
export type Param = { key: string; label: string; options: string[] }

export const AREAS: { key: Area; label: string; short: string; icon: string; color: string; about: string }[] = [
  { key: 'duty', label: tx('Міндет және пунктуалдық'), short: tx('Міндет'), icon: 'clock', color: '#2563eb', about: tx('Уақытты басқару, күн тәртібі, жауапкершілік') },
  { key: 'care', label: tx('Ұқыптылық және жауапкершілік'), short: tx('Ұқыптылық'), icon: 'shirt', color: '#0d9488', about: tx('Сыртқы келбет, оқу құралдары, ортақ мүлік') },
  { key: 'study', label: tx('Академия: оқу адалдығы мен жетістік'), short: tx('Академия'), icon: 'book', color: '#7c3aed', about: tx('Үй жұмысы, көшіру, дайындық, олимпиада мен жоба жетістіктері') },
  { key: 'digital', label: tx('Цифрлық тәртіп және зейін'), short: tx('Цифрлық'), icon: 'phone', color: '#0284c7', about: tx('Телефон мен гаджеттер, зейін') },
  { key: 'order', label: tx('Тәртіп және өзін-өзі реттеу'), short: tx('Өзін-өзі реттеу'), icon: 'flag', color: '#d97706', about: tx('Шу, ортақ кеңістіктегі тәртіп, кезекшілік') },
  { key: 'social', label: tx('Қарым-қатынас: сыпайылық, достық, қауіпсіздік'), short: tx('Қарым-қатынас'), icon: 'users', color: '#dc2626', about: tx('Конфликт, буллинг, сыйластық, өзара көмек') },
  { key: 'interest', label: tx('Қызығушылық'), short: tx('Қызығушылық'), icon: 'star', color: '#16a34a', about: tx('Байқалған қызығушылықтар, үйірме, жарыс, тесттер') },
  { key: 'other', label: tx('Басқа'), short: tx('Басқа'), icon: 'more', color: '#64748b', about: tx('Тізімге кірмеген, бірақ бақылауға тұрарлық жағдай') },
]

export const KINDS: Kind[] = [
  { key: 'late', area: 'duty', label: tx('Кешігу') },
  { key: 'skip', area: 'duty', label: tx('Сабақ қалдыру') },
  { key: 'missed_event', area: 'duty', label: tx('Іс-шараға, жиынға келмеу') },
  { key: 'uniform', area: 'care', label: tx('Мектеп формасы') },
  { key: 'damage', area: 'care', label: tx('Мүлікке зиян') },
  { key: 'forgot_kit', area: 'care', label: tx('Оқу құралын ұмыту, бүлдіру') },
  { key: 'hw_missing', area: 'study', label: tx('Үй жұмысы орындалмады') },
  { key: 'hw_partial', area: 'study', label: tx('Үй жұмысы жартылай') },
  { key: 'copied', area: 'study', label: tx('Көшірді'), link: true },
  { key: 'gave_copy', area: 'study', label: tx('Көшіртті, жауап берді'), link: true },
  { key: 'unprepared', area: 'study', label: tx('Сабаққа дайындықсыз') },
  { key: 'did_well', area: 'study', label: tx('Өздігінен жақсы орындады'), positive: true },
  { key: 'achievement', area: 'study', label: tx('Олимпиада, жоба жетістігі'), positive: true },
  { key: 'phone', area: 'digital', label: tx('Телефон, гаджет') },
  { key: 'noise', area: 'order', label: tx('Шулау, кедергі келтіру'), link: true },
  { key: 'duty_break', area: 'order', label: tx('Кезекшілік, ортақ тәртіпті бұзу') },
  { key: 'dorm_regime', area: 'order', label: tx('Жатақхана режимі') },
  { key: 'conflict', area: 'social', label: tx('Конфликт'), link: true },
  { key: 'fight', area: 'social', label: tx('Төбелес'), link: true },
  { key: 'disrespect', area: 'social', label: tx('Үлкенге құрметсіздік') },
  { key: 'insult', area: 'social', label: tx('Қорлау, келемеждеу'), link: true },
  { key: 'bullying', area: 'social', label: tx('Шеттету, буллинг'), link: true },
  { key: 'rude', area: 'social', label: tx('Дөрекі сөйлеу'), link: true },
  { key: 'friendship', area: 'social', label: tx('Жақсы қарым-қатынас'), positive: true, link: true },
  { key: 'help', area: 'social', label: tx('Өзара көмек'), positive: true, link: true },
  { key: 'mediation', area: 'social', label: tx('Татуластырды'), positive: true, link: true },
  { key: 'inclusion', area: 'social', label: tx('Шеттелген оқушыны қатарға қосты'), positive: true, link: true },
  { key: 'interest_seen', area: 'interest', label: tx('Қызығушылық байқалды'), positive: true },
  { key: 'other', area: 'other', label: tx('Басқа') },
]
export const kindOf = (key: string | null | undefined) => KINDS.find((k) => k.key === key)
export const areaOf = (key: string | null | undefined) => AREAS.find((a) => a.key === key)

/** Optional recording parameters, by area (and for achievements, by kind). One choice each. */
export const PARAMS: Record<Area | 'achievement', Param[]> = {
  duty: [
    { key: 'delay', label: tx('Уақыт ауытқуы'), options: [tx('1–5 мин'), tx('5–15 мин'), tx('15+ мин'), tx('Толық сабақ, күн')] },
    { key: 'when', label: tx('Уақыты'), options: [tx('Бірінші сабақ'), tx('Сабақ арасы'), tx('Жатақхана режимі'), tx('Түнгі уақыт')] },
    { key: 'reason', label: tx('Себебі'), options: [tx('Ауыру'), tx('Жол, көлік'), tx('Отбасылық жағдай'), tx('Ұйықтап қалды'), tx('Дайын емес')] },
    { key: 'warned', label: tx('Алдын ала ескертті ме'), options: [tx('Хабарлады'), tx('Хабарламады')] },
  ],
  care: [
    { key: 'intent', label: tx('Сипаты'), options: [tx('Салғырттық, ұмыту'), tx('Абайсыздық'), tx('Қасақана')] },
    { key: 'object', label: tx('Нысаны'), options: [tx('Киім, форма'), tx('Сынып мүлкі'), tx('Жатақхана мүлкі'), tx('Оқу құралы')] },
    { key: 'reaction', label: tx('Түзету реакциясы'), options: [tx('Бірден түзетті'), tx('Қарсылық білдірді'), tx('Өтеуге дайын')] },
  ],
  study: [
    { key: 'reason', label: tx('Себебі'), options: [tx('Тақырыпты түсінбеу'), tx('Уақыт жетпеді'), tx('Құрал, интернет жоқ'), tx('Дайындалмады')] },
  ],
  achievement: [
    { key: 'type', label: tx('Түрі'), options: [tx('Олимпиада'), tx('Жоба'), tx('Жарыс'), tx('Конференция')] },
    { key: 'level', label: tx('Деңгейі'), options: [tx('Мектеп'), tx('Қала'), tx('Облыс'), tx('Республика'), tx('Халықаралық')] },
    { key: 'place', label: tx('Нәтижесі'), options: [tx('1-орын'), tx('2-орын'), tx('3-орын'), tx('Алғыс, мадақтама'), tx('Қатысу')] },
  ],
  digital: [
    { key: 'where', label: tx('Уақыты, орны'), options: [tx('Сабақ үстінде'), tx('Үзіліс'), tx('Жатақхана'), tx('Кешкі, түнгі уақыт')] },
    { key: 'use', label: tx('Қолдану бағыты'), options: [tx('Ойын'), tx('Әлеуметтік желі'), tx('Видео'), tx('Басқа')] },
    { key: 'reaction', label: tx('Реакциясы'), options: [tx('Сабырлы тапсырды'), tx('Жасырды'), tx('Ашуланды, қарсыласты')] },
  ],
  order: [
    { key: 'where', label: tx('Орта'), options: [tx('Сабақ'), tx('Үзіліс'), tx('Жатақхана'), tx('Асхана'), tx('Жиын')] },
    { key: 'role', label: tx('Рөлі'), options: [tx('Бастаушы'), tx('Қостаушы'), tx('Ілесуші')] },
    { key: 'response', label: tx('Ескертуге жауабы'), options: [tx('Бірден тоқтады'), tx('Қайталады'), tx('Игнор жасады')] },
  ],
  social: [
    { key: 'direction', label: tx('Бағыты'), options: [tx('Оқушы → оқушы'), tx('Оқушы → үлкен'), tx('Топ → оқушы')] },
    { key: 'role', label: tx('Рөлі'), options: [tx('Бастамашы'), tx('Жауап беруші'), tx('Жәбірленуші'), tx('Куәгер, көмектесуші')] },
    { key: 'form', label: tx('Түрі'), options: [tx('Сөзбен'), tx('Физикалық'), tx('Әлеуметтік, жасырын'), tx('Қолдау, көмек')] },
    { key: 'outcome', label: tx('Нәтижесі'), options: [tx('Шешілді, татуласты'), tx('Жалғасуда'), tx('Маманға жолданды')] },
  ],
  interest: [
    { key: 'direction', label: tx('Бағыты'), options: [tx('IT'), tx('Математика'), tx('Жаратылыстану'), tx('Тіл'), tx('Өнер'), tx('Музыка'), tx('Спорт'), tx('Робототехника'), tx('Гуманитарлық'), tx('Кәсіпкерлік')] },
    { key: 'depth', label: tx('Деңгейі'), options: [tx('Алғашқы қызығушылық'), tx('Тұрақты'), tx('Терең, нәтижеге бағытталған')] },
  ],
  other: [
    { key: 'risk', label: tx('Маңыздылығы'), options: [tx('Төмен'), tx('Орта'), tx('Жоғары')] },
  ],
}
export const paramsFor = (kind: Kind) => kind.key === 'achievement' ? PARAMS.achievement : PARAMS[kind.area]
