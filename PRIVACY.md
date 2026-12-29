# Privacy and permissions

Urdu Font & Reader is designed to work without a backend or an account.

- The extension requests `storage` to save preferences, site overrides, and user-supplied font files in `chrome.storage.local`.
- It requests access to ordinary HTTP and HTTPS pages so the content script can improve reading on websites, Wikipedia, and supported chat interfaces. It does not request browsing-history, cookies, bookmarks, or analytics permissions.
- Page text is inspected locally to detect Arabic-script characters and build reader/speech text. It is not sent to a server by this extension.
- Bundled fonts are loaded from the extension package. Custom fonts are user-provided local data URLs; the extension does not download font files from a CDN.
- Text-to-speech uses Chrome's `speechSynthesis` with its default voice; the extension does not select a language or voice. A voice may use the operating system's speech service; that behavior is controlled by the browser and device, not by this extension.
- No analytics, advertising SDK, remote script, or remote API is included.

Browser-protected pages (`chrome://`, the Chrome Web Store, and similar pages), cross-origin embedded documents, and some restricted editors cannot be modified. A site can also use a strict Content Security Policy that prevents a font from loading; the original font remains as a fallback.
