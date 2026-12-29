# Research and design notes

This document records the public references used while designing the extension. These are references,
not copied code or instructions to run.

## Agent skill sources

- [skills.sh documentation](https://www.skills.sh/docs) — discovery, installation, and security-audit context.
- [Vercel Skills CLI](https://github.com/vercel-labs/skills) — the `npx skills` package manager and lockfile format.
- [Browser Extension Skills](https://github.com/quangpl/browser-extension-skills) — Manifest V3 development,
  testing, UI, security, and publishing checklists installed in `.agents/skills/`.
- [Vercel Agent Skills](https://github.com/vercel-labs/agent-skills) — official UI and writing guidance.

## Product references from Reddit and GitHub

- [Reddit r/Urdu: Urdu fonts looked weird in Chrome](https://www.reddit.com/r/Urdu/comments/1qeqxfj/urdu_fonts_looked_weird_in_chrome_so_i_made_a/) — useful product feedback about Nastaliq rendering, mixed-language pages, and per-site controls.
- [Reddit r/chrome_extensions: identifying text in a particular language](https://www.reddit.com/r/chrome_extensions/comments/1kxubz3/how_does_this_extension_identify_all_the_text_on/) — highlights the Unicode-range versus language-detection tradeoff.
- [Wudooh](https://github.com/basshelal/Wudooh) — MIT-licensed reference for Arabic-script customization and custom fonts. This project uses its own implementation and bundled OFL fonts.
- [Pak Urdu Nastaleeq](https://github.com/azibyaqoob/urdu-nastaleeq-extension-chrome) — reference for dynamic-page and per-site product behavior; no source was copied.
- [Fontsource Noto Nastaliq Urdu](https://www.npmjs.com/package/@fontsource/noto-nastaliq-urdu), [Noto Naskh Arabic](https://www.npmjs.com/package/@fontsource/noto-naskh-arabic), and [Vazirmatn](https://www.npmjs.com/package/@fontsource/vazirmatn) — locked OFL font distributions.

## Implementation decisions

1. **Arabic script is a shared Unicode block, not a language identifier.** Auto mode combines `lang`
   hints with a small set of Urdu/Persian character hints, then falls back to Naskh. Users can always
   choose a font explicitly or disable a site.
2. **Mixed pages should not lose their original Latin typography.** Arabic-subset font faces and an
   original-font fallback are used instead of replacing every text run with a new Latin font.
3. **Dynamic chat interfaces need observation.** A debounced MutationObserver scans newly added text;
   editors, code, controls, media, and the extension's own UI are excluded.
4. **Reader mode must not execute page markup.** It extracts text into new elements with `textContent`,
   rather than cloning page HTML or inserting untrusted HTML.
5. **Local-first is a product requirement.** Preferences and custom fonts stay in local extension
   storage; there is no backend, analytics, or remote font request.
6. **Browser limitations are part of the design.** Open shadow roots are observed; cross-origin frames,
   closed shadow roots, canvas text, Chrome-internal pages, and strict site CSP cannot be guaranteed
   to work.
7. **Reading themes should reduce glare rather than maximize contrast.** Soft light and sepia use warm
   paper-like surfaces; soft dark uses charcoal instead of pure black and muted light text instead of
   pure white. System is the default and resolves through `prefers-color-scheme`, updating when the
   preference changes. Page theming is limited to the backdrop and readable content; navigation,
   sidebars, dialogs, controls, editors, media, and background images are preserved. The master switch
   restores the original styles when enhancements are disabled.
