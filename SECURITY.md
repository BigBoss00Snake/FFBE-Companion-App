# Security

FFBE Companion is a static site and an offline Android app. It has no server, no accounts and no tracking, and
nothing a user loads or imports is ever uploaded anywhere.

## Save and box imports (untrusted files)
Files people import are treated as untrusted. Nothing in them is ever run.
- **Verified saves only.** An Exvius Offline export holds `manifest.json`, which records the exact length and SHA-256 of
  `campaign.json`. A save is accepted only when both match, so damaged, edited or substituted files are refused. A
  `campaign.json` without its manifest is refused because it can't be verified.
- **Safe unpacking.** Size caps on the upload, each unpacked file and the number of zip entries. Entries are inflated as a
  stream that stops as soon as it passes the declared size or the cap (zip bombs). Encrypted entries and unknown packing
  methods are refused, and every unpacked file must match its CRC-32. Only `manifest.json` and `campaign.json` are
  unpacked: the export's `client/` login and device files are never decompressed.
- **Strict reading.** Every field taken is checked for type, shape and range (ids are digits only, counts are capped,
  numbers must be finite). Unknown or malformed values are dropped, so keys like `__proto__` can't pollute objects.
- **Text only.** Everything shown is inserted as plain text, never as HTML, and a Content Security Policy allows only the
  site's own scripts.
- My Box imports get the same treatment: only known unit and card ids, known forms and EX levels 1–3 are kept.

## Web
- The Content Security Policy (`index.html`, plus the nginx headers for Docker) allows only the site's own scripts, styles,
  images and data. No inline scripts, no plugins, no form posts.
- Trusted Types: browsers that know them refuse any text used as code or markup; the only exception is the app's own service worker.
- `node tools/check-code.mjs` checks these rules, that both copies of the policy agree, and that every publishing step is
  pinned to an exact commit.
- `docker-compose.yml` runs the container read-only, without extra rights, and with memory and process limits.
- The Docker image also sends `X-Frame-Options: DENY`, `frame-ancestors 'none'`, `nosniff`, `no-referrer` and a
  Permissions-Policy that turns off camera, microphone, location and payment.

## Android app
- Two permissions, both for updates only. **Internet:** the update check asks GitHub's latest-release address for this
  repository (when the app opens, at most once an hour, or when *Check for updates* is tapped) and only accepts https links
  on github.com. **Install packages:** after you tap *Install update*, the APK is downloaded into the app's own folder, its
  SHA-256 must match the release's `SHA256SUMS.txt`, and only then is it handed to Android's installer (Android asks you to
  allow this once, and refuses any update not signed with the same key). The WebView itself can't go online: it shows only
  the files bundled inside the app, served from a private `https://appassets.androidplatform.net` origin, and every other
  address is answered with a block.
- Only ordinary `http`/`https` links leave the app, and they open in the browser. Every other link type (`intent:`,
  `file:`, `content:`, `javascript:` and so on) is refused.
- The one native bridge (My Box export) only answers the app's own pages, only writes a size-limited `.json` file, and only
  into `Downloads/FFBE Companion` through Android's MediaStore.
- No file or content access from the WebView, no mixed content, Safe Browsing on, backups and device transfer turned off,
  cleartext traffic off. Requires Android 10 or newer (older versions no longer get security patches).
- Release APKs are signed with the project's own key (`CN=FFBE Companion`), so updates install over the old copy.
  If an APK is signed by anyone else, it didn't come from this project.
- Checked with Android lint and MobSF static analysis. The remaining WebView-JavaScript warning applies to every
  web-based app; it's contained as described above.

## Reporting a problem
Please open an issue on the repository, or use GitHub's private vulnerability reporting if it's enabled.
