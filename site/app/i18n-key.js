// i18n-key.js: which of the data/lang/<language>/desc files holds an item's description. Shared by the page and tools/ffbe-lang.mjs.
// Shared by the page and the build: small records sit together in 64 files (a phone app can hold 65,535 files, 2026-12-24).
// groupFile('bestiary', id) is the file; the record is in it under its own id.
export const groupFile = (dir, id) => `data/${dir}/${String(descBucket(id)).padStart(2, '0')}.json`;
export const descBucket = key => { let h = 7; for (const c of String(key)) h = (h * 31 + c.charCodeAt(0)) % 1000003; return h % 64; };
