// mst-decode.mjs: decrypt an FFBE master table from the content-server dump into JSON lines.
//   node tools/mst-decode.mjs <file.dat> <key> <out.jsonl>
// Each line is base64 AES-128-CBC: key = the table key zero-padded to 16 bytes, fixed IV, PKCS7 (sometimes twice).
// Older (pre-2020) files were AES-128-ECB with the same key; both are tried.
import fs from 'node:fs';
import crypto from 'node:crypto';
const [file, keyStr, out] = process.argv.slice(2);
const key = Buffer.alloc(16); Buffer.from(keyStr).copy(key);
const IV = Buffer.from('dZMjkk8gFDzKHlsx');
const unpad = b => { for (let i = 0; i < 2; i++) { const p = b[b.length - 1]; if (p >= 1 && p <= 16 && b.subarray(-p).every(x => x === p)) b = b.subarray(0, -p); } return b; };
const dec = (mode, l) => { const d = crypto.createDecipheriv(mode, key, mode.endsWith('cbc') ? IV : null); d.setAutoPadding(false); return unpad(Buffer.concat([d.update(Buffer.from(l, 'base64')), d.final()])).toString('utf8'); };
const lines = fs.readFileSync(file, 'utf8').split(/\r?\n/).filter(Boolean);
let mode = 'aes-128-cbc';
try { JSON.parse(dec(mode, lines[0])); } catch { mode = 'aes-128-ecb'; }
const rows = lines.map(l => dec(mode, l));
fs.writeFileSync(out, rows.join('\n'));
console.log(file.split('/').pop(), mode, rows.length, 'rows');
