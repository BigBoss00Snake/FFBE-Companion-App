// check-code.mjs: the rules the app's code and publishing steps must keep (SECURITY.md). No packages needed.
//   node tools/check-code.mjs        lists every break and ends with code 1 when there is one
import fs from 'node:fs';
import path from 'node:path';
const ROOT = path.resolve(import.meta.dirname, '..'), read = p => fs.readFileSync(path.join(ROOT, p), 'utf8');
const bad = [], say = (where, what) => bad.push(`${where}: ${what}`);
const list = (d, re) => fs.readdirSync(path.join(ROOT, d)).filter(f => re.test(f)).map(f => `${d}/${f}`);

// 1. text never becomes markup or code, and new tabs can't reach back
const NEVER = [
  [/\.(?:innerHTML|outerHTML|srcdoc)\s*\+?=|insertAdjacentHTML|document\.write|createContextualFragment|setHTMLUnsafe/, 'writes HTML from text: use h()'],
  [/\beval\(|new Function\(|set(?:Timeout|Interval)\(\s*['"`]/, 'runs text as code'],
  [/target: '_blank'(?![^}]*rel: 'noopener)/, "a new tab without rel: 'noopener'"],
];
for (const f of [...list('site/app', /\.js$/), 'site/sw.js']) read(f).split('\n').forEach((l, i) => {
  if (/^\s*(?:\/\/|\*)/.test(l)) return;
  for (const [re, why] of NEVER) if (re.test(l)) say(`${f}:${i + 1}`, why);
});

// 2. one content policy: the page and the server say the same, and nothing loosens it
const rules = s => new Map(s.split(';').map(x => x.trim().split(/\s+/)).filter(x => x[0]).map(([k, ...v]) => [k, v.join(' ')]));
const page = rules(read('site/index.html').match(/Content-Security-Policy" content="([^"]+)"/)?.[1] || ''), server = rules(read('nginx.conf').match(/Content-Security-Policy "([^"]+)"/)?.[1] || '');
for (const [k, v] of server) if (k !== 'frame-ancestors' && page.get(k) !== v) say('site/index.html', `content policy differs from nginx.conf at ${k}`);
for (const k of page.keys()) if (!server.has(k)) say('nginx.conf', `content policy lacks ${k}`);
for (const [k, v] of Object.entries({ 'default-src': "'self'", 'script-src': "'self'", 'connect-src': "'self'", 'object-src': "'none'", 'require-trusted-types-for': "'script'" })) if (page.get(k) !== v) say('site/index.html', `${k} must be ${v}`);

// 3. publishing steps run the exact code that was looked at (a commit, not a name that can be moved)
for (const f of list('.github/workflows', /\.ya?ml$/)) read(f).split('\n').forEach((l, i) => { const u = l.match(/uses:\s*(\S+)/); if (u && !/@[0-9a-f]{40}$/.test(u[1])) say(`${f}:${i + 1}`, `${u[1]} is not pinned to a commit`); });

// 4. styles: movement names what it moves, and can be switched off
const css = read('site/app/app.css');
css.split('\n').forEach((l, i) => { if (/transition:\s*all\b/.test(l)) say(`site/app/app.css:${i + 1}`, 'transition: all'); });
if (!/prefers-reduced-motion: reduce\) \{\s*\*, \*::before/.test(css)) say('site/app/app.css', 'the reduced motion rule is gone');

// 5. an Android app is a zip of at most 65,535 files, about 500 of them its own: v1.2.0's first release build failed on it
const count = d => fs.readdirSync(d, { withFileTypes: true }).reduce((n, x) => n + (x.isDirectory() ? count(path.join(d, x.name)) : 1), 0);
const files = count(path.join(ROOT, 'site'));
if (files > 64900) say('site', `${files} files: the Android app holds 65,535. Keep small records together (tools/groups.mjs)`);

console.log(bad.length ? bad.join('\n') + `\n${bad.length} to fix` : 'code rules: all good');
process.exitCode = bad.length ? 1 : 0;
