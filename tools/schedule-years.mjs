// schedule-years.mjs: the wiki's Update Schedule with its slips in the year corrected ("6-May-2020" among May 2021). The list
// runs from new to old, so a row a whole year away from both its neighbours has the wrong year. Used by ffbe-units.mjs
// (release dates, banners) and release-dates.mjs.
const MON = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12 };
const pad = n => String(n).padStart(2, '0');
// A day that doesn't exist ("31-Apr-2025"): the end of that month, or the same day a month earlier, whichever keeps the list
// running from new to old between its neighbours (31-Apr stood between 11-Apr and 19-Mar: it is 31 March). 2026-12-23
const NAMES = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
export function fixDays(wt) { // -> { text, fixed }
  const L = wt.split('\n'), rows = [], fixed = new Set();
  L.forEach((l, i) => { const d = l.match(/^\|\s*(\d{1,2})-([A-Za-z]+)-(\d{4})/), m = d && MON[d[2].slice(0, 3).toLowerCase()]; if (m) rows.push({ i, d: +d[1], m, y: +d[3], ok: +d[1] <= new Date(Date.UTC(+d[3], m, 0)).getUTCDate() }); });
  const at = (y, m, d) => Date.UTC(y, m - 1, d) / 864e5;
  rows.forEach((r, n) => {
    if (r.ok) return;
    const up = rows.slice(0, n).reverse().find(x => x.ok), down = rows.slice(n + 1).find(x => x.ok);
    const end = new Date(Date.UTC(r.y, r.m, 0)).getUTCDate();
    const fits = ([y, m, d]) => d <= new Date(Date.UTC(y, m, 0)).getUTCDate() && (!up || at(y, m, d) <= at(up.y, up.m, up.d)) && (!down || at(y, m, d) >= at(down.y, down.m, down.d));
    const [y, m, d] = [[r.y, r.m, end], [r.m === 1 ? r.y - 1 : r.y, r.m === 1 ? 12 : r.m - 1, r.d]].find(fits) || [r.y, r.m, end];
    L[r.i] = L[r.i].replace(/\d{1,2}-[A-Za-z]+-\d{4}/, `${d}-${NAMES[m - 1]}-${y}`);
    fixed.add(`${r.y}-${pad(r.m)}-${pad(r.d)} -> ${y}-${pad(m)}-${pad(d)}`);
  });
  return { text: L.join('\n'), fixed: [...fixed] };
}
export function fixYears(raw) { // -> { text, fixed: ['GL 2020-05-06 -> 2021-05-06', ...] }
  const days = fixDays(raw), wt = days.text, L = wt.split('\n'), rows = { JP: [], GL: [] };
  let s = null;
  L.forEach((l, i) => {
    if (/^==\s*Japanese Update History/.test(l)) s = 'JP'; else if (/^==\s*Global Update History/.test(l)) s = 'GL'; else if (/^==\s*References/.test(l)) s = null;
    const d = s && l.match(/^\|\s*(\d{1,2})-([A-Za-z]+)-(\d{4})/);
    if (d) rows[s].push({ i, y: +d[3], md: `${pad(MON[d[2].slice(0, 3).toLowerCase()] || 1)}-${pad(d[1])}` });
  });
  const fixed = [...days.fixed], day = (y, md) => Date.parse(`${y}-${md}`) / 864e5;
  for (const k of ['JP', 'GL']) {
    const l = rows[k], at = l.map(r => day(r.y, r.md)), mid = a => [...a].sort((x, y) => x - y)[a.length >> 1];
    l.forEach((r, n) => {
      const before = at.slice(Math.max(0, n - 40), n), after = at.slice(n + 1, n + 41);
      if (before.length < 8 || after.length < 8) return;
      const here = (mid(before) + mid(after)) / 2;
      if (Math.abs(at[n] - here) <= 250) return;
      for (const dy of [1, -1]) if (Math.abs(day(r.y + dy, r.md) - here) < 120) {
        L[r.i] = L[r.i].replace(/(\d{1,2}-[A-Za-z]+-)\d{4}/, `$1${r.y + dy}`);
        fixed.push(`${k} ${r.y}-${r.md} -> ${r.y + dy}-${r.md}`);
        break;
      }
    });
  }
  return { text: L.join('\n'), fixed };
}
