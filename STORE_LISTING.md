# Chrome Web Store submission guide

This file is a preparation checklist, not a claim that the item has already been uploaded or approved.

## Release package

Run:

```sh
npm ci
npm run package:store
```

The script validates the extension, rebuilds `dist/urdu-font-reader/`, and creates
`dist/urdu-font-reader-1.0.0.zip`. The ZIP contains only runtime extension files, with
`manifest.json` at the archive root. It does not contain tests, `node_modules`, Git metadata, or
developer credentials. The current manifest version is **1.0.0**; increment it for every later
store upload.

## Store listing fields (English)

- **Name:** Urdu Font & Reader
- **Summary:** Urdu, Arabic and Persian reading with local fonts, themes, reader mode and speech.
- **Suggested category:** Accessibility (choose the closest category available in the dashboard).
- **Listing language:** English. The extension itself supports Urdu, Arabic, and Persian content.
- **Store icon:** `extension/assets/icons/icon128.png` (128 × 128 PNG with transparent padding).
- **Screenshots:** add 1–5 actual UI captures at **1280 × 800** or **640 × 400**. Show the popup,
  on-page panel, and Reader mode. Use demo content and remove account names, private URLs, message
  filenames, and other personal information before upload.
- **Optional promotional images:** 440 × 280 small tile and 1400 × 560 marquee tile.

### Suggested full description

Urdu Font & Reader is a local-first reading companion for Urdu, Arabic, and Persian text. Choose
from eight bundled font families or upload your own, use automatic language-aware font selection,
adjust text size and line height, and apply soft light, sepia, dark, high-contrast, or browser-following
themes. Reader mode removes distractions, the reading ruler helps track lines, and Read aloud uses
Chrome's default speech voice. Preferences and custom fonts stay in `chrome.storage.local`. No account,
analytics, advertising SDK, or remote API is included. Browser or operating-system speech services may
process text when you use Read aloud; see the privacy policy for details.

## Permission justifications

- **`storage`**: saves reading preferences, per-site overrides, and user-supplied font files locally.
- **HTTP and HTTPS host access**: allows the content script to apply fonts, reading themes, and reading
  controls on ordinary web pages. The extension does not use this access to make network requests or
  collect browsing history.

## Privacy-practices draft

Review these answers against the final code and the dashboard's exact questions before submitting.

- **Single purpose:** improve the readability of Urdu, Arabic, and Persian text on web pages.
- **Extension-operated collection/transmission:** none. Preferences and uploaded fonts are stored
  locally; page text is processed locally for the reading features.
- **Third-party sharing:** none by the extension. Chrome or an operating-system speech service may
  process text when Read aloud is used, depending on the browser and device.
- **Remote code:** none; scripts and fonts are bundled in the package.
- **Retention/deletion:** local preferences and fonts remain until changed, removed, or cleared through
  Chrome. There is no extension-operated server database.
- **Limited use:** use information only to provide the disclosed reading features; do not sell it, use
  it for personalized advertising, or transfer it to data brokers.

## Required public privacy URL

**Pending:** the repository is now public, but GitHub Pages has not been enabled or verified. The intended
Pages URL is `https://imgul.github.io/urdu-font-chrome-extension/privacy.html`. Do not submit until the
link works in a private/incognito browser.

Choose one of these options:

1. Enable GitHub Pages from the repository root and use the URL above. For the release, merge PR #6 and
   select `main` as the Pages source branch; the current feature branch can be used for a temporary preview.
2. Provide another stable, publicly accessible HTTPS privacy-policy URL.
3. Host `privacy.html` on your own public website.

The policy source is in `PRIVACY.md` and `privacy.html`. Enabling Pages is a separate configuration step
and should not be done without the owner's approval.

## Submission steps

1. Register a Chrome Web Store developer account, complete publisher details, enable 2-Step Verification,
   and verify the contact email. Use the official dashboard: https://chrome.google.com/webstore/devconsole
2. Run `npm run package:store` and test the exact ZIP by loading it unpacked in Chrome.
3. In the developer dashboard, choose **Add new item** and upload the ZIP.
4. Complete **Store listing**, upload the store icon and real UI screenshots, and add the public privacy
   policy URL.
5. Complete **Privacy practices** and **Distribution**. Consider private or unlisted distribution for the
   first review if you want to test before a public launch.
6. Submit for review. You can defer publishing until after review if you want to inspect the staged item
   first.

Official Chrome for Developers references:

- Prepare and publish: https://developer.chrome.com/docs/webstore/prepare
- Listing assets: https://developer.chrome.com/docs/webstore/cws-dashboard-listing
- Image requirements: https://developer.chrome.com/docs/webstore/images
- Privacy policies: https://developer.chrome.com/docs/webstore/program-policies/privacy
