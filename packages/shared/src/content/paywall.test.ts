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
