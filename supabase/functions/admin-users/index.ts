// admin-users: creates accounts (staff only), self sign-up (pending until approved) and seeds a demo school once.
// Login = ЖСН + password. ЖСН lives only in the auth email, never in profiles.
import { createClient } from "npm:@supabase/supabase-js@2.45.4";

const url = Deno.env.get("SUPABASE_URL")!;
const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const admin = createClient(url, serviceKey, { auth: { persistSession: false } });

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, content-type, apikey, x-client-info",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });

export const emailFor = (iin: string) => `${iin}@users.lyceum-life.app`;

// short, easy to type on a phone: three consonant+vowel syllables and two digits, e.g. cozati13 (~30M combinations)
const CONS = "bdfgklmnprstvz", VOW = "aeiou";
const rnd = (n: number) => crypto.getRandomValues(new Uint32Array(1))[0] % n;
export const makePassword = () =>
  Array.from({ length: 3 }, () => CONS[rnd(CONS.length)] + VOW[rnd(VOW.length)]).join("") + String(10 + rnd(90));

type Role = "student" | "teacher" | "class_teacher" | "deputy" | "admin";

async function createAccount(o: { iin: string; full_name: string; role: Role; school_id: string; class_id?: string | null; title?: string; deputy_kind?: string | null }) {
  if (!/^\d{12}$/.test(o.iin)) throw new Error("ЖСН 12 саннан тұруы керек");
  const name = o.full_name.trim();
  if (name.length < 2 || name.length > 120) throw new Error("Аты-жөнін толық жазыңыз");
  const password = makePassword();
  const { data, error } = await admin.auth.admin.createUser({ email: emailFor(o.iin), password, email_confirm: true });
  if (error) throw new Error(error.message.includes("already") ? "Бұл ЖСН-мен пайдаланушы бар" : error.message);
  const { error: pe } = await admin.from("profiles").insert({
    id: data.user.id, school_id: o.school_id, full_name: name, role: o.role, class_id: o.class_id ?? null, title: o.title ?? null,
    deputy_kind: o.role === "deputy" ? (o.deputy_kind ?? null) : null,
  });
  if (pe) { await admin.auth.admin.deleteUser(data.user.id); throw new Error(pe.message); }
  return { id: data.user.id, full_name: name, role: o.role, iin: o.iin, password };
}

async function bootstrap() {
  const { count } = await admin.from("profiles").select("id", { count: "exact", head: true });
  if ((count ?? 0) > 0) return json({ error: "Жүйе бұрыннан бапталған" }, 409);

  const { data: school, error } = await admin.from("schools").insert({ name: "Демо лицей", city: "Астана" }).select().single();
  if (error) return json({ error: error.message }, 500);
  const { data: classes } = await admin.from("classes").insert([
    { school_id: school.id, name: "9А", grade: 9 }, { school_id: school.id, name: "10Ә", grade: 10 },
  ]).select();
  const c9 = classes!.find((c) => c.grade === 9)!, c10 = classes!.find((c) => c.grade === 10)!;

  const s = school.id;
  const people = [
    await createAccount({ iin: "100000000001", full_name: "Сәрсенова Ләззат", role: "deputy", school_id: s, title: "Тәрбие ісі жөніндегі орынбасар" }),
    await createAccount({ iin: "100000000002", full_name: "Қасымов Ерлан", role: "class_teacher", school_id: s, title: "9А сынып жетекшісі, математика" }),
    await createAccount({ iin: "100000000003", full_name: "Әбенова Айгерім", role: "teacher", school_id: s, title: "Информатика" }),
    await createAccount({ iin: "100000000011", full_name: "Амангелді Санжар", role: "student", school_id: s, class_id: c9.id }),
    await createAccount({ iin: "100000000012", full_name: "Болат Аружан", role: "student", school_id: s, class_id: c9.id }),
    await createAccount({ iin: "100000000013", full_name: "Серікұлы Нұрислам", role: "student", school_id: s, class_id: c10.id }),
  ];
  const [deputy, ct, teacher, sanzhar, aruzhan] = people;
  await admin.from("classes").update({ teacher_id: ct.id }).eq("id", c9.id);

  const today = new Date();
  const iso = (d: Date) => d.toISOString().slice(0, 10);
  const plus = (n: number) => iso(new Date(today.getTime() + n * 86400000));
  const base = { school_id: s, schedule: "weekly", weekdays: [1, 3], date_from: plus(-21), date_to: plus(60) };
  const { data: acts } = await admin.from("activities").insert([
    { ...base, type: "olympiad_prep", title: "Информатика олимпиадасына дайындық", place: "402-кабинет",
      description: "C++, динамикалық бағдарламалау және графтар. Әр сабақта ACMP мен Codeforces есептерін талдаймыз.",
      author_id: teacher.id, supervisor_id: teacher.id, audience_grades: [8, 9, 10], capacity: 20,
      start_time: "15:00", end_time: "16:30", status: "approved" },
    { ...base, weekdays: [2, 4], type: "club", title: "Робототехника үйірмесі", place: "Технопарк, 105",
      description: "Arduino мен датчиктер арқылы шағын роботтар құрастырамыз, көктемде қалалық жарысқа қатысамыз.",
      author_id: deputy.id, supervisor_id: teacher.id, audience_grades: [], capacity: 12,
      start_time: "16:00", end_time: "17:30", status: "approved" },
    { school_id: s, schedule: "once", on_date: plus(9), type: "tournament", title: "Лицей ішілік шахмат турнирі", place: "Акт залы",
      description: "Швейцар жүйесімен 5 тур, әр ойынға 15 минут. Жеңімпаздар облыстық турнирге жолдама алады.",
      author_id: sanzhar.id, supervisor_id: ct.id, audience_grades: [], capacity: 32,
      start_time: "14:00", end_time: "18:00", status: "pending_class_teacher" },
  ]).select();
  const [olymp, , chess] = acts!;
  await admin.from("approvals").insert([
    { activity_id: olymp.id, step: "pending_deputy", actor_id: teacher.id, decision: "submitted" },
    { activity_id: olymp.id, step: "pending_deputy", actor_id: deputy.id, decision: "approved" },
    { activity_id: chess.id, step: "pending_class_teacher", actor_id: sanzhar.id, decision: "submitted" },
  ]);
  await admin.from("enrollments").insert([
    { activity_id: olymp.id, student_id: sanzhar.id }, { activity_id: olymp.id, student_id: aruzhan.id },
  ]);
  await admin.from("notifications").insert(
    { user_id: ct.id, title: "Жаңа ұсыныс", body: `${sanzhar.full_name}: ${chess.title}`, link: `/a/${chess.id}` });

  return json({ school: school.name, accounts: people.map(({ full_name, role, iin, password }) => ({ full_name, role, iin, password })) });
}

async function caller(req: Request) {
  const token = req.headers.get("Authorization")?.replace("Bearer ", "") ?? "";
  const { data: who } = await admin.auth.getUser(token);
  if (!who.user) return null;
  const { data: me } = await admin.from("profiles").select("*").eq("id", who.user.id).is("removed_at", null).maybeSingle();
  return me;
}

// A deputy or the admin adds anyone (deputies only by the admin); a class teacher adds students to their own class.
async function createByStaff(req: Request, body: Record<string, string>) {
  const me = await caller(req);
  if (!me) return json({ error: "Кіру қажет" }, 401);
  if (me.role === "student") return json({ error: "Пайдаланушы қосуға құқығыңыз жоқ" }, 403);

  const role = (body.role ?? "student") as Role;
  if (!["student", "teacher", "class_teacher", "deputy"].includes(role)) return json({ error: "Рөл қате" }, 400);
  const isDeputy = me.role === "deputy" || me.role === "admin";
  if (role !== "student" && !isDeputy) return json({ error: "Мұғалімді тек орынбасар қоса алады" }, 403);
  if (role === "deputy" && me.role !== "admin") return json({ error: "Орынбасарды тек әкімші қосады" }, 403);
  const deputyKind = role === "deputy" ? (body.deputy_kind === "academic" || body.deputy_kind === "upbringing" ? body.deputy_kind : null) : null;
  if (role === "deputy" && !deputyKind) return json({ error: "Орынбасардың түрін таңдаңыз" }, 400);

  let classId: string | null = body.class_id || null;
  if (role === "student") {
    const { data: cls } = await admin.from("classes").select("*").eq("id", classId ?? "").eq("school_id", me.school_id).maybeSingle();
    if (!cls) return json({ error: "Сыныпты таңдаңыз" }, 400);
    if (!isDeputy && cls.teacher_id !== me.id) return json({ error: "Тек өз сыныбыңызға оқушы қоса аласыз" }, 403);
  } else classId = null;

  try {
    const acc = await createAccount({ iin: String(body.iin ?? ""), full_name: String(body.full_name ?? ""), role,
      school_id: me.school_id, class_id: classId, title: body.title, deputy_kind: deputyKind });
    return json(acc);
  } catch (e) {
    return json({ error: (e as Error).message }, 400);
  }
}

// A new password for someone: passwords are stored only as hashes, so an old one can never be shown, only replaced.
// The class teacher for students of their class; a deputy for students and teachers; the admin for everyone but admins.
async function resetPassword(req: Request, body: Record<string, string>) {
  const me = await caller(req);
  if (!me) return json({ error: "Кіру қажет" }, 401);
  const { data: t } = await admin.from("profiles").select("id, full_name, role, class_id, school_id")
    .eq("id", String(body.user_id ?? "")).eq("school_id", me.school_id).is("removed_at", null).maybeSingle();
  if (!t) return json({ error: "Пайдаланушы табылмады" }, 404);
  if (t.id === me.id) return json({ error: "Өз құпия сөзіңізді Профильде ауыстырыңыз" }, 400);
  let allowed = false;
  if (me.role === "admin") allowed = t.role !== "admin";
  else if (me.role === "deputy") allowed = t.role === "student" || t.role === "teacher" || t.role === "class_teacher";
  else if (t.role === "student" && t.class_id) {
    const { data: cls } = await admin.from("classes").select("teacher_id").eq("id", t.class_id).maybeSingle();
    allowed = cls?.teacher_id === me.id;
  }
  if (!allowed) return json({ error: "Бұл адамның құпия сөзін ауыстыруға құқығыңыз жоқ" }, 403);

  const password = makePassword();
  const { data: u, error } = await admin.auth.admin.updateUserById(t.id, { password });
  if (error) return json({ error: error.message }, 400);
  const iin = (u.user.email ?? "").split("@")[0];
  await admin.from("notifications").insert({ user_id: t.id, title: "Құпия сөзіңіз жаңартылды", body: `${me.full_name} жаңа құпия сөз берді`, link: "/me" });
  return json({ full_name: t.full_name, iin, password });
}

// sign-up form choices: schools and their classes (names only)
async function schoolList() {
  const [{ data: schools }, { data: classes }] = await Promise.all([
    admin.from("schools").select("id, name").order("name"),
    admin.from("classes").select("id, name, school_id").order("grade").order("name"),
  ]);
  return json({ schools: schools ?? [], classes: classes ?? [] });
}

// shortcut: no rate limit on sign-up; each request needs a new ЖСН and an approver, add a captcha if spam appears
async function register(b: Record<string, string>) {
  const iin = String(b.iin ?? ""), password = String(b.password ?? ""), name = String(b.full_name ?? "").trim(), role = b.role;
  if (!/^\d{12}$/.test(iin)) return json({ error: "ЖСН 12 саннан тұруы керек" }, 400);
  if (password.length < 6 || password.length > 72) return json({ error: "Құпия сөз кемінде 6 таңба" }, 400);
  if (name.length < 2 || name.length > 120) return json({ error: "Аты-жөнін толық жазыңыз" }, 400);
  if (role !== "student" && role !== "teacher") return json({ error: "Рөл қате" }, 400);
  const { data: school } = await admin.from("schools").select("id").eq("id", b.school_id ?? "").maybeSingle();
  if (!school) return json({ error: "Мектепті таңдаңыз" }, 400);
  let classId: string | null = null;
  if (role === "student") {
    const { data: cls } = await admin.from("classes").select("id").eq("id", b.class_id ?? "").eq("school_id", school.id).maybeSingle();
    if (!cls) return json({ error: "Сыныпты таңдаңыз" }, 400);
    classId = cls.id;
  }
  const { data, error } = await admin.auth.admin.createUser({ email: emailFor(iin), password, email_confirm: true });
  if (error) return json({ error: error.message.includes("already") ? "Бұл ЖСН-мен пайдаланушы бар" : error.message }, 400);
  const { error: re } = await admin.from("registrations").insert({ user_id: data.user.id, school_id: school.id, full_name: name, role, class_id: classId,
    title: role === "teacher" ? (String(b.title ?? "").trim() || null) : null });
  if (re) { await admin.auth.admin.deleteUser(data.user.id); return json({ error: re.message }, 400); }
  return json({ ok: true });
}

// One-tap entry to RoadMap (the class teachers' site on this same project): a one-time sign-in token for the caller,
// so RoadMap gets a session of its own and Key To Life's stays untouched. Class teachers, tutors, deputies and the admin.
async function roadmapLink(req: Request) {
  const me = await caller(req);
  if (!me) return json({ error: "Кіру қажет" }, 401);
  if (me.role !== "deputy" && me.role !== "admin") {
    const { count } = await admin.from("classes").select("id", { count: "exact", head: true }).or(`teacher_id.eq.${me.id},tutor_id.eq.${me.id}`);
    if (!count) return json({ error: "RoadMap сынып жетекшісі мен тәрбиешіге арналған" }, 403);
  }
  const { data: u, error: ue } = await admin.auth.admin.getUserById(me.id);
  if (ue || !u.user?.email) return json({ error: "Аккаунт табылмады" }, 400);
  const { data, error } = await admin.auth.admin.generateLink({ type: "magiclink", email: u.user.email });
  if (error || !data.properties?.hashed_token) return json({ error: error?.message ?? "Сілтеме жасалмады" }, 400);
  return json({ token_hash: data.properties.hashed_token });
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "POST only" }, 405);
  let body: Record<string, string> = {};
  try { body = await req.json(); } catch { return json({ error: "JSON қате" }, 400); }
  if (body.action === "bootstrap") return bootstrap();
  if (body.action === "create") return createByStaff(req, body);
  if (body.action === "reset_password") return resetPassword(req, body);
  if (body.action === "schools") return schoolList();
  if (body.action === "register") return register(body);
  if (body.action === "roadmap_link") return roadmapLink(req);
  return json({ error: "Белгісіз әрекет" }, 400);
});
