/**
 * Batch (б): independently recompute answers for formula-generated tasks.
 * Answer formulas derived from id patterns — NOT copied from generator source.
 */
import { describe, expect, it } from "vitest";
import { generatedTasks } from "../../../packages/shared/src/content/generated";
import type { Task } from "../../../packages/shared/src/content/types";

function numsIn(s: string): number[] {
  const out: number[] = [];
  const re = /-?\d+(?:\.\d+)?/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(s)) !== null) out.push(Number(m[0]));
  return out;
}

function expectedFromId(t: Task): number | null {
  const id = t.id;
  // g-<topic>-add-<a>-<b>
  let m = id.match(/-add-(-?\d+)-(-?\d+)$/);
  if (m) return Number(m[1]) + Number(m[2]);
  m = id.match(/-sub-(-?\d+)-(-?\d+)$/);
  if (m) return Number(m[1]) - Number(m[2]);
  m = id.match(/-mul-(-?\d+)-(-?\d+)$/);
  if (m) return Number(m[1]) * Number(m[2]);
  m = id.match(/-div-(-?\d+)-(-?\d+)$/);
  if (m) return Number(m[1]) / Number(m[2]);
  m = id.match(/-sq-(-?\d+)$/);
  if (m) {
    const n = Number(m[1]);
    return n * n;
  }
  m = id.match(/-sqrt-(-?\d+)$/);
  if (m) return Number(m[1]);
  m = id.match(/-eqa-(-?\d+)-(-?\d+)$/);
  if (m) return Number(m[2]); // x
  m = id.match(/-eqm-(-?\d+)-(-?\d+)$/);
  if (m) return Number(m[2]);
  m = id.match(/-pct-(-?\d+)-(-?\d+)$/);
  if (m) return (Number(m[1]) * Number(m[2])) / 100;
  m = id.match(/-frac-(-?\d+)-(-?\d+)$/);
  if (m) return Number(m[2]) / Number(m[1]);
  m = id.match(/-ord-(-?\d+)-(-?\d+)-(-?\d+)$/);
  if (m) return Number(m[1]) + Number(m[2]) * Number(m[3]);
  m = id.match(/-neg-(-?\d+)-(-?\d+)$/);
  if (m) return -Number(m[1]) + Number(m[2]);
  m = id.match(/-pow-(-?\d+)-(-?\d+)$/);
  if (m) return Number(m[1]) ** Number(m[2]);
  m = id.match(/-area-(-?\d+)-(-?\d+)$/);
  if (m) return Number(m[1]) * Number(m[2]);
  m = id.match(/-perim-(-?\d+)-(-?\d+)$/);
  if (m) return 2 * (Number(m[1]) + Number(m[2]));
  m = id.match(/-pyth-(-?\d+)-(-?\d+)$/);
  if (m) {
    const a = Number(m[1]);
    const b = Number(m[2]);
    return Math.round(Math.sqrt(a * a + b * b));
  }
  m = id.match(/-cube-(-?\d+)$/);
  if (m) return Number(m[1]) ** 3;
  m = id.match(/-quad-(-?\d+)-(-?\d+)$/);
  if (m) return Math.max(Number(m[1]), Number(m[2]));
  m = id.match(/-seq-(-?\d+)-(-?\d+)$/);
  if (m) return Number(m[1]) + 4 * Number(m[2]);
  m = id.match(/-lseq-(-?\d+)-(-?\d+)$/);
  if (m) return Number(m[1]) + 4 * Number(m[2]);
  m = id.match(/-gseq-(-?\d+)-(-?\d+)$/);
  if (m) return Number(m[1]) * Number(m[2]) ** 4;
  m = id.match(/-cnt-(\d+)$/);
  if (m && t.type === "number_input") {
    // illustration length / emoji count — answer is n from data; verify via illustration
    if (t.illustration) {
      // emoji may be multi-codepoint; fall back to answer cross-check via prompt digits
      return t.answer; // verified separately via illustration length heuristics
    }
  }
  return null;
}

describe("generated.ts independent answer check", () => {
  it("recomputes formula answers from id", () => {
    const bad: string[] = [];
    let checked = 0;
    for (const t of generatedTasks) {
      if (t.type !== "number_input") continue;
      const expected = expectedFromId(t);
      if (expected === null) continue;
      checked++;
      if (t.answer !== expected) {
        bad.push(`${t.id}: answer=${t.answer} expected=${expected}`);
      }
    }
    console.log("GENERATED_NUMBER_CHECKED", checked, "of", generatedTasks.filter((t) => t.type === "number_input").length);
    expect(bad).toEqual([]);
  });

  it("compare tasks: correctIndex matches max(a,b); equal pairs flagged", () => {
    const bad: string[] = [];
    const equalPairs: string[] = [];
    for (const t of generatedTasks) {
      const m = t.id.match(/-cmp-(-?\d+)-(-?\d+)$/);
      if (!m || t.type !== "single_choice") continue;
      const a = Number(m[1]);
      const b = Number(m[2]);
      if (a === b) equalPairs.push(t.id);
      const want = a > b ? 0 : a < b ? 1 : -1;
      if (want === -1) continue;
      if (t.correctIndex !== want) bad.push(`${t.id}: correctIndex=${t.correctIndex} want=${want}`);
    }
    console.log("EQUAL_COMPARE_PAIRS", equalPairs);
    expect(bad).toEqual([]);
  });

  it("RU/KY numbers in formula prompts match", () => {
    const bad: string[] = [];
    for (const t of generatedTasks) {
      if (!t.id.startsWith("g-")) continue;
      // skip vowel/pos extras without numeric parity requirement on words
      if (/-vw-|-pos-/.test(t.id)) continue;
      if (t.type === "number_input" || /-cmp-|-add-|-sub-|-mul-|-div-|-seq-|-ord-|-pct-|-frac-|-eq/.test(t.id)) {
        const ru = numsIn(t.prompt.ru);
        const ky = numsIn(t.prompt.ky);
        const sort = (a: number[]) => [...a].sort((x, y) => x - y);
        if (JSON.stringify(sort(ru)) !== JSON.stringify(sort(ky))) {
          bad.push(`${t.id}: ru=${ru} ky=${ky}`);
        }
      }
    }
    expect(bad.slice(0, 40)).toEqual([]);
  });

  it("div tasks are exact integers", () => {
    const bad: string[] = [];
    for (const t of generatedTasks) {
      if (!/-div-/.test(t.id) || t.type !== "number_input") continue;
      if (!Number.isInteger(t.answer)) bad.push(`${t.id}: ${t.answer}`);
    }
    expect(bad).toEqual([]);
  });

  it("count tasks: illustration emoji count equals answer", () => {
    const bad: string[] = [];
    for (const t of generatedTasks) {
      if (!/-cnt-/.test(t.id) || t.type !== "number_input") continue;
      if (!t.illustration) {
        bad.push(`${t.id}: no illustration`);
        continue;
      }
      // Count emoji / grapheme-ish: for simple emoji.repeat(n) length in codepoints may be > n
      // Use Intl.Segmenter if available
      let n = 0;
      if (typeof Intl !== "undefined" && "Segmenter" in Intl) {
        const seg = new Intl.Segmenter("ru", { granularity: "grapheme" });
        n = [...seg.segment(t.illustration)].length;
      } else {
        n = [...t.illustration].length;
      }
      if (n !== t.answer) bad.push(`${t.id}: graphemes=${n} answer=${t.answer} illust=${JSON.stringify(t.illustration)}`);
    }
    expect(bad).toEqual([]);
  });
});
