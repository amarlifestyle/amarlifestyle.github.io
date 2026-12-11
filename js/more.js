/* © 2026 Musfiqur Rahman. All rights reserved. Unauthorized copying is prohibited. Proprietary — see LICENSE. */
// Amar Lifestyle — More: routine, calendar, goals, reports, settings, about, download
import * as api from "./api.js";
import { savePdf, h, icon, t, toast, sheet, confirmBox, busy, askPin, tk, todayStr, addDays, fmtDate, fmtHM, durLabel, DAYS, PALETTE, pad, colorPicker } from "./ui.js";
import { RELIGIONS, religionPicker } from "./prayer.js";
import { route, store, catColor, catNames, catDp, rerender, backbar, topbar, applyTheme, loadBasics, go, ROLES, occupationPicker, myRoles, role, setUnread, genderPicker } from "./app.js";
import { codeResetForm } from "./auth.js";

const li = (href, ic, title, sub) => h("a.li", { href }, h("div.ic", icon(ic)), h("div.grow", h("b", title), sub ? h("div.small.muted", sub) : null), icon("chev", "chev"));

route("more", page => {
  page.append(topbar(t("More")));
  page.append(h("button.share-card", { onclick: shareApp }, h("span.share-ic", "📤"), h("div.grow", h("b", "Share the app with friends"), h("div.small.muted", "WhatsApp, Messenger, Facebook…")), icon("chev", "chev")));
  page.append(h("div.list",
    li("#/calendar", "cal", "Calendar", "Extra classes, birthdays, meetings"),
    li("#/notes", "edit", "Notes", "All your notes, day by day"),
    li("#/reports", "report", t("Reports"), "PDF with QR verification")));
  page.append(h("div.list",
    li("#/settings", "gear", t("Settings"), "PIN, language, privacy"),
    li("#/download", "download", "Get the app", "Install on your phone"),
    h("button.li", { onclick: () => reportProblem() }, h("div.ic", "🛠️"), h("div.grow", h("b", "Report a problem"), h("div.small.muted", "Something not working? Tell the admin")), icon("chev", "chev")),
    li("#/about", "info", t("About Us")),
    h("button.li", { onclick: () => import("./tour.js").then(m => m.showTour(true)) }, h("div.ic", "📖"), h("div.grow", h("b", "How to use"), h("div.small.muted", "A short guide to every part")), icon("chev", "chev")),
    li("#/privacy", "shield", "Privacy Policy")));
  if (store.profile?.is_admin) page.append(h("div.list", li("ops-7k2q/", "shield", "Admin panel", "Only you can see this")));
  const out = h("button.btn.block.danger", icon("out"), "Log out");
  out.onclick = async () => { if (await confirmBox("Log out?", "You'll need your phone number and password to log in again.", "Log out", true)) { api.logout(); localStorage.removeItem("al_basics"); store.profile = null; go("#/login"); } };
  // delete my account: waits 7 days; logging in again within 7 days offers to recover it
  const del = h("button.linkbtn.small", { style: { color: "var(--red)", display: "block", margin: "14px auto 0" } }, "Delete my account");
  del.onclick = async () => {
    if (!(await confirmBox("Delete your account?", "Your account and all your data will be deleted after 7 days. If you log in again within 7 days, you can recover it.", "Delete account", true))) return;
    try { await api.rpc("request_account_delete"); toast("Account will be deleted in 7 days. Log in again before then to recover it.", "ok"); api.logout(); localStorage.removeItem("al_basics"); store.profile = null; go("#/login"); }
    catch (e) { toast(e.message, "bad"); }
  };
  page.append(out, del, h("p.center.small.faint.mt", "Amar Lifestyle · made by Musfiqur Rahman"));
}, { tab: "more" });

// ---------- share with friends: the phone's own share menu, with the link and a few lines on why
const PITCH = "Amar Lifestyle — a free app that keeps your day on track:\n✅ Daily routine with reminders before every task\n📝 Exam & deadline alerts that get stronger as the day comes\n৳ Track income and spending in one tap\n✨ An AI helper that plans with you (Bangla or English)\n🏅 Earn points, level up from Bronze to Diamond\nTry it 👇";
async function shareApp() {
  let code = null;
  try { code = await api.rpc("log_share", { p_channel: navigator.share ? "phone" : "menu" }); } catch { /* offline: share anyway */ }
  const url = api.SITE_URL + (code ? `?r=${code}` : "");
  if (navigator.share) {
    try { await navigator.share({ title: "Amar Lifestyle", text: PITCH, url }); toast("Thanks for sharing! 💚", "ok"); } catch { /* closed */ }
    return;
  }
  const msg = `${PITCH}\n${url}`, enc = encodeURIComponent;
  const log = ch => () => api.rpc("log_share", { p_channel: ch }).catch(() => {});
  sheet("Share the app", [h("p.hint", "Your link: ", h("b", url)),
    h("div.grid2", { style: { gap: "8px" } },
      h("a.btn", { href: `https://wa.me/?text=${enc(msg)}`, target: "_blank", rel: "noopener", onclick: log("whatsapp") }, "WhatsApp"),
      h("a.btn", { href: `https://www.facebook.com/sharer/sharer.php?u=${enc(url)}`, target: "_blank", rel: "noopener", onclick: log("facebook") }, "Facebook"),
      h("a.btn", { href: `fb-messenger://share/?link=${enc(url)}`, onclick: log("messenger") }, "Messenger"),
      h("a.btn", { href: `https://t.me/share/url?url=${enc(url)}&text=${enc(PITCH)}`, target: "_blank", rel: "noopener", onclick: log("telegram") }, "Telegram")),
    h("button.btn.primary.block.mt", { onclick: () => { navigator.clipboard?.writeText(msg).then(() => toast("Copied — paste it anywhere ✓", "ok")); log("copy")(); } }, "📋 Copy message + link")]);
}

// ---------- routine (repeats for 365 days)
route("routine", async page => {
  page.append(backbar("Repeating tasks", "#/week"));
  const rows = (await api.select("routines", "select=*&order=start_time")).filter(r => r.template !== "_removed");
  const templates = [...new Set(["Normal", "Exam", ...rows.map(r => r.template)])];
  const activeT = rows.find(r => r.active)?.template || "Normal";
  page.append(h("p.hint", "Set a task once and it appears on the chosen days for a whole year. Switch between routines any time."));
  const seg = h("div.seg", { style: { marginBottom: "14px" } }, templates.map(tp => h("button" + (tp === activeT ? ".on" : ""), {
    onclick: async () => {
      if (tp === activeT) return;
      if (!(await confirmBox(`Switch to “${tp}” routine?`, `Upcoming tasks from the “${activeT}” routine will be removed. Past tasks stay.`, "Switch"))) return;
      try {
        await api.update("routines", `template=eq.${encodeURIComponent(activeT)}`, { active: false });
        await api.update("routines", `template=eq.${encodeURIComponent(tp)}`, { active: true });
        await api.remove("tasks", `routine_id=not.is.null&status=eq.pending&start_at=gt.${new Date().toISOString()}`);
        await api.rpc("ensure_tasks", { p_from: todayStr(), p_to: addDays(todayStr(), 7) });
        toast(`“${tp}” routine is on ✓`, "ok"); rerender();
      } catch (e) { toast(e.message, "bad"); }
    } }, tp + " routine")));
  page.append(seg);
  const mine = rows.filter(r => r.template === activeT);
  if (!mine.length) page.append(h("div.card.empty", icon("routine"), h("p", `No tasks in the “${activeT}” routine yet.`), h("p.small", "Example: Study 9 PM, 2 hours, every day.")));
  mine.forEach(r => page.append(h("div.task", { style: { "--c": r.color || catColor(r.category) }, onclick: () => editRoutine(r, templates) }, h("div.grow",
    h("div.row.between", h("div.t", r.title), h("span.dp", Math.max(1, Math.round(catDp(r.category) * r.duration_min / 60)) + " DP")),
    h("div.meta", `${fmtHM(r.start_time.slice(0, 5))} · ${durLabel(r.duration_min)} · ${r.category}`),
    h("div.meta", r.days.length === 7 ? "Every day" : r.days.map(d => DAYS[d]).join(", "), ` · until ${fmtDate(r.ends_on, { day: "numeric", month: "short", year: "numeric" })}`)))));
  page.append(h("button.fab", { onclick: () => editRoutine(null, templates, activeT), "aria-label": "Add routine task" }, icon("plus")));
}, { tab: "more" });

export async function editRoutine(r, templates, activeT) {
  if (!templates) {
    const rows = (await api.select("routines", "select=template,active")).filter(x => x.template !== "_removed");
    templates = [...new Set(["Normal", "Exam", ...rows.map(x => x.template)])];
    activeT = rows.find(x => x.active)?.template || "Normal";
  }
  const students = await api.select("students", "select=id,name,color&active=eq.true&order=name").catch(() => []);
  const title = h("input.input", { value: r?.title || "", placeholder: "e.g. Tuition — Leon", maxlength: "80" });
  const cat = h("select.input", catNames().map(n => h("option", { value: n, selected: r?.category === n }, `${n} · ${catDp(n)} DP/hour`)));
  // connect this routine to one or more students (name in the routine can be anything)
  let linked = [r?.student_id, ...(r?.student_ids || [])].filter(Boolean);
  const stuBox = h("div.row.wrap", { style: { gap: "6px" } });
  const drawStu = () => stuBox.replaceChildren(...students.map(s => h("button.chip" + (linked.includes(s.id) ? ".on" : ""), { type: "button", onclick: () => { linked = linked.includes(s.id) ? linked.filter(x => x !== s.id) : [...linked, s.id]; drawStu(); } }, linked.includes(s.id) ? "✓ " : "", s.name)));
  drawStu();
  const stu = { get value() { return linked[0] || ""; } };
  const stuRow = h("label.f", h("span", "Connected students (attendance & fees)"), stuBox);
  const showStu = () => { stuRow.style.display = cat.value === "Tuition" && students.length ? "" : "none"; };
  cat.onchange = showStu; showStu();
  const start = h("input.input", { type: "time", value: r?.start_time?.slice(0, 5) || "20:00" });
  const dur = h("input.input", { type: "number", min: "5", max: "720", value: r?.duration_min || 60, inputmode: "numeric" });
  let days = r?.days ? [...r.days] : [0, 1, 2, 3, 4, 5, 6];
  const dayBox = h("div.days", [6, 0, 1, 2, 3, 4, 5].map(d => h("button" + (days.includes(d) ? ".on" : ""), { type: "button", onclick: e => { days = days.includes(d) ? days.filter(x => x !== d) : [...days, d]; e.target.classList.toggle("on"); } }, DAYS[d].slice(0, 2))));
  let color = r?.color || "";
  const colors = colorPicker(color, c => color = c, { allowNone: true });
  const tmpl = h("select.input", templates.map(tp => h("option", { selected: (r?.template || activeT) === tp }, tp)));
  return sheet(r ? "Edit routine task" : "Add routine task", [
    h("label.f", h("span", "Task"), title), h("div.grid2", h("label.f", h("span", "Category"), cat), stuRow),
    h("div.grid2", h("label.f", h("span", "Start"), start), h("label.f", h("span", "Minutes"), dur)),
    h("label.f", h("span", "Days"), dayBox), h("label.f", h("span", "Colour in week chart"), colors), h("label.f", h("span", "Routine"), tmpl),
    r ? h("p.hint", "Changes apply to upcoming days. Already-created tasks for today stay as they are.") : null,
  ], {
    actions: close => {
      const save = h("button.btn.primary", t("Save"));
      save.onclick = busy(save, async () => {
        if (!title.value.trim()) throw new Error("Write the task name.");
        if (!days.length) throw new Error("Pick at least one day.");
        if (cat.value === "Tuition" && !linked.length) throw new Error("Tuition needs a student tag. Pick the student first.");
        const m = Number(dur.value); if (!(m >= 5 && m <= 720)) throw new Error("Minutes must be 5 to 720.");
        const row = { title: title.value.trim(), category: cat.value, start_time: start.value, duration_min: m, days, color: color || null, template: tmpl.value, student_id: cat.value === "Tuition" ? linked[0] || null : null, student_ids: cat.value === "Tuition" ? linked.slice(1) : [] };
        if (r) {
          await api.update("routines", `id=eq.${r.id}`, row);
          await api.remove("tasks", `routine_id=eq.${r.id}&status=eq.pending&day=gt.${todayStr()}`);
        } else await api.insert("routines", { ...row, user_id: api.userId(), active: tmpl.value === (activeT || "Normal") });
        await api.rpc("ensure_tasks", { p_from: todayStr(), p_to: addDays(todayStr(), 7) });
        toast("Routine saved ✓", "ok"); close(true); rerender();
      });
      const b = [h("button.btn", { onclick: () => close(null) }, t("Cancel")), save];
      if (r) {
        const del = h("button.btn.danger", { "aria-label": "Delete" }, icon("trash"));
        del.onclick = busy(del, async () => {
          if (!(await confirmBox("Delete from ALL days?", `“${r.title}” will be removed from every day it repeats (${r.days.map(d => DAYS[d]).join(", ")}). To remove only one day, untick that day above and tap Save. Past days stay.`, "Delete all", true))) return;
          await api.remove("tasks", `routine_id=eq.${r.id}&status=eq.pending&start_at=gt.${new Date().toISOString()}`);
          await api.update("routines", `id=eq.${r.id}`, { active: false, template: "_removed" }); // kept hidden so Undo can bring it back
          import("./undo.js").then(U => U.record(`“${r.title}” deleted`, () => api.update("routines", `id=eq.${r.id}`, { active: true, template: r.template }), () => api.update("routines", `id=eq.${r.id}`, { active: false, template: "_removed" })));
          close(true); rerender();
        });
        b.unshift(del);
      }
      return b;
    },
  });
}

// ---------- calendar & countdowns
route("calendar", async (page, ym) => {
  const today = todayStr();
  const [y, m] = (ym || today.slice(0, 7)).split("-").map(Number);
  const first = new Date(y, m - 1, 1), daysIn = new Date(y, m, 0).getDate();
  const prev = `${new Date(y, m - 2, 1).getFullYear()}-${pad(new Date(y, m - 2, 1).getMonth() + 1)}`;
  const next = `${new Date(y, m, 1).getFullYear()}-${pad(new Date(y, m, 1).getMonth() + 1)}`;
  page.append(backbar("Calendar", "#/more", h("div.row", h("a.icon-btn", { href: `#/calendar/${prev}`, "aria-label": "Previous month" }, icon("back")), h("a.icon-btn", { href: `#/calendar/${next}`, "aria-label": "Next month" }, icon("chev")))));
  const events = await api.select("events", "select=*&order=date");
  const on = d => events.filter(e => e.date === d || (e.yearly && e.date.slice(5) === d.slice(5)));
  const grid = h("div", { style: { display: "grid", gridTemplateColumns: "repeat(7,1fr)", gap: "4px" } },
    [6, 0, 1, 2, 3, 4, 5].map(d => h("div.small.faint.center", DAYS[d].slice(0, 2))),
    [...Array((first.getDay() + 1) % 7)].map(() => h("div")),
    [...Array(daysIn)].map((_, i) => {
      const d = `${y}-${pad(m)}-${pad(i + 1)}`; const ev = on(d);
      return h("button", { style: { minHeight: "48px", borderRadius: "10px", border: "1px solid " + (d === today ? "var(--brand)" : "var(--line)"), background: ev.length ? "color-mix(in srgb, var(--amber) 12%, var(--card))" : "var(--card)", cursor: "pointer", padding: "4px" },
        onclick: () => ev.length ? sheet(fmtDate(d, { weekday: "long", day: "numeric", month: "long" }), h("div", ev.map(e => evRow(e)))) : addEvent(d) },
        h("div", { style: { fontWeight: d === today ? 700 : 500 } }, i + 1), ev.length ? h("div.small", ev.map(e => ({ birthday: "🎂", meeting: "🤝", countdown: "⏳", other: "📌", class: "🏫" })[e.kind]).join("")) : null);
    }));
  page.append(h("div.card", h("h3", new Date(y, m - 1, 1).toLocaleDateString("en-GB", { month: "long", year: "numeric" })), grid, h("p.hint.mt.mb0", "Tap an empty day to add something.")));
  const up = events.filter(e => e.date >= today || e.yearly).sort((a, b) => nextDate(a, today).localeCompare(nextDate(b, today))).slice(0, 15);
  page.append(h("div.section-title", h("h2", "Coming up")));
  page.append(up.length ? h("div.list", up.map(e => evRow(e, today))) : h("div.card.small.muted", "Nothing yet. Add an extra class, a birthday or a meeting."));
  page.append(h("button.fab", { onclick: () => addEvent(today), "aria-label": "Add event" }, icon("plus")));
}, { tab: "more" });
function nextDate(e, today) {
  if (!e.yearly) return e.date;
  let d = today.slice(0, 4) + e.date.slice(4);
  if (d < today) d = (Number(today.slice(0, 4)) + 1) + e.date.slice(4);
  return d;
}
function evRow(e, today = todayStr()) {
  const d = nextDate(e, today);
  const left = Math.round((new Date(d) - new Date(today)) / 864e5);
  return h("div.li", h("div.ic", { birthday: "🎂", meeting: "🤝", countdown: "⏳", other: "📌", class: "🏫" }[e.kind]),
    h("div.grow", h("b", e.title), h("div.small.muted", fmtDate(d, { day: "numeric", month: "short", year: "numeric" }), e.time ? " · " + fmtHM(e.time.slice(0, 5)) : "", e.yearly ? " · every year" : "")),
    h("span.badge" + (left <= 3 ? ".warn" : ""), left === 0 ? "Today" : left > 0 ? `${left}d` : "Past"),
    h("button.icon-btn", { "aria-label": "Delete", onclick: async ev => { ev.stopPropagation(); if (await confirmBox("Delete?", e.title, "Delete", true)) { await api.remove("events", `id=eq.${e.id}`); if (e.task_id) await api.remove("tasks", `id=eq.${e.task_id}&status=eq.pending`).catch(() => {}); [...document.querySelectorAll(".backdrop")].pop()?.remove(); rerender(); } } }, icon("trash")));
}
async function addEvent(day) {
  const students = await api.select("students", "select=id,name&active=eq.true&order=name").catch(() => []);
  const title = h("input.input", { placeholder: "e.g. Extra class — Physics" });
  let kind = "class";
  const date = h("input.input", { type: "date", value: day < todayStr() ? todayStr() : day });
  const time = h("input.input", { type: "time" });
  const mins = h("select.input", [30, 45, 60, 90, 120, 150, 180].map(m => h("option", { value: m, selected: m === 60 }, durLabel(m))));
  const cats = catNames();
  const cat = h("select.input", cats.map(n => h("option", { value: n, selected: n === "Tuition" }, `${n} · ${catDp(n)} DP/hour`)));
  const stu = h("select.input", h("option", { value: "" }, "— none —"), students.map(x => h("option", { value: x.id }, x.name)));
  const yearly = h("input", { type: "checkbox", checked: false, id: "yr" });
  const classBox = h("div", h("div.grid2", h("label.f", h("span", "Length"), mins), h("label.f", h("span", "Category"), cat)),
    students.length ? h("label.f", h("span", "Student (optional — attendance is added when done)"), stu) : null,
    h("p.hint", "এই ক্লাসটা ওই দিনের টাস্ক হিসেবে Today-তে আসবে — DP আর নোটিফিকেশন সহ।"));
  const yrRow = h("label.check", { for: "yr" }, yearly, h("span", "Repeat every year"));
  const show = () => { classBox.style.display = kind === "class" ? "" : "none"; yrRow.style.display = kind === "class" ? "none" : ""; title.placeholder = { class: "e.g. Extra class — Physics", birthday: "e.g. Ammu's birthday", meeting: "e.g. Club meeting", other: "e.g. Form fill-up" }[kind]; };
  const seg = h("div.seg", [["class", "🏫 Extra class"], ["birthday", "🎂 Birthday"], ["meeting", "🤝 Meeting"], ["other", "📌 Other"]].map(([k, l]) => h("button" + (k === kind ? ".on" : ""), { type: "button", style: { fontSize: "12.5px" }, onclick: e => { kind = k; yearly.checked = k === "birthday"; seg.querySelectorAll("button").forEach(b => b.classList.toggle("on", b === e.currentTarget)); show(); } }, l)));
  show();
  return sheet("Add to calendar", [h("label.f", h("span", "Type"), seg), h("label.f", h("span", "Title"), title),
    h("div.grid2", h("label.f", h("span", "Date"), date), h("label.f", h("span", "Time"), time)),
    classBox, yrRow], {
    actions: close => { const s = h("button.btn.primary", t("Save")); s.onclick = busy(s, async () => {
      if (!title.value.trim()) throw new Error("Write a title.");
      let task_id = null;
      if (kind === "class") {
        if (!time.value) throw new Error("Pick the start time.");
        if (date.value < todayStr()) throw new Error("Pick today or a later day.");
        const st = new Date(`${date.value}T${time.value}:00+06:00`), en = new Date(st.getTime() + Number(mins.value) * 60000);
        if (st < new Date()) throw new Error("This time has already passed.");
        task_id = await api.rpc("add_task", { p_title: title.value.trim(), p_category: cat.value, p_start: st.toISOString(), p_end: en.toISOString(), p_pinned: false, p_student: stu.value || null });
      }
      await api.insert("events", { user_id: api.userId(), title: title.value.trim(), kind, date: date.value, time: time.value || null, yearly: kind !== "class" && yearly.checked, task_id: typeof task_id === "string" ? task_id : null });
      toast(kind === "class" ? "Extra class added — it will show in Today on that day ✓" : "Saved ✓", "ok"); close(true); rerender(); });
      return [h("button.btn", { onclick: () => close(null) }, t("Cancel")), s]; },
  });
}

// ---------- goals: year → month → week
route("goals", async page => {
  page.append(backbar(t("Goals")));
  const goals = await api.select("goals", "select=*&order=created_at");
  page.append(h("p.hint", "Break a big goal into small steps: a year goal → month goals → week goals."));
  const tree = parent => goals.filter(g => g.parent_id === parent);
  const row = (g, depth) => h("div", h("div.li", { style: { paddingLeft: 14 + depth * 22 + "px" } },
    h("input", { type: "checkbox", checked: g.done, style: { width: "22px", height: "22px", accentColor: "var(--brand)" }, "aria-label": "Done", onchange: async e => { await api.update("goals", `id=eq.${g.id}`, { done: e.target.checked }); } }),
    h("div.grow", h("b", { style: { textDecoration: g.done ? "line-through" : "" } }, g.title), h("div.small.muted", `${g.span} · ${g.period}`)),
    g.span !== "week" ? h("button.btn.small", { onclick: () => addGoal(g) }, icon("plus"), g.span === "year" ? "Month" : "Week") : null,
    h("button.icon-btn", { "aria-label": "Delete", onclick: async () => { if (await confirmBox("Delete goal?", "Smaller goals under it are deleted too.", "Delete", true)) { await api.remove("goals", `id=eq.${g.id}`); rerender(); } } }, icon("trash"))),
    tree(g.id).map(c => row(c, depth + 1)));
  const top = tree(null);
  page.append(top.length ? h("div.list", top.map(g => row(g, 0))) : h("div.card.empty", icon("goal"), h("p", "No goals yet.")));
  page.append(h("button.btn.primary.block", { onclick: () => addGoal(null) }, icon("plus"), "Add a year goal"));
}, { tab: "more" });
function addGoal(parent) {
  const span = parent ? (parent.span === "year" ? "month" : "week") : "year";
  const now = todayStr();
  const wk = (() => { const d = new Date(now); const j = new Date(d.getFullYear(), 0, 1); return `${d.getFullYear()}-W${pad(Math.ceil(((d - j) / 864e5 + j.getDay() + 1) / 7))}`; })();
  const period = h("input.input", { value: span === "year" ? now.slice(0, 4) : span === "month" ? now.slice(0, 7) : wk });
  const title = h("input.input", { placeholder: span === "year" ? "e.g. CGPA 3.75" : span === "month" ? "e.g. Finish Circuit chapter 1–3" : "e.g. Solve 40 problems" });
  sheet(`Add ${span} goal`, [parent ? h("p.hint", "Under: " + parent.title) : null, h("label.f", h("span", "Goal"), title), h("label.f", h("span", span === "year" ? "Year" : span === "month" ? "Month (YYYY-MM)" : "Week"), period)], {
    actions: close => { const s = h("button.btn.primary", t("Save")); s.onclick = busy(s, async () => {
      if (!title.value.trim()) throw new Error("Write the goal.");
      await api.insert("goals", { user_id: api.userId(), title: title.value.trim(), span, parent_id: parent?.id || null, period: period.value }); close(true); rerender(); });
      return [h("button.btn", { onclick: () => close(null) }, t("Cancel")), s]; },
  });
}

// ---------- settings (each section folds open on tap)
function fold(ic, title, sub, body) {
  return h("details.fold", h("summary", h("span.ic", icon(ic)), h("span.grow", h("div", title), sub ? h("div.small.muted", { style: { fontWeight: 400 } }, sub) : null), icon("chev", "chev")), h("div.fold-body", body));
}
route("settings", async (page, open) => {
  page.append(backbar(t("Settings")));
  // look of the app: Black (lime) or the classic Blue — saved on this phone
  const skin = api.LS.get("al_skin") || "black";
  page.append(h("div.card", { style: { display: "flex", alignItems: "center", gap: "10px", marginBottom: "10px" } },
    h("div.grow", h("b", "Theme"), h("div.small.muted", "How the app looks")),
    ...[["blue", "Blue"], ["black", "Black"]].map(([k, l]) => h("button.chip" + (skin === k ? ".on" : ""), { type: "button", onclick: () => { api.LS.set("al_skin", k); document.documentElement.dataset.skin = k; rerender(); } }, l))));
  const p = store.profile;
  const name = h("input.input", { value: p.name });
  const sleep = h("input.input", { type: "time", value: p.sleep_time.slice(0, 5) });
  const sv = h("button.btn.primary.block", t("Save"));
  sv.onclick = busy(sv, async () => { await api.update("profiles", `id=eq.${p.id}`, { name: name.value.trim() || p.name, sleep_time: sleep.value, occupation: occ[0] || null, roles: occ.slice(0, 2), religion: rel, gender: gen }); await loadBasics(); api.LS.del?.("al_tt_tabs"); toast("Profile saved ✓", "ok"); rerender(); });
  let occ = myRoles(p);
  const occBox = occupationPicker(occ, k => occ = k);
  let rel = p.religion || null, gen = p.gender || null;
  const relBox = religionPicker(rel, k => rel = k);
  const genBox = genderPicker(gen, k => gen = k);
  page.append(fold("me", "Profile", p.name + (role() ? " · " + role().label : "") + (RELIGIONS[p.religion] ? " · " + RELIGIONS[p.religion].split(" · ")[0] : ""), [h("label.f", h("span", "Name"), name),
    h("label.f", h("span", "Gender"), genBox),
    h("label.f", h("span", "What do you do? (change any time)"), occBox),
    h("label.f", h("span", "Religion (change any time · Muslim → prayer times)"), relBox),
    h("label.f", h("span", "Bedtime (night report comes 30 min before)"), sleep),
    h("p.small.muted", `Phone: ${p.phone} · Email: ${p.email}`), sv]));
  if (open === "profile") { const f = page.querySelector("details.fold"); if (f) { f.open = true; setTimeout(() => f.scrollIntoView({ block: "start", behavior: "smooth" }), 50); } }

  const seg = (opts, cur, on) => { const s = h("div.seg", opts.map(([v, l]) => h("button" + (v === cur ? ".on" : ""), { type: "button", onclick: async e => { s.querySelectorAll("button").forEach(b => b.classList.toggle("on", b === e.target)); await on(v); } }, l))); return s; };
  page.append(fold("globe", "Language", "English / বাংলা", [
    h("label.f.mb0", h("span", "Language"), seg([["en", "English"], ["bn", "বাংলা"]], p.lang, async v => { await api.update("profiles", `id=eq.${p.id}`, { lang: v }); api.LS.set("al_lang", v); p.lang = v; rerender(); }))]));

  const hasPin = await api.rpc("has_pin");
  const pinBtn = h("button.btn.block", icon("shield"), hasPin ? "Change PIN" : "Set PIN");
  pinBtn.onclick = busy(pinBtn, async () => {
    let old = null;
    if (hasPin) { old = await askPin("Enter your current PIN"); if (!old) return; }
    const n1 = await askPin("Choose a new 4-digit PIN"); if (!n1) return;
    const n2 = await askPin("Type the new PIN again"); if (!n2) return;
    if (n1 !== n2) throw new Error("PINs didn't match. Try again.");
    await api.rpc("set_pin", { p_new: n1, p_old: old }); toast("PIN saved ✓", "ok"); rerender();
  });
  const forgotPin = h("button.linkbtn.small", "Forgot PIN?");
  forgotPin.onclick = () => sheet("Forgot PIN", close => codeResetForm("pin", null, () => { close(); rerender(); }));
  page.append(fold("shield", "PIN", hasPin ? "PIN is set" : "Not set yet", [h("p.hint", "Needed to edit money entries, open the full tuition sheet, download a backup and make reports. Adding new money or students never needs it."), pinBtn, hasPin ? h("div.center", forgotPin) : null]));

  // nobody can see anyone else's points or profile, so there is nothing to hide here

  const catName = h("input.input", { placeholder: "e.g. Coding" });
  const catDpIn = h("input.input", { type: "number", min: "1", max: "50", value: store.cfg.custom_category_dp ?? 5, inputmode: "numeric", style: { width: "90px" }, "aria-label": "DP per hour" });
  const why = h("p.small.muted.mb0");
  const aiDp = h("button.btn.small", "🤖 AI suggest");
  aiDp.onclick = busy(aiDp, async () => { if (!catName.value.trim()) throw new Error("Write a name first."); why.textContent = "Thinking…"; const r = await api.ai("dp", { name: catName.value.trim() }); catDpIn.value = r.dp; why.textContent = `AI: ${r.dp} DP/hour — ${r.reason}`; });
  let ccol = PALETTE[4];
  const cbox = colorPicker(ccol, c => ccol = c);
  const addCat = h("button.btn.block", icon("plus"), "Add category");
  addCat.onclick = busy(addCat, async () => { if (!catName.value.trim()) throw new Error("Write a name."); await api.insert("user_categories", { user_id: p.id, name: catName.value.trim(), color: ccol, dp: Math.min(50, Math.max(1, Number(catDpIn.value) || 5)) }); await loadBasics(); toast("Category added ✓", "ok"); rerender(); });
  page.append(fold("flag", "Task categories", `${catNames().length} categories`, [
    h("div.small", catNames().map(n => h("div.row.between", { style: { padding: "5px 0" } }, h("span", h("i", { style: { display: "inline-block", width: "10px", height: "10px", borderRadius: "3px", background: catColor(n), marginRight: "8px" } }), n), h("span.muted", `${catDp(n)} DP/hour`)))),
    h("label.f.mt", h("span", "New category"), catName),
    h("label.f", h("span", "DP per hour (harder work = more DP)"), h("div.row", catDpIn, aiDp)), why, cbox, h("div.mt", addCat)]));

  page.append(...await alertFolds(p));
  const exp = h("button.btn.block", icon("download"), "Download my data (backup)");
  exp.onclick = busy(exp, async () => {
    const { pinGate } = await import("./pin.js"); if (!(await pinGate("backup", "Enter PIN"))) return;
    const tables = ["profiles", "student_chapters", "tasks", "routines", "dp_ledger", "finance_entries", "finance_history", "budgets", "recurring_costs", "dues", "savings_goals", "students", "attendance", "tuition_payments", "life_logs", "bad_habits", "habit_logs", "events", "goals", "reports"];
    const out = {};
    for (const tb of tables) out[tb] = await api.select(tb, "select=*");
    if (out.profiles?.[0]) delete out.profiles[0].pin_hash;
    const a = h("a", { download: `amar-lifestyle-backup-${todayStr()}.json`, href: URL.createObjectURL(new Blob([JSON.stringify(out, null, 2)], { type: "application/json" })) });
    a.click(); toast("Backup downloaded ✓", "ok");
  });
  exp.textContent = "Data file (JSON, for importing later)"; exp.className = "btn small ghost block";
  const pdf = h("a.btn.primary.block", { href: "#/summary/all" }, icon("download"), "Full history — PDF");
  page.append(fold("download", "Backup", "Your full history as a PDF", [h("p.hint", "Everything in one PDF. Your data is also backed up daily."), pdf, h("div", { style: { marginTop: "8px" } }, exp)]));
  page.append(await claudeFold());
}, { tab: "more" });

// ---------- connect your own Claude (or any MCP app) to your own account
const MCP_URL = `${api.SB_URL}/functions/v1/mcp`;
const copyBtn = (text, label = "Copy") => h("button.btn.small", { type: "button", onclick: () => navigator.clipboard?.writeText(text).then(() => toast("Copied ✓", "ok"), () => toast("Couldn't copy — select and copy it", "bad")) }, icon("copy"), label);
async function claudeFold() {
  let keys = [];
  try { keys = await api.select("mcp_tokens", "select=id,name,hint,created_at,last_used,revoked&order=created_at.desc"); } catch { /* offline */ }
  const live = keys.filter(k => !k.revoked);
  const box = h("div");
  const newKey = h("div");
  const make = h("button.btn.primary.block", { type: "button" }, icon("plus"), "Create a key");
  make.onclick = busy(make, async () => {
    const k = await api.rpc("create_mcp_token", { p_name: "Claude" });
    const withKey = `${MCP_URL}?key=${k}`;
    newKey.replaceChildren(h("div.card", { style: { borderColor: "color-mix(in srgb, var(--amber) 50%, transparent)", marginTop: "10px" } },
      h("b", "Your key — copy it now, it is shown only once"),
      h("div.code-box", k), h("div.row", { style: { gap: "8px", marginTop: "6px" } }, copyBtn(k, "Copy key"), copyBtn(withKey, "Copy link with key")),
      h("p.small.muted.keep", { style: { marginTop: "8px" } }, "Anyone with this key can use your account through Claude. Don't share it. If it leaks, turn it off below.")));
    const list = await api.select("mcp_tokens", "select=id,name,hint,created_at,last_used,revoked&order=created_at.desc").catch(() => []);
    drawList(list.filter(x => !x.revoked));
  });
  const listBox = h("div");
  const drawList = rows => listBox.replaceChildren(rows.length ? h("div.list", { style: { marginTop: "10px" } }, rows.map(k => {
    const off = h("button.btn.small", { type: "button" }, "Turn off");
    off.onclick = busy(off, async () => { if (!(await confirmBox("Turn off this key?", "Claude will lose access with it.", "Turn off", true))) return; await api.update("mcp_tokens", `id=eq.${k.id}`, { revoked: true }); toast("Key turned off", "ok"); rerender(); });
    return h("div.li", h("div.ic", icon("lock")), h("div.grow", h("b", `${k.name} · …${k.hint || ""}`), h("div.small.muted", `Made ${fmtDate(k.created_at.slice(0, 10))} · ${k.last_used ? "last used " + fmtDate(k.last_used.slice(0, 10)) : "not used yet"}`)), off);
  })) : null);
  drawList(live);
  box.append(
    h("p.small.keep", "Let your own Claude read and update your Amar Lifestyle — tasks, routine, exams, syllabus, money, notes and more. It works only on your account and follows the same rules as the app (locked months stay locked, DP only by marking, money edits need your PIN)."),
    h("ol.small.keep.steps", { style: { paddingLeft: "18px", lineHeight: "1.7", margin: "8px 0" } },
      h("li", "Tap ", h("b", "Create a key"), " below and copy it."),
      h("li", "In Claude: ", h("b", "Customize → Connectors → + Add → Add custom connector"), "."),
      h("li", "Name: ", h("b", "Amar Lifestyle"), ". URL: the server address below."),
      h("li", "Under ", h("b", "Request headers"), " add ", h("code", "Authorization"), " = ", h("code", "Bearer YOUR_KEY"), ". (If your app has no headers box, paste the ", h("b", "link with key"), " as the URL instead.)"),
      h("li", "In a chat, tap ", h("b", "+ → Connectors"), " and turn Amar Lifestyle on. Then ask e.g. “আজ আমার কী কী টাস্ক?”")),
    h("div.small.muted", "Server address"), h("div.code-box", MCP_URL), h("div", { style: { margin: "6px 0 12px" } }, copyBtn(MCP_URL, "Copy address")),
    make, newKey, listBox,
    h("p.small.muted.keep", { style: { marginTop: "10px" } }, "Claude can't change your PIN or password, delete your account, or wipe your data. Works with any app that supports MCP connectors."));
  return fold("spark", "Connect to Claude", live.length ? `${live.length} key${live.length > 1 ? "s" : ""} on` : "Use your own Claude with your data", [box]);
}

// ---------- about us
export function aboutContent() {
  const cred = (ic, txt) => h("div.cred", icon(ic), h("span", txt));
  return h("div.grid-wide",
    h("div.card", { style: { padding: 0, overflow: "hidden" } },
      h("div.founder", h("img", { src: "assets/founder.jpg", alt: "Musfiqur Rahman", loading: "lazy" })),
      h("div", { style: { padding: "14px" } },
        h("h2", { style: { fontSize: "20px", margin: "0 0 2px" } }, "Musfiqur Rahman"),
        h("div.muted", "Founder & CEO, Amar Lifestyle"),
        h("p", { style: { margin: "10px 0" } }, "By profession, a future engineer. By passion, a teacher and mentor. By hobby, a filmmaker and storyteller."),
        cred("shield", "Ex Officer Cadet, Bangladesh Marine Academy (60th Batch)"),
        cred("student", "IoT & Robotics Engineering student, University of Frontier Technology, Bangladesh"),
        cred("book", "Physics & Biology Instructor, The Sun Academy"))),
    h("div",
      h("div.card",
        h("h3", "Why I built Amar Lifestyle"),
        h("p", "At Bangladesh Marine Academy, I learned what real discipline means: every minute planned and every task done on time. During my admission journey, I learned self-discipline: keeping a routine even when no one is watching. Together, these gave me almost two years of a disciplined life."),
        h("p", "But after I got into university, I struggled to keep my own routine and schedule. To solve that problem, I brought everything I had learned under one roof and built Amar Lifestyle."),
        h("p.mb0", "I use it every day myself, and now I'm making it free for everyone. Because whoever leads a disciplined life can achieve whatever they want in life.")),
      h("div.list",
        h("a.li", { href: "https://www.facebook.com/engrmusfiqur", target: "_blank", rel: "noopener" }, h("div.ic", icon("fb")), h("div.grow", h("b", "Facebook"), h("div.small.muted", "facebook.com/engrmusfiqur")), icon("chev", "chev")),
        h("a.li", { href: "https://www.facebook.com/rimonvideos", target: "_blank", rel: "noopener" }, h("div.ic", icon("video")), h("div.grow", h("b", "Rimon Videos"), h("div.small.muted", "facebook.com/rimonvideos")), icon("chev", "chev")))));
}
route("about", page => {
  page.append(h("header.topbar", h("div.row", h("a.icon-btn", { href: api.getSession() ? "#/more" : "#/home", "aria-label": "Back" }, icon("back")), h("h1", t("About Us")))));
  page.append(aboutContent());
  if (api.getSession()) page.append(messageAdminCard());
}, { public: true });

// complaint, idea or anything — goes straight to the admin panel; the reply comes to 🔔 Alerts
export function reportProblem() {
  sheet("Report a problem", [messageAdminCard("bug", true)], { actions: close => [h("button.btn.block", { onclick: () => close() }, "Close")] });
}
function messageAdminCard(start = "message", bare = false) {
  let kind = start;
  const K = [["message", "Message"], ["complaint", "Complaint"], ["idea", "Idea"], ["bug", "Problem"]];
  const seg = h("div.row.wrap", { style: { gap: "6px" } });
  const draw = () => seg.replaceChildren(...K.map(([k, l]) => h("button.chip" + (k === kind ? ".on" : ""), { type: "button", onclick: () => { kind = k; draw(); } }, l)));
  draw();
  const txt = h("textarea.input", { placeholder: start === "bug" ? "What went wrong? Where in the app, and what did you tap? (e.g. Money → Add: the Save button does nothing)" : "Write to the admin…", maxlength: "2000", style: { minHeight: "96px", marginTop: "8px" } });
  const send = h("button.btn.primary.block", { style: { marginTop: "8px" } }, "Send");
  send.onclick = busy(send, async () => {
    // for problems the admin also gets the phone / browser and the page, so it can be found and fixed
    const ua = navigator.userAgent, dev = /android/i.test(ua) ? "Android" : /iphone|ipad/i.test(ua) ? "iPhone/iPad" : "Computer";
    const br = /edg\//i.test(ua) ? "Edge" : /samsungbrowser/i.test(ua) ? "Samsung Internet" : /crios|chrome/i.test(ua) ? "Chrome" : /safari/i.test(ua) ? "Safari" : /firefox/i.test(ua) ? "Firefox" : "Browser";
    const info = ["bug", "complaint"].includes(kind) && txt.value.trim().length > 1 ? `\n\n— ${dev} · ${br}${matchMedia("(display-mode: standalone)").matches ? " · Home Screen app" : ""} · ${innerWidth}×${innerHeight} · ${navigator.onLine ? "online" : "offline"}` : "";
    await api.rpc("send_admin_message", { p_body: txt.value.trim() + info, p_kind: kind });
    txt.value = ""; toast("Sent ✓ — the reply comes to 🔔 Alerts", "ok");
    if (bare) [...document.querySelectorAll(".backdrop")].pop()?.click();
  });
  if (bare) return h("div", h("p.hint", "Goes straight to the admin. Your phone type is added so it's easier to fix. The reply comes to 🔔 Alerts."), seg, txt, send);
  return h("div.card.mt", { id: "msg-admin" }, h("h3", "✉️ Message the admin"), h("p.hint", "Problems, complaints, ideas, anything — goes straight to the admin."), seg, txt, send);
}

// ---------- download / install
route("download", async page => {
  page.append(backbar("Get the app"));
  let hasApk = false;
  try { const r = await fetch(api.apkUrl(), { method: "HEAD" }); hasApk = r.ok; } catch {}
  page.append(h("div.card", h("h3", "📱 Add to your phone's home screen"), h("p.hint", "Works on every phone, opens like an app and works offline."),
    h("ol.small", { style: { paddingLeft: "18px", margin: 0 } },
      h("li", h("b", "Android (Chrome): "), "tap ⋮ → “Add to Home screen” / “Install app”."),
      h("li", h("b", "iPhone / iPad (Safari): "), "tap Share ⬆ → “Add to Home Screen”."))));
  page.append(h("div.card", h("h3", "🗂️ Today's tasks — home screen widget"), h("p.hint", "A separate small icon on your home screen that opens straight to today's task list — big, simple, with what's running now and what's next."),
    h("a.btn.primary.block", { href: "tasks/" }, "Open it → then add to Home Screen"),
    h("p.small.muted.mb0", { style: { marginTop: "8px" } }, "Android: long-press the Amar Lifestyle icon → “Today's tasks” also works.")));
  page.append(h("div.card", h("h3", "🤖 Download for Android"),
    hasApk ? [h("p.hint", "The Android app adds Focus Mode and reminders without internet."), h("a.btn.primary.block", { href: api.apkUrl(), download: "amar-lifestyle.apk" }, icon("download"), "Download APK")]
      : h("p.hint.mb0", "Coming soon. The Android app will add Focus Mode and reminders without internet.")));
}, { tab: "more" });

// ---------- reports
route("reports", async page => {
  page.append(backbar(t("Reports"), "#/more"));
  const list = await api.select("reports", "select=id,title,period_start,period_end,created_at&order=created_at.desc");
  const today = todayStr();
  const thisM = today.slice(0, 7) + "-01";
  const lastM = (() => { const [y, m] = today.split("-").map(Number); const d = new Date(y, m - 2, 1); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-01`; })();
  const endOf = s => { const [y, m] = s.split("-").map(Number); return `${y}-${pad(m)}-${pad(new Date(y, m, 0).getDate())}`; };
  const from = h("input.input", { type: "date", value: thisM }), to = h("input.input", { type: "date", value: today, max: today });
  const quick = h("div.seg", [["This month", thisM, today], ["Last month", lastM, endOf(lastM)]].map(([l, a, b]) => h("button", { type: "button", onclick: e => { from.value = a; to.value = b; quick.querySelectorAll("button").forEach(x => x.classList.toggle("on", x === e.target)); } }, l)));
  const make = h("button.btn.primary.block", icon("report"), "Make report");
  make.onclick = busy(make, async () => {
    const pin = await askPin("Enter your PIN to make a report."); if (!pin) return;
    const title = `Report ${fmtDate(from.value, { day: "numeric", month: "short", year: "numeric" })} – ${fmtDate(to.value, { day: "numeric", month: "short", year: "numeric" })}`;
    const id = await api.rpc("create_report", { p_title: title, p_start: from.value, p_end: to.value, p_pin: pin });
    go(`#/report/${id}`);
  });
  page.append(h("div.list",
    h("a.li", { href: "#/summary" }, h("div.ic", "🗓️"), h("div.grow", h("b", "Month summary"), h("div.small.muted", "Any month · PDF")), icon("chev", "chev")),
    h("a.li", { href: "#/weekreport" }, h("div.ic", "📊"), h("div.grow", h("b", "This week"), h("div.small.muted", "Last 7 days + AI plan")), icon("chev", "chev")),
    h("a.li", { href: "#/summary/all" }, h("div.ic", "📚"), h("div.grow", h("b", "Full history (PDF)"), h("div.small.muted", "Everything since you started")), icon("chev", "chev"))));
  page.append(h("div.card", h("h3", "New report"), h("p.hint", "Includes income, expenses (with every edit shown), tasks and DP. Each report has its own ID and a QR code anyone can scan to check it's real."),
    quick, h("div.grid2.mt", h("label.f", h("span", "From"), from), h("label.f", h("span", "To"), to)), make));
  if (list.length) page.append(h("div.section-title", h("h2", "My reports")), h("div.list", list.map(r => {
    const del = h("button.icon-btn", { "aria-label": "Delete report", title: "Delete" }, icon("trash"));
    del.onclick = busy(del, async ev => { ev?.preventDefault?.(); ev?.stopPropagation?.(); if (!(await confirmBox("Delete report?", r.title + " — it can no longer be verified.", "Delete", true))) return; await api.remove("reports", `id=eq.${r.id}`); toast("Deleted", "ok"); rerender(); });
    return h("div.li", h("a.row.grow", { href: `#/report/${r.id}`, style: { gap: "12px", color: "inherit", minWidth: 0 } }, h("div.ic", icon("report")), h("div.grow", { style: { minWidth: 0 } }, h("b", r.title), h("div.small.muted", "Made " + new Date(r.created_at).toLocaleString("en-GB")))), del);
  })));
}, { tab: "more" });

export function reportView(rep, verifyMode = false, extra = {}) {
  const s = rep.snapshot;
  const verifyUrl = `${api.SITE_URL}#/verify/${rep.id}`;
  const qr = `https://api.qrserver.com/v1/create-qr-code/?size=180x180&margin=0&data=${encodeURIComponent(verifyUrl)}`;
  const edited = s.entries.filter(e => e.edits > 0);
  const gen = new Date(rep.created_at);
  const kpi = (label, value, tone) => h("div.rp-kpi", h("div.rp-kl", label), h("div.rp-kv" + (tone ? "." + tone : ""), value));
  return h("div.report",
    h("div.rp-head",
      h("div", h("img", { src: "assets/logo-light.png", alt: "Amar Lifestyle", style: { width: "170px", display: "block" } }),
        h("div.rp-title", rep.title), h("div.rp-sub", "Official activity & finance statement")),
      h("div.rp-qr", h("img", { src: qr, alt: "QR code to verify this report", width: 96, height: 96 }), h("div", "Scan to verify"))),
    h("div.rp-meta",
      h("div", h("span", "Prepared for"), h("b", s.name)),
      h("div", h("span", "Report ID"), h("b", String(rep.id).slice(0, 8).toUpperCase())),
      h("div", h("span", "Issued"), h("b", gen.toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" })))),
    verifyMode ? h("div.rp-verified", "✓ Verified — this report matches the original saved in Amar Lifestyle.") :
    h("div.rp-kpis", { "data-sec": "summary" },
      kpi("Total income", tk(s.income), "pos"), kpi("Total expense", tk(s.expense), "neg"), kpi("Net saved", tk(s.income - s.expense), s.income - s.expense >= 0 ? "pos" : "neg"),
      kpi("Tasks done", `${s.tasks_done} / ${s.tasks_total}`), kpi("DP earned", String(s.dp)), kpi("Edited entries", String(edited.length))),
    h("div", { "data-sec": "money" }, h("h4.rp-h", "Money entries"),
    h("table.rp-table", h("thead", h("tr", h("th", "Date"), h("th", "Type"), h("th", "Category / note"), h("th", { style: { textAlign: "right" } }, "Amount"))),
      h("tbody", s.entries.length ? s.entries.map(e => h("tr",
        h("td", fmtDate(e.date, { day: "numeric", month: "short" })), h("td", h("span.rp-tag." + (e.kind === "income" ? "pos" : "neg"), e.kind === "income" ? "Income" : "Expense")),
        h("td", e.category, e.note ? ` — ${e.note}` : "",
          e.edits > 0 ? h("div.edited", `${e.admin_edited ? "Special edit (approved by Admin)" : "Edited"}: originally ${tk(e.original)}, ${e.edits} edit${e.edits > 1 ? "s" : ""}${e.last_edit ? ", last on " + new Date(e.last_edit).toLocaleDateString("en-GB") : ""}`) : null),
        h("td", { style: { textAlign: "right", whiteSpace: "nowrap", fontWeight: 600 } }, (e.kind === "income" ? "+" : "−") + tk(e.amount), e.edits > 0 ? " *" : ""))) : h("tr", h("td", { colspan: "4", style: { textAlign: "center", color: "#777" } }, "No entries in this period.")))),
    edited.length ? h("div.rp-note", "* Edited after it was first entered. Full edit history is kept in Amar Lifestyle and cannot be changed.") : null),
    Object.keys(s.hours || {}).length ? h("div", { "data-sec": "time" }, h("h4.rp-h", "Time spent (completed tasks)"),
      h("table.rp-table", h("tbody", Object.entries(s.hours).map(([c, v]) => h("tr", h("td", c), h("td", { style: { textAlign: "right", fontWeight: 600 } }, v + " hours"))))) ) : null,
    extra.routine?.length ? h("div", { "data-sec": "routine" }, h("h4.rp-h", "Routine — tasks"),
      h("table.rp-table", h("thead", h("tr", h("th", "Date"), h("th", "Task"), h("th", "Category"), h("th", { style: { textAlign: "right" } }, "Status"))),
        h("tbody", extra.routine.map(t => h("tr", h("td", fmtDate(t.day, { day: "numeric", month: "short" })), h("td", t.title), h("td", t.category || ""),
          h("td", { style: { textAlign: "right" } }, h("span.rp-tag." + (/completed/.test(t.status) ? "pos" : "neg"), t.status === "completed" ? "Done" : t.status === "late_completed" ? "Done late" : t.status === "pending" ? "Open" : "Missed"))))))) : null,
    extra.attend?.length ? h("div", { "data-sec": "attend" }, h("h4.rp-h", "University class attendance"),
      h("table.rp-table", h("thead", h("tr", h("th", "Course"), h("th", "Attended"), h("th", "Classes"), h("th", { style: { textAlign: "right" } }, "Rate"))),
        h("tbody", extra.attend.map(a => h("tr", h("td", a.code), h("td", String(a.got)), h("td", String(a.all)), h("td", { style: { textAlign: "right", fontWeight: 600 } }, Math.round(100 * a.got / a.all) + "%")))))) : null,
    extra.syllabus?.length ? h("div", { "data-sec": "syllabus" }, h("h4.rp-h", "Syllabus progress"),
      h("table.rp-table", h("thead", h("tr", h("th", "Subject"), h("th", "Chapters done"), h("th", { style: { textAlign: "right" } }, "Progress"))),
        h("tbody", extra.syllabus.map(x => h("tr", h("td", x.name), h("td", `${x.done} / ${x.all}`), h("td", { style: { textAlign: "right", fontWeight: 600 } }, Math.round(100 * x.done / Math.max(1, x.all)) + "%")))))) : null,
    h("div.rp-foot", h("div.rp-sign", h("div.rp-script", "Musfiqur Rahman"), h("div.rp-line"), h("div.rp-role", "Founder & CEO, Amar Lifestyle"))),
    h("div.rp-bottom", h("span", "To check this report is genuine, scan the QR code above or open: " + verifyUrl)));
}

route("report", async (page, id) => {
  page.append(backbar("Report", "#/reports", h("button.btn.small.primary.noprint", { onclick: () => savePdf() }, icon("download"), "Save PDF")));
  const rows = await api.select("reports", `select=*&id=eq.${id}`);
  if (!rows.length) throw new Error("Report not found.");
  const rep = rows[0], from = rep.period_start, to = rep.period_end;
  const [tasks, chapters, subjects] = await Promise.all([
    from && to ? api.select("tasks", `select=day,title,category,status&day=gte.${from}&day=lte.${to}&is_timer=eq.false&order=day,start_at&limit=600`).catch(() => []) : [],
    api.select("syl_chapters", "select=subject_id,done_on").catch(() => []), api.select("syl_subjects", "select=id,name&order=sort").catch(() => [])]);
  const code = t => (/^([A-Z]{2,5})[ -]?(\d{3})\b/.exec(t.title || "") || [])[0];
  const att = {}; tasks.forEach(t => { const c = code(t); if (!c || t.status === "pending") return; const k = c.replace(/[ -]/, " "); (att[k] ||= { code: k, got: 0, all: 0 }).all++; if (/completed/.test(t.status)) att[k].got++; });
  const extra = { routine: tasks, attend: Object.values(att).sort((a, b) => a.code.localeCompare(b.code)),
    syllabus: subjects.map(x => { const c = chapters.filter(y => y.subject_id === x.id); return { name: x.name, all: c.length, done: c.filter(y => y.done_on).length }; }).filter(x => x.all) };
  const secs = [["summary", "Summary"], ["money", "Money"], ["time", "Time spent"], ["routine", "Routine"], ["attend", "Attendance"], ["syllabus", "Syllabus"]];
  const on = new Set(secs.map(x => x[0]));
  const view = reportView(rep, false, extra);
  const apply = () => view.querySelectorAll("[data-sec]").forEach(el => { el.style.display = on.has(el.dataset.sec) ? "" : "none"; });
  const chips = h("div.chips.noprint", { style: { margin: "6px 0 12px", flexWrap: "wrap" } }, secs.map(([k, l]) => {
    const c = h("button.chip.on", { type: "button" }, l);
    c.onclick = () => { on.has(k) ? on.delete(k) : on.add(k); c.classList.toggle("on", on.has(k)); apply(); };
    return c; }));
  page.append(h("p.hint.noprint", "Choose what to include, then tap “Save PDF” and pick “Save as PDF”."), chips, view);
  apply();
}, { tab: "more" });

route("verify", async (page, id) => {
  page.append(h("header.topbar.noprint", h("div.brandmark", (() => { const i = new Image(); i.src = "assets/icon-64.png"; i.width = 30; i.style.borderRadius = "8px"; i.alt = ""; return i; })(), h("span", "Amar ", h("b", "Lifestyle"))), h("span.small.muted", "Report check")));
  let rep = null;
  try {
    const r = await fetch(`${api.SB_URL}/rest/v1/rpc/verify_report`, { method: "POST", headers: { apikey: api.SB_KEY, "Content-Type": "application/json" }, body: JSON.stringify({ p_id: id }) });
    rep = r.ok ? await r.json() : null;
  } catch {}
  if (!rep) { page.append(h("div.card", { style: { borderColor: "var(--red)" } }, h("h2.bad", "✗ Not found"), h("p", "No report with this ID exists in Amar Lifestyle. The document may be fake or the link may be wrong."))); return; }
  page.append(h("p.hint.noprint", "Compare these numbers with the paper or PDF you have. If anything differs, the document was changed."), reportView(rep, true));
}, { public: true });

// phone notifications + Telegram — used in Settings and on the Notifications page
async function alertFolds(p) {
  // phone notifications
  const nt = { tasks: true, unlock: true, events: true, night: true, water: true, sleep: true, ...(p.notify || {}) };
  const pst = await api.pushState().catch(() => "unsupported");
  const nBody = [];
  if (pst === "on") {
    const test = h("button.btn.small", "Send a test");
    test.onclick = busy(test, async () => { const n = await api.pushTest(); toast(n ? "Test sent — check your notifications ✓" : "No phone found. Turn notifications off and on again.", n ? "ok" : "bad"); });
    const off = h("button.btn.small.danger", "Turn off on this phone");
    off.onclick = busy(off, async () => { await api.disablePush(); toast("Notifications off on this phone"); rerender(); });
    const nl = { tasks: "30 & 15 min before each task, at start, and every 30 min during study", unlock: "When Completed can be marked", events: "Meetings and birthdays", night: "Night report (30 min before bedtime)", water: "Drink water (11 AM, 2 PM, 5 PM)", sleep: "Bedtime — phone away" };
    nBody.push(h("p.hint.keep", "✅ On for this phone. They come even when the app is closed (internet needed)."),
      Object.entries(nl).map(([k, l]) => h("label.check", { style: { justifyContent: "space-between", alignItems: "center" } }, h("span", l),
        h("input", { type: "checkbox", checked: !!nt[k], onchange: async e => { nt[k] = e.target.checked; await api.update("profiles", `id=eq.${p.id}`, { notify: nt }); p.notify = nt; } }))),
      h("div.row", { style: { gap: "8px" } }, test, off));
  } else {
    const on = h("button.btn.primary.block", icon("bell"), "Turn on notifications");
    on.onclick = busy(on, async () => { await api.enablePush(); toast("Notifications on ✓", "ok"); await api.pushTest().catch(() => {}); rerender(); });
    nBody.push(h("p.hint.keep", pst === "blocked" ? "Notifications are blocked for this site. Allow them in your browser's site settings, then tap below."
      : pst === "unsupported" ? "On iPhone/iPad: first add the app to the Home Screen (Share → Add to Home Screen), open it from there, then tap below."
      : "Reminders for tasks, tuition, meetings, birthdays and your night report — even when the app is closed."), on);
  }
  const f1 = fold("bell", "Notifications", pst === "on" ? "On" : "Off", nBody);

  // Telegram: only for password reset
  const hasTg = await api.rpc("has_telegram").catch(() => false);
  const tgBody = [];
  if (hasTg) {
    const off = h("button.btn.block.danger", "Disconnect Telegram");
    off.onclick = busy(off, async () => { await api.rpc("telegram_unlink"); toast("Disconnected"); rerender(); });
    const tgOn = { ...(p.notify || {}) }.tg !== false;
    tgBody.push(h("p.hint.keep", "✅ Connected. Password / PIN reset codes always come here. Reminders come here too only if the switch below is on."),
      h("label.check", { style: { justifyContent: "space-between", alignItems: "center" } }, h("span", "Send reminders to Telegram", h("small.muted", { style: { display: "block" } }, "Off = only password / PIN reset codes")),
        h("input", { type: "checkbox", checked: tgOn, onchange: async e => { const nt = { ...(p.notify || {}), tg: e.target.checked }; await api.update("profiles", `id=eq.${p.id}`, { notify: nt }); p.notify = nt; } })), off);
  } else {
    const con = h("button.btn.primary.block", "Connect Telegram");
    con.onclick = busy(con, async () => {
      const code = await api.rpc("telegram_link_code");
      const url = `https://t.me/${api.TG_BOT}?start=${code}`;
      // phones block pop-ups opened after waiting for the server, so give a real link to tap
      con.replaceWith(h("div.tg-go", h("a.btn.primary.block", { href: url, target: "_blank", rel: "noopener" }, icon("send"), "Open Telegram (@" + api.TG_BOT + ")"),
        h("p.small.muted", { style: { margin: "6px 0 0" } }, "In Telegram tap START, then come back and tap “I've pressed START — refresh”.")));
    });
    tgBody.push(h("p.hint.keep", "Forgot your password or PIN? Get a code here. Important reminders also come to Telegram with its own sound."), con,
      h("button.linkbtn.small", { onclick: () => rerender() }, "I've pressed START — refresh"));
  }
  const f2 = fold("send", "Telegram", hasTg ? "Connected" : "Not connected", tgBody);
  return [f1, f2];

}

// ---------- Notifications page: turn on, Telegram, and the latest important notifications
route("notifications", async page => {
  page.append(h("header.topbar", h("div", h("h1", "Alerts"), h("div.sub", "Your latest notifications")), h("a.icon-btn", { href: "#/alert-settings", "aria-label": "Notification settings", title: "Notification settings" }, icon("gear"))));
  const since = new Date(Date.now() - 3 * 3600e3).toISOString();
  const list = await api.select("inbox", `select=id,title,body,url,level,created_at,read&created_at=gt.${since}&order=created_at.desc&limit=60`).catch(() => []);
  // what a notification is about decides its icon and colour
  const kindOf = n => { const x = (n.title + " " + (n.body || "")).toLowerCase();
    if (n.level === "urgent" || /🚨|emergency/.test(x)) return ["siren", "#F87171"];
    if (/fajr|dhuhr|zuhr|asr|maghrib|isha|prayer|নামাজ|ওয়াক্ত/.test(x)) return ["mosque", "#2DD4BF"];
    if (/\bct\b|lab|exam|assignment|quiz|presentation|deadline|পরীক্ষা/.test(x)) return ["edit", "#FBBF24"];
    if (/৳|taka|bill|money|budget|টাকা|খরচ/.test(x)) return ["wallet", "#4ADE80"];
    if (/update|version|v\d+|আপডেট|policy/.test(x)) return ["spark", "#A78BFA"];
    if (/pomodoro|focus|break/.test(x)) return ["timer", "#38BDF8"];
    if (/admin|reply|message|মেসেজ/.test(x)) return ["chat", "#F472B6"];
    return ["bell", "#38BDF8"]; };
  const ago = d => { const m = Math.round((Date.now() - new Date(d)) / 60000); return m < 1 ? "now" : m < 60 ? m + "m ago" : Math.floor(m / 60) + "h ago"; };
  const card = n => { const [ic, c] = kindOf(n);
    return h("a.nt" + (n.read ? "" : ".new"), { href: n.url || "#/today" },
      h("div.nt-ic", { style: { color: c, background: c + "1F" } }, icon(ic)),
      h("div.grow", { style: { minWidth: 0 } }, h("div.nt-top", h("b.ell", n.title.replace(/[\p{Extended_Pictographic}\uFE0F\u200D]\s?/gu, "").trim()), h("span.nt-time", ago(n.created_at))), n.body ? h("div.nt-body", n.body.replace(/[\p{Extended_Pictographic}\uFE0F\u200D]\s?/gu, "")) : null),
      n.read ? null : h("i.nt-dot")); };
  const fresh = list.filter(n => !n.read), old = list.filter(n => n.read);
  if (!list.length) page.append(h("div.card.nt-empty", h("div.nt-empty-ic", icon("bell")), h("b", "You're all caught up"), h("div.small.muted", "New reminders and messages show up here.")));
  if (fresh.length) page.append(h("div.section-title", h("h2", "New"), h("span.small.faint", String(fresh.length))), h("div.nt-list", fresh.map(card)));
  if (old.length) page.append(h("div.section-title", h("h2", "Earlier"), h("span.small.faint", "cleared after 3 hours")), h("div.nt-list", old.map(card)));
  const unread = fresh.map(n => n.id);
  if (unread.length) api.update("inbox", `id=in.(${unread.join(",")})`, { read: true }).then(() => setUnread(0)).catch(() => {});
}, { tab: "alerts" });

route("alert-settings", async page => {
  page.append(h("header.topbar", h("div.row", h("a.icon-btn", { href: "#/notifications", "aria-label": "Back" }, icon("back")), h("div", h("h1", "Notification settings"), h("div.sub", "Phone alerts · Telegram · Home Screen")))));
  const { isStandalone, installBody } = await import("./install.js");
  if (!isStandalone()) page.append(fold("download", "Home Screen", "Not added yet", installBody()));
  const folds = await alertFolds(store.profile);
  page.append(...folds);
}, { tab: "alerts" });
