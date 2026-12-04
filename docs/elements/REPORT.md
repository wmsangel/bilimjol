# REPORT — elements dataset (2026-12-04)

Branch: `elements-data` (from `main`). New files only; not exported from `packages/shared/src/index.ts`.

## Summary

- 118 records in `packages/shared/src/content/elements.ts`
- Tests: `packages/shared/src/content/elements.test.ts`
- Sources logged in `SOURCES.md`

## massUncertain / bracket masses

Taken from **IUPAC Periodic Table 4 May 2022** (preferred over AtWt21 where they disagree for superheavies):

| Z | Symbol | Mass used | Notes |
|---|--------|-----------|-------|
| 43 | Tc | 97 | |
| 61 | Pm | 145 | |
| 84–89 | Po…Ac | 209…227 | |
| 93–103 | Np…Lr | 237…262 | Pu 244 > Am 243; Cm=Bk 247 |
| 104–118 | Rf…Og | 267…294 | see controversies |

Th, Pa, U: CIAAW standard weights (not bracket), `massUncertain: false`.

## Controversies / AtWt21 vs IUPAC PT May 2022

Longest-lived isotope mass numbers differ for some Z ≥ 105:

| Z | Symbol | IUPAC PT 2022 (used) | AtWt21 HTML |
|---|--------|----------------------|-------------|
| 105 | Db | 268 | 270 |
| 108 | Hs | 269 | 270 |
| 109 | Mt | 277 | 278 |
| 111 | Rg | 282 | 281 |
| 114 | Fl | 290 | 289 |
| 115 | Mc | 290 | 289 |
| 117 | Ts | 294 | 293 |

Documented so a later review can pick a single authority if CIAAW updates.

## Category / state choices (debatable)

- **Lanthanides 57–71 / actinides 89–103:** `group: null`, `block: "f"`, periods 6 / 7 (per brief). Sc/Y remain group 3.
- **Po:** `post-transition-metal` (sometimes metalloid in other charts).
- **At:** halogen; `stateAtRoomTemp: "unknown"`.
- **Mt, Ds, Rg, Nh–Lv:** `category: "unknown"`; Cn kept as transition-metal; Ts halogen; Og noble-gas with `stateAtRoomTemp: "unknown"`.
- **Fr, Md–Lr, Rf–Ts:** room-temp state `unknown` where bulk phase is not established.

## needsReview — Kyrgyz names (машинный / школьный источник, на проверку носителем)

All 118 `ky` labels need native review. Forms taken primarily from Kyrgyz school-style tables (nalukh.mn); distinctive native lexemes (Суутек, Көмүртек, Кычкылтек, Темир, Жез, Күмүш, Алтын, Сымап, Коргошун, Калай, Күкүрт) look stable, but:

1. Superheavy transliterations (Резерфордий … Оганесон) — кириллизация, не нормативный список.
2. Йод vs иод in Kyrgyz orthography.
3. Празеодим / Прометий / … — Russian-loan forms vs school spelling variants.
4. ksbookshelf listed Fr as «Фермий» (error) — **not** used; we use Франций.

Flag for reviewer: treat the entire `name.ky` column as `needsReview`.

## Not found → null

No `atomicMass: null` entries: every element has either a CIAAW standard weight or a longest-lived mass number from IUPAC PT 2022.

## Verify

```bash
cd packages/shared && npx vitest run > /tmp/s.log 2>&1; echo $?
cd apps/web && npx tsc --noEmit > /tmp/t.log 2>&1; echo $?
```

Expected exit codes: `0` / `0`.
