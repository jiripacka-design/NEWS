/* Search interest (v3.16.0): reads the Top and Rising lists you download from Google Trends, and works out what stands out.
   Everything here is plain functions with no screen code, so it can be tested with real files.
   Google gives each list on its own 0-100 scale (100 = the biggest item in that list) and a change since the previous period, so:
   - an item with a tiny base (interest 0-2) can show +200% on a handful of searches; it is marked "tiny base", never headlined;
   - "Breakout" (more than +5000%) is kept: on a small base it is still the earliest signal there is, but it is labelled as early. */
(function (root, factory) {
  const m = factory();
  if (typeof module === 'object' && module.exports) module.exports = m; else root.CITRENDS = m;
})(typeof self !== 'undefined' ? self : this, function () {
  const lc = (s) => String(s == null ? '' : s).toLowerCase().replace(/[’']/g, '').replace(/&/g, ' and ').replace(/[^a-z0-9+ ]+/g, ' ').replace(/\s+/g, ' ').trim();
  const baseOf = (label) => String(label).replace(/\s*\([^)]*\)\s*$/, '').trim();   // "Dahon (Bicycle industry company)" -> "Dahon"
  const wordHit = (text, t) => !!t && new RegExp('(^| )' + t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '( |$)').test(text);

  /* ---------- reading a file ---------- */
  function parseCsv(text) {
    const rows = []; let row = [], cell = '', q = false; const s = String(text).replace(/^\uFEFF/, '');
    for (let i = 0; i < s.length; i++) {
      const c = s[i];
      if (q) { if (c === '"') { if (s[i + 1] === '"') { cell += '"'; i++; } else q = false; } else cell += c; }
      else if (c === '"') q = true;
      else if (c === ',') { row.push(cell); cell = ''; }
      else if (c === '\n' || c === '\r') { if (c === '\r' && s[i + 1] === '\n') i++; row.push(cell); cell = ''; if (row.some((x) => x !== '')) rows.push(row); row = []; }
      else cell += c;
    }
    row.push(cell); if (row.some((x) => x !== '')) rows.push(row);
    return rows;
  }
  // searched_with_rising-searches_queries_GB_20251124-0839_20261124-0839.csv
  function parseFileName(name) {
    const m = String(name).match(/(rising|top)-searches_(topics|queries)(?:_([A-Za-z]{2}(?:-[A-Za-z0-9]+)?|WORLD|worldwide))?_(\d{4})(\d{2})(\d{2})-\d{4}_(\d{4})(\d{2})(\d{2})-\d{4}/i);
    if (!m) return null;
    return { list: m[1].toLowerCase(), type: m[2].toLowerCase(), geo: m[3] && !/^world/i.test(m[3]) ? m[3].toUpperCase() : 'WORLD', from: `${m[4]}-${m[5]}-${m[6]}`, to: `${m[7]}-${m[8]}-${m[9]}` };
  }
  function parseChange(v) {
    const s = String(v == null ? '' : v).trim();
    if (/^breakout$/i.test(s)) return { c: null, b: true };
    const n = Number(s.replace(/[%,+\s]/g, ''));
    return { c: s === '' || !Number.isFinite(n) ? null : n, b: false };
  }
  // -> { type: 'queries'|'topics', rows: [{ l, i, c, b }] }
  function parseList(text) {
    const grid = parseCsv(text), h = grid.findIndex((r) => /^(query|topic)$/i.test((r[0] || '').trim()) && /search interest/i.test(r[1] || ''));
    if (h < 0) {
      if (/^(week|day|month|time)\b/i.test(((grid[0] || [])[0] || '').trim()) || /^category:/i.test(((grid[0] || [])[0] || '').trim())) throw new Error('This looks like an "Interest over time" file. Only the Top and Rising lists are read for now.');
      throw new Error('This is not a Google Trends Top or Rising list (it needs the columns query or topic, search interest, increase percent).');
    }
    const type = /^topic$/i.test(grid[h][0].trim()) ? 'topics' : 'queries', rows = [];
    grid.slice(h + 1).forEach((r) => { const l = (r[0] || '').trim(); if (!l) return; const { c, b } = parseChange(r[2]); rows.push({ l, i: Math.max(0, Math.round(Number(r[1]) || 0)), c, b }); });
    return { type, rows };
  }

  /* ---------- what a phrase is about ---------- */
  const NOISE = new Set(['good', 'used good', 'electricity', 'carbon', 'aluminium', 'aluminum', 'steel', 'mountain', 'wheel', 'gear', 'scooter', 'electric kick scooter', 'bicycle store', 'bicycle pedal', 'bicycle frame', 'bicycle handlebar', 'mountain bike', 'bicycle']);
  const RETAIL = /(^| )(halfords|decathlon|evans|evans cycles|tredz|wiggle|chain reaction|cycle republic|halfords uk|amazon|argos|currys|go outdoors|sports direct|ebay|gumtree)( |$)/;
  // Own-brand names of big shops: the cheaper "alternatives" people compare a Brompton with.
  const OWN_BRAND = { carrera: 'Halfords', apollo: 'Halfords', btwin: 'Decathlon', 'b twin': 'Decathlon' };
  const OWN_NAME = { carrera: 'Carrera', apollo: 'Apollo', btwin: "B'Twin", 'b twin': "B'Twin" };
  const THEMES = [
    ['electric', 'Electric', /(^| )(electric|e ?bikes?|ebikes?|e ?cycle|motor|battery)( |$)/],
    ['price', 'Price and value', /(^| )(cheap|cheaper|budget|price|prices|sale|used|second ?hand|deal|deals|discount|afford\w*|value)( |$)/],
    ['weight', 'Light and compact', /(^| )(lightweight|ultralight|light weight|compact|portable|small|travel|carry)( |$)/],
    ['who', 'Who it is for', /(^| )(adults?|kids?|child|children|mens|men|womens|women|ladies|teen\w*)( |$)/],
    ['security', 'Security', /(^| )(locks?|alarms?|tracker|tracking|airtags?|anti ?theft|security|gps|chains?)( |$)/],
    ['accessories', 'Accessories', /(^| )(bag|bags|rack|racks|mudguards?|pannier\w*|luggage|basket|cover|case|lights|bell|pump|helmet|saddle|trolley|cargo)( |$)/],
    ['research', 'Buyer research', /(^| )(best|top|review|reviews|vs|versus|compare|comparison|alternatives?|like|worth)( |$)/],
    ['commute', 'Commuting and travel', /(^| )(commut\w*|train|travel|flight|plane|boot|car|campervan|camping)( |$)/]
  ];
  const STOP = new Set(('folding foldable folded fold bike bikes bicycle bicycles cycle cycles uk e electric ebike ebikes for sale best cheap budget used adult adults kids kid mens womens men women lightweight light full size small new price prices review reviews top good near me the and with in to of a an on at from buy shop online second hand compact portable travel mini store pedal pedals frame handlebar handlebars commuting commute lock locks chain saddle tyre tyres tire tires brake brakes mountain wheel wheels gear gears scooter kick road hybrid city cargo trike').split(' '));
  const BIKEWORD = /(^| )(folding|foldable|folded|fold|bike|bikes|bicycle|cycle)( |$)/;

  // ctx: { brands: [names], models: [model or line names], us: 'Brompton' }
  function classify(label, ctx) {
    ctx = ctx || {}; const raw = String(label), base = baseOf(raw), t = lc(base);
    const themes = THEMES.filter((x) => x[2].test(t)).map((x) => x[0]);
    if (NOISE.has(t) || /\(chemical element\)/i.test(raw)) return { kind: 'noise', themes: [] };
    const own = Object.keys(OWN_BRAND).find((k) => wordHit(t, k));
    const brand = (ctx.brands || []).find((b) => { const n = lc(b); return n && wordHit(t, n); });
    if (own || brand) { const mod = (ctx.models || []).find((m) => { const n = lc(m); return n.length >= 4 && wordHit(t, n); }); return { kind: 'brand', brand: brand || OWN_NAME[own], ownBrandOf: own ? OWN_BRAND[own] : '', isUs: !!brand && lc(brand) === lc(ctx.us), model: mod || '', themes }; }
    if (RETAIL.test(t)) return { kind: 'retail', themes };
    const model = (ctx.models || []).find((m) => { const n = lc(m); return n.length >= 4 && wordHit(t, n); });
    if (model) return { kind: 'model', model, themes };
    const rest = t.split(' ').filter((w) => w && !STOP.has(w) && !/^\d+$/.test(w));
    // an unfamiliar name: what is left once the generic words are removed is one or two words (a brand, or a shop)
    if (rest.length && rest.length <= 2 && rest.join('').length >= 4 && (BIKEWORD.test(t) || raw === base) && !themes.length) {
      return { kind: 'name?', name: rest.map((w) => w.replace(/^./, (c) => c.toUpperCase())).join(' '), themes };
    }
    return { kind: themes.length ? 'feature' : 'generic', themes };
  }
  // How much to trust a change figure: it depends on the size of the base, not on the percentage.
  function strength(r) {
    const base = r.i >= 10 ? 'solid' : r.i >= 3 ? 'some' : 'tiny';
    const dir = r.b ? 'breakout' : r.c == null ? 'unknown' : r.c >= 25 ? 'rising' : r.c <= -25 ? 'falling' : 'steady';
    return { base, dir };
  }
  const annotate = (rows, ctx, hidden) => rows.map((r) => Object.assign({}, r, classify(r.l, ctx), strength(r), { hidden: (hidden || []).includes(lc(r.l)) }));

  /* ---------- picking the data to look at ---------- */
  const keyOf = (s) => `${s.geo}|${lc(s.term)}`;
  function combos(snaps) {
    const m = new Map();
    (snaps || []).forEach((s) => { const k = keyOf(s), c = m.get(k) || { key: k, geo: s.geo, term: s.term, last: '', n: 0 }; c.n++; if ((s.to || '') > c.last) c.last = s.to || ''; m.set(k, c); });
    return [...m.values()].sort((a, b) => b.last.localeCompare(a.last));
  }
  // The latest snapshot of each kind (rising/top x queries/topics) for one market and search term, and the one before it.
  function latest(snaps, geo, term) {
    const own = (snaps || []).filter((s) => s.geo === geo && lc(s.term) === lc(term)).sort((a, b) => (b.to || '').localeCompare(a.to || '') || (b.savedAt || '').localeCompare(a.savedAt || ''));
    const out = {}; own.forEach((s) => { const k = `${s.list}-${s.type}`; if (!out[k]) out[k] = { cur: s, prev: own.find((x) => x !== s && x.list === s.list && x.type === s.type && (x.to || '') < (s.to || '')) || null }; });
    return out;
  }
  const newSince = (cur, prev) => { if (!prev) return []; const had = new Set(prev.rows.map((r) => lc(r.l))); return cur.rows.filter((r) => !had.has(lc(r.l))); };

  /* ---------- what stands out ---------- */
  const pct = (r) => (r.b ? 'Breakout' : r.c == null ? 'n/a' : `${r.c > 0 ? '+' : ''}${r.c.toLocaleString('en-GB')}%`);
  const ev = (r) => ({ l: r.l, i: r.i, c: r.c, b: r.b, base: r.base });
  const byI = (a, b) => b.i - a.i;
  function analyse(sets, ctx) {
    ctx = ctx || {}; const hidden = ctx.hidden || [], all = [];
    Object.keys(sets || {}).forEach((k) => { const s = sets[k]; if (s && s.cur) annotate(s.cur.rows, ctx, hidden).forEach((r) => all.push(Object.assign(r, { src: k }))); });
    const rows = all.filter((r) => !r.hidden && r.kind !== 'noise');
    // one phrase can be in several lists: keep the entry with the biggest base
    const uniq = new Map(); rows.forEach((r) => { const k = lc(r.l); const o = uniq.get(k); if (!o || (r.b && !o.b) || (r.b === o.b && (r.i > o.i || (r.i === o.i && Math.abs(r.c || 0) > Math.abs(o.c || 0))))) uniq.set(k, r); });
    const R = [...uniq.values()], us = ctx.us || '', cards = [];

    // 1. people search the category (or buyer-research phrases) more, while brand-name searches slip
    const research = R.filter((r) => r.kind !== 'brand' && r.kind !== 'retail' && r.dir === 'rising' && r.i >= 10 && (r.themes.includes('research') || r.kind === 'generic' || r.kind === 'feature')).sort(byI).slice(0, 3);
    const slipping = R.filter((r) => r.kind === 'brand' && r.i >= 3 && r.dir !== 'rising' && r.c != null && r.c < 0).sort(byI).slice(0, 3);
    if (research.length && slipping.length >= 2) cards.push({ id: 'shift', kind: 'shift', confidence: 'medium', title: 'People are searching the category more than brand names', why: `Searches for general phrases are rising on a solid base while searches that name a brand are down. Shoppers may be starting their research further back, before they have a brand in mind.`, evidence: [...research, ...slipping].map(ev), look: ['best folding bike', 'folding bike for beginners', 'which folding bike'] });

    // 2. names that are not in your brand list
    const names = R.filter((r) => r.kind === 'name?' && (r.b || (r.c != null && r.c >= 25))).sort((a, b) => (b.b - a.b) || b.i - a.i).slice(0, 8);
    if (names.length) cards.push({ id: 'names', kind: 'names', confidence: names.some((r) => r.i >= 3) ? 'medium' : 'low', title: `${names.length === 1 ? 'A name' : 'Names'} to look into: ${names.slice(0, 4).map((r) => r.name).join(', ')}`, why: 'These are rising in searches about folding bikes and are not in your brand list. Some will be small shops or one-off products, so check each one before adding it. A Breakout on a small base is an early signal, not proof.', evidence: names.map(ev), look: names.slice(0, 4).map((r) => `${r.name.toLowerCase()} folding bike`) });

    // 3. big-shop own brands and shops people compare with
    const mass = R.filter((r) => r.kind === 'brand' && r.ownBrandOf && r.i >= 2).sort(byI), shops = R.filter((r) => r.kind === 'retail' && r.i >= 2).sort(byI);
    if (mass.length || shops.length >= 2) cards.push({ id: 'mass', kind: 'mass', confidence: 'medium', title: `Shop own-brands appear beside ${us || 'your brand'}: ${[...new Set(mass.map((r) => r.brand))].slice(0, 4).join(', ') || [...new Set(shops.map((r) => r.l))].slice(0, 3).join(', ')}`, why: 'People searching for folding bikes also look for what big shops sell under their own name. These are the lower-priced options a shopper may compare with.', evidence: [...mass, ...shops].slice(0, 6).map(ev), look: [...new Set(mass.map((r) => `${r.brand.toLowerCase()} folding bike`))].slice(0, 3) });

    // 4. features and accessories people look for
    const want = (key) => R.filter((r) => r.themes.includes(key) && r.kind !== 'retail').sort(byI);
    const sec = want('security'), acc = want('accessories');
    if (sec.length || acc.length) cards.push({ id: 'acc', kind: 'acc', confidence: [...sec, ...acc].some((r) => r.i >= 3) ? 'medium' : 'low', title: 'Security and accessory searches', why: 'What people look for around the bike itself. These lists are dominated by the bike searches, so small numbers here can still matter; confirm with a dedicated search (pack: Security or Accessories).', evidence: [...sec, ...acc].slice(0, 6).map(ev), look: ['folding bike lock', 'folding bike bag', 'folding bike rack'] });
    else cards.push({ id: 'acc-none', kind: 'gap', confidence: 'low', title: 'No security or accessory searches show up in these lists', why: 'They are crowded out by the bike searches. That is not the same as nobody searching for them: check them directly.', evidence: [], look: ['folding bike lock', 'bike alarm', 'folding bike bag', 'folding bike rack'] });

    // 5. second-hand and value
    const val = R.filter((r) => r.themes.includes('price') && r.kind !== 'retail' && r.kind !== 'brand').sort(byI).slice(0, 5);
    if (val.some((r) => r.dir === 'rising' && r.i >= 2)) cards.push({ id: 'value', kind: 'value', confidence: 'medium', title: 'Price and second-hand searches are rising', why: 'Phrases about price, used bikes and sales are growing. Worth knowing before the next pricing or promotion decision.', evidence: val.map(ev), look: ['second hand brompton', 'used folding bike', 'brompton sale'] });

    // 6. models of known brands
    const mods = R.filter((r) => (r.kind === 'model' || r.model) && r.c != null && r.c >= 10).sort((a, b) => b.c - a.c).slice(0, 5);
    if (mods.length) cards.push({ id: 'models', kind: 'models', confidence: 'low', title: `Model searches edging up: ${mods.slice(0, 3).map((r) => r.l).join(', ')}`, why: 'Named models gaining a little. The bases are tiny, so treat this as a hint to watch for a few weeks, not a result.', evidence: mods.map(ev), look: mods.slice(0, 3).map((r) => baseOf(r.l).toLowerCase()) });

    // 7. a known brand with a Breakout
    const bo = R.filter((r) => r.b && r.kind === 'brand'); if (bo.length) cards.push({ id: 'breakout', kind: 'breakout', confidence: 'low', title: `Breakout: ${bo.map((r) => r.l).slice(0, 3).join(', ')}`, why: 'Google marks a search as Breakout when it has grown by more than 5,000%. Find out what happened.', evidence: bo.map(ev), look: bo.slice(0, 3).map((r) => baseOf(r.l).toLowerCase()) });

    // what people look for: share of the interest in each theme, and which way it is moving
    const total = R.reduce((a, r) => a + r.i, 0) || 1;
    const themes = THEMES.map(([key, label]) => {
      const rs = R.filter((r) => r.themes.includes(key) && r.kind !== 'retail'); const w = rs.reduce((a, r) => a + r.i, 0);
      const known = rs.filter((r) => r.c != null && r.i >= 3), kw = known.reduce((a, r) => a + r.i, 0);
      return { key, label, n: rs.length, share: Math.round((w / total) * 100), change: kw ? Math.round(known.reduce((a, r) => a + Math.max(-100, Math.min(200, r.c)) * r.i, 0) / kw) : null, examples: rs.sort(byI).slice(0, 3).map((r) => r.l) };
    }).filter((t) => t.n).sort((a, b) => b.share - a.share);
    return { rows: all, cards, themes, names, count: R.length, hiddenCount: all.filter((r) => r.hidden).length };
  }

  /* ---------- helping you look things up ---------- */
  const PACKS = [
    { key: 'compare', label: 'Who people compare us with', ref: 'brompton alternative', terms: ['brompton vs tern', 'tern vs brompton', 'brompton vs dahon', 'folding bike like brompton', 'cheaper than brompton', 'brompton vs'] },
    { key: 'security', label: 'Security', ref: 'folding bike lock', terms: ['bike alarm', 'airtag bike', 'bike tracker', 'anti theft bike lock', 'gps bike tracker'] },
    { key: 'accessories', label: 'Accessories', ref: 'folding bike bag', terms: ['folding bike rack', 'folding bike mudguards', 'folding bike luggage', 'folding bike basket', 'folding bike cover', 'folding bike lights'] },
    { key: 'features', label: 'Features people want', ref: 'electric folding bike', terms: ['lightweight folding bike', 'folding bike with gears', 'folding bike for commuting', 'folding bike for train', 'compact folding bike', 'carbon folding bike', 'belt drive folding bike'] },
    { key: 'models', label: 'New models and colours', ref: 'brompton new model', terms: ['brompton new colour', 'brompton 2027', 'brompton limited edition', 'brompton colours', 'brompton electric new'] },
    { key: 'value', label: 'Price and second-hand', ref: 'cheap folding bike', terms: ['used folding bike', 'second hand brompton', 'brompton price', 'brompton sale', 'folding bike deals'] }
  ];
  // Google Trends compares up to five phrases. The first is the reference: keep it the same each week so weeks can be compared.
  function trendsLink(terms, geo, range) {
    const t = (terms || []).map((x) => String(x).trim()).filter(Boolean).slice(0, 5);
    return 'https://trends.google.com/trends/explore?' + (geo && geo !== 'WORLD' ? `geo=${encodeURIComponent(geo)}&` : '') + `date=${encodeURIComponent(range || 'today 12-m')}&q=${t.map(encodeURIComponent).join(',')}&hl=en-GB`;
  }
  function aiPrompt(card, geoLabel, term, us) {
    const lines = (card.evidence || []).map((e) => `- ${e.l}: search interest ${e.i}/100, change ${e.b ? 'Breakout (more than +5,000%)' : e.c == null ? 'n/a' : (e.c > 0 ? '+' : '') + e.c + '%'}`);
    return `I work on product management for ${us || 'a folding bike brand'}. Google Trends (${geoLabel}, past 12 months, related to "${term}") shows:\n${lines.join('\n') || '- (no specific rows)'}\n\nIdea to research: ${card.title}. ${card.why}\n\nPlease: 1) say what might explain this, 2) list 3 to 5 specific things to look up to confirm or reject it (sites, forums, reviews, retailer pages), 3) say what it would mean for product, pricing or range if it is real. Do not invent numbers. Say clearly what you could not verify. Note that the search-interest figures are relative to the biggest item in each list (100), not search counts.`;
  }
  return { parseCsv, parseFileName, parseChange, parseList, classify, strength, annotate, combos, latest, newSince, analyse, PACKS, trendsLink, aiPrompt, pct, lc, baseOf, NOISE };
});
