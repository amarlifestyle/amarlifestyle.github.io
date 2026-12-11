/* © 2026 Musfiqur Rahman. All rights reserved. Unauthorized copying is prohibited. Proprietary — see LICENSE. */
// Amar Lifestyle — Ask AI: answer questions AND do things in the app by text, voice or photo.
// The AI only proposes. The user sees exactly what will change, and nothing happens until they tap "Yes".
import * as api from "./api.js";
import { h, icon, toast, sheet, busy, todayStr, addDays, dhakaIso, fmtDate, fmtHM, durLabel, PALETTE, tk as money, askPin, pickPhoto } from "./ui.js";
import { store, catNames, catDp, rerender, loadBasics, role, myRoles, showTuition } from "./app.js";
import { dictation } from "./voice.js";
import { waqts, isMuslim } from "./prayer.js";
import { pickColor } from "./ui.js";

const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const BN_DAYS = { Sat: "Sat", Sun: "Sun", Mon: "Mon", Tue: "Tue", Wed: "Wed", Thu: "Thu", Fri: "Fri" };
const hm = iso => new Date(new Date(iso).getTime() + 6 * 3600e3).toISOString().slice(11, 16);
const HHMM = /^\d{2}:\d{2}$/, DATE = /^\d{4}-\d{2}-\d{2}$/, MONTH = /^\d{4}-\d{2}$/, HEX = /^#[0-9a-f]{6}$/i;
const INCOME_DEFAULT = ["Tuition", "Salary", "Video work", "Gift", "Other income"];
const KIND_BN = { ct: "CT", lab: "Lab report", assignment: "Assignment", exam: "Exam", paper: "Question paper", checking: "Script checking", result: "Result", delivery: "Delivery", payment: "Payment", meeting: "Meeting", report: "Report", presentation: "Presentation", appointment: "Appointment", fee: "Fee", shopping: "Shopping", occasion: "Occasion", other: "Other" };
const expCats = () => store.cfg.expense_categories || ["Rent", "Bills", "Food", "Transport", "Study", "Shopping", "Fun", "Other"];
const incCats = () => role()?.income || INCOME_DEFAULT;

// everything the AI may need to know to act (ids included so it can point at the right thing)
async function gather() {
  const today = todayStr();
  const month = today.slice(0, 8) + "01";
  const prev = (() => { const d = new Date(month); d.setMonth(d.getMonth() - 1); return d.toISOString().slice(0, 8) + "01"; })();
  const [exams, events, goals, dues, entries, budgets] = await Promise.all([
    api.select("exams", `select=id,kind,title,course,due_at,done,marks_got,marks_total&or=(done.eq.false,due_at.gt.${new Date(Date.now() - 120 * 864e5).toISOString()})&order=due_at&limit=120`).catch(() => []),
    api.select("events", `select=id,title,kind,date,time,yearly&or=(date.gte.${today},yearly.eq.true)&order=date&limit=40`).catch(() => []),
    api.select("goals", "select=id,title,span,period,done&done=eq.false&limit=40").catch(() => []),
    api.select("dues", "select=id,person,amount,direction,note&settled=eq.false").catch(() => []),
    api.select("finance_entries", `select=id,kind,category,amount,note,entry_date&entry_date=gte.${prev}&order=entry_date.desc&limit=80`).catch(() => []),
    api.select("budgets", `select=category,amount&month=eq.${month}`).catch(() => []),
  ]);
  const [tasks, routines, students, pays, habits, bills, billPays] = await Promise.all([
    api.select("tasks", `select=id,title,category,day,start_at,end_at,status,routine_id,student_id,color&day=gte.${addDays(today, -1)}&day=lte.${addDays(today, 7)}&status=neq.running&order=start_at`),
    api.select("routines", "select=id,title,category,days,start_time,duration_min,student_id,color,template&active=eq.true"),
    api.select("students", "select=id,name,monthly_fee,active,color,created_at&order=name"),
    api.select("tuition_payments", `select=student_id,month&month=gte.${addDays(today, -190).slice(0, 7)}-01`),
    api.select("bad_habits", "select=id,name&archived=eq.false"),
    api.select("bills", "select=id,title,amount,category,due_day,monthly,start_month&active=eq.true"),
    api.select("bill_payments", `select=bill_id&month=eq.${month}`),
  ]);
  const [subjects, chapters, sylExams, ttTabs, ttItems, notes, savings, fixed, cats, lifeToday] = await Promise.all([
    api.select("syl_subjects", "select=id,name,color&order=sort,created_at").catch(() => []),
    api.select("syl_chapters", "select=id,subject_id,title,done_on,revised,exam_ids,stars,note&order=sort,created_at&limit=400").catch(() => []),
    api.select("syl_exams", "select=id,name,exam_date&order=exam_date.nullslast").catch(() => []),
    api.select("timetable_tabs", "select=id,kind,name,merge").catch(() => []),
    api.select("timetable_items", "select=id,kind,tab_id,title,code,days,start_time,end_time,detail,mine&order=start_time&limit=200").catch(() => []),
    api.select("notes", `select=id,text,day,done&or=(day.eq.${today},done.eq.false)&order=day.desc&limit=60`).catch(() => []),
    api.select("savings_goals", "select=id,title,target,deadline").catch(() => []),
    api.select("recurring_costs", "select=id,title,amount,category,day_of_month,active").catch(() => []),
    api.select("user_categories", "select=id,name,color,dp").catch(() => []),
    api.select("life_logs", `select=water,slept_at,woke_at,mood&day=eq.${today}`).catch(() => []),
  ]);
  const schaps = await api.select("student_chapters", "select=id,student_id,title,done_on,skip&order=sort,created_at&limit=300").catch(() => []);
  const allBills = bills;
  const billsNow = bills.filter(b => b.monthly ? b.start_month <= month : b.start_month === month);
  const sName = id => students.find(s => s.id === id)?.name || null;
  const forAi = {
    app_updates: "Current layout: bottom menu Today · Routine · ✨AI (centre) · Money · Me. Top right on main pages: 📝 Notes, 🔔 Alerts, ⋯ More. Routine has tabs: Weekly, Exams (CT/lab/assignment deadlines), Syllabus (subjects → chapters, done/revised, syllabus exams, revise reminders), Prayer, and timetable tabs (University classes, Coaching, Meal plan, custom) — classes in a tab set to Weekly are put into the weekly routine automatically. Me has DP level, habits, water/sleep/mood, diary (private, never shared with AI). Money: Overview (daily spending, bills, budget), Entries, Tuition (students, fees, attendance), Dues & Goals (dues, savings goals), fixed monthly costs. PIN is needed to change money amounts.",
    tasks: tasks.map(t => ({ id: t.id, title: t.title, category: t.category, date: t.day, weekday: DAYS[new Date(t.day + "T00:00:00").getDay()], start: hm(t.start_at), end: hm(t.end_at), status: t.status, repeats: !!t.routine_id, student: sName(t.student_id) })),
    routines: routines.map(r => ({ id: r.id, title: r.title, category: r.category, days: r.days.map(d => DAYS[d]), start: r.start_time.slice(0, 5), minutes: r.duration_min, student: sName(r.student_id), color: r.color })),
    students: students.map(s => ({ id: s.id, name: s.name, monthly_fee: +s.monthly_fee, active: s.active, paid_months: pays.filter(p => p.student_id === s.id).map(p => p.month.slice(0, 7)).sort() })),
    habits: habits.map(x => ({ id: x.id, name: x.name })),
    bills_this_month: billsNow.map(b => ({ id: b.id, title: b.title, amount: +b.amount, due_day: b.due_day, monthly: b.monthly, paid: billPays.some(p => p.bill_id === b.id) })),
    task_categories: Object.fromEntries(catNames().map(c => [c, catDp(c)])),
    expense_categories: expCats(), income_categories: incCats(),
    deadlines: exams.map(e => ({ id: e.id, kind: e.kind, title: e.title, course: e.course, due: new Date(new Date(e.due_at).getTime() + 6 * 3600e3).toISOString().slice(0, 16).replace("T", " "), done: e.done, marks: e.marks_got != null ? `${e.marks_got}/${e.marks_total}` : null })),
    events: events.map(e => ({ id: e.id, title: e.title, kind: e.kind, date: e.date, time: e.time?.slice(0, 5) || null, yearly: e.yearly })),
    goals: goals.map(g => ({ id: g.id, title: g.title, span: g.span })),
    dues: dues.map(d => ({ id: d.id, person: d.person, amount: +d.amount, direction: d.direction })),
    money_entries: entries.map(e => ({ id: e.id, kind: e.kind, category: e.category, amount: +e.amount, note: e.note, date: e.entry_date })),
    budgets_this_month: Object.fromEntries(budgets.map(b => [b.category, +b.amount])),
    all_bills: allBills.map(b => ({ id: b.id, title: b.title, amount: +b.amount, due_day: b.due_day, monthly: b.monthly })),
    syllabus_subjects: subjects.map(x => ({ id: x.id, name: x.name, chapters: chapters.filter(c => c.subject_id === x.id).map(c => ({ id: c.id, title: c.title, done: !!c.done_on, revised: c.revised || 0, stars: c.stars || 0, note: c.note || null, exams: (c.exam_ids || []).map(e => sylExams.find(y => y.id === e)?.name).filter(Boolean) })) })),
    syllabus_exams: sylExams.map(e => ({ id: e.id, name: e.name, date: e.exam_date })),
    timetable_tabs: ttTabs.map(t => ({ id: t.id, kind: t.kind, name: t.name, adds_to_weekly_routine: t.merge === "weekly" || t.merge === "today" })),
    timetable_classes: ttItems.map(i => ({ id: i.id, kind: i.kind, tab_id: i.tab_id, title: i.title, code: i.code, days: (i.days || []).map(d => DAYS[d]), start: i.start_time?.slice(0, 5) || null, end: i.end_time?.slice(0, 5) || null, detail: i.detail, mine: i.mine })),
    notes: notes.map(n => ({ id: n.id, text: n.text, day: n.day, done: n.done })),
    savings_goals: savings.map(g => ({ id: g.id, title: g.title, target: +g.target, deadline: g.deadline })),
    fixed_monthly_costs: fixed.map(f => ({ id: f.id, title: f.title, amount: +f.amount, category: f.category, day: f.day_of_month, on: f.active })),
    student_chapters: schaps.map(x => ({ id: x.id, student: students.find(s => s.id === x.student_id)?.name, title: x.title, state: x.done_on ? "done" : x.skip ? "skip" : "left" })),
    my_categories: cats.map(x => ({ id: x.id, name: x.name, dp: x.dp, color: x.color })),
    today_life: lifeToday[0] ? { water_glasses: lifeToday[0].water || 0, slept_at: lifeToday[0].slept_at?.slice(0, 5) || null, woke_at: lifeToday[0].woke_at?.slice(0, 5) || null, mood: lifeToday[0].mood } : null,
  };
  return { tasks, routines, students, habits, bills: billsNow, allBills, billPaid: new Set(billPays.map(p => p.bill_id)), month, forAi, exams, events, goals, dues, entries, subjects, chapters, sylExams, ttTabs, ttItems, notes, savings, fixed, cats, schaps };
}

// one plain line for each proposed change, made from the real data (not from the AI's words)
function describe(a, c) {
  const T = id => c.tasks.find(x => x.id === id), R = id => c.routines.find(x => x.id === id), S = id => c.students.find(x => x.id === id);
  const when = (d, t) => `${fmtDate(d, { weekday: "short", day: "numeric", month: "short" })} ${fmtHM(t)}`;
  const tline = t => `${t.title} · ${when(t.day, hm(t.start_at))}`;
  const days = ds => (ds || []).map(d => BN_DAYS[d] || d).join(", ");
  switch (a.type) {
    case "add_task": if (!a.title || !DATE.test(a.date || "") || !HHMM.test(a.start || "")) return null;
      return { ic: "➕", area: "task+", text: `New task: ${a.title} · ${when(a.date, a.start)} · ${durLabel(a.minutes || 60)} · ${a.category || "Work / Personal"}${a.student_id && S(a.student_id) ? " · " + S(a.student_id).name : ""}` };
    case "remove_task": { const t = T(a.task_id); if (!t || t.status !== "pending") return null; return { ic: "🗑️", area: "task-", text: `Remove: ${tline(t)}` }; }
    case "move_task": { const t = T(a.task_id); if (!t || t.status !== "pending" || !HHMM.test(a.new_start || "")) return null;
      return { ic: "🕒", area: "task~", text: `Move: ${tline(t)} → ${when(DATE.test(a.new_date || "") ? a.new_date : t.day, a.new_start)}` }; }
    case "mark_task": { const t = T(a.task_id); if (!t || !["completed", "not_completed"].includes(a.result)) return null;
      return { ic: a.result === "completed" ? "✅" : "❌", area: "mark", text: `${a.result === "completed" ? "Completed" : "Not completed"}: ${tline(t)}` }; }
    case "add_routine": if (!a.title || !HHMM.test(a.start || "") || !(a.days || []).length) return null;
      return { ic: "🔁", area: "routine+", text: `Every week: ${a.title} · ${days(a.days)} · ${fmtHM(a.start)} · ${durLabel(a.minutes || 60)}${a.student_id && S(a.student_id) ? " · " + S(a.student_id).name : ""}` };
    case "edit_routine": { const r = R(a.routine_id); if (!r) return null;
      const ch = [a.title && `Name → ${a.title}`, a.start && `Time → ${fmtHM(a.start)}`, a.minutes && `Length → ${durLabel(a.minutes)}`, a.days && `Days → ${days(a.days)}`, a.category && `Category → ${a.category}`, a.color && "Colour", a.student_id !== undefined && `Student → ${S(a.student_id)?.name || "none"}`].filter(Boolean);
      return ch.length ? { ic: "✏️", area: "routine~", text: `Change routine: ${r.title} (${r.days.map(d => BN_DAYS[DAYS[d]]).join(", ")} ${fmtHM(r.start_time.slice(0, 5))}) — ${ch.join(", ")}` } : null; }
    case "remove_routine": { const r = R(a.routine_id); if (!r) return null; return { ic: "🗑️", area: "routine-", text: `Remove from routine: ${r.title} (${r.days.map(d => BN_DAYS[DAYS[d]]).join(", ")} ${fmtHM(r.start_time.slice(0, 5))})` }; }
    case "add_category": if (!a.name) return null; return { ic: "🏷️", area: "cat", text: `New category: ${a.name} · ${Math.min(20, Math.max(1, +a.dp || 5))} DP/hour` };
    case "add_student": if (!a.name) return null; return { ic: "🎓", area: "student", text: `New student: ${a.name} · monthly ${money(+a.monthly_fee || 0)}` };
    case "edit_student": { const s = S(a.student_id); if (!s) return null;
      const ch = [a.name && `Name → ${a.name}`, a.monthly_fee != null && `Fee → ${money(+a.monthly_fee)}`, a.active === false && "Stopped", a.active === true && "Active again"].filter(Boolean);
      return ch.length ? { ic: "✏️", area: "student", text: `Change student: ${s.name} — ${ch.join(", ")}` } : null; }
    case "record_fee": { const s = S(a.student_id); if (!s || !MONTH.test(a.month || "")) return null;
      return { ic: "💵", area: "fee", amount: +a.amount || +s.monthly_fee, text: `Fee received: ${s.name} · ${fmtDate(a.month + "-01", { month: "long", year: "numeric" })} · ${money(+a.amount || +s.monthly_fee)} (আজকের আয়ে যোগ হবে)` }; }
    case "add_money": if (!["income", "expense"].includes(a.kind) || !(+a.amount > 0)) return null;
      return { ic: a.kind === "income" ? "💰" : "💸", area: a.kind, amount: +a.amount, text: `${a.kind === "income" ? "Income" : "Expense"}: ${money(+a.amount)} · ${a.category || "Other"}${a.note ? " · " + a.note : ""} · ${fmtDate(DATE.test(a.date || "") ? a.date : todayStr())}` };
    case "add_event": if (!a.title || !DATE.test(a.date || "")) return null;
      return { ic: { birthday: "🎂", meeting: "🤝", countdown: "⏳" }[a.kind] || "📌", area: "event", text: `Calendar: ${a.title} · ${fmtDate(a.date)}${a.time && HHMM.test(a.time) ? " " + fmtHM(a.time) : ""}${a.yearly ? " · yearly" : ""}` };
    case "add_goal": if (!a.title) return null; return { ic: "🎯", area: "goal", text: `Goal (${{ year: "year", month: "month", week: "week" }[a.span] || "year"}): ${a.title}` };
    case "habit": { const name = c.habits.find(x => x.id === a.habit_id)?.name || a.name; if (!name || !(+a.count > 0 || +a.price > 0)) return null;
      return { ic: "🚫", area: "habit", text: `Habit: ${name}${+a.count > 0 ? ` · today +${+a.count}` : ""}${+a.price > 0 ? ` · ৳${+a.price}/each` : ""}${c.habits.some(x => x.id === a.habit_id) ? "" : " (new)"}` }; }
    case "add_bill": if (!a.title || !(+a.amount >= 0)) return null;
      return { ic: "🧾", area: "bill", text: `Bill to pay: ${a.title} · ${money(+a.amount)}${a.monthly === false ? " · শুধু এই মাস" : " · monthly"}${a.due_day ? ` · ${a.due_day}` : ""}` };
    case "pay_bill": { const b = c.bills.find(x => x.id === a.bill_id); if (!b || c.billPaid.has(b.id)) return null;
      return { ic: "✅", area: "expense", amount: +a.amount || +b.amount, text: `Bill paid: ${b.title} · ${money(+a.amount || +b.amount)} (added to today's expenses)` }; }
    case "add_due": if (!a.person || !(+a.amount > 0)) return null;
      return { ic: "🤝", area: "due", text: `${a.direction === "i_owe" ? "I owe" : "They owe me"}: ${a.person} · ${money(+a.amount)}` };
    case "add_deadline": if (!a.title || !DATE.test(a.date || "")) return null;
      return { ic: "📝", area: "deadline", text: `${KIND_BN[a.kind] || "Deadline"}: ${a.title}${a.course ? " · " + a.course : ""} · ${fmtDate(a.date, { weekday: "short", day: "numeric", month: "short" })} ${fmtHM(HHMM.test(a.time || "") ? a.time : "10:00")}` };
    case "edit_deadline": { const e = c.exams.find(x => x.id === a.deadline_id); if (!e) return null;
      const ch = [a.title && `Name → ${a.title}`, DATE.test(a.date || "") && `Date → ${fmtDate(a.date)}`, HHMM.test(a.time || "") && `Time → ${fmtHM(a.time)}`, a.done === true && "শেষ ✓ (রিমাইন্ডার বন্ধ)", a.done === false && "Active again", a.marks_got != null && +a.marks_total > 0 && `Marks → ${+a.marks_got}/${+a.marks_total}`].filter(Boolean);
      return ch.length ? { ic: "✏️", area: "deadline", text: `${e.title} — ${ch.join(", ")}` } : null; }
    case "remove_deadline": { const e = c.exams.find(x => x.id === a.deadline_id); return e ? { ic: "🗑️", area: "deadline", text: `Remove deadline: ${e.title}` } : null; }
    case "remove_event": { const e = c.events.find(x => x.id === a.event_id); return e ? { ic: "🗑️", area: "event", text: `Remove event: ${e.title} · ${fmtDate(e.date)}` } : null; }
    case "goal_done": case "remove_goal": { const g = c.goals.find(x => x.id === a.goal_id); return g ? { ic: a.type === "goal_done" ? "🎯" : "🗑️", area: "goal", text: `${a.type === "goal_done" ? "Goal done" : "Remove goal"}: ${g.title}` } : null; }
    case "settle_due": { const d = c.dues.find(x => x.id === a.due_id); return d ? { ic: "✅", area: "due", text: `Settled: ${d.person} · ${money(+d.amount)}` } : null; }
    case "remove_bill": { const b = c.bills.find(x => x.id === a.bill_id); return b ? { ic: "🗑️", area: "bill", text: `Remove bill: ${b.title}` } : null; }
    case "set_budget": if (!a.category || !(+a.amount >= 0)) return null;
      return { ic: "📊", area: "budget", text: `Budget this month: ${a.category} · ${money(+a.amount)}` };
    case "edit_money": { const e = c.entries.find(x => x.id === a.entry_id); if (!e || !(+a.amount >= 0)) return null;
      return { ic: "✏️", area: "money~", text: `Change amount (PIN; old amount kept): ${e.category} ${fmtDate(e.entry_date)} · ${money(+e.amount)} → ${money(+a.amount)}${a.note ? " · " + a.note : ""}` }; }
    case "mark_prayer": { if (!isMuslim()) return null; const w = waqts(todayStr()).find(x => x.key === a.prayer); if (!w || Date.now() < w.start || !["prayed", "not_prayed"].includes(a.status)) return null;
      return { ic: "🕌", area: "prayer", text: `${w.en}: ${a.status === "prayed" ? "Prayed ✓" : "Not prayed"}` }; }
    case "set_bedtime": return HHMM.test(a.time || "") ? { ic: "🌙", area: "setting", text: `Bedtime: ${fmtHM(a.time)}` } : null;
    // ---- syllabus
    case "add_subject": if (!String(a.name || "").trim()) return null;
      return { ic: "📚", area: "syllabus", text: `Syllabus subject: ${a.name}${(a.chapters || []).length ? ` · ${a.chapters.length} chapter(s): ${a.chapters.slice(0, 6).join(", ")}${a.chapters.length > 6 ? "…" : ""}` : ""}${c.subjects.some(x => x.name.toLowerCase() === String(a.name).trim().toLowerCase()) ? " (already there — skipped)" : ""}` };
    case "edit_subject": { const x = c.subjects.find(y => y.id === a.subject_id); return x && a.name ? { ic: "✏️", area: "syllabus", text: `Rename subject: ${x.name} → ${a.name}` } : null; }
    case "remove_subject": { const x = c.subjects.find(y => y.id === a.subject_id); return x ? { ic: "🗑️", area: "syllabus", text: `Remove subject (and its chapters): ${x.name}` } : null; }
    case "add_chapters": { const x = c.subjects.find(y => y.id === a.subject_id); const t = (a.titles || []).filter(Boolean); return x && t.length ? { ic: "📖", area: "syllabus", text: `${x.name}: +${t.length} chapter(s) — ${t.slice(0, 8).join(", ")}${t.length > 8 ? "…" : ""}` } : null; }
    case "edit_chapter": { const ch = c.chapters.find(y => y.id === a.chapter_id); if (!ch) return null;
      const sub = c.subjects.find(y => y.id === ch.subject_id)?.name || "";
      const w = [a.title && `Name → ${a.title}`, a.done === true && "Done ✓", a.done === false && "Not done", +a.revised_add > 0 && `Revised +${+a.revised_add}`, a.stars != null && +a.stars >= 0 && +a.stars <= 3 && `Importance → ${+a.stars ? "★".repeat(+a.stars) : "none"}`, a.note && `Note → ${String(a.note).slice(0, 60)}`].filter(Boolean);
      return w.length ? { ic: a.done ? "✅" : "✏️", area: "syllabus", text: `${sub} · ${ch.title} — ${w.join(", ")}` } : null; }
    case "remove_chapter": { const ch = c.chapters.find(y => y.id === a.chapter_id); return ch ? { ic: "🗑️", area: "syllabus", text: `Remove chapter: ${ch.title}` } : null; }
    case "add_syl_exam": if (!a.name) return null;
      return { ic: "📝", area: "syllabus", text: `Syllabus exam: ${a.name}${DATE.test(a.date || "") ? " · " + fmtDate(a.date) : ""}${(a.chapter_ids || []).length ? ` · ${a.chapter_ids.filter(id => c.chapters.some(x => x.id === id)).length} chapter(s)` : ""}` };
    case "edit_syl_exam": { const e = c.sylExams.find(y => y.id === a.exam_id); if (!e) return null;
      const w = [a.name && `Name → ${a.name}`, DATE.test(a.date || "") && `Date → ${fmtDate(a.date)}`, (a.add_chapter_ids || []).length && `+${a.add_chapter_ids.length} chapter(s)`].filter(Boolean);
      return w.length ? { ic: "✏️", area: "syllabus", text: `${e.name} — ${w.join(", ")}` } : null; }
    case "remove_syl_exam": { const e = c.sylExams.find(y => y.id === a.exam_id); return e ? { ic: "🗑️", area: "syllabus", text: `Remove syllabus exam: ${e.name}` } : null; }
    // ---- timetable (university / coaching / meal / custom tabs)
    case "add_class": { if (!a.title || !["university", "coaching", "meal", "custom"].includes(a.kind)) return null;
      if (a.kind !== "meal" && !(a.days || []).length) return null;
      if (a.kind === "custom" && !c.ttTabs.some(t => t.id === a.tab_id)) return null;
      return { ic: a.kind === "meal" ? "🍽️" : "🎓", area: "class", text: `${{ university: "University", coaching: "Coaching", meal: "Meal plan", custom: c.ttTabs.find(t => t.id === a.tab_id)?.name || "Timetable" }[a.kind]}: ${a.title}${a.code ? " (" + a.code + ")" : ""} · ${days(a.days) || "every day"}${HHMM.test(a.start || "") ? " · " + fmtHM(a.start) + (HHMM.test(a.end || "") ? "–" + fmtHM(a.end) : "") : ""}` }; }
    case "edit_class": { const it = c.ttItems.find(y => y.id === a.item_id); if (!it) return null;
      const w = [a.title && `Name → ${a.title}`, a.code !== undefined && a.code !== null && `Code → ${a.code}`, (a.days || []).length && `Days → ${days(a.days)}`, HHMM.test(a.start || "") && `Start → ${fmtHM(a.start)}`, HHMM.test(a.end || "") && `End → ${fmtHM(a.end)}`, a.detail && `Note → ${a.detail}`, a.mine === true && "My class", a.mine === false && "Not my class"].filter(Boolean);
      return w.length ? { ic: "✏️", area: "class", text: `Change class: ${it.title} — ${w.join(", ")}` } : null; }
    case "remove_class": { const it = c.ttItems.find(y => y.id === a.item_id); return it ? { ic: "🗑️", area: "class", text: `Remove from timetable: ${it.title} (${(it.days || []).map(d => DAYS[d]).join(", ")} ${it.start_time ? fmtHM(it.start_time.slice(0, 5)) : ""})` } : null; }
    case "skip_class": { const it = c.ttItems.find(y => y.id === a.item_id); return it && DATE.test(a.date || "") ? { ic: "⏭️", area: "class", text: `No class on ${fmtDate(a.date, { weekday: "short", day: "numeric", month: "short" })}: ${it.title}` } : null; }
    // ---- notes
    case "note_done": { const n = c.notes.find(y => y.id === a.note_id); return n ? { ic: "✅", area: "note", text: `${a.done === false ? "Note open again" : "Note done"}: ${n.text.slice(0, 80)}` } : null; }
    case "remove_note": { const n = c.notes.find(y => y.id === a.note_id); return n ? { ic: "🗑️", area: "note", text: `Remove note: ${n.text.slice(0, 80)}` } : null; }
    case "edit_note": { const n = c.notes.find(y => y.id === a.note_id); return n && a.text ? { ic: "✏️", area: "note", text: `Note: ${n.text.slice(0, 50)} → ${String(a.text).slice(0, 80)}` } : null; }
    case "edit_task": { const t = T(a.task_id); return t && a.title ? { ic: "✏️", area: "task", text: `Rename: ${t.title} → ${a.title}` } : null; }
    case "remove_student": { const s = S(a.student_id); return s ? { ic: "🗑️", area: "student", text: `Remove student: ${s.name} (history is kept)` } : null; }
    case "remove_category": { const k = c.cats.find(x => x.id === a.category_id); return k ? { ic: "🗑️", area: "category", text: `Remove category: ${k.name}` } : null; }
    case "remove_fee": { const s = S(a.student_id); return s && MONTH.test(a.month || "") ? { ic: "↩️", area: "fee", text: `Undo fee: ${s.name} · ${fmtDate(a.month + "-01", { month: "long", year: "numeric" })}` } : null; }
    case "add_student_chapters": { const s = S(a.student_id); const l = (a.titles || []).filter(Boolean); return s && l.length ? { ic: "📚", area: "chapters", text: `${s.name}: add ${l.length} chapter${l.length > 1 ? "s" : ""} — ${l.slice(0, 4).join(", ")}${l.length > 4 ? "…" : ""}` } : null; }
    case "student_chapter": { const x = c.schaps.find(y => y.id === a.chapter_id); const W = { done: "✓ finished", left: "left to teach", skip: "skip", remove: "remove" }; return x && W[a.set] ? { ic: "📚", area: "chapters", text: `${x.title}: ${W[a.set]}` } : null; }
    // ---- other edits
    case "unmark_task": { const t = T(a.task_id); return t && ["completed", "not_completed", "partial"].includes(t.status) ? { ic: "↩️", area: "mark", text: `Undo mark: ${tline(t)}` } : null; }
    case "edit_event": { const e = c.events.find(y => y.id === a.event_id); if (!e) return null;
      const w = [a.title && `Name → ${a.title}`, DATE.test(a.date || "") && `Date → ${fmtDate(a.date)}`, HHMM.test(a.time || "") && `Time → ${fmtHM(a.time)}`, typeof a.yearly === "boolean" && (a.yearly ? "yearly" : "once")].filter(Boolean);
      return w.length ? { ic: "✏️", area: "event", text: `${e.title} — ${w.join(", ")}` } : null; }
    case "edit_goal": { const g = c.goals.find(y => y.id === a.goal_id); return g && a.title ? { ic: "✏️", area: "goal", text: `Goal: ${g.title} → ${a.title}` } : null; }
    case "remove_habit": { const x = c.habits.find(y => y.id === a.habit_id); return x ? { ic: "🗑️", area: "habit", text: `Stop tracking habit: ${x.name}` } : null; }
    case "edit_due": { const d = c.dues.find(y => y.id === a.due_id); if (!d) return null;
      const w = [a.person && `Name → ${a.person}`, +a.amount > 0 && `Amount → ${money(+a.amount)}`, a.note && `Note → ${a.note}`].filter(Boolean);
      return w.length ? { ic: "✏️", area: "due", text: `Due ${d.person} — ${w.join(", ")}` } : null; }
    case "remove_due": { const d = c.dues.find(y => y.id === a.due_id); return d ? { ic: "🗑️", area: "due", text: `Remove due: ${d.person} · ${money(+d.amount)}` } : null; }
    case "edit_bill": { const b = c.allBills.find(y => y.id === a.bill_id); if (!b) return null;
      const w = [a.title && `Name → ${a.title}`, +a.amount >= 0 && a.amount != null && `Amount → ${money(+a.amount)}`, +a.due_day >= 1 && `Due day → ${a.due_day}`].filter(Boolean);
      return w.length ? { ic: "✏️", area: "bill", text: `Bill ${b.title} — ${w.join(", ")}` } : null; }
    case "edit_category": { const x = c.cats.find(y => y.id === a.category_id); if (!x) return null;
      const w = [+a.dp > 0 && `${Math.min(50, Math.round(+a.dp))} DP/hour`, HEX.test(a.color || "") && "Colour"].filter(Boolean);
      return w.length ? { ic: "🏷️", area: "cat", text: `Category ${x.name} — ${w.join(", ")}` } : null; }
    case "add_saving": return a.title && +a.target > 0 ? { ic: "🎯", area: "saving", text: `Savings goal: ${a.title} · ${money(+a.target)}${DATE.test(a.deadline || "") ? " by " + fmtDate(a.deadline) : ""}` } : null;
    case "remove_saving": { const g = c.savings.find(y => y.id === a.saving_id); return g ? { ic: "🗑️", area: "saving", text: `Remove savings goal: ${g.title}` } : null; }
    case "add_fixed_cost": return a.title && +a.amount > 0 ? { ic: "🔁", area: "fixed", text: `Fixed monthly cost: ${a.title} · ${money(+a.amount)} · day ${Math.min(28, Math.max(1, +a.day || 1))} (added to expenses automatically)` } : null;
    case "toggle_fixed_cost": { const f = c.fixed.find(y => y.id === a.cost_id); return f && typeof a.on === "boolean" ? { ic: "🔁", area: "fixed", text: `${a.on ? "Turn on" : "Pause"} fixed cost: ${f.title}` } : null; }
    case "log_life": { const w = [+a.water >= 0 && a.water != null && `Water ${+a.water} glass(es)`, HHMM.test(a.slept_at || "") && `Slept ${fmtHM(a.slept_at)}`, HHMM.test(a.woke_at || "") && `Woke ${fmtHM(a.woke_at)}`, ["great", "okay", "bad"].includes(a.mood) && `Mood ${a.mood}`].filter(Boolean);
      return w.length ? { ic: "💧", area: "life", text: `Today: ${w.join(" · ")}` } : null; }
    case "mark_attendance": { const st = S(a.student_id); return st && DATE.test(a.date || "") ? { ic: a.present === false ? "❌" : "✅", area: "att", text: `${st.name} · ${fmtDate(a.date)} · ${a.present === false ? "absent" : "present"}` } : null; }
    case "add_note": return String(a.text || "").trim() ? { ic: "📝", area: "note", text: `Note: ${String(a.text).trim().slice(0, 200)}${DATE.test(a.date || "") && a.date !== todayStr() ? " · " + fmtDate(a.date) : ""}` } : null;
  }
  return null;
}

function summary(items) {
  const n = k => items.filter(x => x.d.area === k).length;
  const sum = k => items.filter(x => x.d.area === k).reduce((s, x) => s + (x.d.amount || 0), 0);
  return [
    (n("task+") || n("task-") || n("task~") || n("mark")) && `Tasks: ${[n("task+") && "+" + n("task+") + " new", n("task-") && "−" + n("task-") + " removed", n("task~") && n("task~") + " moved", n("mark") && n("mark") + " marked"].filter(Boolean).join(", ")}`,
    (n("routine+") || n("routine~") || n("routine-")) && `Weekly routine: ${[n("routine+") && "+" + n("routine+") + " new", n("routine~") && n("routine~") + " changed", n("routine-") && "−" + n("routine-") + " removed"].filter(Boolean).join(", ")}`,
    (sum("income") + sum("fee")) && `Income +${money(sum("income") + sum("fee"))}`,
    sum("expense") && `Spending +${money(sum("expense"))}`,
    (n("student") || n("fee")) && `Tuition: ${[n("student") && n("student") + " student(s)", n("fee") && n("fee") + " month fee(s)"].filter(Boolean).join(", ")}`,
    n("bill") && `+${n("bill")} bill(s) to pay`,
    n("deadline") && `${n("deadline")} deadline(s)`, n("budget") && `${n("budget")} budget(s)`, n("money~") && `${n("money~")} amount change(s) (PIN)`, n("setting") && "Settings change",
    n("syllabus") && `Syllabus: ${n("syllabus")} change(s)`, n("class") && `Timetable: ${n("class")} change(s)`, n("note") && `${n("note")} note(s)`, n("saving") && `${n("saving")} savings goal change(s)`, n("fixed") && `${n("fixed")} fixed cost change(s)`, n("life") && "Water / sleep / mood", n("att") && `${n("att")} attendance mark(s)`,
    n("cat") && `${n("cat")} category change(s)`, n("event") && `+${n("event")} calendar event(s)`, n("goal") && `+${n("goal")} goal(s)`, n("habit") && `${n("habit")} habit log(s)`, n("due") && `+${n("due")} due(s)`,
  ].filter(Boolean);
}

async function run(a, c) {
  const T = id => c.tasks.find(x => x.id === id);
  const activeTemplate = c.routines.find(r => r.template)?.template || "Normal";
  const dayNums = ds => (ds || []).map(d => DAYS.indexOf(String(d).slice(0, 3))).filter(d => d >= 0);
  const okCat = x => catNames().includes(x) ? x : "Work / Personal";
  const addOne = async (title, category, date, start, minutes, student, color) => {
    const s = dhakaIso(date, start);
    const id = await api.rpc("add_task", { p_title: title, p_category: okCat(category), p_start: s, p_end: new Date(new Date(s).getTime() + minutes * 60000).toISOString(), p_student: student || null });
    if (color && id) await api.update("tasks", `id=eq.${id}`, { color });
  };
  const len = (t, m) => Number(m) || Math.round((new Date(t.end_at) - new Date(t.start_at)) / 60000);
  switch (a.type) {
    case "add_task": { if (okCat(a.category) === "Tuition" && !c.students.some(s => s.id === a.student_id)) throw new Error("Tuition needs a student tag. Tell me which student, or add the student first."); const col = HEX.test(a.color || "") ? a.color : pickColor(a.title, c.routines); c.routines.push({ title: a.title, color: col }); return addOne(a.title, a.category, a.date, a.start, Math.min(720, Math.max(5, +a.minutes || 60)), a.student_id, col); }
    case "remove_task": case "move_task": {
      const t = T(a.task_id);
      if (t.routine_id) { try { await api.insert("routine_skips", { routine_id: t.routine_id, day: t.day, user_id: api.userId() }); } catch { /* already */ } }
      await api.remove("tasks", `id=eq.${t.id}&status=eq.pending`);
      if (a.type === "move_task") await addOne(t.title, t.category, DATE.test(a.new_date || "") ? a.new_date : t.day, a.new_start, len(t, a.minutes), t.student_id, t.color || c.routines.find(r => r.id === t.routine_id)?.color);
      return;
    }
    case "mark_task": return api.rpc("complete_task", { p_task: a.task_id, p_result: a.result });
    case "add_routine": { if (okCat(a.category) === "Tuition" && !c.students.some(s => s.id === a.student_id)) throw new Error("Tuition needs a student tag. Tell me which student, or add the student first."); 
      const st = c.students.find(s => s.id === a.student_id);
      const col = HEX.test(a.color || "") ? a.color : pickColor(a.title, c.routines); c.routines.push({ title: a.title, color: col });
      await api.insert("routines", { user_id: api.userId(), title: a.title, category: okCat(a.category), start_time: a.start, duration_min: Math.min(720, Math.max(5, +a.minutes || 60)), days: dayNums(a.days), color: col, template: activeTemplate, student_id: st?.id || null, active: true });
      return;
    }
    case "edit_routine": {
      const row = {};
      if (a.title) row.title = a.title; if (a.category) row.category = okCat(a.category); if (HHMM.test(a.start || "")) row.start_time = a.start;
      if (+a.minutes) row.duration_min = Math.min(720, Math.max(5, +a.minutes)); if ((a.days || []).length) row.days = dayNums(a.days);
      if (HEX.test(a.color || "")) row.color = a.color; if (a.student_id !== undefined) row.student_id = c.students.some(s => s.id === a.student_id) ? a.student_id : null;
      await api.update("routines", `id=eq.${a.routine_id}`, row);
      await api.remove("tasks", `routine_id=eq.${a.routine_id}&status=eq.pending&start_at=gt.${new Date().toISOString()}`);
      return;
    }
    case "remove_routine":
      await api.remove("tasks", `routine_id=eq.${a.routine_id}&status=eq.pending&end_at=gt.${new Date().toISOString()}`);
      await api.update("routines", `id=eq.${a.routine_id}`, { active: false, template: "_removed" });
      return;
    case "add_category": return api.insert("user_categories", { user_id: api.userId(), name: a.name.trim(), color: HEX.test(a.color || "") ? a.color : PALETTE[Math.floor(Math.random() * PALETTE.length)], dp: Math.min(20, Math.max(1, Math.round(+a.dp || 5))) });
    case "add_student": return api.insert("students", { user_id: api.userId(), name: a.name.trim(), monthly_fee: +a.monthly_fee || 0, color: HEX.test(a.color || "") ? a.color : PALETTE[Math.floor(Math.random() * PALETTE.length)] });
    case "edit_student": {
      const row = {}; if (a.name) row.name = a.name.trim(); if (a.monthly_fee != null) row.monthly_fee = +a.monthly_fee; if (typeof a.active === "boolean") row.active = a.active;
      return api.update("students", `id=eq.${a.student_id}`, row);
    }
    case "record_fee": { const s = c.students.find(x => x.id === a.student_id); return api.rpc("record_tuition_payment", { p_student: s.id, p_month: a.month + "-01", p_amount: +a.amount || +s.monthly_fee }); }
    case "add_money": { const amt = +a.amount; return api.insert("finance_entries", { user_id: api.userId(), kind: a.kind, category: a.category || (a.kind === "income" ? "Other income" : "Other"), amount: amt, original_amount: amt, note: a.note || null, entry_date: DATE.test(a.date || "") ? a.date : todayStr() }); }
    case "add_event": return api.insert("events", { user_id: api.userId(), title: a.title, kind: ["birthday", "meeting", "class"].includes(a.kind) ? a.kind : "other", date: a.date, time: HHMM.test(a.time || "") ? a.time : null, yearly: !!a.yearly });
    case "add_goal": {
      const span = ["year", "month", "week"].includes(a.span) ? a.span : "year", now = todayStr();
      const wk = (() => { const d = new Date(now); const j = new Date(d.getFullYear(), 0, 1); return `${d.getFullYear()}-W${String(Math.ceil(((d - j) / 864e5 + j.getDay() + 1) / 7)).padStart(2, "0")}`; })();
      return api.insert("goals", { user_id: api.userId(), title: a.title, span, parent_id: null, period: span === "year" ? now.slice(0, 4) : span === "month" ? now.slice(0, 7) : wk });
    }
    case "habit": {
      let id = c.habits.find(x => x.id === a.habit_id)?.id;
      if (!id) { const r = await api.insert("bad_habits", { user_id: api.userId(), name: a.name.trim() }); id = (Array.isArray(r) ? r[0] : r)?.id; if (!id) id = (await api.select("bad_habits", `select=id&name=eq.${encodeURIComponent(a.name.trim())}`))[0]?.id; }
      if (+a.price > 0) await api.update("bad_habits", `id=eq.${id}`, { price: +a.price }).catch(() => {});
      for (let i = 0; i < Math.min(50, +a.count || 0); i++) await api.insert("habit_logs", { user_id: api.userId(), habit_id: id, day: todayStr() });
      return;
    }
    case "add_bill": return api.insert("bills", { user_id: api.userId(), title: a.title.trim(), amount: +a.amount || 0, category: expCats().includes(a.category) ? a.category : "Bills", due_day: +a.due_day >= 1 && +a.due_day <= 31 ? +a.due_day : null, monthly: a.monthly !== false, start_month: c.month });
    case "pay_bill": return api.rpc("pay_bill", { p_bill: a.bill_id, p_month: c.month, p_amount: +a.amount || null });
    case "add_due": return api.insert("dues", { user_id: api.userId(), person: a.person, amount: +a.amount, direction: a.direction === "i_owe" ? "i_owe" : "they_owe", note: a.note || null });
    case "add_deadline": return api.insert("exams", { user_id: api.userId(), kind: KIND_BN[a.kind] ? a.kind : "other", title: a.title.slice(0, 120), course: a.course || null, due_at: new Date(`${a.date}T${HHMM.test(a.time || "") ? a.time : "10:00"}:00+06:00`).toISOString(), note: a.note || null });
    case "edit_deadline": { const e = c.exams.find(x => x.id === a.deadline_id); const row = {};
      if (a.title) row.title = a.title; if (typeof a.done === "boolean") row.done = a.done;
      if (a.marks_got != null && +a.marks_total > 0 && +a.marks_got >= 0 && +a.marks_got <= +a.marks_total) { row.marks_got = +a.marks_got; row.marks_total = +a.marks_total; row.done = true; }
      if (DATE.test(a.date || "") || HHMM.test(a.time || "")) { const cur = new Date(new Date(e.due_at).getTime() + 6 * 3600e3).toISOString(); row.due_at = new Date(`${DATE.test(a.date || "") ? a.date : cur.slice(0, 10)}T${HHMM.test(a.time || "") ? a.time : cur.slice(11, 16)}:00+06:00`).toISOString(); }
      return api.update("exams", `id=eq.${e.id}`, row); }
    case "remove_deadline": return api.remove("exams", `id=eq.${a.deadline_id}`);
    case "remove_event": { const e = c.events.find(x => x.id === a.event_id); await api.remove("events", `id=eq.${e.id}`); return; }
    case "goal_done": return api.update("goals", `id=eq.${a.goal_id}`, { done: true });
    case "remove_goal": return api.remove("goals", `id=eq.${a.goal_id}`);
    case "settle_due": return api.update("dues", `id=eq.${a.due_id}`, { settled: true });
    case "remove_bill": return api.update("bills", `id=eq.${a.bill_id}`, { active: false });
    case "set_budget": return api.upsert("budgets", [{ user_id: api.userId(), month: c.month, category: a.category, amount: +a.amount }], "user_id,month,category");
    case "edit_money": {
      if (c.pin === undefined) c.pin = await askPin("টাকার হিসাব বদলাতে PIN দিন");
      if (!c.pin) throw new Error("PIN দেওয়া হয়নি");
      return api.rpc("edit_finance", { p_entry: a.entry_id, p_amount: +a.amount, p_note: a.note ?? c.entries.find(x => x.id === a.entry_id)?.note ?? null, p_pin: c.pin });
    }
    case "mark_prayer": return api.rpc("mark_prayer", { p_day: todayStr(), p_prayer: a.prayer, p_status: a.status });
    case "set_bedtime": await api.update("profiles", `id=eq.${store.profile.id}`, { sleep_time: a.time }); await loadBasics(); return;
    // ---- syllabus
    case "add_subject": {
      const nm = String(a.name).trim().slice(0, 80);
      let sub = c.subjects.find(x => x.name.toLowerCase() === nm.toLowerCase());
      if (!sub) { const r = await api.insert("syl_subjects", { user_id: api.userId(), name: nm, color: HEX.test(a.color || "") ? a.color : PALETTE[c.subjects.length % PALETTE.length], sort: c.subjects.length }); sub = (Array.isArray(r) ? r[0] : r) || (await api.select("syl_subjects", `select=*&name=eq.${encodeURIComponent(nm)}`))[0]; if (sub) c.subjects.push(sub); }
      const t = (a.chapters || []).map(x => String(x).trim().slice(0, 120)).filter(Boolean);
      if (sub && t.length) await api.insert("syl_chapters", t.map((title, i) => ({ user_id: api.userId(), subject_id: sub.id, title, sort: i })));
      return;
    }
    case "edit_subject": return api.update("syl_subjects", `id=eq.${a.subject_id}`, { name: String(a.name).trim().slice(0, 80) });
    case "remove_subject": return api.remove("syl_subjects", `id=eq.${a.subject_id}`);
    case "add_chapters": { const base = c.chapters.filter(x => x.subject_id === a.subject_id).length;
      return api.insert("syl_chapters", a.titles.map(x => String(x).trim().slice(0, 120)).filter(Boolean).map((title, i) => ({ user_id: api.userId(), subject_id: a.subject_id, title, sort: base + i }))); }
    case "edit_chapter": { const ch = c.chapters.find(y => y.id === a.chapter_id); const row = {};
      if (a.title) row.title = String(a.title).trim().slice(0, 120);
      if (a.done === true && !ch.done_on) row.done_on = todayStr(); if (a.done === false) row.done_on = null;
      if (+a.revised_add > 0) row.revised = (ch.revised || 0) + Math.min(10, Math.round(+a.revised_add));
      if (a.stars != null && +a.stars >= 0 && +a.stars <= 3) row.stars = Math.round(+a.stars);
      if (a.note) row.note = String(a.note).trim().slice(0, 500);
      return api.update("syl_chapters", `id=eq.${ch.id}`, row); }
    case "remove_chapter": return api.remove("syl_chapters", `id=eq.${a.chapter_id}`);
    case "add_syl_exam": {
      const r = await api.insert("syl_exams", { user_id: api.userId(), name: String(a.name).trim().slice(0, 80), exam_date: DATE.test(a.date || "") ? a.date : null });
      const id = (Array.isArray(r) ? r[0] : r)?.id;
      if (id) for (const ch of c.chapters.filter(x => (a.chapter_ids || []).includes(x.id))) await api.update("syl_chapters", `id=eq.${ch.id}`, { exam_ids: [...(ch.exam_ids || []), id] });
      return;
    }
    case "edit_syl_exam": { const row = {}; if (a.name) row.name = String(a.name).trim().slice(0, 80); if (DATE.test(a.date || "")) row.exam_date = a.date;
      if (Object.keys(row).length) await api.update("syl_exams", `id=eq.${a.exam_id}`, row);
      for (const ch of c.chapters.filter(x => (a.add_chapter_ids || []).includes(x.id) && !(x.exam_ids || []).includes(a.exam_id))) await api.update("syl_chapters", `id=eq.${ch.id}`, { exam_ids: [...(ch.exam_ids || []), a.exam_id] });
      return; }
    case "remove_syl_exam": return api.remove("syl_exams", `id=eq.${a.exam_id}`);
    // ---- timetable
    case "add_class": {
      if (a.kind !== "custom" && !c.ttTabs.some(t => t.kind === a.kind)) {
        const r = await api.insert("timetable_tabs", { user_id: api.userId(), kind: a.kind, name: { university: "University", coaching: "Coaching", meal: "Meal plan" }[a.kind], icon: { university: "🎓", coaching: "📚", meal: "🍽️" }[a.kind], merge: a.kind === "university" ? "weekly" : "none" });
        const t = Array.isArray(r) ? r[0] : r; c.ttTabs.push(t || { kind: a.kind, merge: a.kind === "university" ? "weekly" : "none" });
      }
      await api.insert("timetable_items", { user_id: api.userId(), kind: a.kind, tab_id: a.kind === "custom" ? a.tab_id : null, title: String(a.title).trim().slice(0, 80), code: a.code ? String(a.code).trim().slice(0, 20) : null, detail: a.detail || null, days: dayNums(a.days), start_time: HHMM.test(a.start || "") ? a.start : null, end_time: HHMM.test(a.end || "") ? a.end : null, mine: a.mine !== false });
      c.ttChanged = true; return;
    }
    case "edit_class": { const row = {};
      if (a.title) row.title = String(a.title).trim().slice(0, 80); if (a.code !== undefined && a.code !== null) row.code = String(a.code).trim().slice(0, 20) || null;
      if ((a.days || []).length) row.days = dayNums(a.days); if (HHMM.test(a.start || "")) row.start_time = a.start; if (HHMM.test(a.end || "")) row.end_time = a.end;
      if (a.detail) row.detail = a.detail; if (typeof a.mine === "boolean") row.mine = a.mine;
      await api.update("timetable_items", `id=eq.${a.item_id}`, row); c.ttChanged = true; return; }
    case "remove_class": await api.remove("timetable_items", `id=eq.${a.item_id}`); c.ttChanged = true; return;
    case "skip_class": await api.insert("timetable_skips", { user_id: api.userId(), item_id: a.item_id, day: a.date }); return;
    // ---- notes
    case "note_done": return api.update("notes", `id=eq.${a.note_id}`, { done: a.done !== false, done_at: a.done === false ? null : new Date().toISOString() });
    case "remove_note": return api.remove("notes", `id=eq.${a.note_id}`);
    case "edit_note": return api.update("notes", `id=eq.${a.note_id}`, { text: String(a.text).slice(0, 500) });
    case "edit_task": return api.update("tasks", `id=eq.${a.task_id}`, { title: String(a.title).slice(0, 80) });
    case "remove_student": {
      await api.update("students", `id=eq.${a.student_id}`, { active: false });
      const rs = c.routines.filter(r => r.student_id === a.student_id);
      for (const r of rs) await api.update("routines", `id=eq.${r.id}`, { active: false, template: "_removed" }).catch(() => {});
      return true;
    }
    case "remove_category": return api.remove("user_categories", `id=eq.${a.category_id}`);
    case "remove_fee": return api.remove("tuition_payments", `student_id=eq.${a.student_id}&month=eq.${a.month}-01`);
    case "add_student_chapters": return api.insert("student_chapters", a.titles.filter(Boolean).map((t, i) => ({ student_id: a.student_id, title: String(t).slice(0, 120), sort: 500 + i })));
    case "student_chapter": {
      if (a.set === "remove") return api.remove("student_chapters", `id=eq.${a.chapter_id}`);
      return api.update("student_chapters", `id=eq.${a.chapter_id}`, a.set === "done" ? { done_on: todayStr(), skip: false } : a.set === "skip" ? { skip: true, done_on: null } : { skip: false, done_on: null });
    }
    // ---- other edits
    case "unmark_task": return api.rpc("unmark_task", { p_task: a.task_id });
    case "edit_event": { const row = {}; if (a.title) row.title = a.title; if (DATE.test(a.date || "")) row.date = a.date; if (HHMM.test(a.time || "")) row.time = a.time; if (typeof a.yearly === "boolean") row.yearly = a.yearly;
      return api.update("events", `id=eq.${a.event_id}`, row); }
    case "edit_goal": return api.update("goals", `id=eq.${a.goal_id}`, { title: a.title });
    case "remove_habit": return api.update("bad_habits", `id=eq.${a.habit_id}`, { archived: true });
    case "edit_due": { const row = {}; if (a.person) row.person = a.person; if (+a.amount > 0) row.amount = +a.amount; if (a.note) row.note = a.note; return api.update("dues", `id=eq.${a.due_id}`, row); }
    case "remove_due": return api.remove("dues", `id=eq.${a.due_id}`);
    case "edit_bill": { const row = {}; if (a.title) row.title = a.title; if (a.amount != null && +a.amount >= 0) row.amount = +a.amount; if (+a.due_day >= 1 && +a.due_day <= 31) row.due_day = +a.due_day; return api.update("bills", `id=eq.${a.bill_id}`, row); }
    case "edit_category": { const row = {}; if (+a.dp > 0) row.dp = Math.min(50, Math.max(1, Math.round(+a.dp))); if (HEX.test(a.color || "")) row.color = a.color;
      await api.update("user_categories", `id=eq.${a.category_id}`, row); await loadBasics(); return; }
    case "add_saving": return api.insert("savings_goals", { user_id: api.userId(), title: String(a.title).trim(), target: +a.target, deadline: DATE.test(a.deadline || "") ? a.deadline : null });
    case "remove_saving": return api.remove("savings_goals", `id=eq.${a.saving_id}`);
    case "add_fixed_cost": return api.insert("recurring_costs", { user_id: api.userId(), title: String(a.title).trim(), amount: +a.amount, category: expCats().includes(a.category) ? a.category : "Bills", day_of_month: Math.min(28, Math.max(1, +a.day || 1)) });
    case "toggle_fixed_cost": return api.update("recurring_costs", `id=eq.${a.cost_id}`, { active: a.on });
    case "log_life": {
      const row = {}; if (a.water != null && +a.water >= 0) row.water = Math.min(30, Math.round(+a.water)); if (HHMM.test(a.slept_at || "")) row.slept_at = a.slept_at; if (HHMM.test(a.woke_at || "")) row.woke_at = a.woke_at; if (["great", "okay", "bad"].includes(a.mood)) row.mood = a.mood;
      const has = (await api.select("life_logs", `select=day&day=eq.${todayStr()}`)).length;
      return has ? api.update("life_logs", `day=eq.${todayStr()}`, row) : api.insert("life_logs", { user_id: api.userId(), day: todayStr(), ...row });
    }
    case "mark_attendance":
      await api.remove("attendance", `student_id=eq.${a.student_id}&date=eq.${a.date}`).catch(() => {});
      if (a.present !== false) await api.insert("attendance", { user_id: api.userId(), student_id: a.student_id, date: a.date, present: true });
      return;
    case "add_note": await api.insert("notes", { user_id: api.userId(), text: String(a.text).trim().slice(0, 500), day: DATE.test(a.date || "") ? a.date : todayStr(), sort: 999 }); return;
  }
}

// small photo: max 1280px JPEG
export async function shrink(file) {
  const img = await new Promise((ok, bad) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => bad(new Error("Couldn't open the photo.")); i.src = URL.createObjectURL(file); });
  const k = Math.min(1, 1280 / Math.max(img.width, img.height));
  const cv = document.createElement("canvas"); cv.width = Math.round(img.width * k); cv.height = Math.round(img.height * k);
  cv.getContext("2d").drawImage(img, 0, 0, cv.width, cv.height);
  return { mime: "image/jpeg", data: cv.toDataURL("image/jpeg", 0.82).split(",")[1], url: cv.toDataURL("image/jpeg", 0.5) };
}

const YES = /^\s*(হ্যাঁ|হ্যা|হা|হুম|জি|ঠিক আছে|করো|করে দাও|yes|y|ok|okay|ha|haa|hmm|do it)\s*[.!।]*\s*$/i;

const CHAT = { thread: null, history: [] };
export function askSheet(opts = {}) {
  const q = h("textarea.ai-input", { placeholder: "Message Amar AI…", maxlength: "800", rows: 2 });
  // the chat is kept while the app is open: close the AI and open it again, it remembers
  if (!CHAT.thread) CHAT.thread = h("div.ai-thread");
  let out = h("div"); const thread = CHAT.thread, history = CHAT.history;
  let photo = null, pending = null;
  const thumb = h("div");
  const fileIn = h("span");
  const takePhoto = async () => {
    const f = await pickPhoto("Photo for AI"); if (!f) return;
    try { photo = await shrink(f); thumb.replaceChildren(h("div.row", { style: { gap: "8px", marginTop: "8px" } }, h("img", { src: photo.url, style: { width: "56px", height: "56px", objectFit: "cover", borderRadius: "10px" } }), h("span.small.muted.grow", "Photo added — now say what to do"), h("button.btn.small.ghost", { type: "button", onclick: () => { photo = null; thumb.replaceChildren(); } }, "✕"))); }
    catch (e) { toast(e.message, "bad"); }
  };
  const photoBtn = h("button.icon-btn.ai-photo", { type: "button", "aria-label": "Add a photo", onclick: () => takePhoto() }, icon("camera"));
  if (opts.text) setTimeout(() => { q.value = opts.text; }, 0);
  if (opts.photo) setTimeout(() => takePhoto(), 450);

  const showPlan = (r, c) => {
    const low = x => String(x || "").trim().toLowerCase();
    const dup = a => (a.type === "add_category" && catNames().some(n => low(n) === low(a.name))) || (a.type === "add_student" && c.students.some(st => low(st.name) === low(a.name)));
    const acts = (r.actions || []).filter(a => !dup(a));
    const items = acts.map(a => ({ a, d: describe(a, c), on: true })).filter(x => x.d);
    const bad = acts.length - items.length;
    const box = h("div");
    if (r.answer) box.append(h("div.ai-answer", r.answer));
    if (bad) { box.append(h("p.small.warn", `${bad} item(s) skipped — not clear or not possible.`)); issue("partial", lastQ, `${bad} action(s) could not be used`); }
    // did the AI get it wrong? one tap tells the admin
    const wrong = h("button.linkbtn.small", { type: "button" }, "Not right?");
    wrong.onclick = () => { issue("wrong", lastQ, (r.answer || "").slice(0, 300) + ((r.actions || []).length ? ` [${r.actions.length} actions]` : "")); wrong.replaceWith(h("span.small.muted", "Thanks — reported.")); };
    box.append(h("div", { style: { textAlign: "right", marginTop: "4px" } }, wrong));
    if (!items.length) { pending = null; out.replaceChildren(box); return; }
    const sumBox = h("div.small", { style: { padding: "8px 10px", borderRadius: "10px", background: "var(--bg2)", margin: "8px 0" } });
    const drawSum = () => sumBox.replaceChildren(h("b", "Changes:"), ...summary(items.filter(x => x.on)).map(l => h("div", l)));
    const list = h("div.list", items.map(x => h("label.li", { style: { alignItems: "flex-start", cursor: "pointer" } },
      h("input", { type: "checkbox", checked: true, style: { width: "20px", height: "20px", accentColor: "var(--brand)", marginTop: "2px", flexShrink: 0 }, onchange: e => { x.on = e.target.checked; drawSum(); } }),
      h("div.grow", h("div", x.d.ic, " ", x.d.text), x.a.label && x.a.label !== x.d.text ? h("div.small.faint", x.a.label) : null))));
    drawSum();
    const log = h("div.small", { style: { marginTop: "8px" } });
    const yes = h("button.btn.primary", "Yes, do it");
    const no = h("button.btn", "Cancel");
    const doIt = async () => {
      const FIRST = ["add_category", "add_student", "edit_student", "add_subject"];
      const chosen = items.filter(x => x.on).sort((p, q) => (FIRST.includes(q.a.type) ? 1 : 0) - (FIRST.includes(p.a.type) ? 1 : 0));
      if (!chosen.length) { toast("Tick at least one.", "bad"); return; }
      pending = null; yes.disabled = no.disabled = true; list.querySelectorAll("input").forEach(i => i.disabled = true);
      let ok = 0, needTasks = false, needBasics = false;
      for (const x of chosen) {
        const line = h("div", "⏳ ", x.d.text); log.append(line);
        try { await run(x.a, c); ok++; line.replaceChildren("✓ ", x.d.text); line.style.color = "var(--green)"; }
        catch (e) { line.replaceChildren("✗ ", x.d.text, " — ", e.message || "failed"); line.style.color = "var(--red)"; }
        if (/routine|task/.test(x.d.area)) needTasks = true; if (x.d.area === "cat") needBasics = true;
      }
      if (c.ttChanged) { const { syncWeekly } = await import("./timetable.js"); await syncWeekly(); }
      try { if (needTasks) await api.rpc("ensure_tasks", { p_from: todayStr(), p_to: addDays(todayStr(), 7) }); if (needBasics) await loadBasics(); } catch { /* next open fixes it */ }
      log.append(h("div", { style: { marginTop: "6px", fontWeight: 700 } }, `${ok}/${chosen.length}টা হয়ে গেছে ✓`));
      yes.remove(); no.remove();
      toast(`${ok} done ✓`, "ok"); rerender();
    };
    yes.onclick = busy(yes, doIt);
    no.onclick = () => { pending = null; out.replaceChildren(h("p.small.muted", "Cancelled — nothing changed.")); };
    pending = doIt;
    box.append(h("div.ai-plan",
      h("div.ai-plan-h", h("span", "✨"), h("div", h("b", "Do these?"), h("div.small.muted", "Untick what you don't want."))),
      list, sumBox, h("div.row", { style: { gap: "8px", justifyContent: "flex-end" } }, no, yes), log));
    out.replaceChildren(box);
  };

  let lastQ = "";
  const issue = (kind, asked, note) => api.rpc("report_ai_issue", { p_kind: kind, p_asked: String(asked || "").slice(0, 500), p_note: String(note || "").slice(0, 500) }).catch(() => {});
  const ask = async ({ text, audio }) => {
    if (!audio && !photo && pending && YES.test(text || "")) { q.value = ""; await pending(); return; }
    guide.style.display = "none"; newChat.style.display = "";
    out = h("div.ai-a"); thread.append(h("div.ai-q", text || (audio ? "🎙️ (voice)" : "") + (photo ? " 📷" : "")), out); q.value = "";
    out.replaceChildren(h("div.ai-think", h("i"), h("i"), h("i"), h("span", photo ? "Reading photo…" : audio ? "Listening…" : "Thinking…")));
    lastQ = text || (audio ? "[voice]" : "") + (photo ? " [photo]" : "");
    // "turn off / on all university classes" — done here, after a yes
    const uniAsk = t => {
      const uni = /(university|varsity|uni|ভার্সিটি|ইউনিভার্সিটি|বিশ্ববিদ্যালয়)/i.test(t || "") && /(class|ক্লাস)/i.test(t || "");
      const offW = /(off|বন্ধ|অফ|pause|stop)/i.test(t || ""), onW = /(\bon\b|চালু|অন|start|resume)/i.test(t || "");
      if (!uni || !(offW || onW)) return false;
      const turnOn = onW && !offW;
      const yes = h("button.btn.primary", turnOn ? "Yes, turn ON" : "Yes, turn OFF");
      yes.onclick = busy(yes, async () => { const { setUniClasses } = await import("./timetable.js"); await setUniClasses(turnOn); out.replaceChildren(h("p", turnOn ? "✅ University classes are ON again." : "✅ All university classes are OFF. Tell me “ক্লাস চালু করো” when you want them back.")); });
      out.replaceChildren(h("div.card", h("p", turnOn ? "Turn all university classes back ON? They will come to your routine as tasks again." : "Turn OFF all university classes? No class tasks will come until you ask to turn them on."), h("div.row", { style: { gap: "8px" } }, h("button.btn", { onclick: () => out.replaceChildren(h("p.small.muted", "Cancelled — nothing changed.")) }, "No"), yes)));
      return true;
    };
    if (!audio && !photo && uniAsk(text)) return;
    const c = await gather();
    const en = text && /[A-Za-z]/.test(text) && !/[\u0980-\u09FF]/.test(text);
    const r = await api.ai("ask", { question: en ? `${text}\n\n(Reply in English.)` : (text || ""), audio: audio || null, image: photo ? { mime: photo.mime, data: photo.data } : null, ctx: c.forAi, history: history.slice(-10), today: todayStr() });
    if (r.heard) { lastQ = r.heard; if (uniAsk(r.heard)) return; }
    history.push({ role: "user", text: r.heard || text || (photo ? "[photo]" : "") }, { role: "ai", text: (r.answer || "").slice(0, 400) + ((r.actions || []).length ? ` [proposed ${(r.actions || []).length} changes]` : "") });
    photo = null; thumb.replaceChildren();
    showPlan(r, c); setTimeout(() => out.scrollIntoView({ behavior: "smooth", block: "nearest" }), 50);
  };
  // speak → words appear in the box → fix if needed → Send (nothing happens before Send)
  const voice = dictation(q, { transcribe: audio => api.ai("transcribe", { audio }), label: "Tap and speak" });
  // what the AI can do — tap one to put an example in the box
  const CAN = [["check", "Tasks", "আজ Leon-এর টিউশন নেই, টাস্কটা বাদ দাও"], ["cal", "Routine", "প্রতি শনি ও সোমবার বিকাল ৫টা থেকে ৬টা Physics পড়াব"], ["camera", "Photo", "এই ছবি দেখে আমার সাপ্তাহিক রুটিন বানাও"],
    ["wallet", "Money", "আজ রিকশা ভাড়ায় ২০০ টাকা খরচ হয়েছে"], ["student", "Fees", "Leon নভেম্বর মাসের টিউশন ফি দিয়েছে"], ["edit", "Exams", "রবিবার সকাল ১০টায় Physics CT আছে"],
    ["habit", "Habits", "আজ ৩টা সিগারেট খেয়েছি, প্রতিটা ১৫ টাকা"], ["chat", "Ask", "এই সপ্তাহে কোন কাজে সবচেয়ে পিছিয়ে আছি?"]];
  // fit the examples to the person: no tuition → a bill; not a student → their own kind of deadline
  const roles = myRoles();
  if (!showTuition()) CAN[4] = ["receipt", "Bills", "প্রতি মাসের ১০ তারিখে ইন্টারনেট বিল ৮০০ টাকা দিতে হবে"];
  if (roles.length && !roles.some(r => ["student", "school", "teacher"].includes(r))) CAN[5] = ["flag", "Deadline", roles.includes("business") ? "শুক্রবার বিকাল ৪টায় Rahim Traders-কে ৫০ পিস ডেলিভারি" : roles.includes("homemaker") ? "রবিবার সকাল ১০টায় ডাক্তারের অ্যাপয়েন্টমেন্ট" : "বৃহস্পতিবার সকাল ১১টায় মাসিক রিপোর্ট জমা"];
  const grid = h("div.ai-sugg", CAN.slice(0, 6).map(([ic, t, ex]) => h("button", { type: "button", onclick: () => { q.value = ex; q.focus(); } }, h("span.ai-sugg-ic", icon(ic)), h("span.ai-sugg-t", h("b", t), h("small", ex)))));
  const guide = h("div.ai-intro",
    h("div.ai-head", h("div.ai-av", icon("ai", "ic-nav")), h("div", h("b", "Amar AI"), h("div.small.muted", "Reads your routine, tasks, exams and money. Changes nothing until you say yes."))),
    h("div.small.faint", { style: { margin: "12px 2px 6px" } }, "Try one of these"), grid);
  if (thread.childElementCount) guide.style.display = "none";
  const newChat = h("button.btn.small.ghost", { type: "button", style: { marginBottom: "8px", display: thread.childElementCount ? "" : "none" }, onclick: () => { thread.replaceChildren(); history.length = 0; guide.style.display = ""; newChat.style.display = "none"; } }, "＋ New chat");
  const tipsFold = h("details.ai-fold", h("summary", "Today's advice"), coachBox());
  return sheet("AI", [
    guide,
    newChat, thread, h("div.ai-compose", q, thumb, h("div.ai-tools", voice, photoBtn, fileIn)), tipsFold], {
    actions: close => {
      const go = h("button.btn.primary", "Send");
      go.onclick = busy(go, async () => {
        if (!q.value.trim() && !photo) throw new Error("Type, speak or add a photo.");
        try { await ask({ text: q.value.trim() }); }
        catch (e) { if (!e.offline) issue("error", q.value.trim(), e.message); throw e; }
      });
      return [h("button.btn", { onclick: () => close() }, "Close"), go];
    },
  });
}

// AI suggestions (coach): last advice shows at once, then refreshes
function coachBox() {
  const box = h("div.ai-tips");
  const draw = r => {
    const alerts = r.alerts || [], tips = r.tips || [];
    const re = h("button.linkbtn.small", "↻ New advice");
    re.onclick = busy(re, () => load(true));
    box.replaceChildren(...[
      r.summary ? h("p.small", { style: { margin: "0 0 6px" } }, r.summary) : null,
      ...alerts.map(a => h("div.ai-alert" + (a.level === "high" ? ".high" : ""), h("b.small", a.title), h("div.small", a.text))),
      ...tips.slice(0, 3).map(t => h("div.ai-tip", h("b.small", t.title), h("div.small.muted", t.text))),
      h("div", { style: { textAlign: "right" } }, re)].filter(Boolean));
  };
  const load = async refresh => {
    try { const r = await api.ai("coach", { refresh }); api.LS.set("al_coach", r); draw(r); }
    catch (e) { if (!api.LS.get("al_coach")) box.replaceChildren(h("p.small.muted", e.offline ? "AI needs internet." : e.message)); }
  };
  const c = api.LS.get("al_coach");
  if (c) draw(c); else box.replaceChildren(h("p.small.muted", "✨ Suggestions loading…"));
  load(false);
  return box;
}
