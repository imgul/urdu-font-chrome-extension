# Bundled font licenses

The extension bundles unmodified Arabic-subset WOFF2 files from Fontsource. They are
used locally; the extension does not request fonts from a font CDN.

- **Noto Nastaliq Urdu** — Fontsource package `@fontsource/noto-nastaliq-urdu` 6.0.0,
  SIL Open Font License 1.1. See `LICENSE-noto-nastaliq-urdu.txt`.
- **Noto Naskh Arabic** — Fontsource package `@fontsource/noto-naskh-arabic` 6.0.0,
  SIL Open Font License 1.1. See `LICENSE-noto-naskh-arabic.txt`.
- **Vazirmatn** — Fontsource package `@fontsource/vazirmatn` 6.0.1,
  SIL Open Font License 1.1. See `LICENSE-vazirmatn.txt`.

Run `npm install && npm run fonts` to restore these files from the locked npm packages.
Custom fonts are supplied by the user and remain in the user's local extension storage.
