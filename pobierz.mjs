// Pobiera kanały z kanaly.json i zapisuje news.json. Bez dodatkowych bibliotek (Node 20+).
import { readFile, writeFile, mkdir } from 'node:fs/promises';
const out = process.argv[2] || '.', ENT = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', ndash: '–', mdash: '—', hellip: '…', bdquo: '„', rdquo: '”', ldquo: '“', rsquo: '’', lsquo: '‘', oacute: 'ó', Oacute: 'Ó', eacute: 'é' };
const dec = s => s.replace(/&(?:#x([\da-f]+)|#(\d+)|(\w+));/gi, (m, h, d, n) => { const c = h ? parseInt(h, 16) : d ? +d : 0; return c && c < 0x110000 ? String.fromCodePoint(c) : ENT[n] ?? m; });
const raw = (x, t) => { const m = new RegExp(`<${t}(?:\\s[^>]*)?>([\\s\\S]*?)</${t}>`, 'i').exec(x); if (!m) return ''; const c = /^\s*<!\[CDATA\[([\s\S]*?)\]\]>\s*$/.exec(m[1]); return (c ? c[1] : dec(m[1])).trim(); };
const text = h => dec(h.replace(/<(script|style)[\s\S]*?<\/\1>/gi, '').replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim();
const attr = (tag, n) => dec((new RegExp(`\\s${n}\\s*=\\s*["']([^"']*)`, 'i').exec(tag) || [])[1] || '');
const https = (u, b) => { try { const x = new URL(u, b); if (x.protocol === 'http:') x.protocol = 'https:'; return x.protocol === 'https:' ? x.href : ''; } catch { return ''; } };
export function parse(xml, src, base) {
  if (!/<(rss|feed|rdf:RDF)[\s>]/i.test(xml)) throw Error('to nie jest kanał RSS');
  return [...xml.matchAll(/<(item|entry)[\s>][\s\S]*?<\/\1>/gi)].slice(0, 40).map(([x]) => {
    const alt = (x.match(/<link\s[^>]*>/gi) || []).find(l => /^(|alternate)$/.test(attr(l, 'rel')));
    const url = https(raw(x, 'link') || (alt && attr(alt, 'href')) || raw(x, 'guid') || 'x:', base);
    const html = raw(x, 'description') || raw(x, 'summary') || raw(x, 'content:encoded') || raw(x, 'content'), title = text(raw(x, 'title'));
    let sum = text(html); if (sum.startsWith(title)) sum = sum.slice(title.length).trim(); if (sum.length < 25) sum = ''; if (sum.length > 600) sum = sum.slice(0, 600).replace(/\s\S*$/, '') + '…';
    const pic = (x.match(/<(enclosure|media:content|media:thumbnail|link)\s[^>]*>/gi) || []).find(e => /^image/.test(attr(e, 'type')) || /^<media:thumbnail/i.test(e) || /\.(jpe?g|png|webp)/i.test(attr(e, 'url'))), im = /<img\s[^>]*>/i.exec(html);
    const cats = [...x.matchAll(/<category[^>]*>([^<]*(?:<!\[CDATA\[[^\]]*\]\]>)?[^<]*)/gi)].map(m => attr(m[0], 'term') || dec(m[1].replace(/<!\[CDATA\[|\]\]>/g, '')).trim());
    const at = Date.parse(raw(x, 'pubDate') || raw(x, 'published') || raw(x, 'updated') || raw(x, 'dc:date')) || 0;
    return { title, url, sum, cats, src, img: pic ? https(attr(pic, 'url') || attr(pic, 'href'), base) : im ? https(attr(im[0], 'src'), base) : '', at: Math.min(at, Date.now()) };
  }).filter(a => a.title && a.url && !/\/(sports?|videos?|culture|travel|lifestyle)\//i.test(a.url) && !/Kyiv Independent\b[^.]*\bis (looking for|hiring|seeking|recruiting)\b/i.test(a.sum)); }
async function get(u) {
  const r = await fetch(u, { signal: AbortSignal.timeout(20000), headers: { 'user-agent': 'SkrotDnia/1.0 (prywatny czytnik RSS)', accept: 'application/rss+xml, application/xml, text/xml, */*;q=0.5' } });
  if (!r.ok) throw Error('HTTP ' + r.status);
  const b = new Uint8Array(await r.arrayBuffer()), e = /encoding=["']([\w-]+)/i.exec(new TextDecoder('latin1').decode(b.slice(0, 200)));
  return new TextDecoder(e?.[1] || 'utf-8').decode(b);
}
if (process.argv[1]?.endsWith('pobierz.mjs')) {
  const cfg = JSON.parse(await readFile('kanaly.json', 'utf8')), failed = new Set(), sources = new Set(), skip = cfg.pomijaj || [];
  const bad = a => skip.some(w => new RegExp('(?<![\\p{L}\\d])' + w.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*$/, '\\p{L}*') + '(?![\\p{L}\\d])', /^[A-ZĄĆĘŁŃÓŚŹŻ]/.test(w) ? 'u' : 'iu').test(a.title));
  const sections = await Promise.all(Object.entries(cfg.działy || cfg).map(async ([name, feeds]) => {
    const got = await Promise.all(Object.entries(feeds).map(async ([src, f]) => { const { url: u, bez = [] } = typeof f === 'string' ? { url: f } : f; sources.add(src); try { return parse(await get(u), src, u).filter(a => !bad(a) && !a.cats.some(c => bez.includes(c))).slice(0, 20).map(({ cats, ...a }) => a); } catch (e) { console.log(`Błąd: ${name}, ${src}: ${e.message}`); failed.add(`${src} (${name})`); return []; } }));
    const seen = new Set();
    return { name, items: got.flat().sort((a, b) => b.at - a.at).filter(a => !seen.has(a.url) && seen.add(a.url)).slice(0, 250) }; }));  const n = sections.reduce((s, x) => s + x.items.length, 0); console.log('Wiadomości:', n);
  if (!n) process.exit(1); // zostaje poprzednia wersja strony
  await mkdir(out, { recursive: true });
  await writeFile(out + '/news.json', JSON.stringify({ at: Date.now(), sources: [...sources], failed: [...failed], sections }));
}
