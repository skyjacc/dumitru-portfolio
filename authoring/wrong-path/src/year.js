const get = (id) => document.getElementById(id);
const design = get("landscape"),
  preview = get("preview");
const day = get("day"),
  hour = get("hour"),
  visit = get("visit");
const date = get("date"),
  time = get("time"),
  play = get("play"),
  now = get("today");
const scenes = [...document.querySelectorAll("nav button")],
  options = new URLSearchParams(location.search);
const file = location.protocol === "file:",
  target = file ? "*" : location.origin;
const names = [
  "января",
  "февраля",
  "марта",
  "апреля",
  "мая",
  "июня",
  "июля",
  "августа",
  "сентября",
  "октября",
  "ноября",
  "декабря",
];
const short = ["Янв", "Фев", "Мар", "Апр", "Май", "Июн", "Июл", "Авг", "Сен", "Окт", "Ноя", "Дек"];
const yearStart = 305;
const asDay = (offset) => yearCycle.cycle(yearStart + offset);
const asOffset = (ordinal) => yearCycle.cycle(ordinal - yearStart + 1) - 1;
const initial = yearCycle.fromQuery(location.search);
let scene = scenes.find((b) => b.dataset.scene === options.get("scene")) || scenes[0];
let offset = asOffset(initial.day);
let minutes = initial.localTime ? 14 * 60 : Math.min(1439, Math.floor(initial.hour * 60 + 0.0001));
let icePercent = null;
let playing = false,
  start = null,
  raf = 0,
  sendId = 0,
  busy = 0,
  ready = false,
  dirty = false,
  queued = 0,
  previous = "";
const stamp = (o = offset) => new Date(Date.UTC(2025, 0, Math.floor(asDay(o))));
const months = [];
const two = (n) => String(n).padStart(2, "0");
function pct(el) {
  el.style.setProperty("--at", ((Number(el.value) / Number(el.max)) * 100).toFixed(3) + "%");
}
function format(d) {
  return d.getUTCDate() + " " + names[d.getUTCMonth()];
}
function describe(c) {
  if (
    scene.dataset.scene === "Lake" &&
    c.ice > 0.001 &&
    icePercent !== null &&
    (icePercent || c.snow >= 0.005)
  ) {
    return "Лёд " + icePercent + "% · снег " + Math.round(c.snow * 100) + "%";
  }
  if (c.snow >= 0.005) {
    let pct = Math.round(c.snow * 100);
    if (scene.dataset.scene === "Lake") {
      if (c.ice > 0.969) return "Ледостав · снег " + pct + "%";
      if (c.thaw > 0.34) return "Полыньи · снег " + pct + "%";
      if (c.ice > 0.08) return "Лёд · снег " + pct + "%";
    }
    if (c.d > 44 && c.d < 105) return "Оттепель · снег " + pct + "%";
    return "Снег " + pct + "%";
  }
  if (scene.dataset.scene === "Lake" && c.ice > 0.086) return "Последний лёд";
  if (c.buds > 0.7 && c.d <= 93) return "Первые цветы";
  if (c.spring > 0.2) return "Цветение";
  if (c.summer > 0.2) return c.daylight > 0.3 ? "Летнее солнце" : "Летняя ночь";
  if (c.autumn > 0.36) return "Листопад";
  if (c.late > 0.24) return "Поздняя осень";
  if (c.greenery > 0.45) return "Зелень";
  return "Межсезонье";
}
for (let j = 0; j < 12; j++) {
  const m = (j + 10) % 12,
    b = document.createElement("button");
  const d = new Date(2025, m, 15, 12);
  b.type = "button";
  b.textContent = short[m];
  b.title = "15 " + names[m];
  b.setAttribute("aria-label", b.title);
  b.addEventListener("click", () => {
    stop();
    offset = asOffset(yearCycle.dayOf(d));
    refresh();
  });
  get("months").append(b);
  months[m] = b;
}
function send() {
  queued = 0;
  if (!dirty || !ready || busy || document.hidden) return;
  busy = ++sendId;
  dirty = false;
  design.contentWindow.postMessage(
    { kind: "calendar", scene: scene.dataset.scene, day: asDay(offset), hour: minutes / 60, id: busy },
    target,
  );
}
function request() {
  dirty = true;
  if (ready && !busy && !queued) queued = requestAnimationFrame(send);
}
function refresh() {
  const d = stamp(),
    m = d.getUTCMonth(),
    title = format(d);
  day.value = Math.min(364, Math.floor(offset));
  hour.value = minutes;
  pct(day);
  pct(hour);
  const text = two(Math.floor(minutes / 60)) + ":" + two(minutes % 60);
  const o = asDay(offset),
    climate = yearCycle.climate(o, minutes / 60);
  const info = describe(climate);
  if (previous !== title + text + info) {
    previous = title + text + info;
    if (date.textContent !== title) date.textContent = title;
    if (time.textContent !== text) time.textContent = text;
    day.setAttribute("aria-valuetext", title);
    hour.setAttribute("aria-valuetext", text);
    get("status").textContent = info;
    months.forEach((v, i) => {
      if (i === m) v.setAttribute("aria-current", "date");
      else v.removeAttribute("aria-current");
    });
  }
  visit.href =
    scene.dataset.scene +
    ".html?day=" +
    Math.min(365.999999, o).toFixed(6) +
    "&hour=" +
    (minutes / 60).toFixed(6);
  request();
}
function switchScene(choice) {
  ready = false;
  busy = 0;
  scene = choice;
  icePercent = null;
  previous = "";
  for (const b of scenes) b.setAttribute("aria-pressed", String(b === choice));
  design.title = choice.textContent + ". Анимация ASCII";
  preview.setAttribute("aria-busy", "true");
  refresh();
  design.src = visit.href + "&study";
}
addEventListener("message", (e) => {
  if (e.source !== design.contentWindow || (!file && e.origin !== target)) return;
  const m = e.data;
  if (!m || m.scene !== scene.dataset.scene) return;
  if (m.kind === "layout" && scene.dataset.scene === "Lake" && Number.isFinite(m.ice)) {
    icePercent = Math.round(100 * m.ice);
    get("status").textContent = describe(yearCycle.climate(asDay(offset), minutes / 60));
  } else if (m.kind === "ready") {
    preview.setAttribute("aria-busy", "false");
    ready = true;
    busy = 0;
    request();
  } else if (m.kind === "rendered" && busy === m.id) {
    if (scene.dataset.scene === "Lake" && Number.isFinite(m.ice)) {
      icePercent = Math.round(100 * m.ice);
      const detail = describe(yearCycle.climate(asDay(offset), minutes / 60));
      if (get("status").textContent !== detail) get("status").textContent = detail;
    }
    busy = 0;
    if (dirty && !queued) send();
  }
});
function updateButton() {
  play.querySelector("span").textContent = playing ? "II" : ">";
  play.querySelector("b").textContent = playing ? "Пауза" : "Проиграть год";
}
function stop() {
  playing = false;
  start = null;
  cancelAnimationFrame(raf);
  raf = 0;
  updateButton();
}
function tick(t) {
  raf = 0;
  if (document.hidden || !playing) return;
  if (start === null || !ready) start = t;
  const dt = t - start;
  if (dt >= 31) {
    start = t;
    offset = (offset + (Math.min(125, dt) * 365) / 42000) % 365;
    refresh();
  }
  raf = requestAnimationFrame(tick);
}
play.addEventListener("click", () => {
  if (playing) {
    stop();
    return;
  }
  playing = true;
  start = null;
  updateButton();
  raf = requestAnimationFrame(tick);
});
document.addEventListener("visibilitychange", () => {
  start = null;
  cancelAnimationFrame(raf);
  raf = 0;
  if (!document.hidden) {
    if (playing) raf = requestAnimationFrame(tick);
    request();
  }
});
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape") stop();
});
for (const button of scenes)
  button.addEventListener("click", () => {
    if (scene !== button) switchScene(button);
  });
day.addEventListener("pointerdown", stop);
day.addEventListener("input", () => {
  stop();
  offset = Number(day.value) + 0.5;
  refresh();
});
hour.addEventListener("input", () => {
  minutes = Number(hour.value);
  refresh();
});
for (const b of document.querySelectorAll("[data-hour]"))
  b.addEventListener("click", () => {
    minutes = Number(b.dataset.hour) * 60;
    refresh();
  });
now.addEventListener("click", () => {
  stop();
  const d = new Date();
  offset = asOffset(yearCycle.dayOf(d));
  minutes = d.getHours() * 60 + d.getMinutes();
  refresh();
});
switchScene(scene);
