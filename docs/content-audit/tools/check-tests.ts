/**
 * Batch (з): eye-audit companion — run each of 14 tests.generate() ≥200 times.
 * Soft-flags random duplicate prompts within a set for formula tests (limitation).
 *
 * Run from packages/shared:
 *   npx vitest run --config ../../docs/content-audit/tools/vitest.audit.config.ts docs/content-audit/tools/check-tests.ts
 * Or from repo root via packages/shared cwd.
 */
import { describe, expect, it } from "vitest";
import { writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { tests } from "../../../packages/shared/src/content/tests";
import type { Task } from "../../../packages/shared/src/content/types";

const HERE = dirname(fileURLToPath(import.meta.url));

const RUNS = 200;

/** Formula / random-arithmetic tests — duplicate prompts in one set are expected sometimes. */
const FORMULA_IDS = new Set([
  "mult-table",
  "add",
  "sub",
  "mixed",
  "division",
  "squares",
  "compare",
]);

function extractExprAnswer(t: Task): number | null {
  if (t.type !== "number_input") return null;
  const p = t.prompt.ru;
  let m = p.match(/^(-?\d+)\s*[×xX]\s*(-?\d+)\s*=/);
  if (m) return Number(m[1]) * Number(m[2]);
  m = p.match(/^(-?\d+)\s*\+\s*(-?\d+)\s*=/);
  if (m) return Number(m[1]) + Number(m[2]);
  m = p.match(/^(-?\d+)\s*[−\-]\s*(-?\d+)\s*=/);
  if (m) return Number(m[1]) - Number(m[2]);
  m = p.match(/^(-?\d+)\s*[÷/]\s*(-?\d+)\s*=/);
  if (m) return Number(m[1]) / Number(m[2]);
  m = p.match(/^(-?\d+)²\s*=/);
  if (m) return Number(m[1]) ** 2;
  return null;
}

function checkTask(t: Task, testId: string, run: number): string[] {
  const bad: string[] = [];
  const tag = `${testId}#${run}:${t.id}`;
  if (!t.prompt?.ru?.trim() || !t.prompt?.ky?.trim()) bad.push(`${tag}: empty prompt`);
  if (!t.explanation?.ru?.trim() || !t.explanation?.ky?.trim()) bad.push(`${tag}: empty explanation`);

  if (t.type === "number_input") {
    if (typeof t.answer !== "number" || !Number.isFinite(t.answer)) {
      bad.push(`${tag}: bad answer ${t.answer}`);
    }
    const indep = extractExprAnswer(t);
    if (indep !== null && indep !== t.answer) {
      bad.push(`${tag}: answer ${t.answer} != recomputed ${indep} for «${t.prompt.ru}»`);
    }
  }

  if (t.type === "single_choice") {
    if (t.options.length < 2) bad.push(`${tag}: <2 options`);
    if (t.correctIndex < 0 || t.correctIndex >= t.options.length) {
      bad.push(`${tag}: correctIndex out of range`);
    }
    const ru = t.options.map((o) => o.ru.trim());
    if (new Set(ru).size !== ru.length) bad.push(`${tag}: dup options.ru`);
    const ky = t.options.map((o) => o.ky.trim());
    if (new Set(ky).size !== ky.length) bad.push(`${tag}: dup options.ky`);
  }

  if (t.type === "multi_select") {
    for (const i of t.correctIndexes) {
      if (i < 0 || i >= t.options.length) bad.push(`${tag}: bad multi index ${i}`);
    }
  }

  return bad;
}

describe("tests.ts generate() stress ×200", () => {
  const summary: {
    runs: number;
    tests: number;
    hardFailures: number;
    softDupSets: Record<string, number>;
    perTest: Record<string, { hard: number; softDupSets: number; softKind: string }>;
  } = {
    runs: RUNS,
    tests: tests.length,
    hardFailures: 0,
    softDupSets: {},
    perTest: {},
  };

  for (const def of tests) {
    it(`${def.id}: ${RUNS} runs`, () => {
      const bad: string[] = [];
      let softDupSets = 0;
      const softKind = FORMULA_IDS.has(def.id) ? "formula" : "pool-stem";

      for (let run = 0; run < RUNS; run++) {
        const qs = def.generate();
        if (qs.length !== def.count) {
          bad.push(`${def.id}#${run}: count ${qs.length} != ${def.count}`);
        }
        const prompts = new Set<string>();
        let setHasDup = false;
        for (const t of qs) {
          bad.push(...checkTask(t, def.id, run));
          const key = t.prompt.ru;
          if (prompts.has(key)) setHasDup = true;
          prompts.add(key);
        }
        if (setHasDup) softDupSets += 1;
      }

      summary.perTest[def.id] = { hard: bad.length, softDupSets, softKind };
      summary.hardFailures += bad.length;
      if (softDupSets > 0) summary.softDupSets[def.id] = softDupSets;

      if (bad.length) console.log(def.id, "hard failures", bad.length, bad.slice(0, 15));
      if (softDupSets > 0) {
        console.log(
          def.id,
          `soft (${softKind}): duplicate prompt in ${softDupSets}/${RUNS} sets (limitation)`,
        );
      }
      expect(bad.slice(0, 40)).toEqual([]);
    });
  }

  it("writes summary JSON", () => {
    expect(tests).toHaveLength(14);
    const out = resolve(HERE, "../_tests-stress-summary.json");
    writeFileSync(out, JSON.stringify(summary, null, 2) + "\n");
    console.log("wrote", out, summary);
  });
});
