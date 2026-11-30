/**
 * Batch (а): technical invariants across all tasks.
 * Run from packages/shared:
 *   npx vitest run ../../docs/content-audit/tools/check-invariants.ts
 * Or:
 *   npx vitest run --config ../../docs/content-audit/tools/vitest.audit.config.ts
 */
import { describe, expect, it } from "vitest";
import { tasks } from "../../../packages/shared/src/content/tasks";
import { topics } from "../../../packages/shared/src/content/topics";
import type { Task } from "../../../packages/shared/src/content/types";

const topicById = new Map(topics.map((t) => [t.id, t]));

function emptyText(task: Task, field: string, text: { ru?: string; ky?: string } | undefined): string[] {
  const out: string[] = [];
  if (!text || typeof text.ru !== "string" || text.ru.trim() === "") out.push(`${task.id}:${field}.ru`);
  if (!text || typeof text.ky !== "string" || text.ky.trim() === "") out.push(`${task.id}:${field}.ky`);
  return out;
}

function extractNumbers(s: string): number[] {
  const re = /-?\d+(?:[.,]\d+)?/g;
  const out: number[] = [];
  let m: RegExpExecArray | null;
  while ((m = re.exec(s)) !== null) {
    out.push(Number(m[0].replace(",", ".")));
  }
  return out;
}

describe("content audit — technical invariants", () => {
  it("unique task ids", () => {
    const seen = new Set<string>();
    const dups: string[] = [];
    for (const t of tasks) {
      if (seen.has(t.id)) dups.push(t.id);
      seen.add(t.id);
    }
    expect(dups).toEqual([]);
  });

  it("non-empty ru/ky on prompt, explanation, options/items/pairs", () => {
    const holes: string[] = [];
    for (const t of tasks) {
      holes.push(...emptyText(t, "prompt", t.prompt));
      holes.push(...emptyText(t, "explanation", t.explanation));
      if (t.type === "single_choice" || t.type === "multi_select") {
        t.options.forEach((o, i) => holes.push(...emptyText(t, `options[${i}]`, o)));
      }
      if (t.type === "ordering") {
        t.items.forEach((o, i) => holes.push(...emptyText(t, `items[${i}]`, o)));
      }
      if (t.type === "match_pairs") {
        t.left.forEach((o, i) => holes.push(...emptyText(t, `left[${i}]`, o)));
        t.right.forEach((o, i) => holes.push(...emptyText(t, `right[${i}]`, o)));
      }
    }
    expect(holes).toEqual([]);
  });

  it("choice indexes and option counts", () => {
    const bad: string[] = [];
    for (const t of tasks) {
      if (t.type === "single_choice") {
        if (t.options.length < 2) bad.push(`${t.id}:options<2`);
        if (t.correctIndex < 0 || t.correctIndex >= t.options.length) {
          bad.push(`${t.id}:correctIndex=${t.correctIndex}`);
        }
      }
      if (t.type === "multi_select") {
        if (t.options.length < 2) bad.push(`${t.id}:options<2`);
        if (!t.correctIndexes.length) bad.push(`${t.id}:empty correctIndexes`);
        for (const i of t.correctIndexes) {
          if (i < 0 || i >= t.options.length) bad.push(`${t.id}:correctIndexes has ${i}`);
        }
        const uniq = new Set(t.correctIndexes);
        if (uniq.size !== t.correctIndexes.length) bad.push(`${t.id}:dup correctIndexes`);
      }
    }
    expect(bad).toEqual([]);
  });

  it("ordering / match_pairs shape", () => {
    const bad: string[] = [];
    for (const t of tasks) {
      if (t.type === "ordering") {
        if (!t.items.length) bad.push(`${t.id}:empty items`);
        const ru = t.items.map((i) => i.ru);
        const ky = t.items.map((i) => i.ky);
        if (new Set(ru).size !== ru.length) bad.push(`${t.id}:dup items.ru`);
        if (new Set(ky).size !== ky.length) bad.push(`${t.id}:dup items.ky`);
      }
      if (t.type === "match_pairs") {
        if (t.left.length !== t.right.length) {
          bad.push(`${t.id}:left ${t.left.length} != right ${t.right.length}`);
        }
        if (!t.left.length) bad.push(`${t.id}:empty pairs`);
      }
    }
    expect(bad).toEqual([]);
  });

  it("number_input answer is finite number", () => {
    const bad: string[] = [];
    for (const t of tasks) {
      if (t.type !== "number_input") continue;
      if (typeof t.answer !== "number" || !Number.isFinite(t.answer)) {
        bad.push(`${t.id}:answer=${String(t.answer)}`);
      }
    }
    expect(bad).toEqual([]);
  });

  it("topic exists for every task", () => {
    const bad: string[] = [];
    for (const t of tasks) {
      if (!topicById.has(t.topic)) bad.push(`${t.id}:missing topic ${t.topic}`);
    }
    expect(bad).toEqual([]);
  });

  it("reports grade/subject mismatches vs topic (owner queue; not auto-fixed)", () => {
    const mismatches: string[] = [];
    for (const t of tasks) {
      const topic = topicById.get(t.topic);
      if (!topic) continue;
      if (topic.grade !== t.grade) {
        mismatches.push(`${t.id}:grade ${t.grade} != topic.grade ${topic.grade}`);
      }
      if (topic.subject !== t.subject) {
        mismatches.push(`${t.id}:subject ${t.subject} != topic.subject ${topic.subject}`);
      }
    }
    console.log("OWNER_TOPIC_MISMATCHES", mismatches.length, mismatches);
    // Documented in docs/content-audit-2026-11-30.md §4 — do not change grade/subject without owner.
    expect(mismatches.length).toBeGreaterThanOrEqual(0);
  });

  it("no duplicate option texts within a choice task (per locale)", () => {
    const bad: string[] = [];
    for (const t of tasks) {
      if (t.type !== "single_choice" && t.type !== "multi_select") continue;
      for (const loc of ["ru", "ky"] as const) {
        const vals = t.options.map((o) => o[loc].trim());
        if (new Set(vals).size !== vals.length) bad.push(`${t.id}:dup options.${loc}`);
      }
    }
    expect(bad).toEqual([]);
  });

  it("RU/KY numeric tokens match in prompts for number_input math/logic", () => {
    const bad: string[] = [];
    for (const t of tasks) {
      if (t.type !== "number_input") continue;
      if (t.subject !== "math" && t.subject !== "logic") continue;
      const ruN = extractNumbers(t.prompt.ru);
      const kyN = extractNumbers(t.prompt.ky);
      if (ruN.length !== kyN.length) {
        // allow if KY uses different word order with same multiset
        const sort = (a: number[]) => [...a].sort((x, y) => x - y);
        if (JSON.stringify(sort(ruN)) !== JSON.stringify(sort(kyN))) {
          bad.push(`${t.id}: prompt nums ru=${ruN.join(",")} ky=${kyN.join(",")}`);
        }
      } else if (ruN.some((n, i) => n !== kyN[i])) {
        const sort = (a: number[]) => [...a].sort((x, y) => x - y);
        if (JSON.stringify(sort(ruN)) !== JSON.stringify(sort(kyN))) {
          bad.push(`${t.id}: prompt nums order/mismatch ru=${ruN.join(",")} ky=${kyN.join(",")}`);
        }
      }
    }
    // Report but don't hard-fail on order-only differences that share multiset — already filtered
    expect(bad.slice(0, 50)).toEqual([]);
  });

  it("stats snapshot", () => {
    const byType: Record<string, number> = {};
    const bySubject: Record<string, number> = {};
    for (const t of tasks) {
      byType[t.type] = (byType[t.type] ?? 0) + 1;
      bySubject[t.subject] = (bySubject[t.subject] ?? 0) + 1;
    }
    console.log("TASK_COUNT", tasks.length);
    console.log("BY_TYPE", byType);
    console.log("BY_SUBJECT", bySubject);
    expect(tasks.length).toBeGreaterThan(1000);
  });
});
