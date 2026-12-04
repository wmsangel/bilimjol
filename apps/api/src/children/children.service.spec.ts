import { describe, it, expect, vi, beforeEach } from "vitest";
import { NotFoundException } from "@nestjs/common";
import { ChildrenService } from "./children.service";

type Child = {
  id: string;
  userId: string;
  name: string;
  avatarHelperId: string;
  grade: number;
  createdAt: Date;
};

const T0 = new Date("2026-12-01T00:00:00.000Z");
const T1 = new Date("2026-12-02T00:00:00.000Z");

function makePrisma(initial: Child[] = []) {
  const store = initial.map((c) => ({ ...c }));
  let seq = store.length;

  return {
    childProfile: {
      findMany: vi.fn(async ({ where }: any) =>
        store
          .filter((c) => c.userId === where.userId)
          .sort((a, b) => +a.createdAt - +b.createdAt),
      ),
      create: vi.fn(async ({ data }: any) => {
        const row: Child = {
          id: `c${++seq}`,
          createdAt: T1,
          avatarHelperId: "fox",
          grade: 1,
          ...data,
        };
        store.push(row);
        return row;
      }),
      findUnique: vi.fn(async ({ where }: any) =>
        store.find((c) => c.id === where.id) ?? null,
      ),
      delete: vi.fn(async ({ where }: any) => {
        const i = store.findIndex((c) => c.id === where.id);
        const [row] = store.splice(i, 1);
        return row;
      }),
    },
    __store: store,
  };
}

function service(prisma: ReturnType<typeof makePrisma>) {
  return new ChildrenService(prisma as any);
}

beforeEach(() => {
  vi.clearAllMocks();
});

describe("list()", () => {
  it("возвращает только детей владельца, по createdAt asc", async () => {
    const prisma = makePrisma([
      {
        id: "c2",
        userId: "u1",
        name: "B",
        avatarHelperId: "fox",
        grade: 2,
        createdAt: T1,
      },
      {
        id: "c1",
        userId: "u1",
        name: "A",
        avatarHelperId: "fox",
        grade: 1,
        createdAt: T0,
      },
      {
        id: "c3",
        userId: "u2",
        name: "X",
        avatarHelperId: "fox",
        grade: 3,
        createdAt: T0,
      },
    ]);
    const rows = await service(prisma).list("u1");
    expect(rows.map((r: Child) => r.id)).toEqual(["c1", "c2"]);
  });
});

describe("create()", () => {
  it("создаёт ребёнка с userId владельца", async () => {
    const prisma = makePrisma();
    const row = await service(prisma).create("u1", {
      name: "Айгерим",
      avatarHelperId: "fox",
      grade: 3,
    });
    expect(row.userId).toBe("u1");
    expect(row.name).toBe("Айгерим");
    expect(row.grade).toBe(3);
    expect(prisma.__store).toHaveLength(1);
  });
});

describe("remove()", () => {
  it("владелец удаляет своего ребёнка", async () => {
    const prisma = makePrisma([
      {
        id: "c1",
        userId: "u1",
        name: "A",
        avatarHelperId: "fox",
        grade: 1,
        createdAt: T0,
      },
    ]);
    const res = await service(prisma).remove("u1", "c1");
    expect(res).toEqual({ ok: true });
    expect(prisma.__store).toHaveLength(0);
  });

  it("чужой ребёнок → NotFoundException, без удаления", async () => {
    const prisma = makePrisma([
      {
        id: "c1",
        userId: "u1",
        name: "A",
        avatarHelperId: "fox",
        grade: 1,
        createdAt: T0,
      },
    ]);
    await expect(service(prisma).remove("u2", "c1")).rejects.toBeInstanceOf(
      NotFoundException,
    );
    expect(prisma.childProfile.delete).not.toHaveBeenCalled();
    expect(prisma.__store).toHaveLength(1);
  });

  it("несуществующий id → NotFoundException", async () => {
    const prisma = makePrisma();
    await expect(
      service(prisma).remove("u1", "missing"),
    ).rejects.toBeInstanceOf(NotFoundException);
  });
});
