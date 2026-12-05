import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import {
  ConflictException,
  UnauthorizedException,
} from "@nestjs/common";
import * as bcrypt from "bcryptjs";
import { AuthService } from "./auth.service";

// Лёгкие моки зависимостей: проверяем критичные сценарии auth без БД/сети.
function makeDeps() {
  const prisma = {
    user: {
      findUnique: vi.fn(async () => null),
      create: vi.fn(async ({ data }: any) => ({
        id: "u1",
        role: "user",
        country: null,
        ...data,
      })),
      update: vi.fn(async ({ where, data }: any) => ({
        id: where.id,
        email: "a@b.c",
        locale: "ru",
        country: null,
        role: "user",
        ...data,
      })),
    },
    refreshToken: {
      create: vi.fn(async () => ({})),
      findUnique: vi.fn(async () => null),
      update: vi.fn(async () => ({})),
      updateMany: vi.fn(async () => ({ count: 1 })),
    },
  };
  const jwt = {
    signAsync: vi.fn(async () => "jwt-access"),
    verifyAsync: vi.fn(async () => ({ sub: "u1", purpose: "setpw" })),
  };
  const mail = { sendWelcome: vi.fn(), sendSetPassword: vi.fn() };
  const notify = { notify: vi.fn() };
  return { prisma, jwt, mail, notify };
}

function svc(d: ReturnType<typeof makeDeps>) {
  return new AuthService(
    d.prisma as any,
    d.jwt as any,
    d.mail as any,
    d.notify as any,
  );
}

const FIXED_NOW = new Date("2026-12-04T10:00:00.000Z");

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(FIXED_NOW);
});

afterEach(() => {
  vi.useRealTimers();
});

describe("register()", () => {
  it("шлёт welcome-письмо и оповещение владельцу", async () => {
    const d = makeDeps();
    await svc(d).register({
      email: "a@b.c",
      password: "secret123",
      locale: "ru",
    } as any);
    expect(d.mail.sendWelcome).toHaveBeenCalled();
    expect(d.notify.notify).toHaveBeenCalled();
    expect(d.prisma.user.create).toHaveBeenCalled();
  });

  it("дубль email → ConflictException, юзер не создаётся", async () => {
    const d = makeDeps();
    d.prisma.user.findUnique = vi.fn(async () => ({
      id: "x",
      email: "a@b.c",
    })) as any;
    await expect(
      svc(d).register({ email: "a@b.c", password: "secret123" } as any),
    ).rejects.toBeInstanceOf(ConflictException);
    expect(d.mail.sendWelcome).not.toHaveBeenCalled();
    expect(d.prisma.user.create).not.toHaveBeenCalled();
  });

  it("пароль в БД хранится хешем, не открытым текстом", async () => {
    const d = makeDeps();
    const plain = "secret123";
    await svc(d).register({ email: "a@b.c", password: plain } as any);
    const data = d.prisma.user.create.mock.calls[0][0].data;
    expect(data.passwordHash).toBeDefined();
    expect(data.passwordHash).not.toBe(plain);
    expect(await bcrypt.compare(plain, data.passwordHash)).toBe(true);
  });

  it("выдаёт access JWT и refresh-токен", async () => {
    const d = makeDeps();
    const res = await svc(d).register({
      email: "a@b.c",
      password: "secret123",
    } as any);
    expect(d.jwt.signAsync).toHaveBeenCalledWith(
      { sub: "u1" },
      expect.objectContaining({ secret: expect.any(String) }),
    );
    expect(res.accessToken).toBe("jwt-access");
    expect(typeof res.refreshToken).toBe("string");
    expect(res.refreshToken.length).toBeGreaterThan(32);
    expect(d.prisma.refreshToken.create).toHaveBeenCalled();
  });
});

describe("login()", () => {
  it("неверный пароль → UnauthorizedException", async () => {
    const d = makeDeps();
    const passwordHash = await bcrypt.hash("right-password", 10);
    d.prisma.user.findUnique = vi.fn(async () => ({
      id: "u1",
      email: "a@b.c",
      passwordHash,
      locale: "ru",
      country: null,
      role: "user",
    })) as any;
    await expect(
      svc(d).login({ email: "a@b.c", password: "wrong-password" } as any),
    ).rejects.toBeInstanceOf(UnauthorizedException);
    expect(d.prisma.refreshToken.create).not.toHaveBeenCalled();
  });

  it("несуществующий email → UnauthorizedException", async () => {
    const d = makeDeps();
    await expect(
      svc(d).login({ email: "missing@b.c", password: "secret123" } as any),
    ).rejects.toBeInstanceOf(UnauthorizedException);
  });

  it("верный пароль → JWT и публичный user без passwordHash", async () => {
    const d = makeDeps();
    const passwordHash = await bcrypt.hash("secret123", 10);
    d.prisma.user.findUnique = vi.fn(async () => ({
      id: "u1",
      email: "a@b.c",
      passwordHash,
      locale: "ru",
      country: "KG",
      role: "user",
    })) as any;
    const res = await svc(d).login({
      email: "a@b.c",
      password: "secret123",
    } as any);
    expect(res.accessToken).toBe("jwt-access");
    expect(res.user).toEqual({
      id: "u1",
      email: "a@b.c",
      locale: "ru",
      country: "KG",
      role: "user",
    });
    expect((res.user as any).passwordHash).toBeUndefined();
  });
});

describe("setPassword()", () => {
  it("валидный setpw-токен → хеш пишется, токены выдаются", async () => {
    const d = makeDeps();
    d.prisma.user.findUnique = vi.fn(async () => ({
      id: "u1",
      email: "a@b.c",
      passwordHash: "old",
      locale: "ru",
      country: null,
      role: "user",
    })) as any;
    const res = await svc(d).setPassword({
      token: "setpw-jwt",
      password: "newpass12",
    } as any);
    expect(d.jwt.verifyAsync).toHaveBeenCalled();
    const updateData = d.prisma.user.update.mock.calls[0][0].data;
    expect(updateData.passwordHash).not.toBe("newpass12");
    expect(await bcrypt.compare("newpass12", updateData.passwordHash)).toBe(
      true,
    );
    expect(res.accessToken).toBe("jwt-access");
  });

  it("просроченный/битый токен → UnauthorizedException", async () => {
    const d = makeDeps();
    d.jwt.verifyAsync = vi.fn(async () => {
      throw new Error("jwt expired");
    });
    await expect(
      svc(d).setPassword({ token: "bad", password: "newpass12" } as any),
    ).rejects.toBeInstanceOf(UnauthorizedException);
    expect(d.prisma.user.update).not.toHaveBeenCalled();
  });

  it("токен без purpose=setpw → UnauthorizedException", async () => {
    const d = makeDeps();
    d.jwt.verifyAsync = vi.fn(async () => ({ sub: "u1", purpose: "access" }));
    await expect(
      svc(d).setPassword({ token: "x", password: "newpass12" } as any),
    ).rejects.toBeInstanceOf(UnauthorizedException);
  });
});

describe("guestStart() — триггеры писем", () => {
  it("шлёт письмо «задать пароль» и оповещение владельцу", async () => {
    const d = makeDeps();
    await svc(d).guestStart({ email: "g@b.c", locale: "ru" } as any);
    expect(d.mail.sendSetPassword).toHaveBeenCalled();
    expect(d.notify.notify).toHaveBeenCalled();
  });

  it("занятый email → ConflictException", async () => {
    const d = makeDeps();
    d.prisma.user.findUnique = vi.fn(async () => ({ id: "x" })) as any;
    await expect(
      svc(d).guestStart({ email: "g@b.c" } as any),
    ).rejects.toBeInstanceOf(ConflictException);
  });
});

describe("refresh() / logout() / me()", () => {
  it("просроченный refresh → UnauthorizedException", async () => {
    const d = makeDeps();
    d.prisma.refreshToken.findUnique = vi.fn(async () => ({
      id: "rt1",
      userId: "u1",
      revokedAt: null,
      expiresAt: new Date("2026-12-01T00:00:00.000Z"),
    })) as any;
    await expect(svc(d).refresh("dead-token")).rejects.toBeInstanceOf(
      UnauthorizedException,
    );
  });

  it("валидный refresh → ротация (гасим старый, выдаём новый)", async () => {
    const d = makeDeps();
    d.prisma.refreshToken.findUnique = vi.fn(async () => ({
      id: "rt1",
      userId: "u1",
      revokedAt: null,
      expiresAt: new Date("2026-12-31T00:00:00.000Z"),
    })) as any;
    const res = await svc(d).refresh("live-token");
    expect(d.prisma.refreshToken.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: "rt1" },
        data: { revokedAt: FIXED_NOW },
      }),
    );
    expect(res.accessToken).toBe("jwt-access");
  });

  it("logout помечает refresh revoked", async () => {
    const d = makeDeps();
    const res = await svc(d).logout("any-token");
    expect(res).toEqual({ ok: true });
    expect(d.prisma.refreshToken.updateMany).toHaveBeenCalled();
  });

  it("me без пользователя → UnauthorizedException", async () => {
    const d = makeDeps();
    await expect(svc(d).me("missing")).rejects.toBeInstanceOf(
      UnauthorizedException,
    );
  });
});
