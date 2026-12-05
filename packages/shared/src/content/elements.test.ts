import { describe, expect, it } from "vitest";
import { elements, type ElementRecord } from "./elements";

const SYMBOL_RE = /^[A-Z][a-z]{0,2}$/;

const METAL_CATEGORIES = new Set([
  "alkali-metal",
  "alkaline-earth",
  "transition-metal",
  "post-transition-metal",
  "lanthanide",
  "actinide",
]);

const NONMETAL_CATEGORIES = new Set(["nonmetal", "halogen", "noble-gas"]);

const LIQUID_SYMBOLS = new Set(["Br", "Hg"]);
const GAS_SYMBOLS = new Set([
  "H",
  "He",
  "N",
  "O",
  "F",
  "Ne",
  "Cl",
  "Ar",
  "Kr",
  "Xe",
  "Rn",
]);

/** Pairs where mass(n) > mass(n+1) — longest-lived / standard-weight inversions. */
const MASS_DECREASE_PAIRS = new Set([
  "18-19", // Ar > K
  "27-28", // Co > Ni
  "52-53", // Te > I
  "90-91", // Th > Pa
  "92-93", // U > Np
  "94-95", // Pu > Am
  "107-108", // Bh > Hs
]);

const CONTROL_MASSES: ReadonlyArray<{ number: number; approx: number }> = [
  { number: 1, approx: 1 },
  { number: 6, approx: 12 },
  { number: 8, approx: 16 },
  { number: 26, approx: 56 },
  { number: 79, approx: 197 },
  { number: 92, approx: 238 },
];

function expectedBlock(el: ElementRecord): string {
  if (el.category === "lanthanide" || el.category === "actinide") return "f";
  if (el.symbol === "He") return "s";
  if (el.group === null) return "f";
  if (el.group <= 2) return "s";
  if (el.group >= 13) return "p";
  return "d";
}

describe("elements dataset", () => {
  it("имеет ровно 118 записей", () => {
    expect(elements).toHaveLength(118);
  });

  it("номера 1..118 без пропусков и дублей", () => {
    const numbers = elements.map((e) => e.number).sort((a, b) => a - b);
    expect(numbers).toEqual(Array.from({ length: 118 }, (_, i) => i + 1));
  });

  it("символы уникальны и в формате ^[A-Z][a-z]{0,2}$", () => {
    const symbols = elements.map((e) => e.symbol);
    expect(new Set(symbols).size).toBe(118);
    for (const symbol of symbols) {
      expect(symbol).toMatch(SYMBOL_RE);
    }
  });

  it("период 1..7; группа 1..18 или null только у лантаноидов/актиноидов", () => {
    for (const el of elements) {
      expect(el.period).toBeGreaterThanOrEqual(1);
      expect(el.period).toBeLessThanOrEqual(7);

      if (el.category === "lanthanide" || el.category === "actinide") {
        expect(el.group).toBeNull();
        expect(el.period).toBe(el.category === "lanthanide" ? 6 : 7);
      } else {
        expect(el.group).not.toBeNull();
        expect(el.group!).toBeGreaterThanOrEqual(1);
        expect(el.group!).toBeLessThanOrEqual(18);
      }
    }
  });

  it("блок согласован с группой (He — s, группа 18; f — лантаноиды/актиноиды)", () => {
    for (const el of elements) {
      expect(el.block).toBe(expectedBlock(el));
    }
  });

  it("масса > 0 для всех известных; massUncertain только при bracket-массе", () => {
    for (const el of elements) {
      expect(el.atomicMass).not.toBeNull();
      expect(el.atomicMass!).toBeGreaterThan(0);
      if (el.massUncertain) {
        expect(Number.isInteger(el.atomicMass)).toBe(true);
      }
    }
  });

  it("масса не убывает по номеру, кроме известных пар", () => {
    for (let i = 0; i < elements.length - 1; i++) {
      const a = elements[i]!;
      const b = elements[i + 1]!;
      const key = `${a.number}-${b.number}`;
      if (MASS_DECREASE_PAIRS.has(key)) {
        expect(a.atomicMass!).toBeGreaterThan(b.atomicMass!);
        continue;
      }
      expect(
        a.atomicMass! <= b.atomicMass!,
        `${a.symbol}(${a.atomicMass}) -> ${b.symbol}(${b.atomicMass})`,
      ).toBe(true);
    }
  });

  it("категории согласованы с металличностью", () => {
    for (const el of elements) {
      if (METAL_CATEGORIES.has(el.category)) {
        expect(el.metalType).toBe("metal");
      } else if (NONMETAL_CATEGORIES.has(el.category)) {
        expect(el.metalType).toBe("nonmetal");
      } else if (el.category === "metalloid") {
        expect(el.metalType).toBe("metalloid");
      } else if (el.category === "unknown") {
        expect(["metal", "nonmetal", "metalloid"]).toContain(el.metalType);
      }
    }
  });

  it("жидкие при КТ только Br и Hg; газы — заданный список; Og — unknown", () => {
    for (const el of elements) {
      if (LIQUID_SYMBOLS.has(el.symbol)) {
        expect(el.stateAtRoomTemp).toBe("liquid");
      } else if (GAS_SYMBOLS.has(el.symbol)) {
        expect(el.stateAtRoomTemp).toBe("gas");
      } else if (el.symbol === "Og") {
        expect(el.stateAtRoomTemp).toBe("unknown");
      } else {
        expect(el.stateAtRoomTemp).not.toBe("liquid");
        if (GAS_SYMBOLS.has(el.symbol) === false) {
          expect(["solid", "unknown"]).toContain(el.stateAtRoomTemp);
        }
      }
    }

    const liquids = elements.filter((e) => e.stateAtRoomTemp === "liquid");
    expect(liquids.map((e) => e.symbol).sort()).toEqual(["Br", "Hg"]);
  });

  it("русские и кыргызские названия непустые", () => {
    for (const el of elements) {
      expect(el.name.ru.trim().length).toBeGreaterThan(0);
      expect(el.name.ky.trim().length).toBeGreaterThan(0);
      expect(el.name.en.trim().length).toBeGreaterThan(0);
    }
  });

  it("контрольные массы H=1, C=12, O=16, Fe=56, Au=197, U=238 (с допуском)", () => {
    for (const { number, approx } of CONTROL_MASSES) {
      const el = elements.find((e) => e.number === number);
      expect(el, `element ${number}`).toBeDefined();
      expect(Math.abs(el!.atomicMass! - approx)).toBeLessThan(1);
      expect(Math.round(el!.atomicMass!)).toBe(approx);
    }
  });
});
