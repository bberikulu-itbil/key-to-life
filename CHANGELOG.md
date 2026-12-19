# Changelog

## 1.44.2 — 2026-12-19

- iPhone → TestFlight without a Mac: the hand-run workflow `.github/workflows/testflight.yml` builds the app on a GitHub macOS runner, signs it with an App Store Connect API key and uploads it. Setup steps (Apple account, app record, four repo secrets) are in `web/ios/README.md`.
- `Info.plist`: `ITSAppUsesNonExemptEncryption = false`, so TestFlight does not stop each build for the export question.

## 1.44.1 — 2026-12-19

- iPhone: the app can be added to the Home Screen (Safari → Бөлісу → «Басты экранға»). It opens full-screen with its own icon and name, without the address bar (`public/manifest.webmanifest`, Apple meta tags in `index.html`).
- iPhone app as an Xcode project (`web/ios/`, Capacitor 9): `npm run ios` builds the web part and opens Xcode on a Mac. App icon and splash use the school logo; camera and photo permission texts are in Kazakh. How to sign and share it (Ad Hoc `.ipa`, TestFlight) is in `web/ios/README.md`.
- QR links (check, certificate, dorm items) use the public site address inside the app, not `capacitor://localhost` (`lib/appUrl.ts`).

## 1.44.0 — 2026-12-15

- New design, stage 1: the bottom tabs are Бүгін, Жоспар, Шолу, Чаттар, Мен (the centre «+» button is gone; the desktop sidebar has the same five).
- New «Шолу» page (`screens/Explore.tsx`, `#/explore`): search, the stories row, six main service cards (Бастамалар, Жарыстар, Жоғалған заттар, Орындар, Рұқсаттар, Сауалнамалар) and «Әмиян · жуырда». The «+» create sheet opens from its header. Sections opened from it keep the Шолу tab lit.
- Tile colours darkened so white text reaches at least 4.5:1 contrast (orange, gold, teal, green and others were 2–3:1).

## 1.43.1 — 2026-12-13

- TalentMap card: each domain's tiles follow the Gallup chart's order (alphabetical by theme, filled column by column; `talentLayout`, with a test), so the two grids line up.

## 1.43.0 — 2026-12-13

- TalentMap card: a fourth name option, «Gallup аналогы», shows the closest Gallup CliftonStrengths theme for each trait (`TALENT_GALLUP`, with a test), with a note that TalentMap is not the Gallup test.

## 1.42.0 — 2026-12-13

- TalentMap card: a «Қазақша / English / Русский» switch for trait and domain names (`TALENT_EN`, `talentName` in `lib/talentmap.ts`; our own English names, not Gallup's). Starts in the app's language.

## 1.41.0 — 2026-12-13

- TalentMap result card (`components/TalentCard.tsx`): the 34 traits in 4 domain columns, ranks 1–10 filled in the domain color; a short summary (`talentSummary`: leading domains, top 5, a text for the two leading domains, the top trait); «ЖИ-ға арналған мәтінді көшіру» copies `talentPrompt` — all 34 ranked with descriptions and the report outline — to paste into any AI chat for a personal report file.
- A respondent sees their own card on the survey after sending; the author sees every respondent's card. `TALENT_DESC` and `TALENT_DOMAINS` in `lib/talentmap.ts`, with a test.

## 1.40.0 — 2026-12-13

- TalentMap v0.1 (pilot) as a ready-made survey test, type `talent`: 136 statements (34 traits × 4, the 4th reverse-keyed), Kazakh and Russian, answered on the same 7-circle scale as the MI test. Wording and scoring in `lib/talentmap.ts` (`talentScore`, `talentRank`, `talentDomains`, with a test); results (`TalentResults` in `components/Mbti.tsx`) show each person's Top 5, the 4 domains and all 34 on demand.
- Migration 0102_survey_talentmap (applied): `create_survey` and `answer_survey` accept `talent` (136 answers, each -3…3). A school-wide survey still sends no notification.

## 1.39.0 — 2026-12-10

- «Кімге?» in «Бос кабинет табу»: Өзіме / 2 адам book shared seats (a room others are using is suggested while seats are left, «Қазір N адам отыр»); Топқа / Сыныпқа need the room completely free and take it whole.
- Migration 0101_shared_seats (applied): `bookings.seats` (1–2, null = whole room); `create_booking(…, p_seats)` checks overlaps and capacity under an advisory lock; new constraint `bookings_whole_room_excl`. The old `bookings_resource_id_tsrange_excl` must be dropped by hand for shared seats to work.

## 1.38.0 — 2026-12-10

- «Бос кабинет табу» on the booking screen: pick a day, start time and duration (1, 1.5, 2 or 3 h); it lists rooms with no lesson, etude, olympiad prep or booking in that whole range, inside opening hours and `max_minutes`. Each room has «Брондау», which books at once (`request` rooms send a request). Rooms with rules open the normal form for the agreement step; rooms with hidden slots are not suggested. Rule: `roomFits` in `lib/schedule.ts`, with a test.

## 1.37.0 — 2026-12-09

- A roll-call suggestion when a staff member opens the app (`components/RollSuggest.tsx`):
  - during a lesson they teach (by the timetable): «Сабақ түгендеу» for that lesson;
  - from 19:00 to 21:00, for tutors and tonight's night-duty teacher: «Этюд түгендеу».
  - It is shown once per lesson or evening on each device. The rule is `rollSuggestion` in `lib/etude.ts`, with a test.
- «Сабақ түгендеу» (`/lesson/:id`): roll call for a timetable lesson. It uses the same icon rows as the etude screen (`components/RollRows.tsx`, taken out of `Etude.tsx`).
- Migration 0100_lesson_marks (applied): one row per lesson, day and student. School staff read and write; students cannot.

## 1.36.0 — 2026-12-09

- «Этюд түгендеу» (`/etude`). Built from the design canvas boards Etude, EtudeDorm and EtudeCopy. It has no sidebar link:
  - tutors (`staff_kind = tutor`) open it from a button under the «Жоспар» header;
  - the evening duty teacher opens it from «Кезекшіліктер» while on night duty (deputies and admins always see the button there).
  - Pick a class and a date; the default class is the one you are tutor or class teacher of.
  - Tabs: Этюд-1, Этюд-2, Жатақхана.
  - The evening duty tutor is marked «Бар», «Жоқ» or «Орнында басқа» (with who sat in).
  - «Барлығын белгілеу» marks everyone at once.
  - Each student has icon buttons: Келді / Келмеді / Себепті / Кешікті, or Қалады / Қалмайды in the dorm tab. Late has 5 and 10 min chips and a typed number; excused has a reason.
  - «Көшіру» carries one tab's marks to the others (`copyMarks` in `lib/etude.ts`, with a test): present/late → present, stays; absent → absent, leaves; for excused students the person chooses each time; unmarked students are skipped.
  - «Сақтау» saves. The last change and who made it are shown; anyone on the staff can correct the marks.
- Migration 0099_etude_marks (applied): `etude_marks` (per student, per session, per day) and `etude_tutor` (per class, per day). Any staff member of the school reads and writes; students cannot.

## 1.35.1 — 2026-12-09

- «Кесте редакторы»: room rules are a separate tab, «Кабинет ережелері». It is one table of every room with:
  - booking mode as icon buttons, saved at once;
  - responsible people;
  - the rule text;
  - limits;
  - an edit button that opens the full room settings.
- «Кабинеттер» is now only the room timetable grid.

## 1.35.0 — 2026-12-09

- Teacher card (`components/TeacherCard.tsx`), opened by tapping a teacher's name in «Сабақ кестесі» and in «Кесте редакторы» → «Мұғалімдер». It shows:
  - the teacher's lesson now and in the next hour (`withinHour` in `lib/schedule.ts`, with a test);
  - «Хабарлама жазу», which opens a direct chat (`openDirect`);
  - for staff: the phone number with call, WhatsApp and Telegram buttons;
  - for admins and deputies: the whole weekly timetable.
  - The admin, or the teacher on their own card, can set the phone number.
  - A teacher without an account is shown from the timetable by name.
- Migration 0098_staff_phones (applied): phone numbers in their own table. School staff can read them, students cannot. Only the person or a deputy/admin can write.
- `api.ts`: `staffPhone`, `setStaffPhone`; `listLessons` takes `teacherName`.

## 1.34.1 — 2026-12-09

- Timetable clashes (`lib/schedule.ts`): a group lesson shown in several classes (10–11 electives: same subject, teacher, room and time) and a class's parallel groups are no longer clashes. A class clash is now only the same lesson entered twice. On the real timetable this drops the list from 171 lessons to 20.
- «Кесте редакторы» shows Sunday too (evening etude runs on Sundays).
- Booking (`Book.tsx`): the chosen room's regular use that day is listed («Бұл күні кабинетте»): its lessons (a group lesson once, with all its classes), etude and olympiad prep. Those times are marked busy. `api.ts`: `roomDay(room, date)`.
- «Кесте редакторы» → «Кабинеттер»: every room is listed, even one with no lessons. Under each room name are:
  - three icon buttons for the booking mode (✓ ашық, inbox өтінішпен, lock жабық), which save at once;
  - the responsible people and the room rule;
  - an edit button that opens the full room settings (responsible people, rule, limits, hours). `Bookings.tsx` exports `RoomSettings`; it calls the existing `update_room`.
- Migration 0097_room_blocks (applied): regular room use that is not a class lesson. Deputies and admins write it; everyone in the school reads it. Filled with olympiad prep in 407, 305, 306, 209, 113, 114, 208, 307, 406: Дс–Жм 07:30 and 17:00, Дс–Бс and Жс 21:00.

## 1.34.0 — 2026-12-09

- «Кесте редакторы» (`/schedule`, admin only; sidebar link):
  - The whole school timetable as a grid: rows are classes, teachers or rooms; columns are the bell slots of the chosen day.
  - Clashes are marked red and listed at the top: a teacher or a room in two places at once, or two lessons of one class at the same time.
  - Click a lesson to edit or delete it; click an empty class cell to add a lesson. The form warns about a clash before saving.
  - Lessons with only a teacher's name can be linked to the teacher's account; the account is suggested by surname.
  - `lib/schedule.ts` (`clashes`, with a test in `time.test.ts`); `api.ts`: `updateLesson`, `linkTeacherName`.
- No migration: the existing RLS (`can_edit_timetable`) already lets admins edit every class.

## 1.33.0 — 2026-12-03

- «Сынып жобалары» (`screens/Projects.tsx`): a class project has a goal, a team (with roles), ordered stages (date, responsible students) and a result.
  - Students see their class's projects at `/projects` (sidebar, next to the class calendar) and mark their own part of a stage «Орындадым», with an optional note.
  - The class teacher and tutor create, edit, finish and archive projects; the same screen with `council` is used by RoadMap. Staff opening `/projects` here are sent to RoadMap.
  - `api.ts`: `listProjects`, `saveProject` (whole team and stage list), `setProjectStatus`, `setStageDone`, `markStage`.
- Migration 0096_class_projects (applied):
  - Tables `class_projects`, `class_project_members`, `class_project_stages`, `class_project_marks`; RLS: council via `class_council`, students read via `class_member` (archived projects hidden).
  - A stage with a date becomes a class-calendar event «Жоба: …» (`linked_kind = 'project'`), moved and renamed with the stage, «passed» when the stage is done, archived when the date is cleared or the project archived. The event link is set by the database only.
  - `project_mark(p_stage, p_done, p_note)`: only a team member or a student responsible for the stage marks their own part.

## 1.32.0 — 2026-12-03

- Conduct notes are an observation system (`lib/conductAreas.ts`): 8 areas — duty, care, academics, digital, self-regulation, relations, interests, other — the actions in each (late, copied, bullying, help, achievement, interest noticed…) and optional recording parameters per area (time off, reason, intent, reaction, role, direction, outcome, level…).
  - Good actions are recorded too. They are teacher-only like the rest, born closed, and not counted as discipline.
  - The form: area → action → students (a group gets a note each) → «Кіммен?» for linked actions → parameters → severity.
  - The list filters by area; `listConduct` takes `students`.
  - `Conduct` takes `area`, `students` and `embedded`, for RoadMap.
- A note written for several students at once is one card (`batch`): each student is listed with their own parameters and severity; «Шешілді» and delete act on the whole group.
  - In the form each selected student can get their own parameters (late 5 min / 10 min; in a fight, who started).
  - In a linked action the selected students are linked to each other as well as to «Кіммен».
- Migration 0095_conduct_batch (applied): `conduct_notes.batch uuid` with an index.
- Migration 0094_conduct_areas (applied):
  - New `kind` and `details` columns; generated `area` and `positive` columns.
  - Existing notes backfilled.
  - The 0092 trigger now fills `category`, `relation` (social notes that name students) and closes good notes. Old app versions that send only `category` still work.
  - `conduct_notify` titles: «Жақсы жазба», «Қарым-қатынас», «Тәртіп ескертпесі».
  - New `class_interests(p_class)` returns a class's clubs, contests, certificates and the latest Holland and MI answers, for RoadMap.
- AGENTS.md: last used migration 0094.

## 1.31.0 — 2026-12-03

- Survey question type `peers` (sociometry): the student picks up to `max` classmates, with a 1–5 weight when `scale` is set; `sign` pos/neg; `optional`. Answering screen in `components/Peers.tsx`. The ready-made «Социометрия» template lives in RoadMap.
- Migration 0093_sociometry (applied):
  - `create_survey` accepts `peers` and requires the class teacher or tutor of the class, audience `class`, not anonymous.
  - `answer_survey` checks the picks (classmates of the survey's class, not oneself, once each, weight 1–5, at most `max`).
  - `survey_results` hides sociometry from deputies.
  - New `sociometry(p_class)` returns the answers by respondent id, to the class teacher and the tutor only.
- AGENTS.md: last used migration 0093.

## 1.30.0 — 2026-12-02

- Conduct note form: one «Оқушылар» picker for one or many students, the category first.
  - Discipline categories: a group's mischief is written once and saved as a note for each student (`addConduct` takes a list).
  - «Конфликт, төбелес» and «Жақсы қарым-қатынас»: two or more students, one note that links them (as in 1.29.0).

## 1.29.0 — 2026-12-02

- Conduct notes record relations between students: «Конфликт» and «Жақсы қарым-қатынас», with «Кіммен?» (up to 10 other students). A good-relations note is born closed and is not counted as a discipline note (dossier line, «Бірнеше ескертпесі барлар»).
- Migration 0092_conduct_relations (applied): `conduct_notes.relation`, `with_ids`; trigger `conduct_relation_fill` (checks the students, sets category/severity, closes good notes); `conduct_notify` titles by kind and notifies the class teachers and tutors of every student in the note; extra read policy `cn_read_with`.
- The moved-to-RoadMap screen says «ішкі кеңес» (RoadMap renamed «Сынып кеңесі» to «Ішкі кеңес»).

## 1.28.0 — 2026-12-02

- Class management moved to RoadMap (bberikulu-itbil/roadmap): My class, the staff side of Анкета (mentor), the class calendar and resources for staff, and the class council.
  - Removed here: `screens/MyClass.tsx`, `screens/Council.tsx`, `components/StaffList.tsx` (only MyClass used it).
  - `/class`, `/council`, and for staff `/mentor`, `/journal`, `/resources` show «RoadMap-та ашу», which opens the same page in RoadMap already signed in (old links and notifications keep working).
  - Students keep their own анкета, class calendar and resources here.
  - Dorm, conduct notes and leaves stay here too (subject teachers, dorm duty and students use them); RoadMap has them as well.
- Sidebar: «Сыныпты басқару» now holds RoadMap, Жатақхана, Тәртіп ескертпелері.
- `roadmapLink(next)` lands on a given RoadMap page.

## 1.27.0 — 2026-12-01

- RoadMap card in the profile for class teachers, tutors and deputies: opens RoadMap (the class teachers' site, repo bberikulu-itbil/roadmap) already signed in.
- admin-users edge function: action `roadmap_link` makes a one-time sign-in token (magic-link hash) for the caller, so RoadMap gets a session of its own; Key To Life's session is not shared or touched.
- `VITE_ROADMAP_URL` sets RoadMap's address (default https://bberikulu-itbil.github.io/roadmap/).

## 1.26.0 — 2026-12-01

- Notifications are separate chats by kind, each with its own colour and icon: Рұқсат сұрау, Брондау, Жарыс, Ескертпе, Лента, Бастамалар, Сауалнама, Жатақхана, Кезекшілік, Жоспар, sign-ups, complaints, Key To Life.
- A notification chat looks like a chat: a coloured header, bubbles grouped by day, oldest first, photos inside the message.
- Buttons inside a message: open a page, act at once, or send a photo. After a button is used, the bubble shows the result.
  - Leave requests: the person who decides gets «Рұқсат беру» / «Келісемін» / «Растау» right in the chat.
  - Bookings: 15 minutes before — «Бронь уақытыңыз жақындады» with the QR; 10 minutes before the end — «фото есеп жіберіңіз» with «Сурет жіберу»; the photo goes to the room's manager.
- Migration 0091_notice_actions (notifications.actions/photo/done_at, bookings report columns, with_actions(), notice_done(), booking_tick() every 5 minutes, submit_booking_report(); create_leave, create_leave_for, decide_leave carry the buttons).

## 1.25.0 — 2026-12-01

- Stories reworked after 1.24.0 shipped: one Instagram-like row of rings (directions, initiatives, school announcements), green rings for school-internal ones, likes, only contests still ahead (see the 1.24.0 notes). Migration 0090_story_likes.

## 1.24.0 — 2026-12-01

- One story row for everything, Instagram-like: each ring is an «account» — a contest direction (STEM, robotics…), an initiative (a club, an olympiad: its join card and its announcements of the week) or the school's announcements — and plays its stories one after another, then moves to the next ring. Unseen rings first, then mandatory contests and followed directions. Only the buttons under a story differ by kind (Қатысамын / Қосыламын / Ашу / Әр сыныптан N команда). Only contests still ahead are stories: past ones and ones with no dates at all (except mandatory class contests) stay in the list only. Every story has a like. School-internal stories (own and school-level contests, initiatives, school announcements) get a green ring, like Instagram's Close Friends, and a green «Мектепішілік» label in the viewer.
- Contests are grouped by direction, each with its own line icon (new directions: Патриоттық, Музыка және хор). A person follows a direction («Жазылу»); followed directions come first.
- Mandatory school contests: «Міндетті: әр сынып команда шығарады» (1–3 teams per class). Publishing tells the class teachers; each class teacher, tutor or deputy registers the class team (name, members, note); the contest page shows which classes are in.
- The last step of adding a contest gives a ready, copyable prompt for an image tool to make the cover.
- Migrations 0089_contest_classes_follows, 0090_story_likes.

## 1.23.0 — 2026-11-30

- Two deputy roles: «Оқу ісі жөніндегі орынбасар» and «Тәрбие ісі жөніндегі орынбасар». Only the admin gives them (Мұғалімдер → a teacher → Рөлі) or adds a deputy; both keep every deputy right.
- Class teachers add students to their own class (before, only deputies could, because class teachers have the teacher role) — «Оқушы қосу» on the class page.
- «Жаңа құпия сөз беру»: a class teacher gives a student of their class a new password; a deputy does it for students and teachers, the admin for everyone but admins. Passwords are stored only as hashes, so an old password can't be shown — it is replaced, and the new one is shown once. The person gets a notice.
- Migration 0088_deputy_kinds; admin-users function: `reset_password`, class teachers in `create`, deputies only by the admin.

## 1.22.1 — 2026-11-30

- Opened over http, the app moves itself to https as soon as https answers on that host: the browser gives the camera only to https pages, so QR scanning failed with «no mediaDevices».

## 1.22.0 — 2026-11-30

- «Жарыстар» is its own section, apart from Бастамалар. It uses the same contest tables as ClassFlow's catalog, so a contest added in either app shows in both.
- Students see open contests as stories (on the home feed and on the Жарыстар page): full-screen cover, dates, the current stage, the registration deadline, and «Қатысамын».
- Adding a contest is a light step-by-step form: first «Бар жарысты қосу» or «Жарыс ұйымдастыру», then basics with a cover photo and field, stages (one tap per level), categories and rules, and registration with responsible teachers. Save as a draft or publish.
- Contest page: cover, facts, stages timeline, categories with their rules, applying (category, teacher, «I have read the rules») and, for teachers, approving applications.
- New initiatives no longer offer the contest kinds; existing ones keep theirs.

## 1.21.0 — 2026-11-29

- Duty schedules («Кезекшілік»): two kinds, day (posts by weekday) and night (18:00 to 08:00 the next day). A duty can name a teacher who has no account yet; it links itself when the account is created.
- Night duty is one person a night on a 3-week rotation. A deputy says which rotation week the current week is. The next 21 nights are listed with who is on duty.
- Swaps: a teacher offers their night to a colleague; it moves once the colleague accepts. A deputy can put someone in instead on any night.
- «Мен болмаймын»: a teacher who will be away for some days says so; deputies get a notice with the duties affected and put someone in.
- Etude check: the night duty records, class by class, how many students are in and whether the tutor is there. If the tutor is missing, the class teacher is notified.
- A teacher asks for leave for themselves («Рұқсаттар» → «Өзім үшін»): a whole day, several days or a few hours. Deputies get the request and approve or decline it; the teacher is notified. «Мен болмаймын» on the duty page is the same request and shows its status.
- Leave on behalf of several students at once: pick students one by one or add a whole class. Each student gets their own pass; a student whose request fails is listed and the others are saved.
- Leave rules: deputies choose who gives an outside leave — the class teacher alone, the class teacher then the duty deputy, or the duty deputy. A leave a teacher writes on a student's behalf is registered: from the class teacher (tutor, dorm head) it is granted at once when the class teacher's word is enough, otherwise it waits for the duty deputy with the class teacher's «yes» on it. Any deputy can still decide at any step.
- QR check: when the page is opened over http (no camera there), a button opens it over https; a «take a photo of the QR» button reads the code from a photo when the live camera cannot start.
- Migrations 0084_night_duty_etude, 0085_duty_rotation_swaps, 0086_staff_leave, 0087_leave_approval.

## 1.20.1 — 2026-11-29

- Live leave pass: the student's QR opens as a full-screen pass with their photo, class, a seconds clock, a «valid · N min left» status with a pulse, a light band crossing the card and a turning ring round the photo and the QR. A screenshot stands still; an expired or not-yet-started pass is greyed. The screen stays on while it is open (where the browser allows).
- QR check: staff see the student's photo to compare with the face in front of them (migration 0083_verify_photo).

## 1.20.0 — 2026-11-29

- Leave rules: deputies set the outside-leave window, the class teacher's answer time (was fixed at 20 min), a weekly limit per student and a rules text. Students see the rules before asking; the database enforces them («Рұқсаттар» → «Ережелер»).
- A teacher asks for a leave on a student's behalf («Рұқсаттар» → «Оқушы атынан»). From the class teacher, tutor, deputy, admin or dorm head it is granted at once and the student gets the QR; from any other teacher it goes the usual way. The card shows who asked.
- Room rules: the responsible teacher writes the room's rules and limits (bookings a day per person, longest booking). The rules are shown before booking and must be agreed to; limits do not apply to the responsible teachers.
- «Тәртіп ескертпелері» (/conduct): any teacher records a note (category, level, time, place). The class teacher and tutor are notified; serious notes also notify deputies. Students do not see notes; the class teacher closes them with what was done. The dossier shows the 30-day count to staff.
- Migration 0081_rules_conduct.

## 1.19.1 — 2026-11-23

- Dossier → Жоспар: a side column with «Осы апта» (habit week grid) and «Мерзімдер» (open tasks and goals by due date; overdue red, next 3 days amber).
- Dossier → Бағыт: «Мен кіммін» band (the student's interests, dream profession and goal for the year, MBTI, Holland, top Gallup); test cards in two columns on wide screens; olympiads and clubs on a timeline (current / finished); the questionnaire moved here from Мәліметтер so it can be filled in together.
- Dossier → Медиатека: four figures — pages in 30 days, daily average, reading streak, books and films finished in 30 days — beside the 14-day bars.
- Dossier → Мәліметтер: a «closed section» note and a completeness bar that names what is missing (birthday, ЖСН, nationality, city, address, parents' phones and workplace, health).

## 1.19.0 — 2026-11-23

- Dossier (Анкета) redesigned for working with the student: a header with the student's current sections and traits, «Жоспарға қосу» and «Кездесуді бастау»; tabs Шолу · Кездесу · Жоспар · Бағыт · Медиатека · Мәліметтер.
- «Оқушымен бірге» switch (remembered on the device): hides Мәліметтер, closed meeting notes, staff-only meetings and council notes, so the dossier can be shown to the student.
- New «Шолу» tab: next meeting and what was agreed last time (with done marks), goal progress, this week's habits, the book being read, Gallup strengths, and a staff-only notes card.
- «Кездесу режимі» replaces the old summary sheet: last agreements (re-agree unfinished ones), «Аптаң қалай өтті?» 1–5 with «Не жақсы болды? / Не қиын болды?», question ideas, new agreements as task or habit, and the closed note (hidden in «бірге» mode).
- «Кездесуді бастау» with nothing booked starts a meeting now; such a meeting sends no «Жеке кездесу» notification.
- Migration 0080_meeting_reflection: `mentor_meetings.mood`, `went_well`, `was_hard`; `mentor_notify` skips on-the-spot meetings.

## 1.18.0 — 2026-11-17

- Books and films: staff can edit every field of an existing title (cover, title, author/director, year, type, genre, pages/seasons, series and part number, summary). New genres: «Детектив» (books), «Қорқынышты» (films).
- Series: parts with the same series show as one card («Гарри Поттер · 3 бөлім», «2/3 көрдім»); opening it lists the parts, each with its own status.
- Reading log: pages are entered per day (`media_reading_log`); the total, progress and «Оқыдым» on the last page come from a DB trigger. Earlier page counts were moved into the log.
- Date finished / watched (`media_progress.finished_on`): set on «Оқыдым/Көрдім», editable by the student and by staff in the dossier.
- New «Оқу аналитикасы» tab in Resources: pages per day, readers, books finished, films watched for 7/30/90 days; staff see every student, a student sees their own line; most-read books.
- Dossier → Медиатека: 30-day pages, books read, films watched, a 14-day bar strip, series label and finish dates.
- Data: existing 7B books and films filled in (author/director, year, type, genre, summary); «Гарри Поттер» (8), «Астрал» (5), «Соник» (3), «Зверопой» (2) split into parts — earlier marks stay on part 1 (Соник — part 3).
- Migration 0079_media_series_reading (applied).

## 1.17.11 — 2026-11-08

- Сынып қоры counts each wallet separately: a tile per wallet with its own balance (and planned), «Барлығы» for the total; tapping a tile filters the totals and the list. Every new entry is written to a chosen wallet (`class_fund.wallet_id`, already in the DB); a new wallet can be added right there. Event expenses count in their own wallet; older entries without a wallet show as «Әмиянсыз». Deleting an entry asks first.

## 1.17.10 — 2026-11-08

- Анкета → Медиатека: covers (medium size) in each column; a «+» on every column (Оқимын / Оқып жатырмын / Оқыдым) opens a picker of the class's books or films with covers and search, plus «Жаңа» to add a new title (title, author, pages) straight into that column. Tapping a title moves it to another column or removes it from the student's list.
- `MediaCover` is now a shared component (Resources and the dossier); `addMedia` returns the new id; `setStudentMedia` lets staff set a student's state (allowed by the existing `mp_staff` policy).

## 1.17.9 — 2026-11-08

- Books have a page count (`class_media.pages`, already in the DB): set when proposing a book, editable by staff in the book sheet, shown as «N бет».
- «Оқып жатырмын»: the student enters how many pages they have read (`media_progress.pages_read`) with a progress bar and %; reaching the last page marks the book «Оқыдым». The cover shows a small progress bar.
- Student dossier → Медиатека now actually appears: it looked for the class on a list object that has no class_id; it now takes it from the dossier. Shows pages and reading progress.

## 1.17.8 — 2026-11-08

- Removed «Сынып жобалары» (screen `ClassHub`, its route `#/hub`, the links in Менің сыныбым and Profile, and its API helpers). Books, films and recipes live in Сынып ресурстары. The `class_hub_*` tables and their data stay in the database.
- Анкета on phones: the class list shows first; «Тізім» returns to it (before, the first student was reopened at once). Desktop still opens the first student.

## 1.17.7 — 2026-11-08

- Student dossier on phones: the page no longer spills off the right edge (grids now use `grid-cols-1`, so long text cannot widen them); the outer card is dropped on phones so the content uses the full width; the tabs wrap onto two rows instead of hiding off-screen; MBTI/Gallup headers and plan category chips wrap or stay on one line.

## 1.17.6 — 2026-11-08

- Сынып күнтізбесі: personal meetings, home visits and birthdays are drawn as reminders («dot · emoji · title») in the week and day views too, not only in the month view; home visits became reminders as well.

## 1.17.5 — 2026-11-08

- Тәрбие сағаттары (Ресурстар): each hour can be edited (direction, topic, date, who led, group, absentees, note, photos) and deleting asks first.
- A class hour can be linked to a calendar event (through the event's linked_kind = 'hour'); the card shows «🔗 event · date». The same link set from the event form is shown too.

## 1.17.4 — 2026-11-08

- Ата-ана: a home-visit event card now looks like a note — the family's student(s) «(оқушысының отбасы)», the note in a box, the responsible person; photos only from that event (not every photo of the day).
- «Қысқа жазба» no longer offers «Үйге қонаққа бару» (visits go through the event form); its options are «Мектептегі кездесу» and «Телефон».
- Data: existing visit events got their students; visit notes without an event became visit events (status «өтті»).

## 1.17.3 — 2026-11-08

- Сынып ресурстары: a third state «Оқимын / Көремін» (want, already allowed in the DB) next to «Оқып/Көріп жатырмын» and «Оқыдым/Көрдім»; cover badge per state. Rating something you only want to read counts as done.
- Student dossier → Медиатека: the student's books and films from Сынып ресурстары in three columns (want / doing / done) with their stars and review.

## 1.17.2 — 2026-11-08

- Сынып күнтізбесі: the «Ата-ана (қонақ, белсенділік)» tab is now just «Ата-ана».
- «🏠 Қонаққа бару» opens the full event form (type visit: students, time, place, responsible, notes, photos, expenses, status) instead of the short note; the short note stays as «📝 Қысқа жазба».
- Event form: an empty title is filled automatically from the type and students, e.g. «Қонаққа бару: Ахан Берік».

## 1.17.1 — 2026-11-08

- Student dossier: the header and the student list show only current sections/olympiads (no end date, or it has not passed); the trajectory keeps the full history.
- Даму жоспары: done goals and tasks leave the working lists and go to a separate «Архив» tab, together with archived habits.

## 1.17.0 — 2026-11-08

- Сынып күнтізбесі → «Белсенділік» tab: per-student stats for 7 days / this month / school year / a custom range — event participation, one-on-ones, tasks done/all, habit completion, goals done, parents (home visits / meetings / contacts) — plus summary tiles.
- Class groups for a period (name, colour, start, optional end, members); filter the stats by group; group dots next to names.
- Migration 0077_class_activity (`class_groups`, `class_group_members`, RPC `class_activity_stats`, staff only) — applied.
- Сынып ресурстары: «Шараға тізім» replaced by «Рецепттер» — ingredients with amount, unit and price, scaled to any number of people with an approximate total and per-person cost; numbered steps; #hashtags with filter and search; photo. Old `class_lists` data is kept, only hidden. Migration 0078_class_recipes (applied).
- Event form: for 🍕/☕/🎂 events a recipe can be linked, and its cost (for listed students or the whole class) added to the event's expenses, so it shows in the class fund.
- From 1.16.x (not merged before): 5 event groups with emoji and colours; event photo remove/replace; month-cell photos split in two; fixed calendar photo URLs.

## 1.16.0 — 2026-11-07

- Сынып күнтізбесі, event form: types grouped (Бос уақыт, Сыртқа шығу, Тәрбие және ата-ана, Оқу және тәртіп, Ескертпелер) with one colour per group (`lib/eventTypes.ts`); date and times in one row; place behind a checkbox; responsible defaults to the creator; participants collapsed to a summary («Бүкіл сынып»); status only when editing.
- Event types reworked into 5 groups (Тәрбие, Дәмхана, Ойын-сауық және демалыс, Жарыстар мен челлендждер, Оқу және ата-ана) with an emoji and a colour each; related types share a colour (Фильм + Киберспорт, Серуен + Саяхат, Үстел ойындары + Интеллектуалды ойын…). New codes: tea, active_rest, quiz, esport, challenge; `outing` and `other` kept only for old events. `lib/eventTypes.ts` is the single source for labels, emojis and colours.
- «Оқушыларға хабарлама жіберу» toggle, off by default: `class_events.notify`; the notify trigger and the reminder tick fire only when it is on. Migration 0076 (applied).
- Personal meetings and birthdays (from student profiles) show as reminders in the month view: dot, emoji, title.
- Сынып қоры moved from Resources to the calendar («Сынып қоры» tab, `components/ClassFund.tsx`), now listing event expenses (read-only, 📅). Тәрбие сағаттары moved to Resources (staff only).
- Editing an event shows its photos: remove (with undo) or replace each one; applied on save.
- Month view photos: fixed the broken image address (wrong host); the cell shows the photo itself, split in two when there are 2+, with «+N» for the rest.
- Film club screenings are saved as «Фильм» events linked to the film (`log_screening`, migration 0076).

## 1.15.0 — 2026-11-01

- Сынып ресурстары: a type for films (Фильм, Сериал, Аниме, Мультфильм) and books (Кітап, Комикс, Манга, Аудиокітап, Журнал) with a type filter; a series or anime has a number of seasons. Everyone can rate 1–5 stars, and each season separately; cards show the class average, the sheet shows the average, the count and each season's class average. Rating something marks it as read/watched. Migration 0060.

## 1.14.1 — 2026-10-31

- Сынып күнтізбесі: photos can be attached when adding an event (incl. parent meetings and home visits) or a class hour, not only through «Фото»; they go to that day and the album, captioned with the event's title or the class hour's topic.

## 1.14.0 — 2026-10-31

- «Жеке кездесулер»: the class list shows coverage (met within the chosen 2 weeks / 1 month / 2 months), overdue students first in red; a Monday reminder to the teacher and tutor about overdue students. A student page with the next meeting, action items with their progress (task done / habit ticks in the last 7 days), past meetings, the student's questionnaire with test results, and history. Planning and finishing happen in sheets: five templates (topic, questions to ask, suggested action items); each action item becomes a task in the student's Plan or a habit. Students fill in their questionnaire and see their action items under Профиль → Жеке кездесулерім.
- «Сынып кеңесі» notes: tags (#Үлгерім, #Тәртіп, #Денсаулық …) with a tag filter, an «urgent» mark (pinned first, first on the agenda), an attached photo; the composer opens up only while typing; @student chips open their one-on-one page. Migration 0059.

## 1.13.0 — 2026-10-31

- «Сынып күнтізбесі» (was «Журнал және күнтізбе»): tabs Апта · Ай · Тәрбие сағаттары · Альбом; one «+» sheet adds an event, a class hour or photos. Week strip with the chosen day and the next two weeks; month cells show the day's photo. Class-hour plan per direction (target vs done) and each student's attendance share. Photo album by month with captions. An event can be shown to students: they get a notification now and a reminder the evening before, and see it under Профиль → Сынып күнтізбесі.
- «Сынып ресурстары»: covers (photo or a coloured initial), genres with a filter, search, «Саған ұсынамыз» (not started yet, most finished by classmates first); a book opens in a sheet with status, classmates, reviews; suggestions waiting for approval collapse into one banner. Migration 0058.

## 1.12.1 — 2026-10-31

- Менің сыныбым: one list instead of four tiles and loose rows — Жатақхана, Сынып ресурстары, Сынып күнтізбесі, Рұқсаттар (shows waiting requests), Жеке кездесулер (in place of «Тапсырма»), Сынып кеңесі. The class chat moved to a button next to the class name.

## 1.12.0 — 2026-10-31

- Several accounts on one device: Профиль → «Аккаунт ауыстыру» lists the accounts signed in here; one tap switches, «Басқа аккаунт қосу» opens the login while keeping the current one, an account can be removed from the list. «Шығу» signs out this account and moves to another saved one if there is one.

## 1.11.0 — 2026-10-30

- «Сынып ресурстары» (`/resources`), for the class's students and staff: a book and film library (students suggest and their suggestion waits for approval, staff add directly; «Оқып жатырмын / Оқыдым», «Көремін / Көрдім»; «reading» adds a «Күніне 20 бет оқу» habit to the student's own tracker; classmates who finished it with avatars; short reviews); film club screenings (tick who watched → a yellow entry in the class calendar, counted as watched); shopping lists for class events (item, price, amount, the student in charge, who can tick it bought); the class fund (income, spending, planned spending, balance after plans). Students reach it from Профиль. Migration 0057.
- The desktop sidebar's «Сыныпты басқару» group is complete.

## 1.10.0 — 2026-10-30

- «Журнал және күнтізбе» (`/journal`), staff only: a class-hour log (date, direction, topic, who led it, absent students, optional group, note; filter by direction and topic) and a month calendar colour-coded red (exams, school events), blue (one-on-ones), green (class hours), yellow (film, sport), purple (parent meetings, home visits). A day opens its entries, lets you add an event, and shows and adds photos of that day. Migration 0056.

## 1.9.0 — 2026-10-30

- «Жеке кездесулер» (`/mentor`): staff see the class with each student's next/last meeting; a student's page shows their MBTI type, top multiple intelligences and Holland code, a meeting planner with «Оқушыға көрсету / Тек ұстаздарға», the outcome (action items for the student, a private note), and a history of class council notes tagged with them and talks with parents. Students see their own meetings and action items (Профиль → Жеке кездесулерім) and get a notification, a reminder an hour before and the outcome. Migration 0055.

## 1.8.0 — 2026-10-30

- «Сынып кеңесі» (`/council`): the class teacher and tutor's closed workspace (deputies can look in). Notes with @student tags and a student filter; open notes become the next meeting's agenda; a meeting gets reminders a day and an hour before, and its minutes go to the archive; a three-column task board with owner and deadline; a log of talks with parents. Migration 0054.
- Wide screens (≥1024 px): a left sidebar with the main tabs and «Сыныпты басқару» (Менің сыныбым, Жатақхана, Сынып кеңесі; Сынып ресурстары, Журнал және күнтізбе, Жеке кездесулер marked «жақында»).

## 1.7.1 — 2026-10-30

- Tests: the author gets «Нәтиже | Өзім тапсыру» and can take their own test; the answer is saved and shows among the results.

## 1.7.0 — 2026-10-30

- Surveys: template «Холланд мамандық тесті» — the 42 pairs of jobs in the original order, in Kazakh and Russian; the child taps the job they like more. Results: the Holland code (three strongest RIASEC letters) and the six counts out of 14, and the 42 answers as 1 (left) / 2 (right). Migration 0053.
- «Дайын тесттер» on the surveys page: staff can take any of the three tests themselves (nothing saved, result at once).

## 1.6.0 — 2026-10-30

- Surveys: template «Көптік интеллект тесті» — the 90-statement Multiple Intelligences survey in the original order, reworded for children in Kazakh and Russian, answered on 7 circles (disagree … agree). Results: each child's nine intelligences strongest first, the class's strongest sides, and the 90 answers as circle positions 1–7. Migration 0052.

## 1.5.1 — 2026-10-30

- MBTI test: a ҚАЗ / РУС switch at the top right shows the questions in one language; the choice is kept on the phone.

## 1.5.0 — 2026-10-30

- Surveys: ready-made template «MBTI мінез тесті» — the same 70 questions, reworded for children, in Kazakh and Russian, answered on 7 circles. Results show each child's type with the strength of every side, and the 70 answers as circle positions 1–7 to type into the original site. Migration 0051.

## 1.4.9 — 2026-10-29

- The opening logo animation is taken out for now.

## 1.4.8 — 2026-10-29

- Opening animation with the BIL logo: the three books fall one by one, the ornament grows around them, the swallow flies in, «Key To Life» appears (about 2.5 s; a tap skips it; off with reduced motion). `?splash=fly` shows the other version: the swallow flies into the ornament.

## 1.4.7 — 2026-10-29

- Canteen: «Leave feedback on the canteen» opens the canteen's Google Form (in the browser from Telegram).

## 1.4.6 — 2026-10-29

- Profile: Dorm, Duty and Timetable tiles fit in one row.

## 1.4.5 — 2026-10-29

- Profile reorganised: the top card shows «My responsibilities» (initiatives, places or attendance) and «My class»; tiles for Dorm, Duty and Timetable; rows «My bookings», «My permissions», «My calendars», «My achievements».

## 1.4.4 — 2026-10-29

- Redesign, step 2: the profile. A navy card with the photo in a gold ring and the numbers in gold; the main sections (initiatives, permissions, class, dorm, bookings, certificates) as coloured 3D tiles; the other rows with coloured icons in each section's colour.

## 1.4.3 — 2026-10-29

- Redesign, step 1: the home page sections (Initiatives, Canteen, Lost & Found, Places, Surveys) use the same coloured tiles with 3D pictures as the «+» menu; one colour per section everywhere.

## 1.4.2 — 2026-10-29

- «+» menu redrawn as coloured tiles with 3D pictures (drawn in SVG): a wide «QR check» on top; «Ask permission» and «Book» side by side; «Write in the feed» and «Propose an initiative» side by side; small «New plan» and «New habit» tiles marked beta.
- «Add a user» in the «+» menu only for admins (class teachers still find it in the profile).

## 1.4.1 — 2026-10-29

- «+» menu: «QR» at the top right; «New plan (beta)» and «New habit (beta)» moved to the end.
- QR check opens the camera at once, full screen, with the code field at the bottom; a torch button where the camera has one; inside Telegram its own scanner is one tap away.
- When the camera does not start, the reason is shown with «Report the problem», which sends it to the developer.

## 1.4.0 — 2026-10-29

Dorm settings regrouped into Placement, Cleanliness and Rooms, under a card with the current placement period:
- Placement: the period's start and end dates; bed swaps; «allow weekend room changes». How beds are given is chosen only in the placement wizard.
- Weekend room change: when allowed, a boy picks another room with a free bed for this Saturday–Sunday (or stays in his own); the tutor sees the moves on the overview, and the weekend roll call counts each boy in the room he moved to.
- Cleanliness: criteria, linen-change times, and a room duty roster per weekday (filled by rotation, editable; another class's boy keeps his day). A boy sees his duty days.
- Rooms: QR sheets and door lists.
- Migration 0050.

## 1.3.2 — 2026-10-29

- Dorm item page: staff also see the item's past holders with their term and dates.
- Printing: paper size (A4, A5, A6 or own width × height in mm); QR sticker size in mm.
- Door list: each room's residents this term (class, room head ★, floor) on its own paper, in three looks — lyceum navy, gold frame, plain.

## 1.3.1 — 2026-10-29

- «QR check» is in the «+» menu and the profile for everyone, students included.
- One scanner for every code of the app: passes, bookings, certificates, dorm items, initiatives; a typed code works the same way.
- A student checking a pass sees whether it is valid now, whose it is and when, but not its reason or who allowed it (migration 0049).
- Dorm: cleanliness criteria with their point scales set in the dorm settings.

## 1.3.0 — 2026-10-29

Dormitory (profile → «Жатақхана», and on the class page):
- Tutor, «Overview»: term picker, room cards («312 · 3/4 · ⚠ 1 bed not chosen»), room head, boys without a room, boys of the class who do not live in the dorm, evening roll call room by room, today's cleanliness score, bed-swap approvals.
- Tutor, «Monitoring»: cleanliness scores for 30 days; linen-change answers (changed / later / won't / no answer) per room; send again to those who did not answer.
- Tutor, «Settings»: beds chosen by QR or given automatically; bed swaps off / with the tutor's confirmation / free; linen reminder every N days at a set time; rooms with their beds, wardrobes and nightstands (good / damaged, holder, last holders of damaged items), students' fault reports; QR stickers printed one sheet per room.
- Placement each term in 5 steps: who lives in the dorm → pin 1–2 boys by hand → how beds are given → random placement that avoids last terms' roommates (yellow mark) and rooms (blue mark), «Shuffle again» → publish (the boys are notified). Boys of other classes already in a room keep their beds.
- Student: room, roommates and room head, own items; takes a bed, wardrobe, nightstand by scanning its QR (it is then his responsibility); answers the linen reminder; offers a bed swap to a roommate; reports a fault.
- The «Dorm head» staff kind (set by the admin) sees and manages every class and room; guests from other schools in holidays are prepared in the database.
- Database: migration 0048 (run it in the SQL Editor before deploying).

## 1.2.1 — 2026-10-23

- «Publish» list: just the kinds, without the explanation lines.
- «Write in the feed» and the feed's publish button use a pen-on-square icon.

## 1.2.0 — 2026-10-23

Initiatives:
- Place and time are optional (switched off by default for contests, leagues, tournaments, challenges, communities and teams); without a time an initiative shows as «all day».
- The place is picked from the room list by category (floors, other) or typed by hand; a listed room is booked for every session when the initiative is approved, busy days are reported to the leader.
- A short description of every kind in the form (team, community and the rest).
- Joining by request: the student sends a request with a note, the leader or a responsible student accepts or declines.
- «Results» tab for contests: matches by round with scores, final places.
- Certificates: the leader issues them to participants; each has a QR that opens its check page; «Save as PDF»; students see «My certificates» in the profile.

- Roles inside an initiative (captain, minister, secretary) given to the leader or participants.
- Writing in the feed as yourself, as your subject («Информатика»), as an initiative you lead, or as a role you hold («Парламент командасы · Мәдениет министрі»); «Write in the feed» in the «+» menu for staff and responsible students.

Staff:
- Admins and deputies see Teachers, Tutors and Staff next to the classes, and set each person's kind, subject and title.

Notifications and privacy:
- System notifications are split into chats: sign-up requests, each room's booking requests, complaints per chat, the rest.
- A complaint goes to that chat's moderators (class teacher and tutor, initiative leader, channel owner); deputies only when the chat has none.
- Pickers show people's names only, not their titles and duties.

Database: migrations 0046 and 0047 (run by the owner in the SQL Editor, in this order).

## 1.1.0 — 2026-10-19

New look, after the lyceum logo:
- Navy and gold palette, light grey background, rounder cards; Unbounded for headings, Inter for text.
- Bottom bar: the active tab sits in a soft pill; the «+» button is navy with a gold plus.
- Sign-in: navy hero with the logo, the form on a white sheet below.
- Initiative page: navy hero with a gold subject tile, kind and grades in gold, counters on a card over its edge, segmented tabs, a gold «Join» button.
- Chat: navy header, gold send button.
- Roll call: «Келді / Кеш / Себ / Жоқ» text buttons with solid colours.
- Chips: navy when selected, outlined otherwise.

## 1.0.1 — 2026-10-19

- Home: a big «Initiatives» tile with Lost & Found, Places (was Cabinets), Canteen and Surveys next to it; the feed follows right away (no «Today» row).
- Proposals moved inside Surveys (two tabs).
- «+» menu: «New message» removed (it stays on the Chats page).
- Pinch and double-tap zoom are off.
- Chats: swipe right to mute or archive, swipe left to mark as read; muted and archived chats leave the badge.
- Admin can remove a student: the account is blocked, the student leaves the class; marks and messages stay.
- Telegram Mini App: the top «Back» button falls back to the parent screen when there is no page behind.
- Profile: General, Administration and System settings (language, Telegram, About: news, tips, feedback).
- QR: shown only after a leave or a booking is approved; teachers scan it with the camera (Telegram's scanner inside Telegram).

## 1.0.0 — 2026-10-18

The first numbered release of Key To Life, the app of Қостанай Білім-Инновация лицейі.

### Home
- Starts with the feed: Threads-style posts (news, announcements, projects, events) with likes, comments and reposts.
- Posts are written in one's own name or in the name of an initiative.
- Post settings (hide likes, turn comments off, pin, delete) sit behind the "…" menu.
- Open competitions, clubs and olympiads as Stories above the feed; sections as one row of chips.
- "Today" is one compact row: next items, tasks due soon, the class on duty.

### Plans, goals and habits
- Goal → plan → daily tasks, with progress bars.
- Habit tracker: a daily tick, the run of days in a row and a 30-day map.
- The "+" button opens "New plan" and "New habit" directly.
- The calendar shows the current week; other weeks open with the arrows.

### Initiatives
- Instagram-style profile: photo or subject icon with a colour, participants and awards counters, short description.
- Highlights: round pinned materials (rules, schedule, camp).
- Hall of Fame: results and awards by year.
- Syllabus and tasks in one "Study" tab: each topic shows its own tasks, today's topic is marked.
- Session types get a category (Camp, Çalışma, KBO / olympiad); the overview filters attendance by category.
- Quick roll call: a row of round faces, a tap steps through the marks.

### School life
- Rooms by floor with booking modes, visibility, hidden slots, approval and several responsible teachers.
- Timetables until 30.12.2026 with the autumn break; class plans (Etude).
- Canteen menu: six meals a day from the 10-day cycle with photos; up to 5 duty students a weekday correct it.
- Leaves, duty, surveys, proposals to the parliament, Lost & Found, chats, Telegram Mini App and bot.
- Four languages: Kazakh, English, Turkish, Russian.
