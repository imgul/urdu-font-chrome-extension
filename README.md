# Urdu Font & Reader

A local-first Chrome Manifest V3 extension for more comfortable **Urdu, Arabic, and Persian** reading.
It replaces Arabic-script typography with native-style fonts, lets readers choose or upload fonts,
and adds reader mode, a reading ruler, and browser-native text-to-speech.

## What is included

- **Language-aware font styles:** eight locally bundled families under the SIL Open Font License:
  Noto Nastaliq Urdu, Noto Naskh Arabic, Amiri, Scheherazade New, Lateef, Noto Sans Arabic,
  Noto Kufi Arabic, and Vazirmatn. The settings page includes Urdu samples for each family.
- **Auto or manual selection:** auto mode uses `lang` hints and Unicode character hints; manual mode
  applies one chosen font to Arabic-script text.
- **Mixed-page fallback:** Arabic font subsets preserve the page's original font fallback for Latin text.
- **Per-site controls:** enable/disable replacement and choose different settings for a hostname.
- **Custom fonts:** upload TTF, OTF, WOFF, or WOFF2 files up to 3 MB in the options page.
- **Reading tools:** distraction-free text-only reader mode, adjustable typography, soft Light/Dark/Sepia/
  System themes with automatic browser dark-mode detection, a pointer/keyboard reading ruler, and
  text-to-speech with selectable speed.
- **Dynamic websites:** a debounced observer handles newly rendered articles and chat messages while
  protecting editors, code, media, and controls.
- **Keyboard commands:** `Alt+Shift+R` reader, `Alt+Shift+L` ruler, and `Alt+Shift+S` read aloud.
- **Privacy:** no backend, account, analytics, remote script, or browsing-history collection.

See [PRIVACY.md](PRIVACY.md) for the permission and speech-service details, or the standalone
[privacy.html](privacy.html) for a public-page-ready version. Chrome Web Store preparation is collected
in [STORE_LISTING.md](STORE_LISTING.md).

## Install and load the extension

The production extension is the `extension/` directory; there is no runtime build step.

```sh
npm install
npm run fonts       # optional: restore bundled fonts from the locked npm packages
npm test
npm run check
```

1. Open `chrome://extensions`.
2. Enable **Developer mode**.
3. Choose **Load unpacked** and select this repository's `extension/` directory.
4. Open a normal HTTP/HTTPS page and click the **ع** toolbar button.

For a clean copy, run `npm run package` and load `dist/urdu-font-reader/` instead.
For a Chrome Web Store ZIP with `manifest.json` at the archive root, run `npm run package:store`;
see [STORE_LISTING.md](STORE_LISTING.md) for the listing and submission checklist.

## Use it

- Choose **Auto · language aware** for mixed Urdu/Arabic/Persian pages, or pick a font explicitly.
  Amiri, Scheherazade New, Lateef, Noto Sans Arabic, and Noto Kufi Arabic are additional bundled choices.
- Use the popup to adjust text size and line height. Changes apply immediately and are saved locally.
  The on-page panel and Reader overlay follow the selected theme and support keyboard focus and Escape to close.
- **System · auto detect browser** is the default. It follows Chrome's color-scheme preference live;
  Soft light, Soft dark, Warm sepia, and High contrast remain available as explicit choices.
- The selected theme applies to the page backdrop and readable content as well as Reader mode. Navigation,
  sidebars, dialogs, controls, editors, media, and background images are preserved. Use **Enable fonts &
  page theme** to turn both enhancements off together and restore the original styles.
- **Reader mode** extracts readable text into a safe reading view. **Read aloud** speaks the current
  selection, reader text, or page text; Chrome chooses the default voice.
- **Reading ruler** follows the pointer; while active, `Alt+↑` and `Alt+↓` move it.
- Open **Full settings & custom fonts** to upload fonts, set reader preferences, or save a site override.

## Agent skills

Relevant skills.sh / GitHub agent skills are already installed in [`.agents/skills/`](.agents/skills/)
and pinned in `skills-lock.json`. See [SKILLS.md](SKILLS.md) for the complete list and restore commands.
The design research from skills.sh, Reddit, GitHub, and font distributors is recorded in
[docs/research.md](docs/research.md).

## Project layout

```text
extension/                 loadable Manifest V3 extension
  manifest.json
  shared.js                settings, language detection, validation, speech chunking
  content.js               page controller and accessible on-page UI
  popup.* / options.*      toolbar and full settings interfaces
  assets/fonts/            bundled OFL fonts and licenses
  assets/icons/            toolbar icons
.agents/skills/            installed agent reference skills
scripts/                   font sync, validation, and packaging
tests/                     Node + jsdom tests
docs/research.md           public references and design decisions
STORE_LISTING.md           Chrome Web Store listing and submission checklist
privacy.html               standalone public-ready privacy policy
```

## Browser limitations

Open shadow roots are observed and styled. Extensions cannot modify Chrome-internal pages, the Chrome
Web Store, closed shadow roots, every embedded document, canvas-rendered text, or some restricted chat
editors. Strict site Content Security Policy can also prevent a font face from loading; the
original font remains as a fallback. Page theming is best-effort: closed shadow roots and some embedded
chat interfaces cannot be modified, and site behavior can vary. Navigation, sidebars, controls, and
background images are not hidden or removed; open shadow-DOM reading text is themed as well. Reader mode
is the most reliable way to get a consistent reading surface. Text-to-speech quality depends on
Chrome's default voice and the operating system; actual voice selection, font rendering, and page
behavior still require testing in real Chrome. This is a reading aid, not a medical or diagnostic tool.

## Development

```sh
npm test          # unit and jsdom browser-entry tests
npm run check     # manifest, asset, and unsafe-pattern validation
npm run fonts     # copy font assets from node_modules
npm run package   # create dist/urdu-font-reader
```

The extension source is MIT licensed; bundled fonts retain their own OFL licenses.
