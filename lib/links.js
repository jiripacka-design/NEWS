/* Link check (v3.15.1): open a model's page the way the re-checker does and say what is wrong with it.
     ok          the page opens and has a specification table
     to-listing  the address redirects to a general list page (wrong or outdated number in the address). If that list
                 page links to a page with the same name, that page is checked and suggested.
     no-specs    the page opens but holds no readable specification table (specs loaded by script, or on another tab)
     blocked     the site refuses automated readers
     error       could not be opened
   Nothing is saved here. */
import { safeUrl, extractSpecs, redirectKind, findSlugLinks, specAnchor } from './extract.js';
const UA = 'Mozilla/5.0 (compatible; BromptonEnemies/3.15; link checker)';
export async function checkLink(u, f = fetch) {
  const url = safeUrl(u); if (!url) return { ok: false, kind: 'invalid', message: 'This is not a public link starting with https://' };
  const get = async (x) => {
    const r = await f(x, { headers: { 'user-agent': UA, accept: 'text/html,application/xhtml+xml,*/*', 'accept-language': 'en-GB,en;q=0.8' }, signal: AbortSignal.timeout(9000), redirect: 'follow' });
    return { r, html: r.ok ? String(await r.text()).slice(0, 3_000_000) : '', finalUrl: r.url || x };
  };
  let g; try { g = await get(url); } catch (e) { return { ok: false, kind: 'error', message: `Could not open it (${e.name === 'TimeoutError' ? 'too slow' : e.message})` }; }
  if (!g.r.ok) return { ok: false, kind: [401, 403, 429].includes(g.r.status) ? 'blocked' : 'error', status: g.r.status, message: [401, 403, 429].includes(g.r.status) ? `The site refuses automated readers (HTTP ${g.r.status}). It may still open in your browser.` : `The site answered HTTP ${g.r.status}` };
  const kind = redirectKind(url, g.finalUrl), asked = new URL(url);
  if (kind === 'to-listing') {
    const slug = asked.pathname.split('/').filter(Boolean).pop(), cands = findSlugLinks(g.html, g.finalUrl, slug, asked.pathname);
    for (const c of cands.slice(0, 2)) {
      try {
        const v = await get(c); if (!v.r.ok || redirectKind(c, v.finalUrl) !== 'same') continue;
        const n = extractSpecs(v.html, c).lines.length, a = specAnchor(v.html);
        return { ok: false, kind: 'to-listing', finalUrl: g.finalUrl, suggestion: a ? `${c}#${a}` : c, verified: true, specLines: n, message: `This address redirects to a general list page, not the model. The model's own page looks like ${c}${a ? ' (the specs are in its "' + a + '" section)' : ''}.` };
      } catch (e) { /* try the next */ }
    }
    return { ok: false, kind: 'to-listing', finalUrl: g.finalUrl, suggestion: '', verified: false, message: 'This address redirects to a general list page, not the model. Open the maker\'s site, find this model, and use the address of its own page.' };
  }
  if (kind === 'other-site') return { ok: false, kind, finalUrl: g.finalUrl, message: `This address redirects to a different site (${new URL(g.finalUrl).hostname}).` };
  const specLines = extractSpecs(g.html, url).lines.length, anchor = specAnchor(g.html);
  if (specLines < 3) return { ok: false, kind: 'no-specs', specLines, finalUrl: g.finalUrl, anchor, message: 'The page opens, but no specification table could be read from it. The specs may load with JavaScript or sit on another tab. When asking an AI, tell it to open the Specifications section.' };
  const moved = kind === 'moved';
  return { ok: true, kind: moved ? 'moved' : 'ok', specLines, finalUrl: g.finalUrl, anchor, suggestion: moved ? g.finalUrl : '', message: `Works: ${specLines} spec lines found${moved ? `. The address has moved to ${g.finalUrl}` : ''}${anchor && !/#/.test(u) ? `. Adding #${anchor} to the link takes a reader straight to the specs` : ''}.` };
}
