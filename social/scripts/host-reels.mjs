/**
 * Рилсы с персонажем-ведущим (пилот 01.12.2026, формат «Ведущий»).
 *
 * Персонаж — родной герой сайта (SVG из apps/web/src/lib/characterArt.ts, экспорт в
 * assets/hosts/*.svg), своя «актёрская» анимация (появление с перелётом, пружинка,
 * прыжок радости, смена наряда), реальные скриншоты прода в телефоне, один «вау»-момент
 * (верный ответ → звезда), смена кадра каждые 1,5–4 с, крупные субтитры RU/KY.
 * Озвучка RU — системный голос macOS Milena (для KY голоса нет → субтитры + ритм).
 * Музыка — свой ритм, синтезируется ffmpeg (никаких авторских прав).
 *
 *   node scripts/host-reels.mjs                  пилот fox-games, обе локали → out/host/
 *   node scripts/host-reels.mjs --lang ru
 *   node scripts/host-reels.mjs --shots <папка>  готовые скриншоты games-<L>.png, class-<L>.png
 *
 * Рендер: кадры-оверлеи satori+resvg (30 fps, прозрачный PNG) поверх базового видео
 * (фон + телефон со скроллом), ffmpeg склеивает с озвучкой и ритмом.
 */
import { readFileSync, mkdirSync, rmSync, writeFileSync, existsSync, readdirSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { execFileSync } from "node:child_process";
import { homedir } from "node:os";
import satori from "satori";
import { Resvg } from "@resvg/resvg-js";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const p = (...a) => join(ROOT, ...a);
const OUT = p("out", "host");
const TMP = p("out", "host", "_work");

const INK = "#191539", VIOLET = "#6d5cf7", GOLD = "#e6c079", GREEN = "#2fbf71";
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
const host = (name) => svgUri(readFileSync(p("assets", "hosts", `${name}.svg`), "utf8"));

// ── анимационные функции ──
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const easeOut = (x) => 1 - Math.pow(1 - clamp(x), 3);
const backOut = (x) => { x = clamp(x); const c = 1.9; return 1 + (c + 1) * Math.pow(x - 1, 3) + c * Math.pow(x - 1, 2); };
const pop = (t, t0, d = 0.35) => (t < t0 ? 0 : backOut((t - t0) / d));

// ── сценарий пилота (fox-games) ──
const FPS = 30, DUR = 21;
const SC = { hook: [0, 2.0], aha: [2.0, 3.9], games: [3.9, 7.9], tasks: [7.9, 11.4], wow: [11.4, 15.4], wear: [15.4, 18.0], cta: [18.0, DUR] };
const FOX_SCRIPT = {
  ru: {
    hook: "Математика — это скучно?", aha: "А вот и нет!", games: ["11 игр: память,", "часы, тени, логика"], tasks: ["Задания с разбором", "каждого ответа"],
    q: "7 × 8 = ?", good: "Верно!", wow: "Угадал — звезда твоя!", wear: ["Звёзды → одежда", "для героя"], cta: "Начни бесплатно", sub: "ссылка в профиле · RU / KY · 0–11 класс",
    free: "ЕСТЬ БЕСПЛАТНЫЕ",
    say: [],
  },
  ky: {
    hook: "Математика — кызыксызбы?", aha: "Жок, андай эмес!", games: ["11 оюн: эс тутум,", "саат, көлөкө, логика"], tasks: ["Ар бир жоопко", "талдоо менен тапшырма"],
    q: "7 × 8 = ?", good: "Туура!", wow: "Туура! Жылдыз сеники!", wear: ["Жылдыздар → каармандын", "кийими"], cta: "Акысыз баштаңыз", sub: "шилтеме профилде · RU / KY · 0–11-класс",
    free: "АКЫСЫЗДАРЫ БАР",
    say: [],
  },
};

const ROBOT_SCRIPT = {
  ru: {
    hook: "Ошибся? Разберём!", aha: "Смотри, как это работает", games: ["Выбери класс —", "и тему"], tasks: ["14 тестов-тренажёров", "для ОРТ и школы"],
    q: "9 × 6 = ?", good: "Верно!", bad: "Не то!", explain: "9 × 6 = 6 × 9 = 54", wow: "Разбор — и звезда твоя!", wear: ["Прогресс и звёзды", "видно сразу"], cta: "Начни бесплатно", sub: "ссылка в профиле · RU / KY · 0–11 класс",
    free: "ЕСТЬ БЕСПЛАТНОЕ", say: [],
  },
  ky: {
    hook: "Жаңылдыңбы? Талдайбыз!", aha: "Кандай иштейт — карагыла", games: ["Классты жана", "теманы тандаңыз"], tasks: ["14 тест-тренажёр", "ЖРТга жана мектепке"],
    q: "9 × 6 = ?", good: "Туура!", bad: "Туура эмес!", explain: "9 × 6 = 6 × 9 = 54", wow: "Талдоо — жана жылдыз сеники!", wear: ["Прогресс жана жылдыздар", "дароо көрүнөт"], cta: "Акысыз баштаңыз", sub: "шилтеме профилде · RU / KY · 0–11-класс",
    free: "АКЫСЫЗЫ БАР", say: [],
  },
};
const REELS = {
  "fox-games": { script: FOX_SCRIPT, base: "fox", cap: "fox-cap", shots: ["/games", "/class"], wow: { opts: ["54", "56", "63"], right: "56" } },
  "robot-tasks": { script: ROBOT_SCRIPT, base: "robot", cap: "robot-cap", shots: ["/class/3", "/tests"], wow: { opts: ["56", "54", "63"], right: "54", wrong: "56" } },
};
let REEL = REELS["fox-games"]; let SCRIPT = REEL.script;
const PHONE = { x: 150, y: 560, w: 780, h: 1120, inner: 18 };

// ── один кадр-оверлей (прозрачный) ──
function frame(t, L) {
  const S = SCRIPT[L];
  const layers = [];
  const inScene = (k) => t >= SC[k][0] && t < SC[k][1];
  const local = (k) => t - SC[k][0];

  // Ведущий: позиция/размер по сценам. Лис «дышит» (пружинка по синусу) и подпрыгивает на ритм.
  const beat = Math.abs(Math.sin(t * Math.PI * 2 * 1.0)); // 120 bpm = 2 удара в секунду → sin(pi*2*1) даёт 2 пика/с
  let hx, hy, hs, hrot = 0, name = REEL.base;
  if (inScene("hook")) { const k = pop(t, 0.0, 0.5); hs = 760 * k; hx = (1080 - hs) / 2; hy = 700 + (1 - beat) * 10; }
  else if (inScene("aha")) { const k = easeOut(local("aha") / 0.45); hs = 760 - 460 * k; hx = (1080 - hs) / 2 - 330 * k + 330 * k * 0; hy = 700 - 320 * k + 340 * k; hx = 90 + (1 - k) * 190; hy = 1100 + 20 - beat * 14; }
  else if (inScene("games") || inScene("tasks")) { hs = 330; hx = 40; hy = 1500 - beat * 26; hrot = Math.sin(t * 5) * 3; }
  else if (inScene("wow")) {
    const lt = local("wow"); const ja = (REEL.wow.wrong ? 2.2 : 1.7); const jump = lt > ja && lt < ja + 0.8 ? Math.sin(((lt - ja) / 0.8) * Math.PI) * 220 : 0;
    hs = 420; hx = 330; hy = 1360 - jump - beat * 14; hrot = jump > 0 ? Math.sin(lt * 14) * 8 : 0;
  } else if (inScene("wear")) {
    const lt = local("wear"); hs = 560 + (lt > 0.9 && lt < 1.2 ? 60 : 0); hx = (1080 - hs) / 2; hy = 940 - beat * 16; name = lt >= 1.0 ? REEL.cap : REEL.base;
  } else { const lt = local("cta"); hs = 560 * pop(t, SC.cta[0], 0.5); hx = (1080 - hs) / 2; hy = 1000 - beat * 16; hrot = Math.sin(t * 7) * 5; name = REEL.cap; }
  const hostNode = img(host(name), Math.max(1, Math.round(hs)), Math.round(hs * 232 / 220), { position: "absolute", left: Math.round(hx), top: Math.round(hy), transform: `rotate(${hrot}deg)` });

  // Субтитры: крупно, у верхнего края, пунш-масштаб на появлении.
  const cap = (lines, t0, size = 92, color = "#ffffff") => {
    const k = 0.82 + 0.18 * pop(t, t0, 0.3);
    return box({ position: "absolute", left: 0, top: 150, width: 1080, flexDirection: "column", alignItems: "center", transform: `scale(${k})`, opacity: clamp((t - t0) / 0.1) },
      lines.map((s) => txt({ fontFamily: "Comfortaa", fontWeight: 700, fontSize: size, color, textAlign: "center", lineHeight: 1.18, textShadow: color === "#ffffff" ? "0 6px 0 rgba(25,21,57,.25)" : "none" }, s)));
  };

  if (inScene("hook")) {
    const bubble = box({ position: "absolute", left: 70, top: 130, width: 940, padding: "40px 36px", borderRadius: 56, backgroundColor: "#ffffff", justifyContent: "center", boxShadow: "0 24px 60px rgba(25,21,57,.35)", transform: `scale(${0.7 + 0.3 * pop(t, 0.25, 0.35)})`, opacity: clamp((t - 0.2) / 0.1) },
      [txt({ fontFamily: "Comfortaa", fontWeight: 700, fontSize: 84, color: INK, textAlign: "center", lineHeight: 1.15 }, S.hook)]);
    layers.push(bubble, hostNode);
  } else if (inScene("aha")) {
    const k = 1 + 0.12 * Math.max(0, Math.sin(local("aha") * 14)) * (local("aha") < 0.9 ? 1 : 0);
    layers.push(box({ position: "absolute", left: 0, top: 330, width: 1080, justifyContent: "center", transform: `scale(${k * (0.5 + 0.5 * pop(t, SC.aha[0], 0.35))})` },
      [txt({ fontFamily: "Comfortaa", fontWeight: 700, fontSize: 150, color: GOLD, textAlign: "center", lineHeight: 1.1, width: 960, justifyContent: "center", textShadow: "0 8px 0 rgba(25,21,57,.3)" }, S.aha)]), hostNode);
  } else if (inScene("games")) {
    layers.push(cap(S.games, SC.games[0], 78, INK));
    const lt = local("games");
    layers.push(box({ position: "absolute", left: 360, top: 1400 - Math.round(20 * Math.sin(t * 6)), padding: "20px 34px", borderRadius: 999, backgroundColor: GREEN, transform: `scale(${pop(t, SC.games[0] + 1.6, 0.3)}) rotate(-6deg)` }, [txt({ fontSize: 46, color: "#fff" }, S.free)]));
    layers.push(hostNode);
  } else if (inScene("tasks")) {
    layers.push(cap(S.tasks, SC.tasks[0], 78, INK), hostNode);
  } else if (inScene("wow")) {
    const lt = local("wow");
    const opts = REEL.wow.opts; const W = REEL.wow; const wrongAt = W.wrong ? 1.0 : null; const rightAt = W.wrong ? 2.1 : 1.6; const answered = lt >= rightAt;
    const card = box({ position: "absolute", left: 90, top: 220, width: 900, flexDirection: "column", alignItems: "center", padding: "60px 40px", borderRadius: 64, backgroundColor: "#ffffff", boxShadow: "0 30px 80px rgba(25,21,57,.4)", transform: `scale(${0.6 + 0.4 * pop(t, SC.wow[0], 0.4)})` }, [
      txt({ fontFamily: "Comfortaa", fontWeight: 700, fontSize: 150, color: INK }, S.q),
      box({ marginTop: 50, width: 780, justifyContent: "space-between" }, opts.map((o, i) => {
        const right = o === W.right; const hit = answered && right; const bad = W.wrong && o === W.wrong && lt >= wrongAt && !answered;
        const sc = hit ? 1 + 0.14 * Math.sin(clamp((lt - rightAt) / 0.4) * Math.PI) : 1; const shake = bad ? Math.sin(lt * 60) * 10 : 0;
        return box({ width: 240, height: 170, borderRadius: 36, alignItems: "center", justifyContent: "center", backgroundColor: hit ? GREEN : bad ? "#ff5d6c" : (W.wrong && o === W.wrong && lt >= wrongAt ? "#ffd3d7" : "#efeaff"), transform: `scale(${sc}) translateX(${shake}px)` },
          [txt({ fontSize: 88, color: hit || bad ? "#fff" : INK }, o)]);
      })),
      box({ marginTop: 40, height: 80, alignItems: "center", opacity: answered ? 1 : (W.wrong && lt >= wrongAt ? 1 : 0) }, answered
        ? [img(CHECK, 70, 70), txt({ marginLeft: 20, fontSize: W.wrong ? 56 : 64, color: GREEN }, W.wrong ? S.explain : S.good)]
        : [txt({ fontSize: 64, color: "#ff5d6c" }, S.bad || "")]),
    ]);
    layers.push(card);
    // звезда вылетает из карточки к верху + конфетти-точки
    if (answered) {
      const st = clamp((lt - rightAt - 0.3) / 0.9);
      const ss = 380 * backOut(st) * (1 - 0.0 * st);
      layers.push(img(STAR, Math.round(ss), Math.round(ss), { position: "absolute", left: Math.round(540 - ss / 2 + 300 * easeOut((lt - rightAt - 0.8) / 1.0)), top: Math.round(690 - 520 * easeOut((lt - rightAt - 0.6) / 1.1)) }));
      const cols = [GOLD, "#ff7a9c", "#5ad1ff", "#ffffff", GREEN];
      for (let i = 0; i < 18; i++) {
        const a = (i / 18) * Math.PI * 2, d = 520 * easeOut((lt - rightAt) / 0.9) * (0.5 + (i % 3) * 0.25);
        const fade = 1 - clamp((lt - rightAt - 0.9) / 1.0);
        layers.push(box({ position: "absolute", left: Math.round(540 + Math.cos(a) * d), top: Math.round(760 + Math.sin(a) * d), width: 26, height: 26, borderRadius: i % 2 ? 13 : 4, backgroundColor: cols[i % 5], opacity: fade, transform: `rotate(${i * 40 + lt * 200}deg)` }));
      }
      layers.push(box({ position: "absolute", left: 0, top: 1050, width: 1080, justifyContent: "center", transform: `scale(${0.6 + 0.4 * pop(t, SC.wow[0] + rightAt + 0.6, 0.3)})`, opacity: clamp((lt - rightAt - 0.6) / 0.1) },
        [txt({ fontFamily: "Comfortaa", fontWeight: 700, fontSize: 76, color: "#ffffff", textAlign: "center", width: 940, justifyContent: "center", lineHeight: 1.15, textShadow: "0 6px 0 rgba(25,21,57,.3)" }, S.wow)]));
    }
    layers.push(hostNode);
  } else if (inScene("wear")) {
    const lt = local("wear");
    layers.push(cap(S.wear, SC.wear[0], 92));
    if (lt > 0.85 && lt < 1.3) { const k = 1 - Math.abs(lt - 1.05) / 0.2; layers.push(box({ position: "absolute", left: 0, top: 0, width: 1080, height: 1920, backgroundColor: "#ffffff", opacity: clamp(k) * 0.85 })); }
    layers.push(hostNode);
    for (let i = 0; i < 3; i++) layers.push(img(STAR, 120, 120, { position: "absolute", left: 120 + i * 360, top: 1640 + Math.round(Math.sin(t * 5 + i) * 18), transform: `scale(${pop(t, SC.wear[0] + 0.3 + i * 0.15, 0.3)})` }));
  } else {
    layers.push(box({ position: "absolute", left: 0, top: 170, width: 1080, justifyContent: "center", flexDirection: "column", alignItems: "center", transform: `scale(${0.85 + 0.15 * pop(t, SC.cta[0], 0.4)})` }, [
      box({ fontFamily: "Comfortaa", fontWeight: 700, fontSize: 120 }, [txt({ fontFamily: "Comfortaa", fontWeight: 700, fontSize: 120, color: "#fff" }, "Bilim"), txt({ fontFamily: "Comfortaa", fontWeight: 700, fontSize: 120, color: GOLD }, "jol")]),
      txt({ marginTop: 20, fontSize: 84, color: "#fff", textAlign: "center", width: 940, justifyContent: "center", fontFamily: "Comfortaa", fontWeight: 700 }, S.cta)]),
      hostNode,
      box({ position: "absolute", left: 80, top: 1620, width: 920, flexDirection: "column", alignItems: "center", opacity: clamp((t - SC.cta[0] - 0.5) / 0.3) }, [
        box({ padding: "18px 44px", borderRadius: 999, backgroundColor: GOLD }, [txt({ fontSize: 56, color: INK }, "bilimjol.com")]),
        txt({ marginTop: 24, fontSize: 36, color: "#ece8ff", textAlign: "center", fontWeight: 700 }, S.sub)]));
  }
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

// ── скриншоты прода ──
function findShell() {
  const base = join(homedir(), "Library/Caches/ms-playwright");
  for (const d of readdirSync(base).filter((x) => x.startsWith("chromium_headless_shell")).sort().reverse())
    for (const sub of readdirSync(join(base, d))) { const f = join(base, d, sub, "chrome-headless-shell"); if (existsSync(f)) return f; }
  throw new Error("нет chrome-headless-shell (кэш Playwright)");
}
const UA = "Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1";
function shoot(url, h, file) {
  execFileSync(findShell(), ["--disable-gpu", "--hide-scrollbars", `--user-data-dir=${join(TMP, "hs")}`, `--user-agent=${UA}`,
    "--force-device-scale-factor=2", `--window-size=390,${h}`, "--virtual-time-budget=9000", `--screenshot=${file}`, url], { stdio: "ignore" });
}

// ── звук: озвучка (RU) + свой ритм ──
function buildAudio(w, L) {
  const beatFile = join(w, "beat.wav");
  // 120 bpm: «бас-бочка» на каждую долю (синус с падением частоты) + хэт на «и» + простая мелодия.
  const expr = "0.55*sin(2*PI*(55+90*exp(-14*mod(t,0.5)))*mod(t,0.5))*exp(-9*mod(t,0.5))" +
    "+0.10*(random(0)-0.5)*exp(-40*mod(t+0.25,0.5))" +
    "+0.07*sin(2*PI*(392*(1+0.25*lt(mod(floor(t*2),4),2)+0.5*eq(mod(floor(t*2),4),3)))*t)*exp(-3*mod(t,0.5))";
  execFileSync("ffmpeg", ["-y", "-loglevel", "error", "-f", "lavfi", "-t", String(DUR), "-i", `aevalsrc='${expr}':s=44100:c=stereo`, beatFile]);
  const S = SCRIPT[L];
  if (!S.say.length) return { beat: beatFile, voice: null };
  const parts = [];
  S.say.forEach(([k, at, text], i) => {
    const a = join(w, `v${i}.aiff`);
    execFileSync("say", ["-v", "Milena", "-r", "185", "-o", a, text]);
    parts.push({ a, at });
  });
  const voiceFile = join(w, "voice.wav");
  const inputs = parts.flatMap((x) => ["-i", x.a]);
  const filt = parts.map((x, i) => `[${i}:a]adelay=${Math.round(x.at * 1000)}|${Math.round(x.at * 1000)},volume=1.6[a${i}]`).join(";") + ";" +
    parts.map((_, i) => `[a${i}]`).join("") + `amix=inputs=${parts.length}:normalize=0[v]`;
  execFileSync("ffmpeg", ["-y", "-loglevel", "error", ...inputs, "-filter_complex", filt, "-map", "[v]", "-t", String(DUR), voiceFile]);
  return { beat: beatFile, voice: voiceFile };
}

async function render(L, shotsDir, reelId) {
  REEL = REELS[reelId]; SCRIPT = REEL.script;
  const w = join(TMP, `${reelId}-${L}`);
  if (process.argv.includes("--fresh")) rmSync(w, { recursive: true, force: true });
  mkdirSync(join(w, "f"), { recursive: true });
  const getShot = (name, path, h) => { const f = shotsDir && join(shotsDir, `${name}-${L}.png`); if (f && existsSync(f)) return f; const o = join(w, `${name}.png`); shoot(`https://bilimjol.com/${L}${path}`, h, o); return o; };
  const gamesShot = getShot("shotA", REEL.shots[0], 2600), classShot = getShot("shotB", REEL.shots[1], 2200);

  await pngFromNode(box({ width: 1080, height: 1920, backgroundImage: VIOLET_BG }, []), join(w, "bgv.png"));
  await pngFromNode(box({ width: 1080, height: 1920, backgroundImage: LAV_BG }, [
    box({ position: "absolute", left: PHONE.x, top: PHONE.y, width: PHONE.w, height: PHONE.h, borderRadius: 56, backgroundColor: INK, boxShadow: "0 40px 90px rgba(25,21,57,.35)" }, [])]), join(w, "bgl.png"));

  // Базовое видео: фон + телефон со скроллом в сценах games/tasks.
  const iw = PHONE.w - PHONE.inner * 2, ih = PHONE.h - PHONE.inner * 2, k = iw / 780;
  const [g0, g1] = SC.games, [t0, t1] = SC.tasks;
  const scroll = (a, b, ta, tb) => `crop=${iw}:${ih}:0:'${Math.round(a * k)}+(${Math.round((b - a) * k)})*min(1\\,max(0\\,(t-${ta})/${tb - ta}))'`;
  const chain =
    `[1:v]format=rgba[bgl];[0:v][bgl]overlay=0:0:enable='between(t,${g0},${t1})'[b0];` +
    `[2:v]scale=${iw}:-2,${scroll(0, 1500, g0 + 0.2, g1 - 0.2)}[sg];[b0][sg]overlay=${PHONE.x + PHONE.inner}:${PHONE.y + PHONE.inner}:enable='between(t,${g0},${g1})'[b1];` +
    `[3:v]scale=${iw}:-2,${scroll(0, 1500, t0 + 0.2, t1 - 0.2)}[st];[b1][st]overlay=${PHONE.x + PHONE.inner}:${PHONE.y + PHONE.inner}:enable='between(t,${t0},${t1})'[bv]`;
  const baseMp4 = join(w, "base.mp4");
  execFileSync("ffmpeg", ["-y", "-loglevel", "error", "-loop", "1", "-t", String(DUR), "-i", join(w, "bgv.png"), "-loop", "1", "-t", String(DUR), "-i", join(w, "bgl.png"),
    "-loop", "1", "-t", String(DUR), "-i", gamesShot, "-loop", "1", "-t", String(DUR), "-i", classShot,
    "-filter_complex", chain, "-map", "[bv]", "-r", String(FPS), "-pix_fmt", "yuv420p", "-c:v", "libx264", "-crf", "18", baseMp4]);

  const n = Math.round(DUR * FPS);
  for (let i = 0; i < n; i++) { const f = join(w, "f", `${String(i).padStart(4, "0")}.png`); if (!existsSync(f)) await renderOverlay(i / FPS, L, f); }

  const audio = buildAudio(w, L);
  mkdirSync(OUT, { recursive: true });
  const out = join(OUT, `${reelId}-${L}.mp4`);
  const aIn = audio.voice ? ["-i", audio.beat, "-i", audio.voice] : ["-i", audio.beat];
  const aFilt = audio.voice ? "[2:a]volume=0.55[m];[3:a]volume=1.0[vo];[m][vo]amix=inputs=2:normalize=0,afade=t=out:st=" + (DUR - 0.6) + ":d=0.6[a]" : "[2:a]volume=0.8,afade=t=out:st=" + (DUR - 0.6) + ":d=0.6[a]";
  execFileSync("ffmpeg", ["-y", "-loglevel", "error", "-i", baseMp4, "-framerate", String(FPS), "-i", join(w, "f", "%04d.png"), ...aIn,
    "-filter_complex", `[0:v][1:v]overlay=0:0:format=auto[v];${aFilt}`, "-map", "[v]", "-map", "[a]", "-t", String(DUR),
    "-c:v", "libx264", "-preset", "medium", "-crf", "20", "-pix_fmt", "yuv420p", "-c:a", "aac", "-b:a", "128k", "-movflags", "+faststart", out]);
  return out;
}

const args = process.argv.slice(2);
const li = args.indexOf("--lang");
const LANGS = li >= 0 ? [args[li + 1]] : ["ru", "ky"];
const si = args.indexOf("--shots");
const shotsDir = si >= 0 ? args[si + 1] : null;
mkdirSync(TMP, { recursive: true });
const ri = args.indexOf("--reel");
const REEL_ID = ri >= 0 ? args[ri + 1] : "fox-games";
for (const L of LANGS) console.log("  ✓", await render(L, shotsDir, REEL_ID));
