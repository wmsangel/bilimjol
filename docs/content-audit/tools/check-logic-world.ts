/**
 * Scratch audit for logic / reading / world / geo / bio / phys / chem / olympiad.
 * Run: cd packages/shared && npx vitest run --config ../../docs/content-audit/tools/vitest.audit.config.ts
 * Or: npx vitest run ../../docs/content-audit/tools/audit-logic-world.mts
 */
import { describe, it } from "vitest";
import { writeFileSync } from "node:fs";
import { tasks } from "../../../packages/shared/src/content/tasks";
import { topics } from "../../../packages/shared/src/content/topics";
import type { Task } from "../../../packages/shared/src/content/types";

const SUBJECTS = new Set([
  "logic",
  "reading",
  "world",
  "geography",
  "biology",
  "physics",
  "chemistry",
  "olympiad",
]);

const topicById = new Map(topics.map((t) => [t.id, t]));

function optKey(o: { ru: string; ky: string }, lang: "ru" | "ky") {
  return o[lang].trim();
}

function findDupOptions(task: Task) {
  if (task.type !== "single_choice" && task.type !== "multi_select") return [];
  const issues: string[] = [];
  for (const lang of ["ru", "ky"] as const) {
    const vals = task.options.map((o) => optKey(o, lang));
    const seen = new Map<string, number[]>();
    vals.forEach((v, i) => {
      if (!seen.has(v)) seen.set(v, []);
      seen.get(v)!.push(i);
    });
    for (const [v, idxs] of seen) {
      if (idxs.length > 1) issues.push(`${lang} dup "${v}" at [${idxs.join(",")}]`);
    }
  }
  return issues;
}

describe("audit logic/reading/world batch", () => {
  it("writes findings", () => {
    const batch = tasks.filter((t) => SUBJECTS.has(t.subject));
    const findings: Record<string, unknown>[] = [];
    const owner: Record<string, unknown>[] = [];
    const bySubject: Record<string, number> = {};

    for (const t of batch) {
      bySubject[t.subject] = (bySubject[t.subject] ?? 0) + 1;
      const topic = topicById.get(t.topic);

      // grade/topic mismatch
      if (topic) {
        if (topic.grade !== t.grade) {
          owner.push({
            kind: "grade-topic-mismatch",
            id: t.id,
            taskGrade: t.grade,
            topicId: t.topic,
            topicGrade: topic.grade,
            subject: t.subject,
          });
        }
        if (topic.subject !== t.subject) {
          owner.push({
            kind: "subject-topic-mismatch",
            id: t.id,
            taskSubject: t.subject,
            topicId: t.topic,
            topicSubject: topic.subject,
            grade: t.grade,
          });
        }
      } else {
        owner.push({ kind: "unknown-topic", id: t.id, topic: t.topic, subject: t.subject });
      }

      // subject world but topic looks like specialized science (id prefix)
      // or topic subject is geo/bio/phys/chem while task subject is world
      if (
        t.subject === "world" &&
        topic &&
        ["geography", "biology", "physics", "chemistry"].includes(topic.subject)
      ) {
        owner.push({
          kind: "world-subject-but-specialized-topic",
          id: t.id,
          topic: t.topic,
          topicSubject: topic.subject,
          grade: t.grade,
        });
      }

      const dups = findDupOptions(t);
      if (dups.length) {
        findings.push({ kind: "duplicate-options", id: t.id, fileHint: t.id, dups, options: "options" in t ? t.options : undefined, correctIndex: "correctIndex" in t ? t.correctIndex : undefined });
      }

      // empty texts
      if (!t.prompt.ru?.trim() || !t.prompt.ky?.trim()) {
        findings.push({ kind: "empty-prompt", id: t.id });
      }
      if (!t.explanation.ru?.trim() || !t.explanation.ky?.trim()) {
        findings.push({ kind: "empty-explanation", id: t.id });
      }

      // index bounds
      if (t.type === "single_choice") {
        if (t.correctIndex < 0 || t.correctIndex >= t.options.length) {
          findings.push({ kind: "bad-correctIndex", id: t.id, correctIndex: t.correctIndex, n: t.options.length });
        }
      }
      if (t.type === "multi_select") {
        for (const i of t.correctIndexes) {
          if (i < 0 || i >= t.options.length) {
            findings.push({ kind: "bad-correctIndexes", id: t.id, i, n: t.options.length });
          }
        }
      }

      // RU/KY option count meaning: empty option text
      if (t.type === "single_choice" || t.type === "multi_select") {
        t.options.forEach((o, i) => {
          if (!o.ru?.trim() || !o.ky?.trim()) {
            findings.push({ kind: "empty-option", id: t.id, i });
          }
        });
      }
    }

    // Also list all world-subject tasks whose topic id suggests specialized subject
    const worldSpecialized = batch.filter((t) => {
      if (t.subject !== "world") return false;
      const top = topicById.get(t.topic);
      return top && ["geography", "biology", "physics", "chemistry"].includes(top.subject);
    });

    const out = {
      checked: batch.length,
      bySubject,
      findings,
      owner,
      worldSubjectSpecializedTopicIds: worldSpecialized.map((t) => t.id),
      worldSubjectSpecializedByTopic: Object.fromEntries(
        [...new Set(worldSpecialized.map((t) => t.topic))].map((topic) => [
          topic,
          {
            topicSubject: topicById.get(topic)?.subject,
            topicGrade: topicById.get(topic)?.grade,
            ids: worldSpecialized.filter((t) => t.topic === topic).map((t) => t.id),
          },
        ]),
      ),
      // dump prompts for manual review sample - all for smaller subjects
      dump: batch.map((t) => ({
        id: t.id,
        type: t.type,
        subject: t.subject,
        topic: t.topic,
        grade: t.grade,
        prompt: t.prompt,
        explanation: t.explanation,
        ...(t.type === "single_choice"
          ? { options: t.options, correctIndex: t.correctIndex }
          : {}),
        ...(t.type === "multi_select"
          ? { options: t.options, correctIndexes: t.correctIndexes }
          : {}),
        ...(t.type === "number_input" ? { answer: t.answer } : {}),
        ...(t.type === "ordering" ? { items: t.items } : {}),
        ...(t.type === "match_pairs" ? { left: t.left, right: t.right } : {}),
        illustration: t.illustration,
      })),
    };

    writeFileSync(
      "/tmp/audit-logic-world.json",
      JSON.stringify(out, null, 2),
    );
    console.log(
      JSON.stringify(
        {
          checked: out.checked,
          bySubject: out.bySubject,
          findingsCount: findings.length,
          ownerCount: owner.length,
          findingKinds: findings.reduce<Record<string, number>>((a, f) => {
            a[String(f.kind)] = (a[String(f.kind)] ?? 0) + 1;
            return a;
          }, {}),
          ownerKinds: owner.reduce<Record<string, number>>((a, f) => {
            a[String(f.kind)] = (a[String(f.kind)] ?? 0) + 1;
            return a;
          }, {}),
          dupIds: findings.filter((f) => f.kind === "duplicate-options").map((f) => f.id),
          gradeMismatchIds: owner.filter((f) => f.kind === "grade-topic-mismatch").map((f) => f.id),
        },
        null,
        2,
      ),
    );
  });
});
