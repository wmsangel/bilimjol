import { describe, it, expect } from "vitest";
import { BadRequestException } from "@nestjs/common";
import { ZodValidationPipe } from "./zod-validation.pipe";
import { registerSchema, loginSchema } from "../auth/dto";
import { createChildSchema } from "../children/dto";
import { syncSchema } from "../progress/dto";
import { checkoutSchema } from "../billing/dto";

describe("ZodValidationPipe", () => {
  describe("registerSchema", () => {
    const pipe = new ZodValidationPipe(registerSchema);

    it("принимает корректный ввод", () => {
      expect(
        pipe.transform({
          email: "user@example.com",
          password: "secret123",
          locale: "ru",
        }),
      ).toEqual({
        email: "user@example.com",
        password: "secret123",
        locale: "ru",
      });
    });

    it("отклоняет короткий пароль", () => {
      expect(() =>
        pipe.transform({ email: "user@example.com", password: "short" }),
      ).toThrow(BadRequestException);
    });

    it("отклоняет не-email", () => {
      expect(() =>
        pipe.transform({ email: "not-an-email", password: "secret123" }),
      ).toThrow(BadRequestException);
    });
  });

  describe("loginSchema", () => {
    const pipe = new ZodValidationPipe(loginSchema);

    it("принимает короткий пароль (legacy)", () => {
      expect(
        pipe.transform({ email: "user@example.com", password: "x" }),
      ).toMatchObject({ email: "user@example.com", password: "x" });
    });

    it("отклоняет пустой пароль", () => {
      expect(() =>
        pipe.transform({ email: "user@example.com", password: "" }),
      ).toThrow(BadRequestException);
    });
  });

  describe("createChildSchema", () => {
    const pipe = new ZodValidationPipe(createChildSchema);

    it("подставляет defaults для avatar/grade", () => {
      expect(pipe.transform({ name: "Айгерим" })).toEqual({
        name: "Айгерим",
        avatarHelperId: "fox",
        grade: 1,
      });
    });

    it("отклоняет grade вне 0..11", () => {
      expect(() =>
        pipe.transform({ name: "A", grade: 12 }),
      ).toThrow(BadRequestException);
      expect(() =>
        pipe.transform({ name: "A", grade: -1 }),
      ).toThrow(BadRequestException);
    });

    it("отклоняет пустое имя", () => {
      expect(() => pipe.transform({ name: "" })).toThrow(BadRequestException);
    });
  });

  describe("syncSchema — границы статистики", () => {
    const pipe = new ZodValidationPipe(syncSchema);
    const okStats = {
      streakCount: 0,
      dailySolved: 0,
      unlockedHelpers: [],
      spentStars: 0,
    };

    it("принимает корректный sync", () => {
      const res = pipe.transform({
        progress: { t1: { correct: true } },
        stats: okStats,
      });
      expect(res.stats.totalAnswered).toBe(0);
      expect(res.stats.spentStars).toBe(0);
    });

    it("отклоняет отрицательные звёзды", () => {
      expect(() =>
        pipe.transform({
          progress: {},
          stats: { ...okStats, spentStars: -1 },
        }),
      ).toThrow(BadRequestException);
    });

    it("отклоняет не-int dailySolved", () => {
      expect(() =>
        pipe.transform({
          progress: {},
          stats: { ...okStats, dailySolved: 1.5 },
        }),
      ).toThrow(BadRequestException);
    });
  });

  describe("checkoutSchema", () => {
    const pipe = new ZodValidationPipe(checkoutSchema);

    it("принимает пустой объект (все optional)", () => {
      expect(pipe.transform({})).toEqual({});
    });

    it("отклоняет неизвестный provider", () => {
      expect(() =>
        pipe.transform({ provider: "stripe" }),
      ).toThrow(BadRequestException);
    });
  });
});
