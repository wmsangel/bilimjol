# E2E smoke findings (prod `https://bilimjol.com`, 2026-12-04)

## Home page does not send izn-beacon `/e`

- `https://b.izntools.com/b.js` loads with **200** on `/ru`.
- `window.iznTrack` is defined after load; forced `iznTrack('…')` POSTs to `/e` (204).
- On `/ru` alone (8+ s idle, scroll, main CTA click) **no** request to `b.izntools.com/e` is observed.
- Beacon events are emitted via `pushEvent` / `sendGa4Event` / `<Track />`. The landing has none of these; game pages (`game_open`) do.
- Spec `home sends /e without PII` is `test.fixme` until home emits a page-level beacon event (or the product decides home should not).

## Other notes (not fixme)

- Public pages omit `<meta name="robots">` (no `noindex`) — SEO checks treat the tag as optional.
- Subscribe plan card shows `$1.99` / `$15.99` in `span.text-5xl` after hydration; `$15.99` also appears in a longer blurb that is not an exact `$15.99` text node until «Год» is selected.
- Grade picker a11y names are `1 1 класс` … `11 класс`; a bare `/1 класс/` regex matches both grade 1 and 11.
