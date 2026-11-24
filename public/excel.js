/* Excel workbook for the data (v3.15.1).
   Download: one .xlsx with a Models sheet, a Brands sheet and a Read me sheet, made in the browser (no Vercel function).
   Upload:   the same sheets are read back into the JSON shape Collect data already understands, so you see a preview of what
             would change before anything is saved. Blank cells never change anything; "Not published" closes a gap.
   The two small libraries that read and write the file load only when an Excel button is pressed (public/vendor). */
(function (root, factory) {
  const m = factory();
  if (typeof module === 'object' && module.exports) module.exports = m; else root.CIEXCEL = m;
})(typeof self !== 'undefined' ? self : this, function () {
  const NP = 'Not published', FOLD = ['foldH', 'foldW', 'foldL'];
  const HEAD = { fontWeight: 'bold', backgroundColor: '#dce6f5' }, B = (value) => ({ value, fontWeight: 'bold' });
  const dedupe = (a) => [...new Set(a)];
  const norm = (h) => String(h == null ? '' : h).trim();

  function modelColumns(K) {
    const cols = ['brand', 'model', 'category'];
    K.FIELDS.forEach((f) => {
      if (f.k === 'fold') cols.push(...FOLD); else if (!['sourceUrl', 'url'].includes(f.k)) cols.push(f.k);
      if (f.k === 'priceUSD') cols.push('priceNote');
    });
    cols.push('url', 'sourceUrl', 'lastVerified', 'notes', 'id');
    return dedupe(cols);
  }
  const brandColumns = (K) => dedupe(['brand', ...K.BFIELDS.map((f) => f.k).filter((k) => k !== 'sourceUrl')]);
  const cellOf = (v) => (v == null || v === '' ? null : typeof v === 'number' ? v : typeof v === 'boolean' ? (v ? 'yes' : 'no') : Array.isArray(v) ? v.join(', ') : String(v));
  const isNa = (p, k) => { const na = p.na || []; return na.includes(k) || (FOLD.includes(k) && na.includes('fold')); };
  const WIDTH = { brand: 16, model: 30, category: 15, line: 14, url: 42, sourceUrl: 42, notes: 40, priceNote: 30, id: 12, lastVerified: 12, positioning: 40, paCategories: 30, offers: 30 };
  const width = (k) => WIDTH[k] || (/(GBP|EUR|USD|Kg|Wh|Km|In|Year|units|revenue|sku|Skus)$|^(fold[HWL]|launch|founded|employees)$/.test(k) ? 12 : 24);

  function modelSheet(products, brands, K) {
    const cols = modelColumns(K);
    const rows = products.slice().sort((a, b) => String(a.brand).localeCompare(b.brand) || String(a.model).localeCompare(b.model))
      .map((p) => cols.map((k) => { const v = cellOf(p[k]); return v == null && isNa(p, k) ? NP : v; }));
    const have = new Set(products.map((p) => p.brand));
    (brands || []).filter((b) => !have.has(b)).forEach((b) => rows.push(cols.map((k) => (k === 'brand' ? b : null)))); // a brand with no models yet: a row to start from
    return { name: 'Models', header: cols, rows, widths: cols.map(width) };
  }
  function brandSheet(brands, now, K) {
    const cols = brandColumns(K);
    const rows = (brands || []).slice().sort((a, b) => String(a).localeCompare(b)).map((b) => { const n = now(b) || {}; return cols.map((k) => (k === 'brand' ? b : cellOf(n[k]))); });
    return { name: 'Brands', header: cols, rows, widths: cols.map(width) };
  }
  function readmeSheet(K) {
    const fixed = { brand: 'the brand name', model: 'the model name; a new name adds a new model', category: 'Folding bike, Folding e-bike, E-bike or Cargo e-bike', priceNote: 'where the price comes from', url: 'the model\'s own page on the maker\'s site (the address the AI requests and the re-checker start from)', sourceUrl: 'the page the specs were taken from', lastVerified: 'date as 2026-11-18', notes: 'free notes', id: 'do not change; it ties the row to the model in the app' };
    const info = (list) => list.map((k) => { const f = K.FIELDS.find((x) => x.k === k) || K.BFIELDS.find((x) => x.k === k); return [B(k), fixed[k] || (f ? `${f.l}. ${f.h || ''}` : FOLD.includes(k) ? 'folded size in cm' : '')]; });
    const rows = [
      [B('Brompton Enemies: data workbook')], [`Made ${new Date().toISOString().slice(0, 10)}`], [''],
      [B('How to use it')],
      ['1. Fill in blank cells on the Models and Brands sheets, or correct values that are wrong.'],
      [`2. Where the maker does not publish a value, type  ${NP}  in the cell. It then stops showing as missing in the app.`],
      ['3. Leave a cell blank if you do not know. Blank cells never change anything.'],
      ['4. In the app: Collect data > Many brands at once > Choose a filled-in file. You see what will change before anything is saved.'],
      ['5. Do not change the id column. A row with no id is matched by brand and model; a new model name adds a new model.'],
      ['6. Numbers are plain numbers with no units (12.5, not 12.5 kg). Folded size is three columns (foldH, foldW, foldL) in cm. Prices in pounds.'],
      ['7. The Brands sheet holds the company facts. Positioning, strengths and the other profile text are edited in the app.'],
      [''], [B('Models: columns')], ...info(modelColumns(K)), [''], [B('Brands: columns')], ...info(brandColumns(K))
    ];
    return { name: 'Read me', header: null, rows, widths: [24, 110] };
  }
  const toWriteData = (sheets) => sheets.map((s) => Object.assign({
    sheet: s.name,
    data: [...(s.header ? [s.header.map((h) => Object.assign({ value: h }, HEAD))] : []), ...s.rows.map((r) => r.map((c) => (c === undefined ? null : c)))],
    columns: s.widths.map((w) => ({ width: w }))
  }, s.header ? { stickyRowsCount: 1, stickyColumnsCount: Math.min(2, s.header.length) } : {}));

  // Reading: one value per cell; blank means "no change"; dates become text.
  function valueOf(v, k) {
    if (v == null || v === '') return undefined;
    if (v instanceof Date) return k === 'launch' ? String(v.getUTCFullYear()) : v.toISOString().slice(0, 10);
    if (typeof v === 'string') { v = v.trim(); return v === '' ? undefined : v; }
    if (typeof v === 'number' && k === 'lastVerified' && v > 30000 && v < 80000) return new Date(Math.round((v - 25569) * 864e5)).toISOString().slice(0, 10); // an Excel date typed into the cell
    return v;
  }
  function keyFor(h, known, K) {
    const s = norm(h); if (!s) return '';
    const hit = known.find((k) => k.toLowerCase() === s.toLowerCase()); if (hit) return hit;
    const k = K.keyOf ? K.keyOf(s) : ''; return known.includes(k) ? k : '';
  }
  function recordsFromSheets(sheets, K) {
    const brands = [], products = [], warnings = [], mcols = modelColumns(K), bcols = brandColumns(K);
    (sheets || []).forEach((s) => {
      const rows = s.data || [], hi = rows.findIndex((r, i) => i < 6 && (r || []).some((c) => /^brand$/i.test(norm(c))));
      if (hi < 0) return;
      const header = rows[hi].map(norm), hasModel = header.some((h) => /^model$/i.test(h)), keys = header.map((h) => keyFor(h, hasModel ? mcols : bcols, K));
      const ignored = header.filter((h, i) => h && !keys[i]); if (ignored.length) warnings.push(`${s.sheet}: ignored the columns ${ignored.join(', ')}`);
      rows.slice(hi + 1).forEach((r) => {
        const o = {}; keys.forEach((k, i) => { if (!k) return; const v = valueOf((r || [])[i], k); if (v !== undefined) o[k] = v; });
        if (!o.brand) return;
        if (hasModel) { if (o.model) products.push(o); } else if (Object.keys(o).length > 1) brands.push(o);
      });
    });
    return { brands, products, warnings, text: JSON.stringify({ brands, products }) };
  }

  // Browser only: the two libraries are loaded the first time they are needed.
  function load(src, name) {
    if (root[name]) return Promise.resolve(root[name]);
    return new Promise((res, rej) => { const s = document.createElement('script'); s.src = src; s.onload = () => res(root[name]); s.onerror = () => rej(new Error('Could not load ' + src)); document.head.appendChild(s); });
  }
  const download = async (sheets, fileName) => { const w = await load('/vendor/write-excel-file.min.js', 'writeXlsxFile'); await w(toWriteData(sheets)).toFile(fileName); };
  const readFile = async (file) => { const r = await load('/vendor/read-excel-file.min.js', 'readXlsxFile'); return r(file); };

  return { NP, modelColumns, brandColumns, modelSheet, brandSheet, readmeSheet, toWriteData, recordsFromSheets, download, readFile };
});
