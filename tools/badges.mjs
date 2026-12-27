// Draws the README badges as SVG files, so they do not depend on another site.
// Usage: node tools/badges.mjs <output folder>
// The badges are listed in .github/badges.json. Needs GITHUB_REPOSITORY (owner/name)
// and, to stay clear of rate limits, GITHUB_TOKEN. Both are set in GitHub Actions.
import fs from 'node:fs';
import path from 'node:path';

const out = process.argv[2] || 'badges';
const repo = process.env.GITHUB_REPOSITORY;
const config = JSON.parse(fs.readFileSync('.github/badges.json', 'utf8'));

async function api(route) {
  const headers = { accept: 'application/vnd.github+json', 'user-agent': 'badges' };
  if (process.env.GITHUB_TOKEN) headers.authorization = `Bearer ${process.env.GITHUB_TOKEN}`;
  const res = await fetch(`https://api.github.com/repos/${repo}${route}`, { headers });
  if (!res.ok) throw new Error(`${route || '/'}: ${res.status}`);
  return res.json();
}
async function releases() {
  const all = [];
  for (let page = 1; ; page++) {
    const part = await api(`/releases?per_page=100&page=${page}`);
    all.push(...part.filter((r) => !r.draft));
    if (part.length < 100) return all;
  }
}
const short = (n) => (n < 1000 ? String(n) : `${(n / 1000).toFixed(n < 10000 ? 1 : 0).replace('.0', '')}k`);

let cache;
const metrics = {
  stars: async () => short((await api('')).stargazers_count),
  downloads: async () => {
    cache ??= await releases();
    return short(cache.flatMap((r) => r.assets).reduce((sum, a) => sum + a.download_count, 0));
  },
  release: async () => {
    cache ??= await releases();
    return cache.find((r) => !r.prerelease)?.tag_name || 'none yet';
  },
};

const escape = (s) => s.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);
// Dark text on light colours, white on dark ones.
function ink(hex) {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
  return r * 0.299 + g * 0.587 + b * 0.114 > 140 ? '#0b1a20' : '#fff';
}
// Width of upper-case 10px Verdana; textLength makes other fonts fit as well.
function width(text, bold) {
  let w = 0;
  for (const c of text) w += /[IJ.,:|! ]/.test(c) ? 4.6 : /[MW]/.test(c) ? 9.4 : /[0-9]/.test(c) ? 6.6 : 7.1;
  return Math.round(w * (bold ? 1.08 : 1) + text.length * 1.1);
}
function svg({ label, value, color }) {
  const l = label.toUpperCase(), v = value.toUpperCase();
  const lw = width(l, false), vw = width(v, true), a = lw + 22, b = vw + 22;
  const text = (s, x, w, fill, bold) =>
    `<text x="${x}" y="18" textLength="${w}" lengthAdjust="spacingAndGlyphs" fill="${fill}"${bold ? ' font-weight="700"' : ''}>${escape(s)}</text>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${a + b}" height="28" role="img" aria-label="${escape(`${label}: ${value}`)}">` +
    `<title>${escape(`${label}: ${value}`)}</title>` +
    `<path fill="${config.labelColor}" d="M0 0h${a}v28H0z"/><path fill="${color}" d="M${a} 0h${b}v28H${a}z"/>` +
    `<g font-family="Verdana,Geneva,DejaVu Sans,sans-serif" font-size="10">` +
    text(l, 11, lw, ink(config.labelColor)) + text(v, a + 11, vw, ink(color), true) + '</g></svg>\n';
}

fs.mkdirSync(out, { recursive: true });
for (const badge of config.badges) {
  const value = badge.value ?? await metrics[badge.metric]();
  fs.writeFileSync(path.join(out, `${badge.file}.svg`), svg({ ...badge, value }));
  console.log(`${badge.label}: ${value}`);
}
