/**
 * Рилсы с ведущим, версия 2 (02.12.2026): плавнее и динамичнее.
 *
 * Что исправлено относительно v1 (host-reels.mjs):
 *  - ведущий больше не «дёргается»: фиксированный размер картинки, движение только
 *    через transform с дробными пикселями, плавное «дыхание» (синус) вместо abs(sin),
 *    прыжок по параболе, появление с мягким перелётом;
 *  - кадр меняется каждые 1,4–3,5 с, между сценами «вспышка-свайп» и пунш-зум текста;
 *  - слова субтитров появляются по очереди (кинетическая типографика);
 *  - телефон с реальным экраном: плавный разгон/торможение прокрутки (smoothstep),
 *    камера медленно наезжает, телефон покачивается; «тап» по кнопке с кольцом;
 *  - фон: плывущие фигуры, линии скорости на «Разберём!», звёздный взрыв на ответе;
 *  - музыка: бочка + хэт + арпеджио (свой синтез ffmpeg, без прав).
 *
 *   node scripts/host-reels2.mjs --reel robot-tasks [--lang ru]
 */
import { readFileSync, mkdirSync, rmSync, writeFileSync, existsSync, readdirSync, copyFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { execFileSync } from "node:child_process";
import { homedir } from "node:os";
import satori from "satori";
import { Resvg } from "@resvg/resvg-js";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const p = (...a) => join(ROOT, ...a);
const OUT = p("out", "host2");
const TMP = p("out", "host2", "_work");

const INK = "#191539", VIOLET = "#6d5cf7", GOLD = "#e6c079", GREEN = "#2fbf71", RED = "#ff5d6c";
const VIOLET_BG = "linear-gradient(160deg, #7a6bff 0%, #6d5cf7 45%, #5a49de 100%)";
const LAV_BG = "radial-gradient(120% 90% at 80% 0%, #efe9ff 0%, #f6f3ff 55%, #efeaff 100%)";
const FONT = (f) => readFileSync(p("fonts", f));
const fonts = [
  { name: "Comfortaa", data: FONT("Comfortaa-700.ttf"), weight: 700, style: "normal" },
  { name: "Nunito", data: FONT("Nunito-700.ttf"), weight: 700, style: "normal" },
  { name: "Nunito", data: FONT("Nunito-800.ttf"), weight: 800, style: "normal" },
];
const el = (type, style, children, extra = {}) => ({ type, props: { ...extra, style: { display: "flex", ...style }, children } });
const box = (style, children) => el("div", style, children);
const txt = (style, s) => el("div", { fontFamily: "Nunito", fontWeight: 800, ...style }, s);
const img = (src, w, h, style = {}) => ({ type: "img", props: { src, width: w, height: h, style } });
const svgUri = (s) => "data:image/svg+xml;base64," + Buffer.from(s).toString("base64");
const STAR = svgUri('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path fill="#f5b82e" stroke="#c98a10" stroke-width="1" stroke-linejoin="round" d="M12 2.2l2.9 6 6.6.9-4.8 4.6 1.2 6.5L12 17.1l-5.9 3.1 1.2-6.5L2.5 9.1l6.6-.9z"/></svg>');
const CHECK = svgUri('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><circle cx="12" cy="12" r="12" fill="#2fbf71"/><path d="M6.5 12.5l3.8 3.8 7.2-8" fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg>');
const hostUri = (name) => svgUri(readFileSync(p("assets", "hosts", `${name}.svg`), "utf8"));

// ── математика анимации ──
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const smooth = (x) => { x = clamp(x); return x * x * (3 - 2 * x); };
const easeOut = (x) => 1 - Math.pow(1 - clamp(x), 3);
const easeInOut = (x) => { x = clamp(x); return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2; };
const backOut = (x) => { x = clamp(x); const c = 1.5; return 1 + (c + 1) * Math.pow(x - 1, 3) + c * Math.pow(x - 1, 2); };
const pop = (t, t0, d = 0.4) => (t < t0 ? 0 : backOut((t - t0) / d));
const hop = (t, t0, d = 0.7, h = 200) => (t < t0 || t > t0 + d ? 0 : Math.sin(((t - t0) / d) * Math.PI) * h);

const FPS = 30;
// сцены: [начало, конец)
const SC = { hook: [0, 1.5], razber: [1.5, 3.2], phoneA: [3.2, 6.4], phoneB: [6.4, 8.9], wow: [8.9, 13.4], prog: [13.4, 15.9], cta: [15.9, 18.6] };
const DUR = 18.6;
const CUTS = Object.values(SC).map((x) => x[0]).slice(1);

const SCRIPT = {
  ru: {
    hook: ["Ошибся?"], razber: "Разберём!", capA: ["Выбери класс", "и тему"], capB: ["14 тестов-", "тренажёров"],
    q: "9 × 6 = ?", good: "Верно!", bad: "Не то!", explain: "9 × 6 = 6 × 9 = 54", wow: ["Разбор —", "и звезда твоя!"],
    prog: ["Прогресс и звёзды", "видно сразу"], progLabel: "Тема пройдена", cta: "Начни бесплатно", sub: "ссылка в профиле · RU / KY · 0–11 класс", free: "ЕСТЬ БЕСПЛАТНОЕ",
  },
  ky: {
    hook: ["Жаңылдыңбы?"], razber: "Талдайбыз!", capA: ["Классты жана", "теманы тандаңыз"], capB: ["14 тест-", "тренажёр"],
    q: "9 × 6 = ?", good: "Туура!", bad: "Туура эмес!", explain: "9 × 6 = 6 × 9 = 54", wow: ["Талдоо —", "жылдыз сеники!"],
    prog: ["Прогресс жана жылдыздар", "дароо көрүнөт"], progLabel: "Тема бүттү", cta: "Акысыз баштаңыз", sub: "шилтеме профилде · RU / KY · 0–11-класс", free: "АКЫСЫЗЫ БАР",
  },
};
const REELS = {
  "robot-tasks": { base: "robot", cap: "robot-cap", shots: ["/class/3", "/tests"], wow: { opts: ["56", "54", "63"], right: "54", wrong: "56" } },
  "fox-games": { base: "fox", cap: "fox-cap", shots: ["/games", "/class"], wow: { opts: ["54", "56", "63"], right: "56" } },
};
let REEL = REELS["robot-tasks"];

const PHONE = { x: 150, y: 560, w: 780, h: 1120, inner: 18 };
const TAP = { x: 775, y: 648 }; // кнопка «Начать бесплатно» в шапке экрана /class/N (виден до начала прокрутки)

// ── ведущий: фиксированный размер, движение только transform ──
function hostNode(t, st) {
  // st: {x,y (центр основания, px), s (масштаб), rot, flip, name}
  const W = 560, H = Math.round((560 * 232) / 220);
  const bob = Math.sin(t * Math.PI * 2 * 0.9) * 7;
  const squash = 1 + Math.sin(t * Math.PI * 2 * 1.8) * 0.012;
  const s = st.s;
  const tx = st.x - W / 2, ty = st.y - H + (st.bob === false ? 0 : bob);
  return img(hostUri(st.name), W, H, {
    position: "absolute", left: 0, top: 0,
    transform: `translate(${tx.toFixed(2)}px, ${ty.toFixed(2)}px) rotate(${(st.rot || 0).toFixed(2)}deg) scale(${(s / squash).toFixed(4)}, ${(s * squash).toFixed(4)})`,
    transformOrigin: `${W / 2}px ${H}px`,
  });
}

const inScene = (t, k) => t >= SC[k][0] && t < SC[k][1];
const local = (t, k) => t - SC[k][0];

// слова с поочерёдным появлением
function kinetic(words, t, t0, { size, color, top, gap = 0.12, shadow = true, lineH = 1.12 }) {
  return box({ position: "absolute", left: 0, top, width: 1080, flexDirection: "column", alignItems: "center" },
    words.map((w, i) => {
      const k = pop(t, t0 + i * gap, 0.35);
      return box({ justifyContent: "center", transform: `translateY(${((1 - clamp(k)) * 40).toFixed(1)}px) scale(${(0.6 + 0.4 * k).toFixed(3)})`, opacity: clamp(k * 1.4) },
        [txt({ fontFamily: "Comfortaa", fontWeight: 700, fontSize: size, color, textAlign: "center", lineHeight: lineH, textShadow: shadow ? "0 7px 0 rgba(25,21,57,.28)" : "none", width: 980, justifyContent: "center" }, w)]);
    }));
}

// плывущие фигуры фона (только на фиолетовых сценах)
function floaters(t) {
  const out = [];
  for (let i = 0; i < 9; i++) {
    const sp = 18 + (i % 4) * 9, x0 = (i * 211) % 1080, y0 = (i * 397) % 1920, r = 30 + (i % 3) * 26;
    const x = (x0 + Math.sin(t * 0.6 + i) * 40) % 1080, y = ((y0 - t * sp * 6) % 2100 + 2100) % 2100 - 90;
    out.push(box({ position: "absolute", left: 0, top: 0, width: r * 2, height: r * 2, borderRadius: i % 2 ? r : 16, backgroundColor: "rgba(255,255,255,0.10)", transform: `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) rotate(${(t * 30 + i * 40).toFixed(1)}deg)` }));
  }
  return out;
}

function frame(t, L) {
  const S = SCRIPT[L];
  const layers = [];
  const violetScene = inScene(t, "hook") || inScene(t, "razber") || inScene(t, "wow") || inScene(t, "prog") || inScene(t, "cta");
  if (violetScene) layers.push(...floaters(t));
  const H0 = REEL.base, H1 = REEL.cap;

  if (inScene(t, "hook")) {
    const lt = local(t, "hook");
    // въезд слева с мягким перелётом, плавное торможение
    const k = backOut(lt / 0.55);
    layers.push(hostNode(t, { name: H0, x: 540 + (1 - k) * -700, y: 1760, s: 1.3, rot: (1 - k) * -10 }));
    layers.push(kinetic(S.hook, t, SC.hook[0] + 0.15, { size: Math.min(200, Math.floor(960 / (S.hook[0].length * 0.64))), color: "#ffffff", top: 280 }));
  } else if (inScene(t, "razber")) {
    const lt = local(t, "razber");
    // линии скорости
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2, d0 = 420 + (i % 3) * 60, d1 = d0 + 520 * easeOut(lt / 0.5);
      layers.push(box({ position: "absolute", left: 0, top: 0, width: 220, height: 10, borderRadius: 5, backgroundColor: "rgba(255,255,255,0.35)", opacity: 1 - clamp((lt - 0.4) / 0.6), transform: `translate(${(540 + Math.cos(a) * d1 - 110).toFixed(1)}px, ${(900 + Math.sin(a) * d1 - 5).toFixed(1)}px) rotate(${((a * 180) / Math.PI).toFixed(1)}deg)` }));
    }
    const z = 0.55 + 0.45 * backOut(lt / 0.45);
    layers.push(box({ position: "absolute", left: 0, top: 360, width: 1080, justifyContent: "center", transform: `scale(${z.toFixed(3)})`, transformOrigin: "540px 100px" },
      [txt({ fontFamily: "Comfortaa", fontWeight: 700, fontSize: Math.min(190, Math.floor(960 / (S.razber.length * 0.64))), color: GOLD, textAlign: "center", textShadow: "0 9px 0 rgba(25,21,57,.32)", width: 1040, justifyContent: "center" }, S.razber)]));
    layers.push(hostNode(t, { name: H0, x: 540, y: 1780 - hop(t, SC.razber[0] + 0.25, 0.7, 260), s: 1.25 }));
  } else if (inScene(t, "phoneA") || inScene(t, "phoneB")) {
    const key = inScene(t, "phoneA") ? "phoneA" : "phoneB";
    const lt = local(t, key);
    const caps = key === "phoneA" ? S.capA : S.capB;
    layers.push(kinetic(caps, t, SC[key][0] + 0.1, { size: 84, color: INK, top: 120, shadow: false }));
    // ведущий сбоку внизу, смотрит на экран, лёгкий наклон
    layers.push(hostNode(t, { name: H0, x: 205, y: 1900, s: 0.62, rot: Math.sin(t * 2.2) * 2.5 }));
    if (key === "phoneA") {
      // «тап» по кнопке: кольцо расходится
      const tp = lt - 1.0;
      if (tp > 0 && tp < 0.7) {
        const r = 30 + 150 * easeOut(tp / 0.7);
        layers.push(box({ position: "absolute", left: 0, top: 0, width: r * 2, height: r * 2, borderRadius: r, border: "10px solid #ffffff", opacity: 1 - tp / 0.7, transform: `translate(${TAP.x - r}px, ${TAP.y - r}px)` }));
        layers.push(box({ position: "absolute", left: 0, top: 0, width: 60, height: 60, borderRadius: 30, backgroundColor: "rgba(255,255,255,0.85)", transform: `translate(${TAP.x - 30}px, ${TAP.y - 30}px) scale(${(1 - 0.35 * Math.sin(clamp(tp / 0.25) * Math.PI)).toFixed(3)})` }));
      }
    } else {
      const k = pop(t, SC.phoneB[0] + 0.9, 0.35);
      layers.push(box({ position: "absolute", left: 380, top: 1500, padding: "20px 34px", borderRadius: 999, backgroundColor: GREEN, transform: `rotate(-6deg) scale(${k.toFixed(3)})` }, [txt({ fontSize: 46, color: "#fff" }, S.free)]));
    }
  } else if (inScene(t, "wow")) {
    const lt = local(t, "wow");
    const W = REEL.wow, opts = W.opts;
    const wrongAt = 1.0, rightAt = 2.2, answered = lt >= rightAt;
    const cardK = pop(t, SC.wow[0], 0.45);
    const card = box({ position: "absolute", left: 90, top: 200, width: 900, flexDirection: "column", alignItems: "center", padding: "60px 40px", borderRadius: 64, backgroundColor: "#ffffff", boxShadow: "0 30px 80px rgba(25,21,57,.4)", transform: `scale(${(0.55 + 0.45 * cardK).toFixed(3)})`, transformOrigin: "450px 300px" }, [
      txt({ fontFamily: "Comfortaa", fontWeight: 700, fontSize: 150, color: INK }, S.q),
      box({ marginTop: 50, width: 780, justifyContent: "space-between" }, opts.map((o) => {
        const isRight = o === W.right, isWrong = o === W.wrong;
        const hit = answered && isRight;
        const badNow = isWrong && lt >= wrongAt && !answered;
        const shake = badNow ? Math.sin((lt - wrongAt) * 50) * 12 * (1 - clamp((lt - wrongAt) / 0.5)) : 0;
        const sc = hit ? 1 + 0.16 * Math.sin(clamp((lt - rightAt) / 0.45) * Math.PI) : badNow ? 1 + 0.05 * Math.sin(clamp((lt - wrongAt) / 0.2) * Math.PI) : 1;
        const bg = hit ? GREEN : badNow ? RED : isWrong && lt >= wrongAt ? "#ffd3d7" : "#efeaff";
        return box({ width: 240, height: 170, borderRadius: 36, alignItems: "center", justifyContent: "center", backgroundColor: bg, transform: `translateX(${shake.toFixed(1)}px) scale(${sc.toFixed(3)})` }, [txt({ fontSize: 88, color: hit || badNow ? "#fff" : INK }, o)]);
      })),
      box({ marginTop: 40, height: 80, alignItems: "center", opacity: lt >= wrongAt ? 1 : 0 }, answered
        ? [img(CHECK, 70, 70), txt({ marginLeft: 20, fontSize: 56, color: GREEN }, S.explain)]
        : [txt({ fontSize: 64, color: RED }, S.bad)]),
    ]);
    layers.push(card);
    if (answered) {
      const a = lt - rightAt;
      const ss = 330 * backOut(a / 0.5);
      const sx = 540 + 330 * easeInOut((a - 0.5) / 1.1), sy = 1100 - 880 * easeInOut((a - 0.5) / 1.1);
      layers.push(img(STAR, 330, 330, { position: "absolute", left: 0, top: 0, transform: `translate(${(sx - 165).toFixed(1)}px, ${(sy - 165).toFixed(1)}px) rotate(${(a * 120).toFixed(1)}deg) scale(${(ss / 330).toFixed(3)})` }));
      const cols = [GOLD, "#ff7a9c", "#5ad1ff", "#ffffff", GREEN];
      for (let i = 0; i < 22; i++) {
        const ang = (i / 22) * Math.PI * 2, d = 560 * easeOut(a / 1.0) * (0.45 + (i % 4) * 0.2), fade = 1 - clamp((a - 0.9) / 1.0);
        layers.push(box({ position: "absolute", left: 0, top: 0, width: 26, height: 26, borderRadius: i % 2 ? 13 : 4, backgroundColor: cols[i % 5], opacity: fade, transform: `translate(${(540 + Math.cos(ang) * d).toFixed(1)}px, ${(800 + Math.sin(ang) * d + a * a * 120).toFixed(1)}px) rotate(${(i * 40 + a * 260).toFixed(0)}deg)` }));
      }
      layers.push(kinetic(S.wow, t, SC.wow[0] + rightAt + 0.5, { size: 78, color: "#ffffff", top: 1120, lineH: 1.1 }));
    }
    layers.push(hostNode(t, { name: H0, x: 540, y: 1930 - hop(t, SC.wow[0] + rightAt + 0.15, 0.8, 240), s: 0.95, rot: answered ? Math.sin((lt - rightAt) * 12) * 5 * (1 - clamp((lt - rightAt) / 1.2)) : 0 }));
  } else if (inScene(t, "prog")) {
    const lt = local(t, "prog");
    layers.push(kinetic(S.prog, t, SC.prog[0] + 0.05, { size: 86, color: "#ffffff", top: 140 }));
    // карточка прогресса: полоса заполняется, звёзды вспыхивают по очереди
    const fill = easeInOut(lt / 1.3);
    layers.push(box({ position: "absolute", left: 120, top: 560, width: 840, padding: "50px 50px", borderRadius: 56, backgroundColor: "#ffffff", flexDirection: "column", boxShadow: "0 30px 80px rgba(25,21,57,.35)", transform: `scale(${(0.6 + 0.4 * pop(t, SC.prog[0] + 0.1, 0.4)).toFixed(3)})`, transformOrigin: "420px 200px" }, [
      txt({ fontSize: 54, color: INK }, S.progLabel),
      box({ marginTop: 28, width: 740, height: 46, borderRadius: 23, backgroundColor: "#ece8ff" }, [box({ width: Math.round(740 * fill * 0.88), height: 46, borderRadius: 23, backgroundImage: "linear-gradient(90deg,#f5b82e,#e6c079)" }, [])]),
      box({ marginTop: 30, justifyContent: "center" }, [0, 1, 2].map((i) => img(STAR, 150, 150, { margin: "0 14px", transform: `scale(${pop(t, SC.prog[0] + 0.5 + i * 0.35, 0.35).toFixed(3)})` }))),
    ]));
    const swap = lt >= 1.1;
    layers.push(hostNode(t, { name: swap ? H1 : H0, x: 540, y: 1930 - hop(t, SC.prog[0] + 1.1, 0.6, 140), s: 1.0 + (lt > 1.05 && lt < 1.3 ? 0.06 : 0) }));
  } else {
    const lt = local(t, "cta");
    layers.push(box({ position: "absolute", left: 0, top: 170, width: 1080, justifyContent: "center", flexDirection: "column", alignItems: "center", transform: `scale(${(0.8 + 0.2 * pop(t, SC.cta[0], 0.45)).toFixed(3)})`, transformOrigin: "540px 150px" }, [
      box({}, [txt({ fontFamily: "Comfortaa", fontWeight: 700, fontSize: 120, color: "#fff" }, "Bilim"), txt({ fontFamily: "Comfortaa", fontWeight: 700, fontSize: 120, color: GOLD }, "jol")]),
      txt({ marginTop: 20, fontSize: 84, color: "#fff", textAlign: "center", width: 940, justifyContent: "center", fontFamily: "Comfortaa", fontWeight: 700 }, S.cta)]));
    layers.push(hostNode(t, { name: H1, x: 540, y: 1620 + (1 - pop(t, SC.cta[0], 0.5)) * 300, s: 1.05, rot: Math.sin(t * 3.2) * 3 }));
    layers.push(box({ position: "absolute", left: 80, top: 1640, width: 920, flexDirection: "column", alignItems: "center", opacity: clamp((lt - 0.5) / 0.3) }, [
      box({ padding: "18px 44px", borderRadius: 999, backgroundColor: GOLD }, [txt({ fontSize: 56, color: INK }, "bilimjol.com")]),
      txt({ marginTop: 24, fontSize: 36, color: "#ece8ff", textAlign: "center", fontWeight: 700 }, S.sub)]));
  }

  // вспышка на склейках (0,14 с)
  for (const c of CUTS) { const d = t - c; if (d >= 0 && d < 0.14) layers.push(box({ position: "absolute", left: 0, top: 0, width: 1080, height: 1920, backgroundColor: "#ffffff", opacity: 0.55 * (1 - d / 0.14) })); }
  return box({ width: 1080, height: 1920, position: "relative" }, layers);
}

async function renderOverlay(t, L, file) {
  const svg = await satori(frame(t, L), { width: 1080, height: 1920, fonts });
  writeFileSync(file, new Resvg(svg, { fitTo: { mode: "width", value: 1080 }, font: { loadSystemFonts: false } }).render().asPng());
}
async function pngFromNode(node, file) {
  const svg = await satori(node, { width: 1080, height: 1920, fonts });
  writeFileSync(file, new Resvg(svg, { fitTo: { mode: "width", value: 1080 } }).render().asPng());
}

function findShell() {
  const base = join(homedir(), "Library/Caches/ms-playwright");
  for (const d of readdirSync(base).filter((x) => x.startsWith("chromium_headless_shell")).sort().reverse())
    for (const sub of readdirSync(join(base, d))) { const f = join(base, d, sub, "chrome-headless-shell"); if (existsSync(f)) return f; }
  throw new Error("нет chrome-headless-shell");
}
const UA = "Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1";
function shoot(url, h, file) {
  execFileSync(findShell(), ["--disable-gpu", "--hide-scrollbars", `--user-data-dir=${join(TMP, "hs")}`, `--user-agent=${UA}`,
    "--force-device-scale-factor=2", `--window-size=390,${h}`, "--virtual-time-budget=9000", `--screenshot=${file}`, url], { stdio: "ignore" });
}

function buildAudio(w) {
  const f = join(w, "beat.wav");
  // 120 bpm: бочка + хэт + арпеджио C-E-G-C' (4 ноты в секунду) + бас на сильные доли
  const arp = "0.07*sin(2*PI*262*(1+0.26*eq(mod(floor(t*4),4),1)+0.5*eq(mod(floor(t*4),4),2)+1*eq(mod(floor(t*4),4),3))*t)*exp(-7*mod(t,0.25))";
  const expr = "0.55*sin(2*PI*(55+90*exp(-14*mod(t,0.5)))*mod(t,0.5))*exp(-9*mod(t,0.5))" +
    "+0.10*(random(0)-0.5)*exp(-40*mod(t+0.25,0.5))" + "+" + arp +
    "+0.12*sin(2*PI*65.4*t)*(0.5+0.5*lt(mod(t,2),1))*exp(-1.2*mod(t,1))";
  execFileSync("ffmpeg", ["-y", "-loglevel", "error", "-f", "lavfi", "-t", String(DUR), "-i", `aevalsrc='${expr}':s=44100:c=stereo`, f]);
  return f;
}

async function render(L, reelId) {
  REEL = REELS[reelId];
  const w = join(TMP, `${reelId}-${L}`);
  if (process.argv.includes("--fresh")) rmSync(w, { recursive: true, force: true });
  mkdirSync(join(w, "f"), { recursive: true });
  const old = join(p("out", "host", "_work", `${reelId}-${L}`));
  const getShot = (name, path, h) => {
    const o = join(w, `${name}.png`); if (existsSync(o)) return o;
    const prev = join(old, `${name}.png`); if (existsSync(prev)) { copyFileSync(prev, o); return o; }
    shoot(`https://bilimjol.com/${L}${path}`, h, o); return o;
  };
  const shotA = getShot("shotA", REEL.shots[0], 2600), shotB = getShot("shotB", REEL.shots[1], 2200);

  await pngFromNode(box({ width: 1080, height: 1920, backgroundImage: VIOLET_BG }, []), join(w, "bgv.png"));
  await pngFromNode(box({ width: 1080, height: 1920, backgroundImage: LAV_BG }, []), join(w, "bgl.png"));
  await pngFromNode(box({ width: PHONE.w, height: PHONE.h, borderRadius: 56, backgroundColor: INK }, []), join(w, "bezel.png"));

  // база: фон; телефон с плавной прокруткой, наездом камеры и покачиванием
  const iw = PHONE.w - PHONE.inner * 2, ih = PHONE.h - PHONE.inner * 2, k = iw / 780;
  const sm = (ta, tb) => `(0.5-0.5*cos(PI*min(1\\,max(0\\,(t-${ta})/${(tb - ta).toFixed(2)}))))`; // smoothstep-подобная
  const [a0, a1] = SC.phoneA, [b0, b1] = SC.phoneB;
  const scrollA = `crop=${iw}:${ih}:0:'${Math.round(0 * k)}+${Math.round(900 * k)}*${sm(a0 + 1.5, a1 - 0.1)}'`;
  const scrollB = `crop=${iw}:${ih}:0:'${Math.round(0 * k)}+${Math.round(1100 * k)}*${sm(b0 + 0.1, b1 - 0.2)}'`;
  const bob = (ta) => `${PHONE.y}+10*sin((t-${ta})*3.1)`;
  const chain =
    `[1:v]format=rgba[bgl];[0:v][bgl]overlay=0:0:enable='between(t,${a0},${b1})'[c0];` +
    `[2:v]scale=${PHONE.w}:-2[bz];` +
    `[c0][bz]overlay=${PHONE.x}:'${bob(a0)}':enable='between(t,${a0},${b1})'[c1];` +
    `[3:v]scale=${iw}:-2,${scrollA}[sa];[c1][sa]overlay=${PHONE.x + PHONE.inner}:'${bob(a0)}+${PHONE.inner}':enable='between(t,${a0},${a1})'[c2];` +
    `[4:v]scale=${iw}:-2,${scrollB}[sb];[c2][sb]overlay=${PHONE.x + PHONE.inner}:'${bob(a0)}+${PHONE.inner}':enable='between(t,${b0},${b1})'[bv]`;
  const baseMp4 = join(w, "base.mp4");
  const loop = (f) => ["-loop", "1", "-t", String(DUR), "-i", f];
  execFileSync("ffmpeg", ["-y", "-loglevel", "error", ...loop(join(w, "bgv.png")), ...loop(join(w, "bgl.png")), ...loop(join(w, "bezel.png")), ...loop(shotA), ...loop(shotB),
    "-filter_complex", chain, "-map", "[bv]", "-r", String(FPS), "-pix_fmt", "yuv420p", "-c:v", "libx264", "-crf", "18", baseMp4]);

  const n = Math.round(DUR * FPS);
  for (let i = 0; i < n; i++) { const f = join(w, "f", `${String(i).padStart(4, "0")}.png`); if (!existsSync(f)) await renderOverlay(i / FPS, L, f); }

  const beat = buildAudio(w);
  mkdirSync(OUT, { recursive: true });
  const out = join(OUT, `${reelId}-${L}.mp4`);
  execFileSync("ffmpeg", ["-y", "-loglevel", "error", "-i", baseMp4, "-framerate", String(FPS), "-i", join(w, "f", "%04d.png"), "-i", beat,
    "-filter_complex", `[0:v][1:v]overlay=0:0:format=auto[v];[2:a]volume=0.85,afade=t=out:st=${DUR - 0.6}:d=0.6[a]`, "-map", "[v]", "-map", "[a]", "-t", String(DUR),
    "-c:v", "libx264", "-preset", "medium", "-crf", "20", "-pix_fmt", "yuv420p", "-c:a", "aac", "-b:a", "128k", "-movflags", "+faststart", out]);
  return out;
}

const args = process.argv.slice(2);
const li = args.indexOf("--lang");
const LANGS = li >= 0 ? [args[li + 1]] : ["ru", "ky"];
const ri = args.indexOf("--reel");
const REEL_ID = ri >= 0 ? args[ri + 1] : "robot-tasks";
mkdirSync(TMP, { recursive: true });
for (const L of LANGS) console.log("  ✓", await render(L, REEL_ID));
