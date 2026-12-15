/* EpiLog phone app. Plain JavaScript, no build step.
 * Data lives in PocketBase on the same server (window.PocketBase SDK).
 * All values from the server are inserted with textContent (never as HTML). */
(() => {
"use strict";

const pb = new PocketBase(location.origin);
pb.autoCancellation(false);

// ------------------------------------------------------------------ i18n
const LANGS = Object.keys(window.I18N);
let lang = localStorage.getItem("lang") || ((navigator.language || "en").slice(0, 2) === "es" ? "es" : "en");
if (!LANGS.includes(lang)) lang = "en";
document.documentElement.lang = lang;
const t = (k) => (I18N[lang] && I18N[lang][k]) || I18N.en[k] || k;

// ------------------------------------------------------------------ dom helpers
function h(tag, attrs, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v == null || v === false) continue;
    if (k.startsWith("on") && typeof v === "function") el.addEventListener(k.slice(2), v);
    else if (k === "class") el.className = v;
    else if (k === "value") el.value = v;
    else if (k === "checked") el.checked = !!v;
    else el.setAttribute(k, v === true ? "" : v);
  }
  for (const kid of kids.flat(Infinity)) {
    if (kid == null || kid === false) continue;
    el.append(kid instanceof Node ? kid : document.createTextNode(String(kid)));
  }
  return el;
}

const ICONS = {
  absence: '<circle cx="12" cy="12" r="9"/><path d="M8 12h8"/>',
  crisis: '<path d="M3 12h4l2-6 4 12 2-6h6"/>',
  myoclonic: '<path d="M4 16l4-8 4 8 4-8 4 8"/>',
  aura: '<path d="M12 3v3M12 18v3M3 12h3M18 12h3M5.6 5.6l2.1 2.1M16.3 16.3l2.1 2.1M5.6 18.4l2.1-2.1M16.3 7.7l2.1-2.1"/><circle cx="12" cy="12" r="3"/>',
  other: '<circle cx="12" cy="12" r="1"/><circle cx="6" cy="12" r="1"/><circle cx="18" cy="12" r="1"/>',
  dose: '<rect x="3" y="9" width="18" height="6" rx="3" transform="rotate(-45 12 12)"/><path d="M9.5 9.5l5 5"/>',
  screen: '<rect x="3" y="4" width="18" height="12" rx="2"/><path d="M8 20h8M12 16v4"/>',
  appointment: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/>',
  home: '<path d="M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/>',
  history: '<path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5M12 7v5l3 2"/>',
  report: '<path d="M6 2h9l5 5v15H6z"/><path d="M14 2v6h6M9 13h8M9 17h8"/>',
  settings: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>',
  back: '<path d="M15 18l-6-6 6-6"/>',
  chevron: '<path d="M6 9l6 6 6-6"/>',
  video: '<rect x="2" y="6" width="14" height="12" rx="2"/><path d="M16 10l6-3v10l-6-3z"/>',
  camera: '<path d="M4 7h3l2-3h6l2 3h3a1 1 0 0 1 1 1v11a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V8a1 1 0 0 1 1-1z"/><circle cx="12" cy="13" r="4"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  check: '<path d="M5 12l5 5 9-10"/>',
  timer: '<circle cx="12" cy="13" r="8"/><path d="M12 9v4l2 2M9 2h6"/>',
};
function icon(name) {
  const s = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  s.setAttribute("viewBox", "0 0 24 24");
  s.setAttribute("fill", "none");
  s.setAttribute("stroke", "currentColor");
  s.setAttribute("stroke-width", "2");
  s.setAttribute("stroke-linecap", "round");
  s.setAttribute("stroke-linejoin", "round");
  s.setAttribute("aria-hidden", "true");
  s.innerHTML = ICONS[name] || ""; // constant strings only
  return s;
}

const app = document.getElementById("app");
function mount(...nodes) {
  app.replaceChildren(...nodes);
  window.scrollTo(0, 0);
}

let toastTimer;
function toast(msg) {
  const el = document.getElementById("toast");
  el.textContent = msg;
  el.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => (el.hidden = true), 2600);
}

function errMsg(err) {
  console.error(err);
  const data = err && err.response && err.response.data;
  if (data && typeof data === "object") {
    const first = Object.entries(data)[0];
    if (first && first[1] && first[1].message) return `${first[0]}: ${first[1].message}`;
  }
  return (err && err.response && err.response.message) || t("errorGeneric");
}

// ------------------------------------------------------------------ dates
const pad = (n) => String(n).padStart(2, "0");
const toPB = (d) => d.toISOString().replace("T", " ");
const fromPB = (s) => (s ? new Date(s.replace(" ", "T")) : null);
const localDay = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const toLocalInput = (d) => `${localDay(d)}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
const fromLocalInput = (v) => (v ? new Date(v) : null);
const startOfDay = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
const addDays = (d, n) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
const locale = () => (lang === "es" ? "es-CO" : "en-US");
const fmtTime = (d) => d.toLocaleTimeString(locale(), { hour: "numeric", minute: "2-digit" });
const fmtDate = (d) => d.toLocaleDateString(locale(), { day: "numeric", month: "short", year: "numeric" });
const fmtDayLabel = (d) => {
  const today = startOfDay(new Date());
  const diff = Math.round((today - startOfDay(d)) / 864e5);
  if (diff === 0) return t("today");
  return d.toLocaleDateString(locale(), { weekday: "long", day: "numeric", month: "long" });
};
const shortWhen = (d) => {
  const diff = Math.round((startOfDay(new Date()) - startOfDay(d)) / 864e5);
  const day = diff === 0 ? "" : d.toLocaleDateString(locale(), { day: "numeric", month: "short" });
  return h("span", {}, day ? h("div", {}, day) : null, h("div", {}, fmtTime(d)));
};
const fmtDuration = (sec) => {
  sec = Math.round(sec || 0);
  if (!sec) return "";
  const m = Math.floor(sec / 60), s = sec % 60;
  return m ? `${m} ${t("minutes")}${s ? ` ${s} ${t("seconds")}` : ""}` : `${s} ${t("seconds")}`;
};

// ------------------------------------------------------------------ state
const state = {
  children: [],
  childId: localStorage.getItem("childId") || "",
  meds: [], // all medications of the current child
};
const child = () => state.children.find((c) => c.id === state.childId);
const filterChild = (extra) => pb.filter("child = {:c}" + (extra ? ` && (${extra})` : ""), { c: state.childId });

async function loadChildren() {
  state.children = await pb.collection("children").getFullList({ sort: "name" });
  if (!state.children.find((c) => c.id === state.childId)) {
    state.childId = state.children[0] ? state.children[0].id : "";
    localStorage.setItem("childId", state.childId);
  }
}
async function loadMeds() {
  state.meds = state.childId
    ? await pb.collection("medications").getFullList({ filter: filterChild(), sort: "-active,name" })
    : [];
}
const medById = (id) => state.meds.find((m) => m.id === id);
const userName = (r) => {
  const u = r.expand && r.expand.logged_by;
  return u ? u.name || u.username : "";
};

// ------------------------------------------------------------------ shared UI pieces
function topBar(title, { back = null, right = null } = {}) {
  return h("header", { class: "top" },
    back ? h("button", { class: "iconbtn", "aria-label": t("back"), onclick: () => (back === true ? history.back() : go(back)) }, icon("back")) : null,
    h("h1", {}, title),
    right);
}

function navBar(active) {
  const link = (route, ic, label) =>
    h("a", { href: "#" + route, class: active === route ? "on" : "" }, icon(ic), label);
  return h("nav", { class: "nav" },
    link("/", "home", t("today")),
    link("/history", "history", t("history")),
    link("/appointments", "appointment", t("appointments")),
    link("/report", "report", t("report").split(" ")[0]),
    link("/settings", "settings", t("more")));
}

function chipGroup(values, selected, { multi = false, label = (v) => t(v), onchange } = {}) {
  let sel = new Set(multi ? selected || [] : selected ? [selected] : []);
  const btns = values.map((v) => {
    const b = h("button", { type: "button", class: "chip", "aria-pressed": String(sel.has(v)) }, label(v));
    b.addEventListener("click", () => {
      if (multi) sel.has(v) ? sel.delete(v) : sel.add(v);
      else sel = sel.has(v) ? new Set() : new Set([v]);
      btns.forEach((x, i) => x.setAttribute("aria-pressed", String(sel.has(values[i]))));
      onchange && onchange(get());
    });
    return b;
  });
  const get = () => (multi ? [...sel] : [...sel][0] || "");
  const set = (v) => {
    sel = new Set(multi ? v || [] : v ? [v] : []);
    btns.forEach((x, i) => x.setAttribute("aria-pressed", String(sel.has(values[i]))));
  };
  return { el: h("div", { class: "chips" }, btns), get, set };
}

function field(labelText, control, hint) {
  return h("div", { class: "field" }, h("label", { class: "label" }, labelText), control, hint ? h("div", { class: "hint" }, hint) : null);
}

function stepper(value, min = 1) {
  let v = value || min;
  const out = h("output", {}, String(v));
  const set = (n) => { v = Math.max(min, n); out.textContent = String(v); };
  const el = h("div", { class: "stepper" },
    h("button", { type: "button", "aria-label": "-", onclick: () => set(v - 1) }, "−"),
    out,
    h("button", { type: "button", "aria-label": "+", onclick: () => set(v + 1) }, "+"));
  return { el, get: () => v };
}

function durationInput(seconds, quick) {
  const min = h("input", { type: "number", inputmode: "numeric", min: "0", placeholder: "0", value: seconds ? Math.floor(seconds / 60) : "" });
  const sec = h("input", { type: "number", inputmode: "numeric", min: "0", max: "59", placeholder: "0", value: seconds ? Math.round(seconds % 60) : "" });
  const set = (s) => { min.value = Math.floor(s / 60) || ""; sec.value = Math.round(s % 60) || ""; };
  const chips = quick ? chipGroup(quick.map(String), "", { label: (v) => fmtDuration(+v), onchange: (v) => v && set(+v) }) : null;
  const el = h("div", {},
    chips ? chips.el : null,
    h("div", { class: "row", style: chips ? "margin-top:10px" : "" },
      h("div", { class: "grow" }, min), h("span", { class: "muted" }, t("minutes")),
      h("div", { class: "grow" }, sec), h("span", { class: "muted" }, t("seconds"))));
  return { el, get: () => (+min.value || 0) * 60 + (+sec.value || 0) };
}

function whenInput(date) {
  const input = h("input", { type: "datetime-local", value: toLocalInput(date || new Date()), required: true });
  return { el: input, get: () => fromLocalInput(input.value) };
}

function primaryActions(...btns) {
  return h("div", { class: "actions" }, btns);
}

async function confirmDelete(collection, record, after) {
  if (!confirm(t("confirmDelete"))) return;
  try {
    await pb.collection(collection).delete(record.id);
    toast(t("deleted"));
    after ? after() : history.back();
  } catch (err) {
    toast(errMsg(err));
  }
}

function sheet(...content) {
  const bg = h("div", { class: "sheet-bg", onclick: (e) => e.target === bg && bg.remove() },
    h("div", { class: "sheet", role: "dialog" }, content));
  document.body.append(bg);
  return bg;
}

// ------------------------------------------------------------------ video
async function videoPlayer(record) {
  const box = h("div", { class: "videobox" });
  const show = (url) => box.replaceChildren(h("video", { src: url, controls: true, playsinline: true, preload: "metadata" }));
  if (record.video) {
    const token = await pb.files.getToken();
    show(pb.files.getURL(record, record.video, { token }));
  } else if (record.video_remote_id) {
    const btn = h("button", { type: "button", class: "btn ghost" }, icon("video"), t("playVideo"));
    btn.addEventListener("click", async () => {
      btn.disabled = true;
      try {
        const res = await pb.send(`/api/epilog/events/${record.id}/video`, { method: "GET" });
        show(res.url);
        box.querySelector("video").play().catch(() => {});
      } catch (err) {
        btn.disabled = false;
        toast(t("videoUnavailable"));
      }
    });
    box.append(h("div", { class: "muted small" }, t("videoInSharePoint")), btn);
  }
  return box;
}

function videoPicker() {
  let file = null;
  const name = h("div", { class: "muted small" });
  const pick = (capture) => {
    const inp = h("input", { type: "file", accept: "video/*", ...(capture ? { capture: "environment" } : {}) });
    inp.addEventListener("change", () => {
      file = inp.files[0] || null;
      name.textContent = file ? `${file.name || "video"} · ${(file.size / 1048576).toFixed(1)} MB` : "";
      clear.hidden = !file;
    });
    inp.click();
  };
  const clear = h("button", { type: "button", class: "btn danger", hidden: true, onclick: () => { file = null; name.textContent = ""; clear.hidden = true; } }, t("removeVideo"));
  const el = h("div", { class: "videobox" },
    h("div", { class: "row" },
      h("button", { type: "button", class: "btn ghost grow", onclick: () => pick(true) }, icon("camera"), t("recordVideo")),
      h("button", { type: "button", class: "btn ghost grow", onclick: () => pick(false) }, t("chooseVideo"))),
    name, clear);
  return { el, get: () => file };
}

// Upload with a progress bar (the SDK has no upload progress).
function uploadVideo(recordId, file, onProgress) {
  return new Promise((resolve, reject) => {
    const fd = new FormData();
    fd.append("video", file);
    const xhr = new XMLHttpRequest();
    xhr.open("PATCH", `/api/collections/events/records/${recordId}`);
    xhr.setRequestHeader("Authorization", pb.authStore.token);
    xhr.upload.onprogress = (e) => e.lengthComputable && onProgress(e.loaded / e.total);
    xhr.onload = () => (xhr.status < 300 ? resolve(JSON.parse(xhr.responseText)) : reject(new Error(xhr.responseText)));
    xhr.onerror = () => reject(new Error("network"));
    xhr.send(fd);
  });
}

function uploadOverlay() {
  const bar = h("i");
  const pct = h("div", { class: "center muted" }, "0%");
  const bg = sheet(h("h3", {}, t("uploading")), h("div", { class: "progress" }, bar), pct);
  bg.onclick = null;
  return {
    set(p) { bar.style.width = `${Math.round(p * 100)}%`; pct.textContent = `${Math.round(p * 100)}%`; },
    close() { bg.remove(); },
  };
}

// ------------------------------------------------------------------ router
const routes = [
  [/^\/login$/, viewLogin, true],
  [/^\/$/, viewHome],
  [/^\/timer$/, viewTimer],
  [/^\/log\/(absence|crisis|other)$/, (type) => viewEventForm({ type })],
  [/^\/log\/dose$/, () => viewDoseForm()],
  [/^\/log\/screen$/, () => viewScreenForm()],
  [/^\/log\/appointment$/, () => viewApptForm()],
  [/^\/entry\/(events|doses|screen_time|appointments)\/(\w+)$/, viewEntry],
  [/^\/history$/, viewHistory],
  [/^\/appointments$/, viewAppointments],
  [/^\/meds$/, viewMeds],
  [/^\/meds\/(new|\w+)$/, viewMedForm],
  [/^\/report$/, viewReport],
  [/^\/settings$/, viewSettings],
  [/^\/child\/(new|\w+)$/, viewChildForm],
];
function go(path) {
  if (location.hash === "#" + path) render();
  else location.hash = path;
}
let renderSeq = 0;
async function render() {
  const seq = ++renderSeq;
  const path = location.hash.slice(1) || "/";
  if (!pb.authStore.isValid) {
    if (path !== "/login") return go("/login");
  }
  for (const [re, fn, isPublic] of routes) {
    const m = path.match(re);
    if (!m) continue;
    try {
      if (!isPublic) {
        if (!state.children.length || seq === 1) await loadChildren();
        if (!state.childId && !path.startsWith("/child/") && path !== "/settings") return viewNoChild();
        await loadMeds();
      }
      if (seq !== renderSeq) return;
      await fn(...m.slice(1));
    } catch (err) {
      if (err && err.status === 401) { pb.authStore.clear(); return go("/login"); }
      mount(topBar(t("appName")), h("div", { class: "card" }, h("p", { class: "err" }, errMsg(err)),
        h("button", { class: "btn", onclick: render }, "↻")));
    }
    return;
  }
  go("/");
}
window.addEventListener("hashchange", render);

// ------------------------------------------------------------------ login
function viewLogin() {
  const user = h("input", { type: "text", autocomplete: "username", autocapitalize: "none", required: true });
  const pass = h("input", { type: "password", autocomplete: "current-password", required: true });
  const err = h("p", { class: "err", hidden: true });
  const btn = h("button", { class: "btn block", type: "submit" }, t("signIn"));
  const form = h("form", {}, field(t("username"), user), field(t("password"), pass), err, btn);
  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    btn.disabled = true;
    err.hidden = true;
    try {
      await pb.collection("users").authWithPassword(user.value.trim(), pass.value);
      state.children = [];
      go("/");
    } catch (ex) {
      err.textContent = ex.status === 400 ? t("signInFailed") : errMsg(ex);
      err.hidden = false;
    } finally {
      btn.disabled = false;
    }
  });
  mount(h("div", { class: "login" },
    h("img", { class: "logo", src: "/assets/icon.svg", alt: "" }),
    h("h1", { class: "center" }, t("appName")),
    h("div", { class: "card" }, form),
    langSwitch()));
}

function langSwitch() {
  return h("div", { class: "chips", style: "justify-content:center" },
    LANGS.map((l) => h("button", { type: "button", class: "chip", "aria-pressed": String(l === lang),
      onclick: () => { lang = l; localStorage.setItem("lang", l); document.documentElement.lang = l; render(); } }, l.toUpperCase())));
}

function viewNoChild() {
  mount(topBar(t("appName")),
    h("div", { class: "card center" },
      h("h3", {}, t("noChildTitle")), h("p", { class: "muted" }, t("noChildText")),
      h("a", { class: "btn", href: "#/child/new" }, icon("plus"), t("addChild"))),
    navBar("/"));
}

// ------------------------------------------------------------------ home
function childSwitcher() {
  const c = child();
  return h("button", { class: "childpill", onclick: () => {
    const s = sheet(h("h3", {}, t("child")),
      h("ul", { class: "list" }, state.children.map((k) =>
        h("li", { class: "item", onclick: () => { state.childId = k.id; localStorage.setItem("childId", k.id); s.remove(); render(); } },
          h("div", { class: "main" }, h("div", { class: "title" }, k.name)),
          k.id === state.childId ? icon("check") : null))),
      h("a", { class: "btn ghost block", href: "#/child/new", onclick: () => s.remove() }, icon("plus"), t("addChild")));
  } }, c ? c.name : "", state.children.length > 1 ? icon("chevron") : null);
}

async function viewHome() {
  const now = new Date();
  const dayStart = startOfDay(now), dayEnd = addDays(dayStart, 1);
  const range = pb.filter("{:a} <= started_at && started_at < {:b}", { a: toPB(dayStart), b: toPB(dayEnd) });
  const [events, screens, doses] = await Promise.all([
    pb.collection("events").getFullList({ filter: filterChild(range) }),
    pb.collection("screen_time").getFullList({ filter: filterChild(range) }),
    pb.collection("doses").getFullList({ filter: filterChild(pb.filter("day = {:d}", { d: localDay(now) })) }),
  ]);
  const absences = events.filter((e) => e.type === "absence").reduce((s, e) => s + (e.count || 1), 0);
  const screenMin = screens.reduce((s, e) => s + (e.minutes || 0), 0);

  const logBtn = (type, route, extra = "") =>
    h("button", { class: `logbtn t-${type} ${extra}`, onclick: () => go(route) }, icon(type), t(type));

  mount(
    h("header", { class: "top" }, h("div", { class: "grow" }, childSwitcher())),
    h("h2", { style: "margin-top:4px" }, t("whatHappened")),
    h("div", { class: "logs" },
      h("button", { class: "logbtn t-crisis wide", onclick: () => go("/timer") }, icon("crisis"), t("crisis")),
      logBtn("absence", "/log/absence"),
      logBtn("dose", "/log/dose"),
      logBtn("screen", "/log/screen"),
      logBtn("appointment", "/log/appointment"),
      h("button", { class: "logbtn t-other wide", onclick: () => go("/log/other") }, icon("other"), `${t("myoclonic")} · ${t("aura")} · ${t("other")}`)),
    h("h2", {}, t("today")),
    h("div", { class: "card stats" },
      h("div", { class: "stat" }, h("b", {}, String(absences)), h("span", {}, t("absencesToday"))),
      h("div", { class: "stat" }, h("b", {}, String(screenMin)), h("span", {}, t("screenToday")))),
    dosesTodayCard(doses, now),
    h("h2", {}, t("recent")),
    await recentList(),
    navBar("/"));
}

// Doses are expected only from the first dose on (or from when the medicine was added).
function firstDose(med) {
  const d = fromPB(med.started_on || med.created);
  // older entries stored only a date at 12:00 UTC: treat them as the start of that day
  if (med.started_on && /12:00:00\.000Z$/.test(med.started_on)) return startOfDay(d);
  return d;
}

function scheduleFor(med) {
  return (Array.isArray(med.times) ? med.times : []).filter((x) => /^\d{2}:\d{2}$/.test(x)).sort();
}

function dosesTodayCard(doses, now) {
  const active = state.meds.filter((m) => m.active);
  const card = h("div", { class: "card" });
  card.append(h("h3", {}, t("dosesToday")));
  if (!active.length) {
    card.append(h("p", { class: "muted" }, t("noMedsYet")), h("a", { class: "btn ghost", href: "#/meds" }, t("setUpMeds")));
    return card;
  }
  const day = localDay(now);
  for (const med of active) {
    const first = firstDose(med);
    for (const slot of scheduleFor(med)) {
      const due = new Date(now); due.setHours(+slot.slice(0, 2), +slot.slice(3), 0, 0);
      if (due < first && !doses.find((d) => d.medication === med.id && d.slot === slot && d.day === day)) continue;
      const done = doses.find((d) => d.medication === med.id && d.slot === slot && d.day === day);
      const row = h("div", { class: "doserow" },
        h("div", { class: "main" },
          h("div", { class: "title" }, `${slot} · ${med.name}`),
          h("div", { class: "muted small" }, [med.dose, med.unit].filter(Boolean).join(" "))));
      if (done) {
        row.append(h("span", { class: done.status === "missed" ? "bad" : "ok" }, done.status === "missed" ? t("missed") : `✓ ${t("given")}`));
        row.addEventListener("click", () => go(`/entry/doses/${done.id}`));
      } else {
        const mark = async (status) => {
          try {
            await pb.collection("doses").create({
              child: state.childId, medication: med.id, status, slot, day,
              taken_at: toPB(new Date()), amount: med.dose || 0,
            });
            toast(t("saved"));
            render();
          } catch (err) { toast(errMsg(err)); }
        };
        row.append(
          h("button", { class: "chip", onclick: () => mark("missed") }, t("missed")),
          h("button", { class: "btn", style: "min-height:44px;padding:8px 14px", onclick: () => mark("taken") }, icon("check"), t("given")));
      }
      card.append(row);
    }
  }
  return card;
}

// ------------------------------------------------------------------ entries list (home + history)
function summarize(col, r) {
  if (col === "events") {
    const bits = [fmtDuration(r.duration_sec), r.location ? t(r.location) : "", r.description].filter(Boolean);
    return { kind: r.type, title: typeLabel(r), sub: bits.join(" · "), date: fromPB(r.started_at), video: !!(r.video || r.video_remote_id) };
  }
  if (col === "doses") {
    const m = medById(r.medication);
    const st = r.status === "taken" ? t("given") : t(r.status);
    return { kind: "dose", title: `${m ? m.name : t("medicine")} · ${st}`, sub: [r.amount ? `${r.amount} ${m ? m.unit : ""}` : "", r.slot].filter(Boolean).join(" · "), date: fromPB(r.taken_at) };
  }
  if (col === "screen_time") {
    return { kind: "screen", title: `${t("screen")} · ${r.minutes} ${t("minutes")}`, sub: [r.device ? t(r.device) : "", r.notes].filter(Boolean).join(" · "), date: fromPB(r.started_at) };
  }
  return { kind: "appointment", title: [r.specialty, r.doctor].filter(Boolean).join(" · ") || t("appointment"), sub: [t(r.status), r.place].filter(Boolean).join(" · "), date: fromPB(r.date) };
}

function typeLabel(e) {
  return t(e.type) + (e.type === "crisis" && e.convulsed ? ` · ${t("withConvulsions")}` : "") + (e.count > 1 ? ` ×${e.count}` : "");
}

const DATE_FIELD = { events: "started_at", doses: "taken_at", screen_time: "started_at", appointments: "date" };

async function fetchEntries(cols, before, limit) {
  const lists = await Promise.all(cols.map(async (col) => {
    const f = DATE_FIELD[col];
    const extra = before ? pb.filter(`${f} < {:b}`, { b: toPB(before) }) : (col === "appointments" ? pb.filter(`${f} <= {:n}`, { n: toPB(new Date()) }) : "");
    const res = await pb.collection(col).getList(1, limit, { filter: filterChild(extra), sort: `-${f}`, expand: "logged_by" });
    return res.items.map((r) => ({ col, r, s: summarize(col, r) }));
  }));
  return lists.flat().sort((a, b) => b.s.date - a.s.date).slice(0, limit);
}

function entryItem({ col, r, s }, showDay = false) {
  const who = userName(r);
  return h("li", { class: "item", onclick: () => go(`/entry/${col}/${r.id}`) },
    h("div", { class: `dot t-${s.kind}` }, icon(ICONS[s.kind] ? s.kind : "other")),
    h("div", { class: "main" },
      h("div", { class: "title" }, s.title, s.video ? " " : "", s.video ? icon("video") : ""),
      h("div", { class: "sub" }, [s.sub, who ? `${t("loggedBy")} ${who}` : ""].filter(Boolean).join(" · "))),
    h("div", { class: "when" }, showDay ? shortWhen(s.date) : fmtTime(s.date)));
}

async function recentList() {
  const items = await fetchEntries(["events", "doses", "screen_time", "appointments"], null, 8);
  if (!items.length) return h("p", { class: "muted" }, t("nothingYet"));
  return h("div", { class: "card", style: "padding:4px 12px" },
    h("ul", { class: "list" }, items.map((x) => entryItem(x, true))),
    h("a", { class: "btn ghost block", href: "#/history", style: "margin:8px 0" }, t("seeAll")));
}

async function viewHistory() {
  const filters = { all: ["events", "doses", "screen_time", "appointments"], seizures: ["events"], dose: ["doses"], screen: ["screen_time"], appointment: ["appointments"] };
  let current = sessionStorage.getItem("histFilter") || "all";
  if (!filters[current]) current = "all";
  const listEl = h("div");
  const more = h("button", { class: "btn ghost block", hidden: true }, t("loadMore"));
  let before = null, lastDay = "";

  async function load(reset) {
    if (reset) { before = null; lastDay = ""; listEl.replaceChildren(h("p", { class: "muted" }, t("loading"))); }
    const items = await fetchEntries(filters[current], before, 30);
    if (reset) listEl.replaceChildren();
    if (reset && !items.length) listEl.append(h("p", { class: "muted" }, t("nothingYet")));
    let ul = listEl.lastElementChild && listEl.lastElementChild.tagName === "UL" ? listEl.lastElementChild : null;
    for (const x of items) {
      const d = localDay(x.s.date);
      if (d !== lastDay) {
        lastDay = d;
        listEl.append(h("div", { class: "day" }, fmtDayLabel(x.s.date)));
        ul = h("ul", { class: "list card", style: "padding:0 12px" });
        listEl.append(ul);
      }
      ul.append(entryItem(x));
    }
    if (items.length) before = items[items.length - 1].s.date;
    more.hidden = items.length < 30;
  }
  more.addEventListener("click", () => load(false).catch((e) => toast(errMsg(e))));

  const chips = chipGroup(Object.keys(filters), current, {
    label: (k) => (k === "all" ? t("all") : k === "seizures" ? t("seizures") : t(k)),
    onchange: (v) => { current = v || "all"; if (!v) chips.set("all"); sessionStorage.setItem("histFilter", current); load(true).catch((e) => toast(errMsg(e))); },
  });
  mount(topBar(t("history")), chips.el, listEl, h("div", { class: "spacer" }), more, navBar("/history"));
  await load(true);
}

async function viewEntry(col, id) {
  const r = await pb.collection(col).getOne(id, { expand: "logged_by" });
  if (col === "events") return viewEventForm({ type: r.type, record: r });
  if (col === "doses") return viewDoseForm(r);
  if (col === "screen_time") return viewScreenForm(r);
  return viewApptForm(r);
}

function deleteButton(col, r) {
  if (!r || r.logged_by !== pb.authStore.record.id) return null;
  return h("button", { type: "button", class: "btn danger block", style: "margin-top:8px", onclick: () => confirmDelete(col, r) }, t("delete"));
}

function loggedInfo(r) {
  if (!r) return null;
  const who = userName(r);
  return h("p", { class: "muted small" }, [fmtDate(fromPB(r.created)), fmtTime(fromPB(r.created)), who ? `${t("loggedBy")} ${who}` : ""].join(" "));
}

// ------------------------------------------------------------------ crisis timer
function viewTimer() {
  const KEY = "timerStart";
  let start = +localStorage.getItem(KEY) || 0;
  const clock = h("div", { class: "clock" }, "0:00");
  const warn = h("div", { class: "alert", hidden: true }, t("timerOver5"));
  const btn = h("button", { class: "bigbtn start" });
  const label = h("div", { class: "muted" });
  let tick, warned = false;

  function update() {
    if (!start) { clock.textContent = "0:00"; return; }
    const s = Math.floor((Date.now() - start) / 1000);
    clock.textContent = `${Math.floor(s / 60)}:${pad(s % 60)}`;
    if (s >= 300) {
      warn.hidden = false;
      if (!warned && navigator.vibrate) navigator.vibrate([400, 200, 400]);
      warned = true;
    }
  }
  function paint() {
    btn.className = `bigbtn ${start ? "stop" : "start"}`;
    btn.textContent = start ? t("timerStop") : t("timerStart");
    label.textContent = start ? t("timerRunning") : t("timerHint");
    rec.hidden = !start;
    update();
  }
  btn.addEventListener("click", () => {
    if (!start) {
      start = Date.now();
      localStorage.setItem(KEY, String(start));
      clearInterval(tick);
      tick = setInterval(update, 250);
      paint();
    } else {
      const startedAt = new Date(start), dur = (Date.now() - start) / 1000;
      localStorage.removeItem(KEY);
      clearInterval(tick);
      viewEventForm({ type: "crisis", startedAt, duration: Math.round(dur), file: pendingVideo });
    }
  });
  // Recording while the timer runs: the clock keeps counting from the start time.
  let pendingVideo = null;
  const recName = h("div", { class: "muted small" });
  const rec = h("div", { hidden: true },
    h("button", { type: "button", class: "btn ghost", onclick: () => {
      const inp = h("input", { type: "file", accept: "video/*", capture: "environment" });
      inp.addEventListener("change", () => { pendingVideo = inp.files[0] || null; recName.textContent = pendingVideo ? `✓ ${t("video")}` : ""; });
      inp.click();
    } }, icon("camera"), t("recordVideo")), recName);

  if (start) tick = setInterval(update, 250);
  window.addEventListener("hashchange", () => clearInterval(tick), { once: true });
  mount(topBar(t("timerTitle"), { back: "/" }),
    h("div", { class: "timer" }, label, clock, warn, btn, rec),
    h("button", { class: "btn ghost block", onclick: () => { localStorage.removeItem(KEY); clearInterval(tick); go("/log/crisis"); } }, t("logPast")));
  paint();
}

// ------------------------------------------------------------------ event form
function viewEventForm({ type, record = null, startedAt = null, duration = null, file = null }) {
  const isNew = !record;
  const r = record || {};
  const otherTypes = ["myoclonic", "aura", "other"];
  const typeChips = otherTypes.includes(type) ? chipGroup(otherTypes, r.type || type) : null;
  const when = whenInput(fromPB(r.started_at) || startedAt || new Date());
  const count = stepper(r.count || 1);
  const dur = durationInput(r.duration_sec || duration || 0, type === "absence" ? [3, 4, 5] : null);
  const convulsed = type === "crisis" ? chipGroup(["yes", "no"], record ? (r.convulsed ? "yes" : "no") : "") : null;
  const loc = chipGroup(["home", "school", "outside", "other"], r.location || "");
  const trig = chipGroup(["poor_sleep", "missed_dose", "screens", "flashing_lights", "fever_illness", "stress", "hunger", "other"], r.triggers || [], { multi: true });
  const desc = h("textarea", { placeholder: t("descriptionHint") }, r.description || "");
  const recov = h("textarea", { placeholder: t("recoveryHint") }, r.recovery || "");
  const picker = videoPicker();
  const preset = file;
  if (preset) picker.el.prepend(h("div", { class: "ok small" }, `✓ ${t("video")}`));
  const existingVideo = h("div");
  if (r.video || r.video_remote_id) videoPlayer(r).then((p) => existingVideo.replaceChildren(p, h("button", { type: "button", class: "btn danger", style: "margin-top:8px", onclick: async () => {
    if (!confirm(t("removeVideo") + "?")) return;
    try { await pb.send(`/api/epilog/events/${r.id}/video`, { method: "DELETE" }); toast(t("deleted")); render(); } catch (e) { toast(errMsg(e)); }
  } }, t("removeVideo"))));

  const saveBtn = h("button", { class: "btn", type: "submit" }, t("save"));
  const form = h("form", {},
    typeChips ? field(t("whatHappened"), typeChips.el) : null,
    field(t("when"), when.el),
    type !== "crisis" ? field(t("count"), count.el, t("countHelp")) : null,
    convulsed ? field(t("convulsedQ"), convulsed.el) : null,
    field(t("duration"), dur.el),
    field(t("location"), loc.el),
    field(t("triggers"), trig.el),
    field(t("description"), desc),
    type !== "absence" || r.recovery ? field(t("recovery"), recov) : null,
    field(t("video"), h("div", {}, existingVideo, picker.el)),
    loggedInfo(record),
    primaryActions(saveBtn),
    deleteButton("events", record));

  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    const finalType = typeChips ? typeChips.get() || "other" : type;
    const startedDate = when.get();
    if (!startedDate) return toast(t("when"));
    const data = {
      child: r.child || state.childId,
      type: finalType,
      started_at: toPB(startedDate),
      duration_sec: dur.get(),
      count: type === "crisis" ? 1 : count.get(),
      convulsed: finalType === "crisis" && convulsed ? convulsed.get() === "yes" : false,
      location: loc.get(),
      triggers: trig.get(),
      description: desc.value.trim(),
      recovery: recov.value.trim(),
    };
    saveBtn.disabled = true;
    saveBtn.textContent = t("saving");
    try {
      const saved = isNew ? await pb.collection("events").create(data) : await pb.collection("events").update(r.id, data);
      const f = picker.get() || preset;
      if (f) {
        const ov = uploadOverlay();
        try { await uploadVideo(saved.id, f, ov.set); } catch (err) { ov.close(); alert(t("uploadFailed")); go(`/entry/events/${saved.id}`); return; }
        ov.close();
      }
      toast(t("saved"));
      isNew ? go("/") : history.back();
    } catch (err) {
      toast(errMsg(err));
    } finally {
      saveBtn.disabled = false;
      saveBtn.textContent = t("save");
    }
  });
  const title = typeChips ? t("other") : t(type);
  mount(topBar(title, { back: true }), form);
}

// ------------------------------------------------------------------ dose form
function viewDoseForm(record = null) {
  const r = record || {};
  const meds = state.meds.filter((m) => m.active || m.id === r.medication);
  if (!meds.length) {
    return mount(topBar(t("dose"), { back: true }), h("div", { class: "card" }, h("p", { class: "muted" }, t("noMedsYet")), h("a", { class: "btn", href: "#/meds" }, t("setUpMeds"))));
  }
  const medSel = h("select", {}, meds.map((m) => h("option", { value: m.id }, `${m.name}${m.dose ? ` · ${m.dose} ${m.unit || ""}` : ""}`)));
  medSel.value = r.medication || meds[0].id;
  const status = chipGroup(["taken", "missed", "extra"], r.status || "taken", { label: (v) => (v === "taken" ? t("given") : t(v)) });
  const when = whenInput(fromPB(r.taken_at) || new Date());
  const amount = h("input", { type: "number", inputmode: "decimal", step: "any", min: "0" });
  const slotSel = h("select");
  const notes = h("textarea", {}, r.notes || "");
  function fillSlots() {
    const m = medById(medSel.value);
    slotSel.replaceChildren(h("option", { value: "" }, t("unscheduled")), ...scheduleFor(m).map((s) => h("option", { value: s }, s)));
    if (!record) {
      amount.value = m.dose || "";
      // pick the closest scheduled time
      const nowMin = new Date().getHours() * 60 + new Date().getMinutes();
      let best = "", bestD = 1e9;
      for (const s of scheduleFor(m)) { const d = Math.abs(+s.slice(0, 2) * 60 + +s.slice(3) - nowMin); if (d < bestD) { bestD = d; best = s; } }
      slotSel.value = bestD <= 180 ? best : "";
    }
  }
  medSel.addEventListener("change", fillSlots);
  fillSlots();
  if (record) { slotSel.value = r.slot || ""; amount.value = r.amount || ""; }

  const saveBtn = h("button", { class: "btn", type: "submit" }, t("save"));
  const form = h("form", {},
    field(t("medicine"), medSel), field(t("status"), status.el), field(t("time"), when.el),
    field(t("slot"), slotSel), field(t("amount"), amount), field(t("notes"), notes),
    loggedInfo(record), primaryActions(saveBtn), deleteButton("doses", record));
  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    const takenAt = when.get();
    const data = {
      child: r.child || state.childId, medication: medSel.value, status: status.get() || "taken",
      taken_at: toPB(takenAt), day: localDay(takenAt), slot: slotSel.value, amount: +amount.value || 0, notes: notes.value.trim(),
    };
    saveBtn.disabled = true;
    try {
      record ? await pb.collection("doses").update(r.id, data) : await pb.collection("doses").create(data);
      toast(t("saved"));
      record ? history.back() : go("/");
    } catch (err) { toast(errMsg(err)); } finally { saveBtn.disabled = false; }
  });
  mount(topBar(t("dose"), { back: true }), form);
}

// ------------------------------------------------------------------ screen time form
function viewScreenForm(record = null) {
  const r = record || {};
  const quick = [15, 30, 45, 60, 90, 120];
  const minutes = h("input", { type: "number", inputmode: "numeric", min: "1", required: true, value: r.minutes || "" });
  const chips = chipGroup(quick.map(String), quick.includes(r.minutes) ? String(r.minutes) : "", { label: (v) => `${v} ${t("minutes")}`, onchange: (v) => v && (minutes.value = v) });
  const device = chipGroup(["tv", "tablet", "phone", "videogame", "computer"], r.device || "");
  const when = whenInput(fromPB(r.started_at) || new Date());
  const notes = h("textarea", {}, r.notes || "");
  const saveBtn = h("button", { class: "btn", type: "submit" }, t("save"));
  const form = h("form", {},
    field(t("howLong"), h("div", {}, chips.el, h("div", { class: "row", style: "margin-top:10px" }, minutes, h("span", { class: "muted" }, t("minutes"))))),
    field(t("device"), device.el), field(t("when"), when.el), field(t("notes"), notes),
    loggedInfo(record), primaryActions(saveBtn), deleteButton("screen_time", record));
  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    const data = { child: r.child || state.childId, minutes: +minutes.value, device: device.get(), started_at: toPB(when.get()), notes: notes.value.trim() };
    saveBtn.disabled = true;
    try {
      record ? await pb.collection("screen_time").update(r.id, data) : await pb.collection("screen_time").create(data);
      toast(t("saved"));
      record ? history.back() : go("/");
    } catch (err) { toast(errMsg(err)); } finally { saveBtn.disabled = false; }
  });
  mount(topBar(t("screen"), { back: true }), form);
}

// ------------------------------------------------------------------ appointments
function viewApptForm(record = null) {
  const r = record || {};
  const when = whenInput(fromPB(r.date) || (() => { const d = addDays(new Date(), 7); d.setHours(9, 0, 0, 0); return d; })());
  const status = chipGroup(["scheduled", "done", "cancelled"], r.status || "scheduled");
  const inp = (v) => h("input", { type: "text", value: v || "" });
  const doctor = inp(r.doctor), specialty = inp(r.specialty), place = inp(r.place);
  const reason = h("textarea", {}, r.reason || "");
  const outcome = h("textarea", {}, r.outcome || "");
  const files = h("input", { type: "file", multiple: true, accept: "application/pdf,image/*" });
  const existing = h("ul", { class: "list" });
  if (r.files && r.files.length) {
    pb.files.getToken().then((token) => {
      for (const f of r.files) existing.append(h("li", { class: "item" }, h("a", { class: "main", href: pb.files.getURL(r, f, { token }), target: "_blank", rel: "noopener" }, f)));
    });
  }
  const saveBtn = h("button", { class: "btn", type: "submit" }, t("save"));
  const form = h("form", {},
    field(t("date"), when.el), field(t("status"), status.el), field(t("specialty"), specialty), field(t("doctor"), doctor),
    field(t("place"), place), field(t("reason"), reason), field(t("outcome"), outcome),
    field(t("files"), h("div", {}, existing, files)),
    loggedInfo(record), primaryActions(saveBtn), deleteButton("appointments", record));
  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    const fd = new FormData();
    const data = { child: r.child || state.childId, date: toPB(when.get()), status: status.get() || "scheduled", doctor: doctor.value.trim(), specialty: specialty.value.trim(), place: place.value.trim(), reason: reason.value.trim(), outcome: outcome.value.trim() };
    for (const [k, v] of Object.entries(data)) fd.append(k, v);
    for (const f of files.files) fd.append("files+", f);
    saveBtn.disabled = true;
    try {
      record ? await pb.collection("appointments").update(r.id, fd) : await pb.collection("appointments").create(fd);
      toast(t("saved"));
      history.back();
    } catch (err) { toast(errMsg(err)); } finally { saveBtn.disabled = false; }
  });
  mount(topBar(t("appointment"), { back: true }), form);
}

async function viewAppointments() {
  const now = toPB(new Date());
  const [upcoming, past] = await Promise.all([
    pb.collection("appointments").getFullList({ filter: filterChild(pb.filter("date >= {:n}", { n: now })), sort: "date", expand: "logged_by" }),
    pb.collection("appointments").getList(1, 30, { filter: filterChild(pb.filter("date < {:n}", { n: now })), sort: "-date", expand: "logged_by" }),
  ]);
  const list = (items) => items.length
    ? h("ul", { class: "list card", style: "padding:0 12px" }, items.map((r) => entryItem({ col: "appointments", r, s: summarize("appointments", r) }, true)))
    : h("p", { class: "muted" }, t("noAppointments"));
  mount(topBar(t("appointments"), { right: h("a", { class: "iconbtn", href: "#/log/appointment", "aria-label": t("add") }, icon("plus")) }),
    h("h2", {}, t("upcoming")), list(upcoming),
    h("h2", {}, t("past")), list(past.items),
    navBar("/appointments"));
}

// ------------------------------------------------------------------ medications
function viewMeds() {
  const items = state.meds.map((m) =>
    h("li", { class: "item", onclick: () => go(`/meds/${m.id}`) },
      h("div", { class: "dot t-dose" }, icon("dose")),
      h("div", { class: "main" },
        h("div", { class: "title" }, m.name, " ", m.active ? null : h("span", { class: "badge" }, t("inactive"))),
        h("div", { class: "sub" }, [[m.dose, m.unit].filter(Boolean).join(" "), scheduleFor(m).join(", ")].filter(Boolean).join(" · ")))));
  mount(topBar(t("medicines"), { back: "/settings", right: h("a", { class: "iconbtn", href: "#/meds/new", "aria-label": t("addMedicine") }, icon("plus")) }),
    items.length ? h("ul", { class: "list card", style: "padding:0 12px" }, items) : h("p", { class: "muted" }, t("noMedsYet")),
    h("div", { class: "spacer" }),
    h("a", { class: "btn block", href: "#/meds/new" }, icon("plus"), t("addMedicine")),
    navBar("/settings"));
}

async function viewMedForm(id) {
  const r = id === "new" ? { active: true, times: ["07:00", "19:00"] } : await pb.collection("medications").getOne(id);
  const name = h("input", { type: "text", required: true, value: r.name || "" });
  const dose = h("input", { type: "number", inputmode: "decimal", step: "any", min: "0", value: r.dose || "" });
  const unit = h("input", { type: "text", placeholder: "mg, ml…", value: r.unit || "mg" });
  const timesBox = h("div", { style: "display:grid;gap:8px" });
  const addTime = (v) => {
    const inp = h("input", { type: "time", value: v || "" });
    const row = h("div", { class: "row" }, h("div", { class: "grow" }, inp), h("button", { type: "button", class: "iconbtn", "aria-label": t("delete"), onclick: () => row.remove() }, "✕"));
    timesBox.append(row);
  };
  (Array.isArray(r.times) ? r.times : []).forEach(addTime);
  const active = h("input", { type: "checkbox", checked: r.active, style: "width:24px;height:24px" });
  const started = h("input", { type: "datetime-local", value: r.started_on ? toLocalInput(fromPB(r.started_on)) : "" });
  const notes = h("textarea", {}, r.notes || "");
  const saveBtn = h("button", { class: "btn", type: "submit" }, t("save"));
  const form = h("form", {},
    field(t("name"), name),
    h("div", { class: "row" }, h("div", { class: "grow" }, field(t("doseAmount"), dose)), h("div", { class: "grow" }, field(t("unit"), unit))),
    field(t("times"), h("div", {}, timesBox, h("button", { type: "button", class: "btn ghost", style: "margin-top:8px", onclick: () => addTime("") }, icon("plus"), t("addTime")))),
    h("label", { class: "row field" }, active, t("active")),
    field(t("startedOn"), started, t("startedOnHint")), field(t("notes"), notes),
    primaryActions(saveBtn),
    id !== "new" ? h("button", { type: "button", class: "btn danger block", style: "margin-top:8px", onclick: () => confirmDelete("medications", r, () => go("/meds")) }, t("delete")) : null);
  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    const times = [...timesBox.querySelectorAll("input")].map((i) => i.value).filter(Boolean).sort();
    const data = { child: r.child || state.childId, name: name.value.trim(), dose: +dose.value || 0, unit: unit.value.trim(), times, active: active.checked,
      started_on: started.value ? toPB(fromLocalInput(started.value)) : "", notes: notes.value.trim() };
    saveBtn.disabled = true;
    try {
      id === "new" ? await pb.collection("medications").create(data) : await pb.collection("medications").update(id, data);
      toast(t("saved"));
      go("/meds");
    } catch (err) { toast(errMsg(err)); } finally { saveBtn.disabled = false; }
  });
  mount(topBar(id === "new" ? t("addMedicine") : r.name, { back: "/meds" }), form);
}

// ------------------------------------------------------------------ children
async function viewChildForm(id) {
  const r = id === "new" ? {} : await pb.collection("children").getOne(id);
  const name = h("input", { type: "text", required: true, value: r.name || "" });
  const birth = h("input", { type: "date", value: r.birthdate ? r.birthdate.slice(0, 10) : "" });
  const diag = h("input", { type: "text", value: r.diagnosis || "" });
  const notes = h("textarea", {}, r.notes || "");
  const saveBtn = h("button", { class: "btn", type: "submit" }, t("save"));
  const form = h("form", {}, field(t("childName"), name), field(t("birthdate"), birth), field(t("diagnosis"), diag), field(t("notes"), notes), primaryActions(saveBtn));
  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    const data = { name: name.value.trim(), birthdate: birth.value ? `${birth.value} 12:00:00.000Z` : "", diagnosis: diag.value.trim(), notes: notes.value.trim() };
    saveBtn.disabled = true;
    try {
      const saved = id === "new" ? await pb.collection("children").create(data) : await pb.collection("children").update(id, data);
      state.childId = saved.id;
      localStorage.setItem("childId", saved.id);
      await loadChildren();
      toast(t("saved"));
      go("/");
    } catch (err) { toast(errMsg(err)); } finally { saveBtn.disabled = false; }
  });
  mount(topBar(id === "new" ? t("addChild") : r.name, { back: true }), form);
}

// ------------------------------------------------------------------ settings
function viewSettings() {
  const me = pb.authStore.record;
  const oldPw = h("input", { type: "password", autocomplete: "current-password" });
  const newPw = h("input", { type: "password", autocomplete: "new-password", minlength: "8" });
  const pwBtn = h("button", { class: "btn ghost", type: "submit" }, t("changePassword"));
  const pwForm = h("form", {}, field(t("oldPassword"), oldPw), field(t("newPassword"), newPw), pwBtn);
  pwForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    pwBtn.disabled = true;
    try {
      await pb.collection("users").update(me.id, { oldPassword: oldPw.value, password: newPw.value, passwordConfirm: newPw.value });
      alert(t("passwordChanged"));
      pb.authStore.clear();
      go("/login");
    } catch (err) { toast(errMsg(err)); } finally { pwBtn.disabled = false; }
  });
  mount(topBar(t("settings")),
    h("h2", {}, t("children")),
    h("ul", { class: "list card", style: "padding:0 12px" },
      state.children.map((c) => h("li", { class: "item", onclick: () => go(`/child/${c.id}`) }, h("div", { class: "main" }, h("div", { class: "title" }, c.name), h("div", { class: "sub" }, c.diagnosis || "")))),
      h("li", { class: "item", onclick: () => go("/child/new") }, h("div", { class: "main" }, h("div", { class: "title", style: "color:var(--brand)" }, `+ ${t("addChild")}`)))),
    h("h2", {}, t("medicines")),
    h("a", { class: "btn ghost block", href: "#/meds" }, icon("dose"), t("medicines")),
    h("h2", {}, t("language")), langSwitch(),
    h("h2", {}, t("account")),
    h("div", { class: "card" },
      h("p", {}, `${t("signedInAs")} `, h("b", {}, me ? me.name || me.username : "")),
      pwForm),
    h("div", { class: "spacer" }),
    h("button", { class: "btn danger block", onclick: () => { pb.authStore.clear(); state.children = []; go("/login"); } }, t("signOut")),
    h("p", { class: "muted small center", style: "margin-top:16px" }, t("adminHint")),
    navBar("/settings"));
}

// ------------------------------------------------------------------ doctor report
async function viewReport() {
  let days = +(sessionStorage.getItem("reportDays") || 30);
  const body = h("div", { class: "report" });
  const chips = chipGroup(["30", "90", "180", "365"], String(days), { label: (v) => `${v} ${t("days")}`, onchange: (v) => { if (!v) return chips.set(String(days)); days = +v; sessionStorage.setItem("reportDays", v); build(); } });
  mount(topBar(t("report"), { right: h("button", { class: "iconbtn", "aria-label": t("print"), onclick: () => window.print() }, icon("report")) }),
    h("div", { class: "noprint" }, field(t("period"), chips.el), h("button", { class: "btn ghost block", onclick: () => window.print() }, t("print"))),
    body, navBar("/report"));

  async function build() {
    body.replaceChildren(h("p", { class: "muted" }, t("loading")));
    const end = new Date();
    const start = startOfDay(addDays(end, -(days - 1)));
    const rng = (f) => pb.filter(`${f} >= {:a} && ${f} <= {:b}`, { a: toPB(start), b: toPB(end) });
    const [events, doses, screens, appts, upcoming] = await Promise.all([
      pb.collection("events").getFullList({ filter: filterChild(rng("started_at")), sort: "started_at" }),
      pb.collection("doses").getFullList({ filter: filterChild(rng("taken_at")), sort: "taken_at" }),
      pb.collection("screen_time").getFullList({ filter: filterChild(rng("started_at")), sort: "started_at" }),
      pb.collection("appointments").getFullList({ filter: filterChild(rng("date")), sort: "date" }),
      pb.collection("appointments").getFullList({ filter: filterChild(pb.filter("date > {:n} && status = 'scheduled'", { n: toPB(end) })), sort: "date" }),
    ]);
    body.replaceChildren(...reportContent({ start, end, days, events, doses, screens, appts, upcoming }));
  }
  await build();
}

function reportContent({ start, end, days, events, doses, screens, appts, upcoming }) {
  const c = child() || {};
  const out = [];
  const absences = events.filter((e) => e.type === "absence").reduce((s, e) => s + (e.count || 1), 0);
  const crises = events.filter((e) => e.type === "crisis").length;
  const convulsed = events.filter((e) => e.type === "crisis" && e.convulsed).length;
  const others = events.filter((e) => !["absence", "crisis"].includes(e.type)).reduce((s, e) => s + (e.count || 1), 0);
  const eventDays = new Set(events.map((e) => localDay(fromPB(e.started_at))));
  const freeDays = days - eventDays.size;
  const avg = (type) => {
    const xs = events.filter((e) => e.type === type && e.duration_sec > 0);
    return xs.length ? xs.reduce((s, e) => s + e.duration_sec, 0) / xs.length : 0;
  };

  // header
  const age = c.birthdate ? Math.floor((end - fromPB(c.birthdate)) / (365.25 * 864e5)) : null;
  out.push(h("div", { class: "card" },
    h("h3", {}, c.name || ""),
    h("div", { class: "muted small" }, [age != null ? `${age} y` : "", c.diagnosis].filter(Boolean).join(" · ")),
    h("div", { class: "small" }, `${t("period")}: ${fmtDate(start)} – ${fmtDate(end)} (${days} ${t("days")})`),
    h("div", { class: "muted small" }, `${t("generated")}: ${fmtDate(end)} ${fmtTime(end)}`)));

  // summary
  out.push(h("h2", {}, t("summary")));
  const kv = (label, value) => h("div", {}, h("b", {}, String(value)), h("span", {}, label));
  out.push(h("div", { class: "kv" },
    kv(t("totalAbsences"), absences),
    kv(t("totalCrises"), crises),
    kv(t("crisesConvulsed"), crises ? `${convulsed} / ${crises}` : "0"),
    kv(t("otherEvents"), others),
    kv(t("seizureFreeDays"), `${freeDays} / ${days}`),
    kv(`${t("avgDuration")} · ${t("absence")}`, fmtDuration(avg("absence")) || "–"),
    kv(`${t("avgDuration")} · ${t("crisis")}`, fmtDuration(avg("crisis")) || "–")));

  // weekly chart
  out.push(h("h2", {}, t("perWeek")), weeklyChart(events, start, end));

  // triggers
  const trig = {};
  events.forEach((e) => (e.triggers || []).forEach((x) => (trig[x] = (trig[x] || 0) + 1)));
  const topTrig = Object.entries(trig).sort((a, b) => b[1] - a[1]);
  if (topTrig.length) {
    out.push(h("h2", {}, t("topTriggers")),
      h("table", {}, h("tbody", {}, topTrig.map(([k, n]) => h("tr", {}, h("td", {}, t(k)), h("td", {}, String(n)))))));
  }

  // medicines + adherence
  out.push(h("h2", {}, t("currentMeds")));
  const active = state.meds.filter((m) => m.active);
  const today = startOfDay(end);
  const rows = active.map((m) => {
    const slots = scheduleFor(m);
    // count from when the medicine was started (or added to the app), not before
    const first = firstDose(m);
    const from = new Date(Math.max(start, startOfDay(first)));
    let expected = 0;
    for (let d = startOfDay(from); d <= today; d = addDays(d, 1)) {
      for (const s of slots) {
        const due = new Date(d); due.setHours(+s.slice(0, 2), +s.slice(3), 0, 0);
        if (due <= end && due >= first) expected++;
      }
    }
    const mine = doses.filter((d) => d.medication === m.id);
    const given = new Set(mine.filter((d) => d.status === "taken" && d.slot).map((d) => d.day + d.slot)).size;
    const missed = mine.filter((d) => d.status === "missed").length;
    const pct = expected ? Math.round((given / expected) * 100) : null;
    return h("tr", {},
      h("td", {}, h("b", {}, m.name), h("div", { class: "muted" }, [[m.dose, m.unit].filter(Boolean).join(" "), slots.join(", ")].filter(Boolean).join(" · "))),
      h("td", {}, expected ? `${given} / ${expected}${pct != null ? ` (${pct}%)` : ""}` : "–"),
      h("td", { class: missed ? "bad" : "" }, String(missed)));
  });
  out.push(rows.length
    ? h("table", {}, h("thead", {}, h("tr", {}, h("th", {}, t("medicine")), h("th", {}, t("adherence")), h("th", {}, t("dosesMissed")))), h("tbody", {}, rows))
    : h("p", { class: "muted" }, t("noMedsYet")));

  // screen time
  const perDay = {};
  screens.forEach((s) => { const d = localDay(fromPB(s.started_at)); perDay[d] = (perDay[d] || 0) + s.minutes; });
  const loggedDays = Object.keys(perDay);
  if (loggedDays.length) {
    const mean = (ds) => (ds.length ? Math.round(ds.reduce((s, d) => s + perDay[d], 0) / ds.length) : null);
    const withSeizure = loggedDays.filter((d) => eventDays.has(d));
    const without = loggedDays.filter((d) => !eventDays.has(d));
    out.push(h("h2", {}, t("screen")), h("div", { class: "kv" },
      kv(t("avgScreen"), `${mean(loggedDays)} ${t("minutes")}`),
      kv(t("screenSeizureDays"), withSeizure.length ? `${mean(withSeizure)} ${t("minutes")}` : "–"),
      kv(t("screenOtherDays"), without.length ? `${mean(without)} ${t("minutes")}` : "–")));
  }

  // appointments
  const apptRows = [...appts, ...upcoming];
  if (apptRows.length) {
    out.push(h("h2", {}, t("appointments")), h("table", {}, h("tbody", {}, apptRows.map((a) => h("tr", {},
      h("td", {}, fmtDate(fromPB(a.date))), h("td", {}, [a.specialty, a.doctor].filter(Boolean).join(" · "), h("div", { class: "muted" }, a.outcome || a.reason || "")), h("td", {}, t(a.status)))))));
  }

  // event list
  out.push(h("h2", {}, t("eventList")));
  out.push(events.length
    ? h("table", {},
      h("thead", {}, h("tr", {}, h("th", {}, t("date")), h("th", {}, t("whatHappened")), h("th", {}, t("duration")), h("th", {}, t("notes")))),
      h("tbody", {}, events.slice().reverse().map((e) => {
        const d = fromPB(e.started_at);
        return h("tr", {},
          h("td", {}, `${fmtDate(d)} ${fmtTime(d)}`),
          h("td", {}, typeLabel(e), e.location ? h("div", { class: "muted" }, t(e.location)) : null),
          h("td", {}, fmtDuration(e.duration_sec) || "–"),
          h("td", {}, [e.description, (e.triggers || []).map(t).join(", "), e.video || e.video_remote_id ? `[${t("video")}]` : ""].filter(Boolean).join(" · ")));
      })))
    : h("p", { class: "muted" }, t("noEvents")));
  return out;
}

function weeklyChart(events, start, end) {
  // weeks start on Monday
  const monday = (d) => { const x = startOfDay(d); return addDays(x, -((x.getDay() + 6) % 7)); };
  const weeks = [];
  for (let w = monday(start); w <= end; w = addDays(w, 7)) weeks.push({ w, absence: 0, crisis: 0, other: 0 });
  for (const e of events) {
    const m = monday(fromPB(e.started_at)).getTime();
    const wk = weeks.find((x) => x.w.getTime() === m);
    if (!wk) continue;
    const k = e.type === "absence" || e.type === "crisis" ? e.type : "other";
    wk[k] += e.count || 1;
  }
  const max = Math.max(1, ...weeks.map((w) => w.absence + w.crisis + w.other));
  const W = 600, H = 200, pad = 28, bw = Math.max(4, (W - pad) / weeks.length - 4);
  const NS = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(NS, "svg");
  svg.setAttribute("viewBox", `0 0 ${W} ${H + 24}`);
  svg.setAttribute("class", "chart");
  svg.setAttribute("role", "img");
  svg.setAttribute("aria-label", t("perWeek"));
  const css = getComputedStyle(document.documentElement);
  const colors = { absence: css.getPropertyValue("--absence").trim(), crisis: css.getPropertyValue("--convulsion").trim(), other: css.getPropertyValue("--other").trim() };
  const el = (tag, attrs, text) => { const n = document.createElementNS(NS, tag); for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v); if (text != null) n.textContent = text; return n; };
  svg.append(el("line", { x1: pad, x2: W, y1: H, y2: H, stroke: css.getPropertyValue("--line").trim() }));
  svg.append(el("text", { x: 0, y: 12, "font-size": 11, fill: css.getPropertyValue("--muted").trim() }, String(max)));
  weeks.forEach((wk, i) => {
    const x = pad + i * ((W - pad) / weeks.length) + 2;
    let y = H;
    for (const k of ["absence", "crisis", "other"]) {
      if (!wk[k]) continue;
      const hgt = (wk[k] / max) * (H - 16);
      y -= hgt;
      svg.append(el("rect", { x, y, width: bw, height: hgt, rx: 2, fill: colors[k] }));
    }
    const total = wk.absence + wk.crisis + wk.other;
    if (total) svg.append(el("text", { x: x + bw / 2, y: y - 3, "font-size": 10, "text-anchor": "middle", fill: css.getPropertyValue("--muted").trim() }, String(total)));
    if (weeks.length <= 14 || i % Math.ceil(weeks.length / 12) === 0) {
      svg.append(el("text", { x: x + bw / 2, y: H + 16, "font-size": 10, "text-anchor": "middle", fill: css.getPropertyValue("--muted").trim() },
        wk.w.toLocaleDateString(locale(), { day: "numeric", month: "short" })));
    }
  });
  const legend = h("div", { class: "legend" }, ["absence", "crisis", "other"].map((k) => h("span", {}, h("i", { style: `background:${colors[k]}` }), t(k))));
  return h("div", { class: "card" }, svg, legend);
}

// ------------------------------------------------------------------ start
if ("serviceWorker" in navigator) navigator.serviceWorker.register("/sw.js").catch(() => {});
pb.authStore.onChange(() => { if (!pb.authStore.isValid) state.children = []; });
if (pb.authStore.isValid) pb.collection("users").authRefresh().catch((e) => { if (e.status === 401) { pb.authStore.clear(); go("/login"); } });
render();
})();
