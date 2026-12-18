// i18n-key.js: which of the data/lang/<language>/desc files holds an item's description. Shared by the page and tools/ffbe-lang.mjs.
export const descBucket = key => { let h = 7; for (const c of String(key)) h = (h * 31 + c.charCodeAt(0)) % 1000003; return h % 64; };
