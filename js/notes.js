/* © 2026 Musfiqur Rahman. All rights reserved. Unauthorized copying is prohibited. Proprietary — see LICENSE. */
// Amar Lifestyle — Notes: quick important things for today; kept by day, reminded until done or removed.
import * as api from "./api.js";
import { h, icon, toast, busy, sheet, todayStr, fmtDate } from "./ui.js";
import { route, rerender, backbar } from "./app.js";

// one note line. Ticking it done moves it to History (it leaves the open list); ✕ removes it, with Undo.
function row(n, after, { history = false, dateLabel = null } = {}) {
  const tick = h("button.note-tick" + (n.done ? ".on" : ""), { type: "button", "aria-label": n.done ? "Not done" : "Done" }, n.done ? "✓" : "");
  const el = h("div.note" + (n.done ? ".done" : ""));
  const leave = () => new Promise(r => { el.classList.add("note-out"); setTimeout(r, 260); });
  tick.onclick = busy(tick, async () => {
    const done = !n.done;
    await api.update("notes", `id=eq.${n.id}`, { done, done_at: done ? new Date().toISOString() : null });
    if (!history) await leave();
    import("./undo.js").then(U => U.record(done ? "Note done — moved to History" : "Note open again",
      () => api.update("notes", `id=eq.${n.id}`, { done: !done, done_at: done ? null : new Date().toISOString() }).then(after),
      () => api.update("notes", `id=eq.${n.id}`, { done, done_at: done ? new Date().toISOString() : null }).then(after)));
    after();
  });
  const del = h("button.s-x", { type: "button", "aria-label": "Remove" }, "✕");
  const remove = async () => {
    try { await api.remove("notes", `id=eq.${n.id}`); } catch (e) { toast(e.message, "bad"); return; }
    const { created_at, ...back } = n;
    import("./undo.js").then(U => U.record("Note removed", () => api.insert("notes", back).then(after), () => api.remove("notes", `id=eq.${n.id}`).then(after)));
    after();
  };
  del.onclick = busy(del, async () => { await leave(); await remove(); });
  el.dataset.id = n.id; el.dataset.sort = n.sort ?? 0;
  const grip = n.done ? null : h("span.note-grip", { "aria-label": "Drag to move", title: "Hold and drag to move" }, "⋮⋮");
  if (grip) dragSort(grip, el, after);
  const editNote = () => { const ta = h("textarea.input", { rows: 4 }, n.text); ta.value = n.text; sheet("Edit note", [ta], { actions: close => { const sv = h("button.btn.primary", "Save"); sv.onclick = busy(sv, async () => { const v = ta.value.trim(); if (!v) return; await api.update("notes", `id=eq.${n.id}`, { text: v }); n.text = v; close(true); after(); }); return [h("button.btn", { onclick: () => close(null) }, "Cancel"), sv]; } }); setTimeout(() => ta.focus(), 200); };
  el.append(...[grip, tick, h("div.note-t", { onclick: editNote, style: { cursor: "text" } }, n.text, history && n.done && n.done_at ? h("div.small.muted", "✓ " + fmtDate(n.done_at.slice(0, 10), { day: "numeric", month: "short" })) : dateLabel ? h("div.small.muted", dateLabel) : null), del].filter(Boolean));
  return el;
}

// hold ⋮⋮ and drag a note up or down; the new order is saved for that list
function dragSort(grip, el, after) {
  // hold the ⋮⋮ (or press-and-hold the note) and drag: the others slide out of the way smoothly
  grip.style.touchAction = "none";
  const slide = (node, fromTop) => { const d = fromTop - node.getBoundingClientRect().top; if (!d) return; node.style.transition = "none"; node.style.transform = `translateY(${d}px)`; requestAnimationFrame(() => { node.style.transition = "transform .18s ease"; node.style.transform = ""; }); };
  const start = (e, cap) => {
    const list = el.parentElement; if (!list) return;
    const scroller = el.closest(".sheet-body, .sheet, .modal") || document.scrollingElement;
    let base = e.clientY, lastY = e.clientY, raf = 0;
    el.classList.add("dragging"); cap.setPointerCapture?.(e.pointerId); navigator.vibrate?.(10);
    const step = () => {
      let dy = lastY - base;
      const prev = el.previousElementSibling, next = el.nextElementSibling;
      if (dy < 0 && prev?.classList.contains("note") && lastY < prev.getBoundingClientRect().top + prev.offsetHeight / 2) {
        const t = prev.getBoundingClientRect().top; list.insertBefore(el, prev); base -= prev.offsetHeight; slide(prev, t);
      } else if (dy > 0 && next?.classList.contains("note") && lastY > next.getBoundingClientRect().top + next.offsetHeight / 2) {
        const t = next.getBoundingClientRect().top; list.insertBefore(next, el); base += next.offsetHeight; slide(next, t);
      }
      el.style.transform = `translateY(${lastY - base}px) scale(1.02)`;
      // near the top / bottom edge: scroll a little
      const r = scroller.getBoundingClientRect ? scroller.getBoundingClientRect() : { top: 0, bottom: innerHeight };
      if (lastY < r.top + 60) { scroller.scrollTop -= 8; base += 8; } else if (lastY > r.bottom - 60) { scroller.scrollTop += 8; base -= 8; }
      raf = 0;
    };
    const move = ev => { ev.preventDefault(); lastY = ev.clientY; if (!raf) raf = requestAnimationFrame(step); };
    const up = async () => {
      cap.removeEventListener("pointermove", move); cap.removeEventListener("pointerup", up); cap.removeEventListener("pointercancel", up);
      cancelAnimationFrame(raf); el.classList.remove("dragging");
      el.style.transition = "transform .15s ease"; el.style.transform = ""; setTimeout(() => { el.style.transition = ""; }, 160);
      const rows = [...list.children].filter(x => x.classList.contains("note") && x.dataset.id);
      const changes = rows.map((x, i) => [x.dataset.id, i, Number(x.dataset.sort)]).filter(([, i, old]) => i !== old);
      if (!changes.length) return;
      try { await Promise.all(changes.map(([id, i]) => api.update("notes", `id=eq.${id}`, { sort: i }))); rows.forEach((x, i) => { x.dataset.sort = i; }); }
      catch (er) { toast(er.message, "bad"); after(); }
    };
    cap.addEventListener("pointermove", move, { passive: false }); cap.addEventListener("pointerup", up); cap.addEventListener("pointercancel", up);
  };
  grip.addEventListener("pointerdown", e => { e.preventDefault(); e.stopPropagation(); start(e, grip); });
  // press and hold anywhere on the note also starts dragging
  let tm = null, sx = 0, sy = 0;
  el.addEventListener("pointerdown", e => { if (e.target.closest("button, .note-grip")) return; sx = e.clientX; sy = e.clientY; tm = setTimeout(() => { el.style.touchAction = "none"; start({ clientY: sy, pointerId: e.pointerId }, el); el.addEventListener("click", ev => { ev.stopPropagation(); ev.preventDefault(); }, { capture: true, once: true }); }, 450); });
  el.addEventListener("pointermove", e => { if (tm && Math.hypot(e.clientX - sx, e.clientY - sy) > 8) { clearTimeout(tm); tm = null; } });
  ["pointerup", "pointercancel"].forEach(ev => el.addEventListener(ev, () => { clearTimeout(tm); tm = null; el.style.touchAction = ""; }));
  el.addEventListener("contextmenu", e => e.preventDefault());
}
function adder(day, after) {
  const inp = h("input.input.note-in", { placeholder: "Add a note…", maxlength: "500", enterkeyhint: "done" });
  const add = async () => {
    const t = inp.value.trim(); if (!t) return;
    inp.value = "";
    try { await api.insert("notes", { id: crypto.randomUUID(), user_id: api.userId(), text: t, day, sort: 999, done: false }); after(); } catch (e) { inp.value = t; toast(e.message, "bad"); }
  };
  inp.addEventListener("keydown", e => { if (e.key === "Enter") { e.preventDefault(); add(); } });
  // speak a note: words appear in the box, then tap ＋
  const mic = h("button.icon-btn", { type: "button", "aria-label": "Speak a note" }, icon("mic"));
  let dict = null;
  mic.onclick = async () => {
    if (!dict) { const { dictation } = await import("./voice.js"); dict = dictation(inp, { transcribe: audio => api.ai("transcribe", { audio }), label: "Speak your note" }); dict.classList.add("note-dict"); wrap.after(dict); }
    dict.querySelector(".dict-main")?.click();
  };
  const wrap = h("div.note-add", inp, mic, h("button.icon-btn", { type: "button", "aria-label": "Add note", onclick: add }, icon("plus")));
  return wrap;
}

// the 📝 button at the top opens this: today's notes, add by typing / voice / AI, and the history
export async function openNotes() {
  const day = todayStr();
  const list = h("div.note-list");
  const draw = async () => {
    let rows = [];
    try { rows = await api.select("notes", `select=*&done=eq.false&day=lte.${day}&order=sort,day.desc,created_at&limit=60`); } catch { /* offline */ }
    list.replaceChildren(rows.length ? rows.map(n => row(n, draw, { dateLabel: n.day === day ? null : "from " + fmtDate(n.day, { weekday: "short", day: "numeric", month: "short" }) }))
      : h("p.small.muted", { style: { margin: "6px 2px" } }, "No open notes. Done notes are in History."));
    refreshNotesBadge();
  };
  await draw();
  sheet("📝 Notes", [list, adder(day, draw),
    h("div.row", { style: { gap: "8px", marginTop: "12px" } },
      h("a.btn.small.grow", { href: "#/notes", onclick: () => [...document.querySelectorAll(".backdrop")].pop()?.click() }, icon("history"), "History"),
      h("button.btn.small.grow", { type: "button", onclick: () => { [...document.querySelectorAll(".backdrop")].pop()?.click(); setTimeout(() => import("./assistant.js").then(m => m.askSheet({ text: "নোট করে রাখো: " })), 260); } }, "✨ Note with AI"))],
    { actions: close => [h("button.btn.block", { onclick: () => close() }, "Done")] });
}
// open notes count on the 📝 button
export async function refreshNotesBadge() {
  try {
    const n = (await api.select("notes", `select=id&day=lte.${todayStr()}&done=eq.false&limit=60`)).length;
    document.querySelectorAll(".top-notes").forEach(b => { b.querySelector(".nav-badge")?.remove(); if (n) b.append(h("i.nav-badge.soft", String(n))); });
  } catch { /* offline */ }
}

// Today: all open notes, always open for a quick add
export async function notesCard() {
  const day = todayStr();
  const box = h("div.card.notes");
  const draw = async () => {
    let list = [];
    try {
      // every open note stays here until it is ticked or removed (not only the ones written today)
      list = await api.select("notes", `select=*&done=eq.false&day=lte.${day}&order=sort,day.desc,created_at&limit=60`);
    } catch { /* offline */ }
    box.replaceChildren(
      h("div.row.between", h("h3.mb0", "📝 Notes"), h("a.small", { href: "#/notes" }, "History →")),
      list.length ? h("div.note-list", list.map(n => row(n, draw, { dateLabel: n.day === day ? null : "from " + fmtDate(n.day, { weekday: "short", day: "numeric", month: "short" }) }))) : null,
      adder(day, draw));
  };
  await draw();
  return box;
}

// History: open notes first, then every done note by the day it was done
route("notes", async page => {
  page.append(backbar("Notes", "#/today"));
  const draw = async () => {
    const all = await api.select("notes", "select=*&order=day.desc,sort,created_at&limit=800");
    const today = todayStr();
    const open = all.filter(n => !n.done).sort((a, b) => (a.sort ?? 0) - (b.sort ?? 0) || b.day.localeCompare(a.day)), done = all.filter(n => n.done);
    const body = h("div");
    body.append(h("div.card.notes", h("h3", "Open"),
      open.length ? h("div.note-list", open.map(n => row(n, draw, { dateLabel: n.day !== today ? "from " + fmtDate(n.day, { weekday: "short", day: "numeric", month: "short" }) : null }))) : h("p.small.muted.keep", "Nothing open."),
      adder(today, draw)));
    const doneDay = n => (n.done_at ? new Date(new Date(n.done_at).getTime() + 6 * 3600e3).toISOString().slice(0, 10) : n.day);
    const days = [...new Set(done.map(doneDay))].sort().reverse();
    if (days.length) body.append(h("div.section-title", h("h2", `Done · ${done.length}`)));
    days.forEach(d => body.append(h("div.small.muted", { style: { margin: "10px 4px 4px", fontWeight: 600 } }, d === today ? "Today" : fmtDate(d, { weekday: "long", day: "numeric", month: "short" })),
      h("div.card.notes", h("div.note-list", done.filter(n => doneDay(n) === d).map(n => row(n, draw, { history: true }))))));
    if (!all.length) body.append(h("div.card.empty", h("p", "No notes yet.")));
    page.querySelector(".notes-body")?.replaceWith(body); body.className = "notes-body";
    refreshNotesBadge();
  };
  page.append(h("div.notes-body"));
  await draw();
}, { tab: "today" });
