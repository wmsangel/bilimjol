import { describe, expect, it } from "vitest";
import { FREE_TASKS_PER_TOPIC, tasks } from "./tasks";

describe("пейвол: первые N заданий каждой темы бесплатны", () => {
  it("в каждой теме free ровно у первых FREE_TASKS_PER_TOPIC заданий", () => {
    const byTopic = new Map<string, boolean[]>();
    for (const t of tasks) byTopic.set(t.topic, [...(byTopic.get(t.topic) ?? []), t.free]);
    for (const [topic, flags] of byTopic) {
      const free = flags.filter(Boolean).length;
      expect(free, topic).toBe(Math.min(flags.length, FREE_TASKS_PER_TOPIC));
      expect(flags.slice(0, free).every(Boolean), topic).toBe(true);
    }
  });
});

describe("согласованность задания и темы", () => {
  it("предмет и класс каждого задания совпадают с темой", async () => {
    const { topics } = await import("./topics");
    const tm = new Map(topics.map((t) => [t.id, t]));
    for (const t of tasks) {
      const topic = tm.get(t.topic);
      expect(topic, t.id).toBeTruthy();
      expect(t.subject, t.id).toBe(topic!.subject);
      expect(t.grade, t.id).toBe(topic!.grade);
    }
  });
});
