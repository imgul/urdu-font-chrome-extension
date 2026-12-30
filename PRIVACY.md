# Privacy and permissions

Urdu Font & Reader is designed to work without a backend or an account. This policy describes the
data handled by the extension and the reasons for its permissions.

## Data handling

| Data | How the extension uses it | Storage and sharing |
| --- | --- | --- |
| Reading preferences and per-site settings | Apply font, typography, theme, ruler, and speech preferences | Stored in `chrome.storage.local`; not sent to an extension server |
| Custom fonts you upload | Render text in the font you chose | Stored locally as data URLs in `chrome.storage.local`; not uploaded by the extension |
| Page text | Detect Arabic-script characters, select fonts, build Reader mode, and provide text for Read aloud | Processed locally in the browser; not sent to an extension server. Browser or operating-system speech services may process text when you use Read aloud, depending on your device and browser |
| Browser color-scheme preference | Choose the automatic light or dark reading theme | Read locally with `matchMedia`; not transmitted |

The extension does not include analytics, advertising SDKs, remote scripts, remote APIs, cookies,
bookmarks, or browsing-history permissions. It does not sell or share data with data brokers.

## Permissions and why they are needed

- **`storage`**: saves reading preferences, per-site overrides, and user-supplied font files locally.
- **HTTP and HTTPS host access**: allows the content script to apply fonts, reading themes, and
  reading controls on ordinary web pages. The extension does not use this access to make network
  requests or collect browsing history.

Browser-protected pages (`chrome://`, the Chrome Web Store, and similar pages), cross-origin embedded
documents, closed shadow roots, and some restricted editors cannot be modified. A site can also use a
strict Content Security Policy that prevents a font from loading; the original font remains as a fallback.

## Text-to-speech

Read aloud uses Chrome's `speechSynthesis` with the browser's default voice. The extension does not
select a custom voice or language. Depending on the browser, device, and installed voices, speech
synthesis may be handled by Chrome or an operating-system speech service. That processing is controlled
by the browser and device; review their privacy settings if you do not want text sent to a speech service.

## Retention and deletion

Preferences, site overrides, and custom fonts remain in extension local storage until you change or
remove them, disable the relevant site override, or clear the extension's storage through Chrome.
The extension has no server-side database and does not retain data on its own servers.

## Policy updates

This policy should be updated whenever the extension's data handling or permissions change. The
Chrome Web Store listing and the privacy-practices disclosures should describe the same behavior.
