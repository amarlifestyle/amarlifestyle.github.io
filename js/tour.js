/* © 2026 Musfiqur Rahman. All rights reserved. Unauthorized copying is prohibited. Proprietary — see LICENSE. */
// Amar Lifestyle — first-time guide: what each part does, one step at a time
import * as api from "./api.js";
import { h, sheet } from "./ui.js";
import { store } from "./app.js";
import { showTuition } from "./app.js";
import { deadlines } from "./exams.js";

const study = () => (store.profile?.roles || [store.profile?.occupation]).some(r => ["student", "school"].includes(r));
// every slide; NEW marks the ones added in the latest update (shown once as "What's new" to people who saw the old guide)
const steps = () => [
  ["👋", "Welcome!", ["Take 3 minutes for this guide. It shows where everything is."]],
  ["✅", "Today", ["Your tasks in order. The first one shows a countdown.", "When a task ends, tap Completed or Not Completed. Unmarked tasks lose DP at midnight.", "No internet? Mark anyway. It saves and syncs later."]],
  ["⏱️", "Timer", ["Tap Timer, pick the subject you are studying and start.", "It keeps running after midnight until you tap Stop. Study time goes into Study + Class."], "NEW"],
  ["💬", "AI chat", ["The middle button. Type or speak in Bangla or English, or send a photo.", "It shows every change first and does nothing until you say yes.", "Say \"ভার্সিটির সব ক্লাস বন্ধ করো\" for a break, and \"চালু করো\" to bring them back."], "NEW"],
  ["📅", "Routine", ["Set it once and it repeats every week.", "University tab has an ON / OFF switch for all classes."], "NEW"],
  ["🗓️", deadlines().tab.replace(/^\S+\s/, ""), ["Tap any date on the calendar to add an exam, CT or assignment on that day.", "After it is over you get a reminder to tap Done. Done gives DP."], "NEW"],
  ...(showTuition() ? [["🎓", "Tuition", ["Open a student. Take exam: pick one of the next tuition days for the exam.", "Chapters: add the syllabus, tick what is finished, skip what is not needed."], "NEW"]] : []),
  ...(study() ? [["📚", "Syllabus & marks", ["Add subjects and chapters. Tick a chapter when done and revision reminders come on Day 1, 7, 15 and 30.", "After a CT or exam, add the marks to see your results."]]] : []),
  ["📝", "Notes", ["The 📝 button at the top right. Tap a note to edit it, tick it when done."], "NEW"],
  ...(store.profile?.religion === "muslim" ? [["🕌", "Prayer", ["The current prayer shows on Today. Tap Prayed to earn DP."]]] : []),
  ["💳", "Money", ["Income, spending and bills" + (showTuition() ? ", tuition fees and attendance" : "") + ".", "Editing money needs your PIN."]],
  ["🏅", "Me", ["Your level for this month and how many of all your tasks you finished.", "Tap a day on the DP graph to open that day. The study graph shows if you are studying more or less."], "NEW"],
  ["📖", "My diary", ["On Me. Write a page or just speak it. Newest page on top.", "Pick a date to jump to it, or remove a page. Only you can see your diary."], "NEW"],
  ["🔔", "Notifications", ["Tap 🔔 at the top right and turn them on.", "Connect Telegram for loud reminders."]],
  ["✅", "Let's start", ["Set your routine first: type it, tell the AI, or send a photo.", "You can see this guide again from More → How to use."]],
];

export function showTour(force = false) {
  if (!force && api.LS.get("al_tour_v6")) return;
  // saw the old guide → show only what's new, once
  const onlyNew = !force && (api.LS.get("al_tour_v5") || api.LS.get("al_tour_v4"));
  const all = steps();
  const S = onlyNew ? [["🎉", "What's new", ["A few new things since last time. Take a quick look."]], ...all.filter(x => x[3] === "NEW")] : all;
  let i = 0;
  const box = h("div.tour");
  const draw = () => {
    const [ic, title, lines] = S[i];
    box.replaceChildren(
      h("div.tour-ic", ic),
      h("h3.tour-t", title),
      h("ul.tour-l", lines.map(l => h("li", l))),
      h("div.tour-dots", S.map((_, k) => h("i" + (k === i ? ".on" : "")))));
    box.classList.remove("tour-anim"); void box.offsetWidth; box.classList.add("tour-anim");
    back.style.visibility = i ? "visible" : "hidden";
    next.textContent = i === S.length - 1 ? "Start" : "Next";
  };
  const back = h("button.btn", { type: "button", onclick: () => { if (i) { i--; draw(); } } }, "Back");
  const next = h("button.btn.primary", { type: "button" }, "Next");
  let closeFn = null;
  next.onclick = () => { if (i < S.length - 1) { i++; draw(); } else closeFn?.(true); };
  const skip = h("button.linkbtn.small", { type: "button", onclick: () => closeFn?.(true), style: { display: "block", margin: "8px auto 0" } }, "Skip guide");
  sheet(onlyNew ? "What's new" : "How to use", [box, skip], { actions: close => { closeFn = close; return [back, next]; } }).then(() => {
    api.LS.set("al_tour_v4", 1); api.LS.set("al_tour_v5", 1); api.LS.set("al_tour_v6", 1);
    // then point at each part of the Today screen
    if (!onlyNew && (location.hash.startsWith("#/today") || location.hash === "" || location.hash === "#/")) setTimeout(() => import("./spots.js").then(m => m.showSpots(force)), 350);
  });
  draw();
}
