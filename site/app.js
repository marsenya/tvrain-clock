"use strict";

/* ---------- Время ---------- */

// Местное время устройства + подпись относительно Москвы (UTC+3)
function zoneLabel(date) {
  const diff = -date.getTimezoneOffset() - 180; // в минутах
  if (diff === 0) return "МСК";
  const sign = diff > 0 ? "+" : "−";
  const h = Math.floor(Math.abs(diff) / 60);
  const m = Math.abs(diff) % 60;
  return "МСК" + sign + h + (m ? ":" + String(m).padStart(2, "0") : "");
}
const pad = n => String(n).padStart(2, "0");

/* ---------- Фон ---------- */

const canvas = document.getElementById("screen");
const ctx = canvas.getContext("2d");
let W = 0, H = 0;

function resize() {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  W = canvas.clientWidth;
  H = canvas.clientHeight;
  canvas.width = Math.round(W * dpr);
  canvas.height = Math.round(H * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}
addEventListener("resize", resize);
resize();

const SLANT = 0.31;   // наклон граней
const PERIOD = 1500;  // шаг повторения по вертикали
// x — левый край на середине экрана, y — фаза, speed * 60 кратно PERIOD
const PLATES = [
  { x:  20, y:  100, w: 240, h: 520, a: .11, speed: 150 },
  { x: -90, y:  850, w: 260, h: 380, a: .14, speed: 150 },
  { x: 170, y:  560, w: 300, h: 420, a: .08, speed: 200 },
  { x: 330, y: 1220, w: 220, h: 260, a: .09, speed: 200 },
  { x: 100, y: 1300, w: 200, h: 300, a: .07, speed: 100 },
  { x: 300, y:  330, w: 340, h: 330, a: .05, speed: 100 },
];

function plate(p, t, mirror, u) {
  // половина высоты экрана в единицах макета 1280×720
  const half = H / u / 2;
  const phase = (((p.y + (mirror ? 640 : 0) - p.speed * t) % PERIOD) + PERIOD) % PERIOD;
  for (let top = phase - PERIOD * Math.ceil(half / PERIOD + 1); top < 360 + half; top += PERIOD) {
    if (top + p.h < 360 - half) continue;
    const x0 = p.x + SLANT * (top - 360);
    const x1 = x0 + SLANT * p.h;
    const X = x => W / 2 + (mirror ? 640 - x : x - 640) * u;
    const Y = y => H / 2 + (y - 360) * u;
    const g = ctx.createLinearGradient(X(x0), Y(top), X(x1 + p.w * .4), Y(top + p.h));
    g.addColorStop(0, `rgba(255,160,200,${p.a * 1.8})`);
    g.addColorStop(1, `rgba(255,160,200,${p.a * .35})`);
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(X(x0), Y(top));
    ctx.lineTo(X(x0 + p.w), Y(top));
    ctx.lineTo(X(x1 + p.w), Y(top + p.h));
    ctx.lineTo(X(x1), Y(top + p.h));
    ctx.fill();
  }
}

function background(t) {
  ctx.fillStyle = "#d53a87";
  ctx.fillRect(0, 0, W, H);
  const u = Math.max(W / 1280, Math.min(H / 720, W / 760));
  for (const p of PLATES) {
    plate(p, t, false, u);
    plate(p, t, true, u);
  }
}

/* ---------- Цифры (координаты сняты с оригинала 1280×720) ---------- */

function clock(date) {
  const time = [date.getHours(), date.getMinutes(), date.getSeconds()].map(pad).join(":");
  const label = zoneLabel(date);

  ctx.textBaseline = "alphabetic";
  ctx.font = "262px ClockDigits, 'Roboto Condensed', sans-serif";
  const natural = ctx.measureText("00:00:00").width;
  const DIGITS_W = 891;
  const LABEL_SQUEEZE = .72;
  ctx.font = "68px ClockLabel, 'Roboto Condensed', sans-serif";
  const labelW = ctx.measureText(label).width * LABEL_SQUEEZE;

  const right = 1063 + labelW;             // правый край подписи
  const groupW = right - 167;
  const center = (167 + right) / 2;
  const landscape = W > H;
  // на ПК — пропорции оригинала, на телефоне вертикально — почти во всю ширину
  const k = landscape ? Math.min(W / 1280, H / 720, W * .94 / groupW) : W * .94 / groupW;
  // в оригинале блок чуть правее центра
  const shift = landscape && label === "МСК" ? center - 640 : 0;

  ctx.save();
  ctx.translate(W / 2 + shift * k, H / 2);
  ctx.scale(k, k);
  ctx.translate(-center, -360);
  ctx.fillStyle = "#f9f8fb";
  ctx.shadowColor = "rgba(90,0,50,.18)";
  ctx.shadowBlur = 8;
  ctx.shadowOffsetY = 3;
  ctx.save();
  ctx.translate(1063, 386);
  ctx.scale(LABEL_SQUEEZE, 1);
  ctx.fillText(label, 0, 0);
  ctx.restore();
  ctx.translate(167, 455);
  ctx.scale(DIGITS_W / natural, 1);
  ctx.font = "262px ClockDigits, 'Roboto Condensed', sans-serif";
  ctx.fillText(time, 0, 0);
  ctx.restore();
}

function frame() {
  const now = Date.now();
  background((now / 1000) % 60);
  clock(new Date(now));
  requestAnimationFrame(frame);
}
frame();

/* ---------- Звук ---------- */

// Минутная дорожка привязана к секундной стрелке: позиция 0 = ХХ:ХХ:00
const soundBtn = document.getElementById("sound");
let audio, buffer, source, startedAt, startedPos, loading = false, on = false;

const wallPos = () => (Date.now() / 1000 + (audio.outputLatency || 0)) % 60;

function stop() {
  if (source) { source.stop(); source.disconnect(); source = null; }
}
function play() {
  stop();
  source = audio.createBufferSource();
  source.buffer = buffer;
  source.loop = true;
  source.loopEnd = Math.min(60, buffer.duration);
  source.connect(audio.destination);
  startedAt = audio.currentTime;
  startedPos = wallPos();
  source.start(0, startedPos);
}
function resync() {
  if (!on || !source || audio.state !== "running") return;
  const played = (startedPos + audio.currentTime - startedAt) % 60;
  let drift = Math.abs(played - wallPos());
  drift = Math.min(drift, 60 - drift);
  if (drift > 0.12) play();
}
setInterval(resync, 1000);

// сначала обычное место, потом рядом с index.html
async function loadTrack() {
  let status;
  for (const url of ["assets/clock.mp3", "clock.mp3"]) {
    const res = await fetch(url, { cache: "no-cache" });
    if (res.ok) return res.arrayBuffer();
    status = res.status;
  }
  throw new Error("нет файла clock.mp3 (" + status + ")");
}

soundBtn.addEventListener("click", async () => {
  if (loading) return;
  if (on) {
    on = false;
    stop();
    soundBtn.textContent = "Включить звук";
    return;
  }
  loading = true;
  soundBtn.textContent = "Загрузка…";
  try {
    // чтобы на iPhone звук шёл и при беззвучном режиме
    if (navigator.audioSession) navigator.audioSession.type = "playback";
    audio = audio || new (window.AudioContext || window.webkitAudioContext)();
    await audio.resume();
    if (!buffer) {
      buffer = await audio.decodeAudioData(await loadTrack());
    }
    on = true;
    play();
    soundBtn.textContent = "Выключить звук";
  } catch (e) {
    console.error(e);
    soundBtn.textContent = location.protocol === "file:"
      ? "Откройте сайт по ссылке, а не файлом"
      : "Ошибка: " + (e.message || e.name);
  }
  loading = false;
});

document.addEventListener("visibilitychange", () => {
  if (document.hidden || !on) return;
  audio.resume().then(play);
  keepAwake();
});

/* ---------- Экран ---------- */

const fullBtn = document.getElementById("full");
const root = document.documentElement;
if (!root.requestFullscreen) fullBtn.hidden = true;
fullBtn.addEventListener("click", () => {
  document.fullscreenElement ? document.exitFullscreen() : root.requestFullscreen();
});
document.addEventListener("fullscreenchange", () => {
  fullBtn.textContent = document.fullscreenElement ? "Свернуть" : "Во весь экран";
});

function keepAwake() {
  if (navigator.wakeLock) navigator.wakeLock.request("screen").catch(() => {});
}
keepAwake();

let idleTimer;
function wake() {
  document.body.classList.remove("idle");
  clearTimeout(idleTimer);
  idleTimer = setTimeout(() => document.body.classList.add("idle"), 4000);
}
["pointermove", "pointerdown", "keydown"].forEach(e => addEventListener(e, wake));
wake();
