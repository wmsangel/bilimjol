import { describe, it, expect, vi, beforeEach } from "vitest";
import { NotFoundException } from "@nestjs/common";
import { ProgressService } from "./progress.service";
import type { SyncDto } from "./dto";

const CHILD = {
  id: "c1",
  userId: "u1",
  outfit: { hat: "cap" },
  avatarHelperId: "fox",
};

function makePrisma(opts?: {
  child?: typeof CHILD | null;
  progress?: { taskId: string; correct: boolean }[];
  stats?: Record<string, unknown> | null;
}) {
  const child = opts?.child === undefined ? CHILD : opts.child;
  const progressStore = (opts?.progress ?? []).map((r) => ({ ...r }));
  let statsRow = opts?.stats === undefined ? null : opts.stats;

  return {
    childProfile: {
      findUnique: vi.fn(async ({ where }: any) =>
        child && child.id === where.id ? child : null,
      ),
      update: vi.fn(async ({ data }: any) => {
        Object.assign(child as object, data);
        return child;
      }),
    },
    progress: {
      findMany: vi.fn(async () => progressStore.slice()),
      upsert: vi.fn(async ({ where, create, update }: any) => {
        const i = progressStore.findIndex(
          (r) => r.taskId === where.childId_taskId.taskId,
        );
        if (i < 0) {
          const row = { taskId: create.taskId, correct: create.correct };
          progressStore.push(row);
          return row;
        }
        progressStore[i].correct = update.correct;
        return progressStore[i];
      }),
    },
    childStats: {
      findUnique: vi.fn(async () => statsRow),
      upsert: vi.fn(async ({ create, update }: any) => {
        statsRow = { ...(statsRow ?? {}), ...update, ...create, childId: "c1" };
        return statsRow;
      }),
    },
    $transaction: vi.fn(async (ops: Promise<unknown>[]) => Promise.all(ops)),
    __progress: progressStore,
    get __stats() {
      return statsRow;
    },
  };
}

function service(prisma: ReturnType<typeof makePrisma>) {
  return new ProgressService(prisma as any);
}

const baseStats = {
  streakCount: 1,
  lastActiveDate: "2026-12-03",
  dailyDate: "2026-12-03",
  dailySolved: 2,
  unlockedHelpers: ["fox"],
  spentStars: 10,
  totalAnswered: 5,
  totalCorrect: 3,
  timeSpentSec: 100,
};

function syncBody(over: Partial<SyncDto> = {}): SyncDto {
  return {
    progress: { "task-1": { correct: true } },
    stats: { ...baseStats },
    ...over,
  };
}

beforeEach(() => {
  vi.clearAllMocks();
});

describe("assertOwned / getState()", () => {
  it("чужой childId → NotFoundException", async () => {
    const prisma = makePrisma({
      child: { ...CHILD, userId: "other" },
    });
    await expect(service(prisma).getState("u1", "c1")).rejects.toBeInstanceOf(
      NotFoundException,
    );
  });

  it("несуществующий ребёнок → NotFoundException", async () => {
    const prisma = makePrisma({ child: null });
    await expect(service(prisma).getState("u1", "missing")).rejects.toBeInstanceOf(
      NotFoundException,
    );
  });

  it("свой ребёнок → progress + stats", async () => {
    const prisma = makePrisma({
      progress: [{ taskId: "t1", correct: true }],
      stats: baseStats,
    });
    const res = await service(prisma).getState("u1", "c1");
    expect(res.progress).toEqual({ t1: { correct: true } });
    expect(res.stats.spentStars).toBe(10);
    expect(res.helperId).toBe("fox");
  });
});

describe("sync()", () => {
  it("сохраняет прогресс ребёнка", async () => {
    const prisma = makePrisma({ progress: [] });
    const res = await service(prisma).sync("u1", "c1", syncBody());
    expect(prisma.progress.upsert).toHaveBeenCalled();
    expect(res.progress["task-1"]).toEqual({ correct: true });
  });

  it("идемпотентность: повторная отправка correct=true не откатывает", async () => {
    const prisma = makePrisma({
      progress: [{ taskId: "task-1", correct: true }],
      stats: baseStats,
    });
    await service(prisma).sync(
      "u1",
      "c1",
      syncBody({ progress: { "task-1": { correct: false } } }),
    );
    // OR: уже true на сервере → остаётся true.
    expect(prisma.__progress[0].correct).toBe(true);
  });

  it("чужой childId при sync → NotFoundException, без записи", async () => {
    const prisma = makePrisma({
      child: { ...CHILD, userId: "other" },
    });
    await expect(
      service(prisma).sync("u1", "c1", syncBody()),
    ).rejects.toBeInstanceOf(NotFoundException);
    expect(prisma.progress.upsert).not.toHaveBeenCalled();
    expect(prisma.childStats.upsert).not.toHaveBeenCalled();
  });

  it("границы слияния: звёзды и счётчики монотонно растут (max)", async () => {
    const prisma = makePrisma({
      stats: {
        ...baseStats,
        spentStars: 50,
        totalAnswered: 20,
        streakCount: 7,
      },
    });
    await service(prisma).sync(
      "u1",
      "c1",
      syncBody({
        stats: {
          ...baseStats,
          spentStars: 10,
          totalAnswered: 5,
          streakCount: 2,
        },
      }),
    );
    expect(prisma.__stats).toMatchObject({
      spentStars: 50,
      totalAnswered: 20,
      streakCount: 7,
    });
  });

  it("клиент с большей spentStars поднимает серверное значение", async () => {
    const prisma = makePrisma({
      stats: { ...baseStats, spentStars: 3 },
    });
    await service(prisma).sync(
      "u1",
      "c1",
      syncBody({ stats: { ...baseStats, spentStars: 40 } }),
    );
    expect(prisma.__stats).toMatchObject({ spentStars: 40 });
  });

  it("пустой outfit с клиента не затирает серверный", async () => {
    const prisma = makePrisma();
    await service(prisma).sync(
      "u1",
      "c1",
      syncBody({ outfit: {} }),
    );
    expect(prisma.childProfile.update).not.toHaveBeenCalled();
  });
});
