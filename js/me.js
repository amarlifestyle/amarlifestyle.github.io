/* © 2026 Musfiqur Rahman. All rights reserved. Unauthorized copying is prohibited. Proprietary — see LICENSE. */
// Amar Lifestyle — profile, stats, badges, heatmap, life tracking
import * as api from "./api.js";
import { h, icon, t, toast, sheet, busy, confirmBox, todayStr, addDays, fmtDate, barChart, donut, PALETTE } from "./ui.js";
import { route, store, catColor, rerender, backbar, ROLES, myRoles } from "./app.js";
import { RELIGIONS } from "./prayer.js";

export function badgesFrom(s) {
  const study = Number(s.hours30?.["Study + Class"] || 0);
  const out = [];
  if (s.streak >= 7) out.push(["🔥", "7-day streak"]);
  if (s.streak >= 30) out.push(["🏅", "30-day streak"]);
  if (s.streak >= 100) out.push(["👑", "100-day streak"]);
  if (study >= 10) out.push(["📚", "10 study hours (30 days)"]);
  if (study >= 50) out.push(["🎓", "50 study hours (30 days)"]);
  if (study >= 100) out.push(["🧠", "100 study hours (30 days)"]);
  if (Number(s.year_dp) >= 10000) out.push(["💎", "10,000 DP this year"]);
  return out;
}

export function heatmap(map) {
  const today = todayStr();
  let start = addDays(today, -364);
  start = addDays(start, -new Date(start + "T00:00:00").getDay());
  const cells = [];
  for (let d = start; d <= today; d = addDays(d, 1)) {
    const n = map?.[d] || 0;
    cells.push(h("i" + (n ? `.l${Math.min(4, n)}` : ""), { title: `${fmtDate(d)}: ${n} task${n === 1 ? "" : "s"} done` }));
  }
  const box = h("div.heat", cells);
  setTimeout(() => box.scrollLeft = box.scrollWidth, 50);
  return box;
}

const LV = () => (store.cfg?.levels || []).slice().sort((a, b) => a.min - b.min);
export const levelOf = dp => { let n = "Bronze"; for (const l of LV()) if (dp >= l.min) n = l.name; return n; };
function levelLadder(dp) { // Bronze → Diamond, where you are now
  const L = LV(); if (!L.length) return null;
  return h("div.ladder", L.map(l => h("div" + (dp >= l.min ? ".on" : ""), { "data-l": l.name }, h("i"), h("span", l.name), h("small", l.min))));
}
export function statCharts(s) {
  const parts = Object.entries(s.hours30 || {}).map(([c, v]) => ({ l: c, v: Number(v), c: catColor(c), fmt: v + "h" }));
  return [
    h("div.card", h("h3", "DP — last 30 days"), barChart(s.daily.map(d => ({ l: d.day.slice(8), v: d.dp, day: d.day })), { onTap: it => { location.hash = "#/day/" + it.day; } }), h("p.hint.mb0", "Tap a bar to see that day.")),
    studyCard(),
    parts.length ? h("div.card", h("h3", "Where your time went (30 days)"), donut(parts, { center: parts.reduce((a, p) => a + p.v, 0).toFixed(0) + "h" })) : null,
    s.months?.length ? h("div.card", h("h3", "DP by month (this year)"), barChart((() => { const y = todayStr().slice(0, 4), cur = todayStr().slice(0, 7), by = Object.fromEntries(s.months.map(m => [m.month, m.dp]));
      return ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"].map((l, i) => { const k = `${y}-${String(i + 1).padStart(2, "0")}`; return { l, v: by[k] || 0, c: k === cur ? "var(--brand)" : "color-mix(in srgb, var(--brand) 45%, transparent)" }; }); })(), { color: "var(--brand)" })) : null,
    h("div.card", h("h3", "Your year"), h("p.hint", "Each square is a day. Greener = more tasks done."), heatmap(s.heatmap)),
  ];
}

route("me", async page => {
  const s = await api.rpc("my_stats");
  const p = store.profile;
  const lv = s.level;
  const prog = lv.next_min ? (s.month_dp - lv.cur_min) / (lv.next_min - lv.cur_min) : 1;
  page.append(h("header.topbar", h("div", h("h1", p.name), h("div.sub", { style: { whiteSpace: "normal", overflow: "visible" } }, [myRoles(p).map(k => ROLES[k].icon + " " + ROLES[k].label).join(" + ") || null, RELIGIONS[p.religion] && p.religion !== "other" ? RELIGIONS[p.religion].split(" · ")[0] : null].filter(Boolean).map(x => x + " · ").join(""), "Member since " + fmtDate(p.created_at.slice(0, 10), { month: "long", year: "numeric" }), " · ", h("a", { href: "#/settings/profile" }, "Edit profile")))));
  // one-tap theme switch (Blue ↔ Black)
  { const sw = h("button.theme-sw" + ((api.LS.get("al_skin") || "black") === "black" ? ".on" : ""), { type: "button", "aria-label": "Switch theme", title: "Blue / Black theme" }, h("i"));
    sw.onclick = () => { const k = sw.classList.toggle("on") ? "black" : "blue"; api.LS.set("al_skin", k); document.documentElement.dataset.skin = k; };
    page.append(h("div.theme-row", sw)); }
  // owner's diary — all entries in one place (only accounts that have them)
  { const pq = api.LS.get("al_pq") || [];
    const last = [...pq].sort((x, y) => dKey(y.label) - dKey(x.label))[0];
    page.append(h("a.diary-entry", { href: "#/diary" }, h("span.diary-entry-ic", "📖"), h("div.grow", h("b", "My Diary"), h("div.small.muted", pq.length ? `${pq.length} pages · last: ${last?.label?.split(" · ")[0] || ""}` : "Write your first page")), icon("chev"))); }
  page.append(h("div.hero", { style: { flexDirection: "column", alignItems: "stretch" } },
    h("div.row.between", h("span.level-pill", icon("medal"), `${lv.name} · this month`), h("span.small.muted", new Date().toLocaleDateString("en-GB", { month: "long", year: "numeric" }))),
    h("div.row.between", h("div", h("span.big", s.month_dp), h("span.muted", " DP points")), (() => { const pill = h("button.level-pill", { type: "button", style: { cursor: "pointer" }, onclick: () => document.getElementById("task-record")?.scrollIntoView({ behavior: "smooth", block: "center" }) }, "✅ …% tasks done"); window.__taskPill = pill; return pill; })()),
    h("div.bar", h("i", { style: { width: Math.max(0, Math.min(1, prog)) * 100 + "%" } })),
    h("div.small.muted", lv.next ? `${lv.next_min - s.month_dp} DP to ${lv.next} · resets on the 1st` : "Diamond — top level! 💎"),
    levelLadder(s.month_dp)));
  page.append(h("div.grid3",
    h("div.stat", h("div.k", "🔥 " + t("Streak")), h("div.v", s.streak + "d")),
    h("div.stat", h("div.k", "Today"), h("div.v", (s.today.dp >= 0 ? "+" : "") + s.today.dp)),
    h("div.stat", h("div.k", "Tasks today"), h("div.v", `${s.today.done}/${s.today.total}`))));
  // this year: which level each month reached
  if (s.months?.length) page.append(h("div.card", h("h3", "This year — level by month"), h("div.year-lv", s.months.map(m => {
    const L = levelOf(m.dp);
    return h("div", h("span.small.muted", new Date(m.month + "-01").toLocaleDateString("en-GB", { month: "short" })), h("b", { "data-l": L }, L), h("span.small", m.dp + " DP"));
  }))));
  const badges = badgesFrom(s);
  page.append(h("div.card.mt", h("h3", "Badges"), badges.length ? h("div.row.wrap", { style: { gap: "8px" } }, badges.map(([e, l]) => h("span.badge", e + " " + l)))
    : h("p.hint.mb0", "Earn badges with a 7-day streak, 10 study hours and more.")));
  page.append(...statCharts(s).filter(Boolean));
  page.append(h("div.list",
    h("a.li", { href: "#/life" }, h("div.ic", icon("heart")), h("div.grow", h("b", "Sleep, water, habits & diary")), icon("chev", "chev"))));
  // lifetime task record: done / marked not done / left unmarked
  { const card = h("div.card", { id: "task-record", style: { marginBottom: "12px" } }, h("div.small.muted", "My task record · all time"), h("div.small.muted", "Loading…"));
    page.append(card);
    api.select("tasks", "select=status&day=lt." + todayStr()).then(r => {
      const n = r.length, c = k => r.filter(x => k.includes(x.status)).length;
      const done = c(["completed", "late_completed"]), late = c(["late_completed"]), nd = c(["not_completed"]), miss = c(["missed"]);
      const pc = v => n ? Math.round(v / n * 100) : 0;
      if (window.__taskPill) window.__taskPill.textContent = `✅ ${pc(done)}% tasks done`;
      const row = (lab, v, col) => h("div", { style: { margin: "8px 0" } }, h("div.row.between", h("span", lab), h("b", pc(v) + "%", h("span.small.muted", "  (" + v + ")"))), h("div.bar", h("i", { style: { width: pc(v) + "%", background: col } })));
      card.replaceChildren(h("div.small.muted", "My task record · all time"),
        h("div", h("span.big", pc(done) + "%"), h("span.muted", " of my tasks completed")),
        h("div.small.muted", n + " tasks so far" + (late ? " · " + late + " of the completed ones were late" : "")),
        row("✅ Completed", done, "#22c55e"), row("✖️ Marked not complete", nd, "#f97316"), row("⏳ Left without marking", miss, "#ef4444"),
        h("div.small.muted", "Not completed in total: " + pc(nd + miss) + "%"));
    }).catch(() => card.lastChild.textContent = "Couldn't load right now."); }
}, { tab: "me" });

// ---------- life tracking
route("life", async page => {
  const today = todayStr();
  page.append(backbar("Daily life", "#/me"));
  // habits and diary are private: PIN first (if a PIN is set)
  const { pinGate, lockedCard } = await import("./pin.js");
  if (!(await pinGate("life", "Enter PIN"))) { page.append(lockedCard(() => rerender())); return; }
  const [logs, habits, hlogs] = await Promise.all([
    api.select("life_logs", `select=*&day=gte.${addDays(today, -13)}&order=day.desc`),
    api.select("bad_habits", "select=*&archived=eq.false&order=created_at"),
    api.select("habit_logs", "select=*&order=day.desc&limit=500"),
  ]);
  const L = logs.find(l => l.day === today) || { user_id: api.userId(), day: today, water: 0 };
  const save = async patch => { Object.assign(L, patch); const r = await api.offlineSafe({ kind: "upsert", table: "life_logs", onConflict: "user_id,day", rows: [{ user_id: api.userId(), day: today, water: L.water || 0, slept_at: L.slept_at || null, woke_at: L.woke_at || null, mood: L.mood || null, diary: L.diary || null }] }); if (r?.queued) toast("Saved offline ✓"); };

  // water
  const wv = h("span.big", L.water || 0);
  const plus = h("button.btn.primary", icon("plus"), "1 glass");
  plus.onclick = busy(plus, async () => { await save({ water: (L.water || 0) + 1 }); wv.textContent = L.water; });
  const minus = h("button.btn", "−");
  minus.onclick = busy(minus, async () => { if (L.water > 0) { await save({ water: L.water - 1 }); wv.textContent = L.water; } });
  page.append(h("div.card", h("h3", "💧 Water today"), h("div.row.between", h("div", wv, h("span.muted", " glass(es)")), h("div.row", minus, plus))));

  // sleep
  const sa = h("input.input", { type: "time", value: L.slept_at?.slice(0, 5) || "" });
  const wa = h("input.input", { type: "time", value: L.woke_at?.slice(0, 5) || "" });
  const sb = h("button.btn.block", t("Save"));
  sb.onclick = busy(sb, async () => { await save({ slept_at: sa.value || null, woke_at: wa.value || null }); toast("Sleep saved ✓", "ok"); });
  const lastN = logs.filter(l => l.slept_at && l.woke_at).slice(0, 7);
  const hrs = l => { const [a, b] = [l.slept_at, l.woke_at].map(x => { const [H, M] = x.split(":").map(Number); return H * 60 + M; }); return ((b - a + 1440) % 1440) / 60; };
  page.append(h("div.card", h("h3", "😴 Sleep"), h("p.hint", "When did you sleep last night and wake up today?"),
    h("div.grid2", h("label.f", h("span", "Slept at"), sa), h("label.f", h("span", "Woke at"), wa)), sb,
    lastN.length ? h("p.small.muted.mt.mb0", `Average last ${lastN.length} nights: ${(lastN.reduce((a, l) => a + hrs(l), 0) / lastN.length).toFixed(1)} hours`) : null));

  // mood + diary
  const moods = [["great", "😀 Good"], ["okay", "😐 Okay"], ["bad", "😞 Bad"]];
  const mrow = h("div.seg", moods.map(([k, e]) => h("button" + (L.mood === k ? ".on" : ""), { type: "button", style: { fontSize: "15px" }, "aria-label": k, onclick: async ev => { await save({ mood: k }); mrow.querySelectorAll("button").forEach(b => b.classList.toggle("on", b === ev.currentTarget)); } }, e)));
  const diary = h("textarea.input", { placeholder: "How was your day? (only you can see this)", maxlength: "2000" }, L.diary || "");
  const db = h("button.btn.block.mt", t("Save"));
  db.onclick = busy(db, async () => { await save({ diary: diary.value }); toast("Diary saved ✓", "ok"); });
  page.append(h("div.card", h("h3", "📝 Mood & diary"), mrow, h("div.mt", diary), db));

  // bad habits — tap + each time it happens (e.g. each cigarette); − only undoes a tap from the last 2 minutes
  const hb = h("div.card", h("div.row.between", h("h3.mb0", "🚫 Bad habits"), h("button.btn.small", { onclick: () => habitSheet() }, icon("plus"), "Add")),
    h("p.hint.mt", "Tap ＋ each time it happens (for smoking: once per cigarette). A mistake can be undone within 2 minutes. Tap a habit's name for graphs and money spent."));
  habits.forEach(hab => {
    const mine = hlogs.filter(x => x.habit_id === hab.id);
    const todayN = mine.filter(x => x.day === today).length;
    const last = mine[0]?.day;
    const clean = last ? Math.round((new Date(today) - new Date(last)) / 864e5) : Math.round((new Date(today) - new Date(hab.created_at.slice(0, 10))) / 864e5);
    const month = mine.filter(x => x.day.slice(0, 7) === today.slice(0, 7)).length;
    const u = n => unitText(hab, n);
    const plus = h("button.btn.small", { "aria-label": "Add one" }, "＋1");
    plus.onclick = busy(plus, async () => { await api.insert("habit_logs", { user_id: api.userId(), habit_id: hab.id, day: today }); rerender(); });
    const recent = mine.find(y => y.day === today && Date.now() - new Date(y.created_at) < UNDO_MS);
    const minus = h("button.btn.small.ghost", { "aria-label": "Undo last", disabled: !recent, title: recent ? "Undo the last tap" : "Only a tap from the last 2 minutes can be undone" }, "−");
    minus.onclick = busy(minus, async () => { if (recent) await api.remove("habit_logs", `id=eq.${recent.id}`); rerender(); });
    const fresh = Date.now() - new Date(hab.created_at) < UNDO_MS;
    hb.append(h("div.row.between", { style: { padding: "10px 0", borderTop: "1px solid var(--line)", gap: "8px" } },
      h("a.grow", { href: `#/habit/${hab.id}`, style: { color: "inherit" } }, h("b", hab.name, " ", h("span.small.faint", "📊")),
        h("div.small", { style: { color: todayN ? "var(--red)" : "var(--green)" } }, todayN ? `Today: ${u(todayN)}` + (hab.price ? ` · ${money(todayN * hab.price)}` : "") : "Today: none 👍"),
        h("div.small.muted", `${todayN ? "" : clean + " day" + (clean === 1 ? "" : "s") + " clean · "}this month: ${u(month)}` + (hab.price ? ` · ${money(month * hab.price)}` : ""))),
      fresh ? h("button.btn.small.ghost", { "aria-label": "Edit", onclick: () => habitSheet(hab) }, icon("edit")) : null,
      h("div.row", { style: { gap: "6px" } }, minus, plus)));
  });
  page.append(hb);
}, { tab: "me" });

const UNDO_MS = 2 * 60 * 1000;
const SMOKE = /smok|cigar|sigar|সিগার|ধূমপান|বিড়ি|বিড়ি/i;
const money = n => "৳" + Math.round(n).toLocaleString("en-IN");
function unitText(hab, n) { const u = SMOKE.test(hab.name) ? ["cigarette", "cigarettes"] : ["time", "times"]; return `${n} ${n === 1 ? u[0] : u[1]}`; }

// add a habit; a new one can be renamed or deleted only in its first 2 minutes. Price can be set any time.
function habitSheet(hab) {
  const n = h("input.input", { placeholder: "e.g. Smoking · Sleeping after 1 AM", value: hab?.name || "" });
  const price = h("input.input", { type: "number", inputmode: "decimal", min: "0", placeholder: "e.g. 18", value: hab?.price ?? "" });
  const canEdit = !hab || Date.now() - new Date(hab.created_at) < UNDO_MS;
  if (!canEdit) n.disabled = true;
  sheet(hab ? "Edit habit" : "Add bad habit", [h("label.f", h("span", "Habit"), n),
    h("label.f", h("span", "Price each time (optional, ৳) — e.g. one cigarette"), price),
    h("p.hint", hab ? (canEdit ? "You can rename or delete it within 2 minutes of adding." : "The name is locked now (only the price can change).") : "After saving you have 2 minutes to fix or delete it.")], {
    actions: close => {
      const s = h("button.btn.primary", t("Save"));
      s.onclick = busy(s, async () => {
        if (!n.value.trim()) throw new Error("Write the habit.");
        const row = { price: price.value === "" ? null : Math.max(0, Number(price.value)) };
        if (canEdit) row.name = n.value.trim();
        if (hab) await api.update("bad_habits", `id=eq.${hab.id}`, row); else await api.insert("bad_habits", { user_id: api.userId(), ...row });
        close(true); rerender();
      });
      const b = [h("button.btn", { onclick: () => close(null) }, t("Cancel")), s];
      if (hab && canEdit) {
        const del = h("button.btn.danger", { "aria-label": "Delete" }, icon("trash"));
        del.onclick = busy(del, async () => {
          if (Date.now() - new Date(hab.created_at) >= UNDO_MS) throw new Error("2 minutes are over — it can't be deleted now.");
          await api.update("bad_habits", `id=eq.${hab.id}`, { archived: true }); close(true); location.hash = "#/life";
        });
        b.unshift(del);
      }
      return b;
    },
  });
}

// ---------- one habit: counts and money, by day / week / month
route("habit", async (page, id) => {
  const today = todayStr();
  const [habs, logs] = await Promise.all([
    api.select("bad_habits", `select=*&id=eq.${id}`),
    api.select("habit_logs", `select=day,created_at&habit_id=eq.${id}&day=gte.${addDays(today, -365)}&order=day`),
  ]);
  const hab = habs[0];
  if (!hab || hab.archived) { page.append(backbar("Habit", "#/life"), h("div.card.empty", h("p", "Not found."))); return; }
  page.append(backbar(hab.name, "#/life", h("button.btn.small", { onclick: () => habitSheet(hab) }, hab.price ? "৳ " + hab.price + " each" : "Set price")));
  const cnt = {}; logs.forEach(l => cnt[l.day] = (cnt[l.day] || 0) + 1);
  const P = +hab.price || 0;
  const sumDays = (from, to) => Object.entries(cnt).filter(([d]) => d >= from && d <= to).reduce((a, [, v]) => a + v, 0);
  const wkStart = addDays(today, -6), mStart = today.slice(0, 8) + "01";
  const tN = cnt[today] || 0, wN = sumDays(wkStart, today), mN = sumDays(mStart, today), yN = logs.length;
  const stat = (k, n) => h("div.stat", h("div.k", k), h("div.v", n), P ? h("div.small.muted", money(n * P)) : null);
  page.append(h("div.grid2", stat("Today", tN), stat("Last 7 days", wN), stat("This month", mN), stat("Last 12 months", yN)));
  if (!P) page.append(h("p.hint", "Set a price (top right) to see how much money it costs."));
  const days = [...Array(30)].map((_, i) => addDays(today, i - 29));
  page.append(h("div.card", h("h3", "Per day — last 30 days"), barChart(days.map(d => ({ l: d.slice(8), v: cnt[d] || 0 })), { color: "var(--red)" })));
  const weeks = [...Array(12)].map((_, i) => addDays(today, -7 * (11 - i) - 6));
  const wSum = w => sumDays(w, addDays(w, 6));
  page.append(h("div.card", h("h3", "Per week — last 12 weeks"), barChart(weeks.map(w => ({ l: w.slice(5).replace("-", "/"), v: wSum(w) })), { color: "var(--amber)" })));
  const months = [...Array(12)].map((_, i) => { const d = new Date(today.slice(0, 7) + "-01T12:00:00"); d.setMonth(d.getMonth() - (11 - i)); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`; });
  const mSum = m => Object.entries(cnt).filter(([d]) => d.slice(0, 7) === m).reduce((a, [, v]) => a + v, 0);
  const lbl = m => new Date(m + "-01T00:00:00").toLocaleDateString("en-GB", { month: "short" });
  page.append(h("div.card", h("h3", "Per month"), barChart(months.map(m => ({ l: lbl(m), v: mSum(m) })), { color: "var(--red)" })));
  if (P) {
    page.append(h("div.card", h("h3", "💸 Money spent — per week"), barChart(weeks.map(w => ({ l: w.slice(5).replace("-", "/"), v: wSum(w) * P })), { color: "var(--amber)", fmt: money })));
    page.append(h("div.card", h("h3", "💸 Money spent — per month"), barChart(months.map(m => ({ l: lbl(m), v: mSum(m) * P })), { color: "var(--red)", fmt: money }),
      h("p.small.muted.mb0", `Last 12 months: ${money(yN * P)}. At this month's pace that's about ${money(mN / Number(today.slice(8)) * 30 * P)} a month.`)));
  }
}, { tab: "me" });



// ---------- My Diary: its own pages (list → read → write / edit), with a back button everywhere
const MON = "JanFebMarAprMayJunJulAugSepOctNovDec";
const dKey = l => { const m = (l || "").match(/^(\d+) (\w{3}) (\d{4})/); return m ? +m[3] * 1e4 + (MON.indexOf(m[2]) / 3 + 1) * 100 + +m[1] : -1; };
const labelOf = iso => new Date(iso + "T00:00:00").toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
const isoOf = l => { const k = dKey(l); return k > 0 ? `${Math.floor(k / 1e4)}-${String(Math.floor(k / 100) % 100).padStart(2, "0")}-${String(k % 100).padStart(2, "0")}` : todayStr(); };
async function diaryList() {
  let list = api.LS.get("al_pq") || [];
  try { list = await api.selectFresh("personal_quotes", "select=id,label,short,body&order=id"); api.LS.set("al_pq", list); api.LS.set("al_pq_at", Date.now()); } catch {}
  return [...list].sort((x, y) => dKey(y.label) - dKey(x.label));
}
function diaryMenu(q, after) {
  sheet(q.label, [h("p.small.muted", (q.short || "").slice(0, 120))], { actions: close => [
    h("button.btn.danger", { onclick: async () => { close(); if (!(await confirmBox("Delete this page?", q.label + " · this can't be undone", "Delete"))) return;
      try { await api.remove("personal_quotes", `id=eq.${q.id}`); api.LS.set("al_pq", (api.LS.get("al_pq") || []).filter(x => x.id !== q.id)); toast("Page deleted", "ok"); after(); } catch (e) { toast(e.message || "Couldn't delete", "bad"); } } }, icon("trash"), "Delete"),
    h("button.btn.primary", { onclick: () => { close(); location.hash = `#/diary/edit/${q.id}`; } }, icon("edit"), "Edit"),
  ] });
}
// tap = open, ⋯ or press-and-hold = Edit / Delete
function pressHold(el, fn) {
  let tm = null, held = false;
  el.addEventListener("pointerdown", () => { held = false; tm = setTimeout(() => { held = true; navigator.vibrate?.(15); fn(); }, 550); });
  ["pointerup", "pointerleave", "pointercancel", "scroll"].forEach(ev => el.addEventListener(ev, () => clearTimeout(tm)));
  el.addEventListener("click", e => { if (held) { e.preventDefault(); e.stopPropagation(); held = false; } }, true);
  el.addEventListener("contextmenu", e => { e.preventDefault(); });
}
route("diary", async (page, mode, id) => {
  if (mode === "new" || mode === "edit") return diaryEditor(page, mode === "edit" ? id : null);
  if (mode === "p") return diaryRead(page, id);
  page.append(backbar("My Diary", "#/me", h("a.btn.small.primary", { href: "#/diary/new" }, icon("plus"), "Write")));
  const list = await diaryList();
  const pick = h("input.input", { type: "date", "aria-label": "Go to a date" });
  const bar = h("div.diary-tools", h("span.small.muted", `${list.length} page${list.length === 1 ? "" : "s"}`), h("label.diary-jump", icon("cal"), pick));
  page.append(bar);
  if (!list.length) { page.append(h("div.card.empty", h("p", "📖"), h("p", "Your diary is empty."), h("a.btn.primary", { href: "#/diary/new" }, "Write your first page"))); return; }
  const rows = list.map(q => {
    const k = dKey(q.label), d = k > 0 ? k % 100 : "•", my = k > 0 ? MON.substr((Math.floor(k / 100) % 100 - 1) * 3, 3) + " " + Math.floor(k / 1e4) : "";
    const more = h("button.icon-btn", { type: "button", "aria-label": "Edit or delete", onclick: e => { e.preventDefault(); e.stopPropagation(); diaryMenu(q, rerender); } }, "⋯");
    const el = h("a.diary-row", { href: `#/diary/p/${q.id}` }, h("div.diary-day", h("b", d), h("small", my)),
      h("div.grow", h("b", (q.label.split(" · ")[1] || q.short || "").slice(0, 60)), h("p", q.body.replace(/\s+/g, " ").slice(0, 110))), more);
    el.dataset.k = k; pressHold(el, () => diaryMenu(q, rerender));
    return el;
  });
  page.append(h("div.diary-list", rows));
  pick.onchange = () => {
    const [y, m, dd] = pick.value.split("-").map(Number); const want = y * 1e4 + m * 100 + dd;
    const hit = rows.find(r => +r.dataset.k <= want && +r.dataset.k > 0) || rows[rows.length - 1];
    hit?.scrollIntoView({ behavior: "smooth", block: "center" }); hit?.classList.add("flash"); setTimeout(() => hit?.classList.remove("flash"), 1600);
    if (hit && +hit.dataset.k !== want) toast("No page that day. Showing the nearest one before it.");
  };
}, { tab: "me" });
async function diaryRead(page, id) {
  const list = await diaryList(); const i = list.findIndex(x => String(x.id) === String(id)); const q = list[i];
  page.append(backbar(q ? q.label.split(" · ")[0] : "Diary", "#/diary", q ? h("button.icon-btn", { "aria-label": "Edit or delete", onclick: () => diaryMenu(q, () => { location.hash = "#/diary"; }) }, "⋯") : null));
  if (!q) { page.append(h("p.muted", "This page was not found.")); return; }
  page.append(h("div.diary-paper", h("div.diary-date", q.label), h("p.diary-full", q.body)),
    h("div.row", { style: { gap: "8px", marginTop: "12px" } },
      list[i + 1] ? h("a.btn.grow", { href: `#/diary/p/${list[i + 1].id}` }, "‹ Older") : h("span.grow"),
      list[i - 1] ? h("a.btn.grow", { href: `#/diary/p/${list[i - 1].id}` }, "Newer ›") : h("span.grow")),
    h("div.row", { style: { gap: "8px", marginTop: "8px" } },
      h("a.btn.grow", { href: `#/diary/edit/${q.id}` }, icon("edit"), "Edit"),
      h("button.btn.grow.danger", { onclick: () => diaryMenu(q, () => { location.hash = "#/diary"; }) }, icon("trash"), "Delete")));
}
async function diaryEditor(page, id) {
  const list = id ? await diaryList() : [];
  const q = id ? list.find(x => String(x.id) === String(id)) : null;
  page.append(backbar(q ? "Edit page" : "New page", q ? `#/diary/p/${q.id}` : "#/diary"));
  const date = h("input.input", { type: "date", value: q ? isoOf(q.label) : todayStr(), max: todayStr() });
  const extra = q ? (q.label.split(" · ")[1] || "") : "";
  const title = h("input.input", { value: extra, placeholder: "Title (optional), e.g. Exam day", maxlength: "60" });
  const box = h("textarea.diary-write", { placeholder: "আজ কী হলো… / What happened today…" });
  box.value = q?.body || "";
  const { dictation } = await import("./voice.js");
  const mic = dictation(box, { live: true, transcribe: audio => api.ai("transcribe", { audio }), label: "🎙️ বলো, লেখা হয়ে যাবে" });
  const save = h("button.btn.primary.block", "Save page");
  save.onclick = busy(save, async () => {
    const body = box.value.trim(); if (!body) return toast("Write something first");
    const label = labelOf(date.value || todayStr()) + (title.value.trim() ? " · " + title.value.trim() : "");
    const short = (body.split(/(?<=[.!?।])\s/)[0] || body).slice(0, 90);
    try {
      let nid = q?.id;
      if (q) await api.update("personal_quotes", `id=eq.${q.id}`, { label, short, body });
      else { const r = await api.insert("personal_quotes", { label, short, body }); nid = (Array.isArray(r) ? r[0] : r)?.id; }
      api.LS.set("al_pq_at", 0); toast(q ? "Page updated ✓" : "Saved to your diary ✓", "ok");
      location.hash = nid ? `#/diary/p/${nid}` : "#/diary";
    } catch (e) { toast(e.message || "Couldn't save. Try again.", "bad"); }
  });
  page.append(h("div.diary-meta", h("label.f", h("span", "Date"), date), h("label.f", h("span", "Title"), title)),
    h("div.diary-paper.diary-edit", box), mic, h("div", { style: { marginTop: "12px" } }, save));
  setTimeout(() => { if (!q) box.focus(); }, 200);
}

// study time per day (last 30 days) — is it going up or down?
function studyCard() {
  const card = h("div.card", h("h3", "📚 Study time — last 30 days"), h("p.small.muted", "Loading…"));
  const from = addDays(todayStr(), -29);
  api.select("tasks", `select=day,start_at,end_at,category,status,done_pct&day=gte.${from}&status=in.(completed,late_completed)&category=ilike.*study*`).then(r => {
    const by = {}; r.forEach(t => { by[t.day] = (by[t.day] || 0) + Math.max(0, (new Date(t.end_at) - new Date(t.start_at)) / 60000) * ((t.done_pct ?? 100) / 100); });
    const days = [...Array(30)].map((_, i) => addDays(from, i));
    const v = days.map(d => Math.round((by[d] || 0) / 6) / 10);
    const a = v.slice(0, 15).reduce((x, y) => x + y, 0), b = v.slice(15).reduce((x, y) => x + y, 0);
    const trend = !a && !b ? "No study time yet." : b > a * 1.05 ? `📈 Going up — ${b.toFixed(1)}h in the last 15 days vs ${a.toFixed(1)}h before.` : b < a * 0.95 ? `📉 Going down — ${b.toFixed(1)}h in the last 15 days vs ${a.toFixed(1)}h before.` : `➡️ About the same — ${b.toFixed(1)}h vs ${a.toFixed(1)}h.`;
    card.replaceChildren(h("h3", "📚 Study time — last 30 days"), barChart(days.map((d, i) => ({ l: d.slice(8), v: v[i], day: d })), { color: "var(--cyan)", fmt: x => x + "h", onTap: it => { location.hash = "#/day/" + it.day; } }), h("p.small.mb0", trend));
  }).catch(() => { card.lastChild.textContent = "Couldn't load right now."; });
  return card;
}
