/* Collect data (v3.8.0): the quick way to fill the gaps in the product matrix.
   1. Import   - paste a spec table, an AI answer (JSON) or a spreadsheet (CSV); it is read, matched to a model and previewed.
   2. Checklist - every model with the values still missing, tick off as you go ("Not published" counts as done).
   3. AI brief  - a ready-made prompt that lists what is missing; the AI's JSON answer goes back into 1.
   The reading, checking and brief-writing code is pure (no page needed) so it is unit tested in tests/collect.test.js.
   The page part only starts when pm.js has published window.CIPM. */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else { root.CICollect = api; if (root.CIPM) api.mount(root.CIPM); }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  /* ---------- the fields (same list and order as a Brompton product page) ---------- */
  // k = key on the model, l = label, g = group, h = hint (format + example), e = only for electric bikes
  const FIELDS = [
    { k: 'line', l: 'Product line', g: 'Headline', h: 'the family the model belongs to, e.g. C Line, P Line, Verge' },
    { k: 'priceGBP', l: 'Price (£)', g: 'Headline', h: 'number, £ incl. VAT, e.g. 1809' },
    { k: 'priceEUR', l: 'Price (€)', g: 'Headline', h: 'number, only if the maker has no £ price, e.g. 1999', opt: true },
    { k: 'priceUSD', l: 'Price ($)', g: 'Headline', h: 'number, only if the maker has no £ price, e.g. 899', opt: true },
    { k: 'weightKg', l: 'Weight (kg)', g: 'Headline', h: 'number in kg, e.g. 12.5' },
    { k: 'fold', l: 'Folded size', g: 'Headline', h: 'height x width x depth, e.g. 64.5 x 58.5 x 27 cm' },
    { k: 'wheelIn', l: 'Wheel size', g: 'Headline', h: 'e.g. 16 or 20' },
    { k: 'gears', l: 'Speed', g: 'Headline', h: 'e.g. 12-speed' },
    { k: 'material', l: 'Material', g: 'Headline', h: 'e.g. Steel, Titanium and steel, Aluminium' },
    { k: 'colours', l: 'Colours', g: 'Headline', h: 'comma separated' },
    { k: 'handlebars', l: 'Handlebars', g: 'Headline', h: 'options, e.g. Low, Mid, High' },
    { k: 'launch', l: 'Launch', g: 'Headline', h: 'year, e.g. 2025' },
    { k: 'mainFrame', l: 'Main frame', g: 'Frame and fork', h: 'text as the maker words it' },
    { k: 'rearFrame', l: 'Rear frame', g: 'Frame and fork', h: 'text' },
    { k: 'fork', l: 'Fork', g: 'Frame and fork', h: 'text' },
    { k: 'grips', l: 'Grips', g: 'Contact points', h: 'text' },
    { k: 'seatpost', l: 'Seatpost', g: 'Contact points', h: 'text' },
    { k: 'saddle', l: 'Saddle', g: 'Contact points', h: 'text' },
    { k: 'seatclamp', l: 'Seat clamp', g: 'Contact points', h: 'text' },
    { k: 'hingeClamps', l: 'Hinge clamps', g: 'Contact points', h: 'text' },
    { k: 'pedals', l: 'Pedals', g: 'Contact points', h: 'text' },
    { k: 'drivetrain', l: 'Drivetrain', g: 'Drivetrain', h: 'text, include gear range if given' },
    { k: 'chainset', l: 'Chainset', g: 'Drivetrain', h: 'text, include chainring teeth' },
    { k: 'bottomBracket', l: 'Bottom bracket', g: 'Drivetrain', h: 'text' },
    { k: 'headset', l: 'Headset', g: 'Drivetrain', h: 'text' },
    { k: 'shifters', l: 'Shifters', g: 'Drivetrain', h: 'text' },
    { k: 'sprockets', l: 'Sprockets', g: 'Drivetrain', h: 'text, e.g. 11-18 tooth' },
    { k: 'derailleur', l: 'Derailleur / hub gear', g: 'Drivetrain', h: 'text' },
    { k: 'rearWheel', l: 'Rear wheel', g: 'Wheels and tyres', h: 'text' },
    { k: 'frontWheel', l: 'Front wheel', g: 'Wheels and tyres', h: 'text' },
    { k: 'tyres', l: 'Tyres', g: 'Wheels and tyres', h: 'text with size, e.g. 349 x 35C Schwalbe Marathon Racer' },
    { k: 'tubes', l: 'Tubes', g: 'Wheels and tyres', h: 'text, e.g. Schrader valve' },
    { k: 'rollerWheels', l: 'Roller wheels', g: 'Wheels and tyres', h: 'text' },
    { k: 'brakes', l: 'Brakes', g: 'Brakes and equipment', h: 'text' },
    { k: 'mudguards', l: 'Mudguards', g: 'Brakes and equipment', h: 'text, e.g. Included' },
    { k: 'lighting', l: 'Lighting', g: 'Brakes and equipment', h: 'text' },
    { k: 'rack', l: 'Rack', g: 'Brakes and equipment', h: 'text' },
    { k: 'frontCarrier', l: 'Front carrier', g: 'Brakes and equipment', h: 'text' },
    { k: 'riderHeight', l: 'Rider height', g: 'Fit and warranty', h: 'e.g. 142-190 cm' },
    { k: 'maxLoadKg', l: 'Max load (kg)', g: 'Fit and warranty', h: 'number in kg (rider plus luggage)' },
    { k: 'warranty', l: 'Warranty', g: 'Fit and warranty', h: 'text, e.g. 7-year frame warranty' },
    { k: 'motor', l: 'Motor', g: 'Electric', h: 'text, e.g. 250 W front hub', e: true },
    { k: 'batteryWh', l: 'Battery (Wh)', g: 'Electric', h: 'number in Wh (volts x amp-hours if only those are given)', e: true },
    { k: 'rangeKm', l: 'Range (km)', g: 'Electric', h: 'number in km, the maker\'s claim; put the original claim in notes', e: true },
    { k: 'sourceUrl', l: 'Source link', g: 'Record', h: 'https:// link to the page the values came from' }
  ];
  /* Brand-level facts: the same import reads these when a row has a brand but no model */
  const BFIELDS = [
    { k: 'units', l: 'Bikes sold per year', h: 'whole number for one year; give the year in figuresYear' },
    { k: 'revenueGBPm', l: 'Revenue (£m)', h: 'number in £ millions, group sales' },
    { k: 'skuCount', l: 'Models listed (SKUs)', h: 'whole number of bike models or variants on sale now' },
    { k: 'paSkus', l: 'P&A products', h: 'whole number of parts and accessories products on sale' },
    { k: 'paCategories', l: 'P&A offering', h: 'comma separated kinds, e.g. luggage, lights, locks, saddles' },
    { k: 'offers', l: 'Offers', h: 'any of: Folding bike, Folding e-bike, E-bike, Cargo e-bike, Accessories, Spare parts' },
    { k: 'figuresYear', l: 'Year of the figures', h: '4 digits, e.g. 2024' },
    { k: 'hq', l: 'Headquarters', h: 'city, country' },
    { k: 'founded', l: 'Founded', h: 'year' },
    { k: 'employees', l: 'Employees', h: 'number or range' },
    { k: 'ownership', l: 'Ownership', h: 'e.g. Private, listed on HKEX' },
    { k: 'website', l: 'Website', h: 'https:// address' },
    { k: 'positioning', l: 'Positioning', h: 'one sentence' },
    { k: 'regionUS', l: 'Sells in: Americas', h: 'comma separated countries' },
    { k: 'regionEMEA', l: 'Sells in: Europe, Middle East, Africa', h: 'comma separated countries' },
    { k: 'regionAPAC', l: 'Sells in: Asia Pacific', h: 'comma separated countries' },
    { k: 'regionCHINA', l: 'Sells in: Greater China', h: 'comma separated countries' },
    { k: 'sourceUrl', l: 'Source link', h: 'https:// page the figures came from' }
  ];
  const BLABEL = Object.fromEntries(BFIELDS.map((f) => [f.k, f.l]));
  const BALIAS = { units: ['units', 'units per year', 'bikes sold', 'annual units', 'volume', 'annual volume', 'bikes per year', 'units sold'], revenueGBPm: ['revenue', 'revenue gbp m', 'revenue £m', 'sales', 'turnover', 'revenue (£m)'], skuCount: ['skus', 'sku count', 'models', 'number of models', 'models listed', 'range size'], paSkus: ['p&a', 'p&a products', 'pa products', 'pa skus', 'accessory skus', 'parts and accessories', 'accessories count'], paCategories: ['p&a offering', 'pa offering', 'accessory categories', 'accessories offered'], offers: ['offers', 'product types', 'sells'], figuresYear: ['figures year', 'year of figures', 'data year'], hq: ['hq', 'headquarters', 'head office'], founded: ['founded', 'year founded'], employees: ['employees', 'headcount', 'staff'], ownership: ['ownership', 'owner'], website: ['website', 'site', 'url'], positioning: ['positioning', 'description'], regionUS: ['americas', 'region us', 'regionus', 'north america'], regionEMEA: ['emea', 'europe', 'region emea'], regionAPAC: ['apac', 'asia pacific', 'region apac'], regionCHINA: ['china', 'greater china', 'region china'], sourceUrl: ['source', 'source url', 'source link', 'sources'] };
  const BLOOKUP = {}; BFIELDS.forEach((f) => { BLOOKUP[f.k.toLowerCase()] = f.k; BLOOKUP[f.l.toLowerCase().replace(/[^a-z0-9]+/g, '')] = f.k; (BALIAS[f.k] || []).forEach((a) => { BLOOKUP[a.toLowerCase().replace(/[^a-z0-9]+/g, '')] = f.k; }); });
  const bkeyOf = (label) => BLOOKUP[String(label == null ? '' : label).toLowerCase().replace(/[^a-z0-9]+/g, '')] || null;
  const OFFERS = ['Folding bike', 'Folding e-bike', 'E-bike', 'Cargo e-bike', 'Accessories', 'Spare parts'];
  function bcoerce(key, raw) {
    if (raw == null) return { skip: true };
    const s = squash(Array.isArray(raw) ? raw.join(', ') : raw); if (EMPTY.test(s)) return { skip: true };
    switch (key) {
      case 'units': case 'skuCount': case 'paSkus': { const n = firstNum(s); if (n == null) return { why: 'no number found' }; const m = /\bm(illion)?\b/i.test(s) ? 1e6 : /\bk\b/i.test(s) ? 1e3 : 1; return { set: { [key]: Math.round(n * m) } }; }
      case 'revenueGBPm': { if (/[$€]/.test(s) && !/£/.test(s)) return { why: 'revenue must be in £' }; const n = firstNum(s); if (n == null) return { why: 'no number found' }; return { set: { revenueGBPm: round(/\bbn?\b|billion/i.test(s) ? n * 1000 : n, 1) } }; }
      case 'figuresYear': { const y = s.match(/(?:^|[^0-9])((?:19|20)\d{2})(?!\d)/); return y ? { set: { figuresYear: y[1] } } : { why: 'need a 4-digit year' }; }
      case 'website': case 'sourceUrl': return /^https:\/\//i.test(s) ? { set: { [key]: s.slice(0, 1000) } } : { why: 'link must start with https://' };
      case 'offers': { const parts = s.split(/[,;|]/).map((x) => x.trim()).filter(Boolean), ok = OFFERS.filter((o) => parts.some((x) => norm(x) === norm(o))); return ok.length === parts.length ? { set: { offers: ok.join(', ') } } : { why: 'use: ' + OFFERS.join(', ') }; }
      case 'positioning': return { set: { positioning: s.slice(0, 400) } };
      default: return { set: { [key]: s.slice(0, TEXT_MAX) } };
    }
  }
  function toBrandRecord(o) {
    const rec = { brand: '', values: {}, notes: [], rejected: [] };
    Object.keys(o).forEach((rk) => {
      if (/^brand$/i.test(rk)) { rec.brand = squash(o[rk]); return; }
      if (/^(record|type)$/i.test(rk)) return;
      if (/^notes?$/i.test(rk)) { rec.note = squash(o[rk]).slice(0, 400); return; }
      const k = bkeyOf(rk); if (!k) return;
      const r = bcoerce(k, o[rk]); if (r.skip) return;
      if (r.why) { rec.rejected.push({ key: k, raw: squash(o[rk]).slice(0, 80), why: r.why }); return; }
      Object.assign(rec.values, r.set);
    });
    return rec;
  }
  // Rows for the preview: same idea as diffRecord. now(k) gives what the tracker holds today for that brand.
  function diffBrand(rec, now) {
    return Object.keys(rec.values).map((k) => {
      const c = now[k], has = c != null && c !== '' && !(Array.isArray(c) && !c.length), cs = Array.isArray(c) ? c.join(', ') : String(c == null ? '' : c), n = rec.values[k];
      const eq = typeof n === 'number' ? Math.abs(Number(c) - n) < 0.01 : norm(cs) === norm(n);
      return { k, keys: [k], label: BLABEL[k] || k, cur: has ? cs : '', next: String(n), status: !has ? 'new' : eq ? 'same' : 'differs' };
    });
  }
  const LABEL = Object.fromEntries(FIELDS.map((f) => [f.k, f.l]));
  LABEL.foldH = 'Folded height'; LABEL.foldW = 'Folded width'; LABEL.foldL = 'Folded depth';
  const TEXT_MAX = 300;

  const ALIASES = {
    line: ['line', 'product line', 'family', 'series', 'range', 'collection'],
    priceEUR: ['price eur', 'price (€)', 'eur', 'euro price', 'price euro'],
    priceUSD: ['price usd', 'price ($)', 'usd', 'us price', 'dollar price'],
    priceGBP: ['price', 'rrp', 'msrp', 'retail price', 'price gbp', 'uk price', 'price from'],
    weightKg: ['weight', 'bike weight', 'weight (approx)', 'weight approx', 'net weight', 'bike weight (kg)', 'weight kg', 'weight from', 'total weight', 'weight (kg)'],
    fold: ['folded size', 'folded dimensions', 'folded', 'dimensions folded', 'folded size (hxwxd)', 'size folded', 'fold size', 'folded dimension', 'packed size', 'folded size (h x w x d)', 'folded (h x w x d)'],
    wheelIn: ['wheel size', 'wheel diameter', 'wheels size'],
    gears: ['speed', 'speeds', 'gears', 'gearing', 'number of gears', 'number of speeds', 'gear'],
    material: ['material', 'frame material', 'materials'],
    colours: ['colours', 'colors', 'colour', 'color', 'colour options', 'available colours'],
    handlebars: ['handlebars', 'handlebar', 'handlebar options', 'bar options'],
    launch: ['launch', 'launched', 'model year', 'year', 'release'],
    mainFrame: ['main frame', 'frame', 'front frame'],
    rearFrame: ['rear frame', 'rear triangle'],
    fork: ['fork', 'forks'],
    grips: ['grips', 'handlebar grips'],
    seatpost: ['seatpost', 'seat post'],
    saddle: ['saddle', 'seat'],
    seatclamp: ['seat clamp', 'seatpost clamp'],
    hingeClamps: ['hinge clamps', 'hinge clamp', 'hinge'],
    pedals: ['pedals', 'pedal'],
    drivetrain: ['drivetrain', 'drive train', 'transmission'],
    chainset: ['chainset', 'crankset', 'cranks', 'crank', 'chainring'],
    bottomBracket: ['bottom bracket'],
    headset: ['headset'],
    shifters: ['shifters', 'shifter', 'shift levers', 'gear shifters'],
    sprockets: ['sprockets', 'cassette', 'sprocket', 'rear cogs'],
    derailleur: ['derailleur', 'rear derailleur', 'gear hub', 'hub gear', 'internal gear hub', 'rear hub'],
    rearWheel: ['rear wheel'],
    frontWheel: ['front wheel'],
    tyres: ['tyres', 'tires', 'tyre', 'tire', 'tyre size', 'tire size'],
    tubes: ['tubes', 'tube', 'inner tubes', 'valve'],
    rollerWheels: ['roller wheels', 'roller wheel', 'rollers'],
    brakes: ['brakes', 'brake', 'braking'],
    mudguards: ['mudguards', 'mudguard', 'fenders', 'mud guards'],
    lighting: ['lighting', 'lights', 'light'],
    rack: ['rack', 'rear rack', 'luggage rack'],
    frontCarrier: ['front carrier', 'front rack', 'front luggage'],
    riderHeight: ['rider height', 'rider height range', 'suitable rider height', 'recommended rider height', 'height range'],
    maxLoadKg: ['max load', 'max rider weight', 'maximum load', 'payload', 'load capacity', 'max weight', 'weight limit', 'max system weight'],
    warranty: ['warranty', 'frame warranty', 'guarantee'],
    motor: ['motor', 'motor power', 'electric motor'],
    batteryWh: ['battery', 'battery capacity', 'battery wh'],
    rangeKm: ['range', 'max range', 'claimed range', 'assisted range'],
    sourceUrl: ['source', 'source url', 'source link', 'product page'],
    brand: ['make', 'manufacturer'], model: ['name', 'product', 'model name'],
    url: [], category: ['category', 'type'], notes: ['notes'], priceNote: ['price note'],
    foldH: [], foldW: [], foldL: ['folded depth', 'foldd'], lastVerified: [], launchDate: []
  };
  const norm = (s) => String(s == null ? '' : s).toLowerCase().replace(/[^a-z0-9]+/g, '');
  const LOOKUP = {};
  Object.keys(ALIASES).forEach((k) => { LOOKUP[norm(k)] = k; ALIASES[k].forEach((a) => { LOOKUP[norm(a)] = k; }); });
  LOOKUP.speed = 'gears'; LOOKUP.weightkg = 'weightKg';
  const keyOf = (label) => LOOKUP[norm(label)] || null;
  const CATS = ['Folding bike', 'Folding e-bike', 'E-bike', 'Cargo e-bike'];

  /* ---------- turning raw text into values ---------- */
  const EMPTY = /^(?:|-+|—|–|n\/?a|na|null|none|unknown|undefined|not (?:found|published|available|specified|stated|listed)|tbc|tbd|\?+)$/i;
  const round = (n, d) => { const m = Math.pow(10, d == null ? 2 : d); return Math.round(n * m) / m; };
  const firstNum = (s) => { const m = String(s).replace(/(\d),(?=\d{3}(?!\d))/g, '$1').match(/-?\d+(?:[.,]\d+)?/); return m ? parseFloat(m[0].replace(',', '.')) : null; };
  const allNums = (s) => (String(s).replace(/(\d),(\d{3})/g, '$1$2').match(/\d+(?:\.\d+)?/g) || []).map(parseFloat);
  const squash = (s) => String(s).replace(/[*†‡]+/g, '').replace(/\s+/g, ' ').trim();

  function parseFold(raw) {
    const s = String(raw), u = /mm\b/i.test(s) ? 0.1 : /\bcm\b/i.test(s) ? 1 : /\b(?:in|inch|inches)\b|["”″]|''/i.test(s) ? 2.54 : null;
    const tag = {}; let m; const re = /(\d+(?:[.,]\d+)?)\s*(?:mm|cm|inches|inch|in|"|”|″|'')?\s*([HWDL])\b/gi;
    while ((m = re.exec(s))) tag[m[2].toUpperCase() === 'L' ? 'D' : m[2].toUpperCase()] = parseFloat(m[1].replace(',', '.'));
    let h, w, d, assumed = false;
    if (tag.H != null && tag.W != null && tag.D != null) { h = tag.H; w = tag.W; d = tag.D; }
    else { const n = allNums(s); if (n.length < 3) return null; [h, w, d] = n; assumed = true; }
    const unit = u != null ? u : (Math.max(h, w, d) > 150 ? 0.1 : 1);
    return { foldH: round(h * unit, 1), foldW: round(w * unit, 1), foldL: round(d * unit, 1), assumed };
  }

  // coerce(key, raw) -> { skip } | { why } | { set: { key: value }, note? }
  function coerce(key, raw) {
    if (raw == null) return { skip: true };
    if (typeof raw === 'object' && !Array.isArray(raw)) return { why: 'not a single value' };
    const s = squash(Array.isArray(raw) ? raw.join(', ') : raw);
    if (EMPTY.test(s)) return { skip: true };
    switch (key) {
      case 'priceGBP': {
        // A euro or dollar price given as the £ price goes into the € or $ field instead (the charts convert it), rather than being thrown away.
        if (/[$€]|\b(?:eur|usd)\b/i.test(s) && !/£|gbp/i.test(s)) { const n = firstNum(s); if (n == null) return { why: 'no number found' }; const k = /€|eur/i.test(s) ? 'priceEUR' : 'priceUSD'; return { set: { [k]: round(n) }, note: `given in ${k === 'priceEUR' ? 'euros' : 'dollars'}, saved as the ${k === 'priceEUR' ? '€' : '$'} price` }; }
        const n = firstNum(s); return n == null ? { why: 'no number found' } : { set: { priceGBP: round(n) } };
      }
      case 'priceEUR': case 'priceUSD': { const n = firstNum(s); return n == null ? { why: 'no number found' } : { set: { [key]: round(n) } }; }
      case 'weightKg': case 'maxLoadKg': {
        const n = firstNum(s); if (n == null) return { why: 'no number found' };
        const v = /\blbs?\b|pounds?/i.test(s) ? n * 0.45359 : /\bg\b|grams?/i.test(s) && !/kg/i.test(s) ? n / 1000 : n;
        return { set: { [key]: round(v) }, note: v !== n ? `converted from ${s}` : '' };
      }
      case 'fold': {
        const f = parseFold(s); if (!f) return { why: 'need three numbers (height, width, depth)' };
        return { set: { foldH: f.foldH, foldW: f.foldW, foldL: f.foldL }, note: f.assumed ? 'read as height x width x depth, check the order' : '' };
      }
      case 'foldH': case 'foldW': case 'foldL': case 'rangeKm': case 'batteryWh': case 'foldD': {
        if (key === 'rangeKm') {
          const n = allNums(s); if (!n.length) return { why: 'no number found' };
          const mi = /\bmiles?\b|\bmi\b/i.test(s), v = Math.max(...n) * (mi ? 1.609 : 1);
          return { set: { rangeKm: round(v, 0) }, note: mi ? `converted from ${s}` : '' };
        }
        if (key === 'batteryWh') {
          const wh = s.match(/(\d+(?:\.\d+)?)\s*wh/i), v = s.match(/(\d+(?:\.\d+)?)\s*v\b/i), ah = s.match(/(\d+(?:\.\d+)?)\s*ah/i);
          if (wh) return { set: { batteryWh: round(parseFloat(wh[1]), 0) } };
          if (v && ah) return { set: { batteryWh: round(parseFloat(v[1]) * parseFloat(ah[1]), 0) }, note: `volts x amp-hours from ${s}` };
          const n = firstNum(s); return n == null ? { why: 'no number found' } : { set: { batteryWh: round(n, 0) } };
        }
        const n = firstNum(s); return n == null ? { why: 'no number found' } : { set: { [key === 'foldD' ? 'foldL' : key]: round(n, 1) } };
      }
      case 'launch': { const y = s.match(/\b(19|20)\d{2}(?:-\d{2}(?:-\d{2})?)?\b/); return y ? { set: { launch: y[0] } } : { why: 'need a year like 2025' }; }
      case 'wheelIn': {
        const q = s.match(/^(\d{2})\s*(?:"|”|″|''|in\b|inch(?:es)?)?/i);
        return { set: { wheelIn: (q && /^\d{2}$/.test(s.replace(/\s*(?:"|”|″|''|in|inch(?:es)?)$/i, '')) ? q[1] : s).slice(0, 20) } };
      }
      case 'category': { const c = CATS.find((x) => norm(x) === norm(s)); return c ? { set: { category: c } } : { why: 'category must be one of ' + CATS.join(', ') }; }
      case 'sourceUrl': case 'url': return /^https:\/\//i.test(s) ? { set: { [key]: s.slice(0, 1000) } } : { why: 'link must start with https://' };
      case 'lastVerified': return /^\d{4}-\d{2}-\d{2}$/.test(s) ? { set: { lastVerified: s } } : { skip: true };
      case 'notes': return { set: { notes: s.slice(0, 1200) } };
      default: return { set: { [key]: s.slice(0, TEXT_MAX) } };
    }
  }

  // Raw { key: text } -> a record { values, notes, rejected }
  function toRecord(fields) {
    const rec = { values: {}, notes: [], rejected: [] };
    Object.keys(fields).forEach((k) => {
      if (k === 'brand' || k === 'model') return;
      const r = coerce(k, fields[k]);
      if (r.skip) return;
      if (r.why) { rec.rejected.push({ key: k, raw: squash(fields[k]).slice(0, 80), why: r.why }); return; }
      Object.assign(rec.values, r.set);
      if (r.note) rec.notes.push(`${LABEL[k] || k}: ${r.note}`);
    });
    return rec;
  }

  /* ---------- reading what the person pasted ---------- */
  function parseSpecText(text) {
    const lines = String(text).split(/\r?\n/).map((l) => l.trim()).filter(Boolean), fields = {}, unknown = [];
    const put = (k, v) => { v = squash(v); if (v && !(k in fields)) fields[k] = v; };
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i], same = line.match(/^([^:\t]{2,40}?)\s*(?::|\t+|\s{2,}|\s[-–—]\s)\s*(\S.*)$/);
      if (same && keyOf(same[1])) { put(keyOf(same[1]), same[2]); continue; }
      const k = keyOf(line.replace(/:$/, ''));
      if (k) {
        const vals = []; let j = i + 1;
        const isLabelLine = (l) => keyOf(l.replace(/:$/, '')) || (() => { const m = l.match(/^([^:\t]{2,40}?)\s*(?::|\t+|\s{2,}|\s[-–—]\s)\s*\S/); return m && keyOf(m[1]); })();
        while (j < lines.length && vals.length < 3 && !isLabelLine(lines[j])) { vals.push(lines[j]); j++; }
        if (vals.length) { put(k, vals.join(' ')); i = j - 1; continue; }
      }
      unknown.push(line);
    }
    return { fields, unknown };
  }

  function parseDelimited(text) {
    const first = text.split(/\r?\n/, 1)[0], d = first.includes('\t') && !first.includes(',') ? '\t' : ',';
    const rows = []; let row = [], cur = '', q = false;
    for (let i = 0; i < text.length; i++) {
      const c = text[i];
      if (q) { if (c === '"') { if (text[i + 1] === '"') { cur += '"'; i++; } else q = false; } else cur += c; }
      else if (c === '"') q = true;
      else if (c === d) { row.push(cur); cur = ''; }
      else if (c === '\n' || c === '\r') { if (c === '\r' && text[i + 1] === '\n') i++; row.push(cur); cur = ''; if (row.some((x) => x.trim() !== '')) rows.push(row); row = []; }
      else cur += c;
    }
    row.push(cur); if (row.some((x) => x.trim() !== '')) rows.push(row);
    return rows;
  }

  const detect = (text) => {
    const t = String(text).trim();
    if (/```/.test(t) || /^[\[{]/.test(t) || /\{\s*"[A-Za-z_]+"\s*:/.test(t)) return 'json';
    const head = t.split(/\r?\n/, 1)[0].toLowerCase();
    if (/(^|[,\t"])\s*model\s*([,\t"]|$)/.test(head) && /(^|[,\t"])\s*brand\s*([,\t"]|$)/.test(head)) return 'table';
    // a header row with a brand column and at least one brand-level column (units, SKUs, P&A ...) is a brand table
    const cols = head.split(/[,\t]/).map((x) => x.replace(/"/g, '').trim());
    if (cols.length > 1 && cols.some((c) => /^brand$/i.test(c)) && cols.some((c) => bkeyOf(c) && !keyOf(c))) return 'table';
    return 'text';
  };

  // Everything that comes back is a list of { id, brand, model, values, na, notes, rejected, unknown }
  /* ---------- reading an AI answer that is not quite valid JSON ----------
     AIs add chatter, curly quotes, trailing commas, comments, unquoted keys, several code blocks, or stop half way through a long answer.
     extractJson() finds every {...} / [...] block in the text, repairs the common slips, merges the blocks, and when an answer was cut off
     it keeps every complete item before the cut. It returns { values, repaired, cut } where values is a list of parsed blocks. */
  function repairJson(t) {
    let s = String(t);
    s = s.replace(/[\u201C\u201D\u201E\u201F]/g, '"').replace(/[\u2018\u2019]/g, "'");
    let out = '', inStr = false, q = '';
    for (let i = 0; i < s.length; i++) {
      const c = s[i], n = s[i + 1];
      if (inStr) {
        if (c === '\\') { out += c + (n || ''); i++; continue; }
        if (c === q) { inStr = false; out += '"'; continue; }
        if (c === '"' && q === "'") { out += '\\"'; continue; }
        if (c === '\n' || c === '\r' || c === '\t') { out += ' '; continue; }
        out += c; continue;
      }
      if (c === '"' || c === "'") { inStr = true; q = c; out += '"'; continue; }
      if (c === '/' && n === '/') { while (i < s.length && s[i] !== '\n') i++; continue; }
      if (c === '/' && n === '*') { const e = s.indexOf('*/', i + 2); i = e < 0 ? s.length : e + 1; continue; }
      out += c;
    }
    return out
      .replace(/,\s*([}\]])/g, '$1')                                                    // trailing commas
      .replace(/([{,]\s*)([A-Za-z_][A-Za-z0-9_ ]*?)(\s*:)/g, (m, a, k, b) => a + '"' + k.trim() + '"' + b) // unquoted keys
      .replace(/:\s*(?:NaN|undefined|None|N\/A|n\/a)\s*(?=[,}\]])/g, ': null')          // values that are not JSON
      .replace(/"\s*"(?=\s*[A-Za-z"{\[])/g, '"');
  }
  function tryParse(t) { try { return { v: JSON.parse(t) }; } catch (e) { /* try the repaired text */ } try { return { v: JSON.parse(repairJson(t)), repaired: true }; } catch (e) { return null; } }
  // Balanced {...} or [...] regions that start at or after `from`, string aware. An unbalanced start is returned with end = -1.
  function regionAt(s, i) {
    const open = s[i], close = open === '{' ? '}' : ']'; let d = 0, inStr = false, q = '';
    for (let j = i; j < s.length; j++) {
      const c = s[j];
      if (inStr) { if (c === '\\') { j++; continue; } if (c === q) inStr = false; continue; }
      if (c === '"' || c === '\u201C' || c === '\u201D') { inStr = true; q = c === '\u201C' ? '\u201D' : c; continue; }
      if (c === '{' || c === '[') d++;
      else if (c === '}' || c === ']') { d--; if (d === 0) return c === close ? j : -1; }
    }
    return -1;
  }
  function extractJson(text) {
    const s = String(text).replace(/```(?:json|JSON)?/g, ' ').replace(/\u00A0/g, ' '), values = []; let repaired = false, cut = 0;
    const salvage = (str) => {
      // The block never closes (the answer was cut off, or has a slip we cannot repair): keep each complete {...} item inside it.
      for (let i = 1; i < str.length; i++) {
        if (str[i] !== '{') continue; const e = regionAt(str, i); if (e < 0) continue;
        const r = tryParse(str.slice(i, e + 1)); if (r && r.v && typeof r.v === 'object') { values.push(r.v); repaired = true; i = e; }
      }
      cut++;
    };
    for (let i = 0; i < s.length; i++) {
      if (s[i] !== '{' && s[i] !== '[') continue;
      const e = regionAt(s, i);
      if (e < 0) { salvage(s.slice(i)); break; }
      const r = tryParse(s.slice(i, e + 1));
      if (r) { values.push(r.v); if (r.repaired) repaired = true; i = e; } else { salvage(s.slice(i, e + 1)); i = e; }
    }
    return { values, repaired, cut };
  }
  // Wrapper objects some AIs add: {"result": {...}}, {"data": [...]}, {"response": {"products": [...]}}
  function unwrap(v, depth) {
    if (!v || typeof v !== 'object' || Array.isArray(v) || (depth || 0) > 3) return v;
    if (v.brands || v.products || v.product || v.brand || v.model || v.id) return v;
    const ks = Object.keys(v).filter((k) => v[k] && typeof v[k] === 'object');
    return ks.length === 1 ? unwrap(v[ks[0]], (depth || 0) + 1) : v;
  }

  function readInput(text, ctx) {
    ctx = ctx || {};
    const kind = detect(text), out = { kind, recs: [], brandRecs: [], error: '' };
    const hasModelCol = (o) => Object.keys(o).some((k) => /^(model|id)$/i.test(k) || keyOf(k) === 'model');
    const brandish = (o) => o && typeof o === 'object' && !hasModelCol(o) && Object.keys(o).some((k) => bkeyOf(k) && !keyOf(k));
    const fromObject = (o) => {
      const fields = {}, extra = { na: [], empty: [] };
      Object.keys(o).forEach((rawKey) => {
        const v = o[rawKey], k = keyOf(rawKey) || (rawKey === 'id' ? 'id' : rawKey === 'na' || /^notpublished$/i.test(norm(rawKey)) ? 'na' : null);
        if (k === 'id') extra.id = String(v || ''); else if (k === 'na') extra.na = (Array.isArray(v) ? v : String(v || '').split(',')).map((x) => keyOf(String(x).trim()) || '').filter(Boolean);
        else if (k === 'brand' || k === 'model') extra[k] = EMPTY.test(squash(v)) ? '' : squash(v); else if (k) { fields[k] = v; if (v == null || (typeof v === 'string' && EMPTY.test(squash(v)))) extra.empty.push(/^fold[HWL]$/.test(k) ? 'fold' : k); }
      });
      const rec = toRecord(fields);
      return Object.assign(rec, { id: extra.id || '', brand: extra.brand || ctx.brand || '', model: extra.model || ctx.model || '', na: [...new Set(extra.na)], empty: [...new Set(extra.empty)], unknown: [] });
    };
    try {
      if (kind === 'json') {
        const ex = extractJson(text); if (!ex.values.length) throw new Error('no JSON found');
        let brandObjs = [], loose = [], prodObjs = [];
        ex.values.map((v) => unwrap(v)).forEach((j) => {
          if (Array.isArray(j)) loose.push(...j.map((x) => unwrap(x)));
          else if (j && typeof j === 'object' && (Array.isArray(j.brands) || Array.isArray(j.products))) { brandObjs.push(...(j.brands || [])); prodObjs.push(...(j.products || [])); }
          else if (j && typeof j === 'object' && j.product) loose.push(j.product);
          else if (j && typeof j === 'object') loose.push(j);
        });
        const bs = loose.filter(brandish); brandObjs.push(...bs); loose = loose.filter((o) => !brandish(o));
        out.brandRecs = brandObjs.filter((o) => o && typeof o === 'object').map(toBrandRecord);
        out.recs = [...prodObjs, ...loose].filter((o) => o && typeof o === 'object').map(fromObject);
        if (ex.cut) out.notice = 'The answer looks cut off, so only the complete items were read. Ask the AI to continue, then paste its next part under this one.';
        else if (ex.repaired) out.notice = 'The answer had small formatting slips (quotes, commas or comments). They were fixed automatically; check the values below.';
      } else if (kind === 'table') {
        const rows = parseDelimited(String(text).trim()), head = rows[0].map((h) => h.trim());
        const objs = rows.slice(1).map((r) => { const o = {}; head.forEach((h, i) => { if (h) o[h] = r[i]; }); return o; });
        const isBrandTable = !head.some((h) => /^(model|id)$/i.test(h) || keyOf(h) === 'model') && head.some((h) => bkeyOf(h) && !keyOf(h));
        if (isBrandTable) out.brandRecs = objs.map(toBrandRecord); else out.recs = objs.map(fromObject);
      } else {
        const p = parseSpecText(text), rec = toRecord(p.fields);
        out.recs = [Object.assign(rec, { id: '', brand: ctx.brand || squash(p.fields.brand || ''), model: ctx.model || squash(p.fields.model || ''), na: [], unknown: p.unknown })];
        if (!Object.keys(p.fields).length) out.error = 'No spec labels recognised. Each line should look like "Weight: 12.5 kg" or have the label on one line and the value on the next.';
      }
    } catch (e) { out.error = 'Could not read that: ' + e.message; }
    out.recs = out.recs.filter((r) => r.model || Object.keys(r.values).length);
    out.brandRecs = out.brandRecs.filter((r) => r.brand && (Object.keys(r.values).length || r.rejected.length));
    return out;
  }

  /* ---------- comparing with what is already saved ---------- */
  const isElectric = (p) => /e-bike|electric/i.test(p.category || '') || /electric/i.test(p.model || '') || !!(p.motor || p.batteryWh);
  const has = (v) => v != null && v !== '';
  const filled = (p, k) => (k === 'fold' ? !!(p.foldH && p.foldW && p.foldL) : k === 'priceGBP' ? has(p.priceGBP) || has(p.priceEUR) || has(p.priceUSD) : has(p[k]));
  const applicable = (p) => FIELDS.filter((f) => (!f.e || isElectric(p)) && !f.opt);
  const missingFor = (p) => applicable(p).filter((f) => !filled(p, f.k) && !(p.na || []).includes(f.k));
  const progress = (p) => { const a = applicable(p), done = a.filter((f) => filled(p, f.k) || (p.na || []).includes(f.k)).length; return { done, total: a.length, pct: Math.round((done / a.length) * 100) }; };
  const same = (a, b) => (typeof a === 'number' || typeof b === 'number' ? Math.abs(Number(a) - Number(b)) < 0.01 : norm(a) === norm(b));

  // Fields the AI was asked for but came back empty on (private makers publish few specs). Only fields that still count as missing.
  function emptyFor(rec) {
    if (!rec || rec.problem) return [];
    const ap = new Set(applicable(rec.match || Object.assign({}, rec.values, { category: rec.values && rec.values.category })).map((f) => f.k));
    return (rec.empty || []).filter((k) => ap.has(k) && !(rec.na || []).includes(k) && !(k in (rec.values || {})) && !(k === 'fold' && 'foldH' in (rec.values || {})) && (!rec.match || (!filled(rec.match, k) && !(rec.match.na || []).includes(k))));
  }
  function findExisting(rec, products, brands) {
    if (rec.id) { const p = products.find((x) => x.id === rec.id); if (p) return { p, how: 'id' }; }
    const nb = norm(rec.brand);
    let brand = (brands || []).find((b) => norm(b) === nb);
    if (!brand && nb.length >= 3) { const cand = (brands || []).filter((b) => norm(b).length >= 3 && (nb.includes(norm(b)) || norm(b).includes(nb))); if (cand.length === 1) brand = cand[0]; }
    brand = brand || rec.brand; const mk = norm(rec.model);
    const mine = products.filter((x) => norm(x.brand) === norm(brand));
    let p = mine.find((x) => norm(x.model) === mk); if (p) return { p, how: 'name', brand };
    const tok = (m) => String(m).toLowerCase().split(/[^a-z0-9]+/).filter((w) => w && !['with', 'the', 'and'].includes(w)), tk = tok(rec.model);
    const sub = (a, b) => a.length && a.every((w) => b.includes(w));
    const near = mine.filter((x) => mk.length >= 3 && (sub(tk, tok(x.model)) || sub(tok(x.model), tk)));
    if (near.length === 1) return { p: near[0], how: 'near', brand };
    return { p: null, how: '', brand };
  }

  // Rows for the preview: new = fills a blank, differs = would replace a value (off by default), same = already there
  function diffRecord(rec, existing) {
    const rows = [], cur = existing || {}, v = rec.values, doneFold = ['foldH', 'foldW', 'foldL'].every((k) => k in v);
    const show = (k, o) => (k === 'foldH' ? `${o.foldH || ''}` : String(o[k] == null ? '' : o[k]));
    const keys = Object.keys(v).filter((k) => !(doneFold && (k === 'foldW' || k === 'foldL')));
    keys.forEach((k) => {
      if (doneFold && k === 'foldH') {
        const c = ['foldH', 'foldW', 'foldL'].map((x) => cur[x]), n = ['foldH', 'foldW', 'foldL'].map((x) => v[x]);
        const fmt = (a) => (a.every((x) => x) ? `${a[0]} x ${a[1]} x ${a[2]} cm` : '');
        rows.push({ k: 'fold', keys: ['foldH', 'foldW', 'foldL'], label: 'Folded size (H x W x D)', cur: fmt(c), next: fmt(n), status: !fmt(c) ? 'new' : c.every((x, i) => same(x, n[i])) ? 'same' : 'differs' });
        return;
      }
      const c = cur[k], has = c != null && c !== '';
      rows.push({ k, keys: [k], label: LABEL[k] || k, cur: has ? show(k, cur) : '', next: String(v[k]), status: !has ? 'new' : same(c, v[k]) ? 'same' : 'differs' });
    });
    return rows;
  }

  /* ---------- the AI brief ---------- */
  const gbpTxt = (v) => '£' + Math.round(v).toLocaleString('en-GB');
  function knownFacts(p) {
    const b = [];
    if (p.priceGBP != null && p.priceGBP !== '') b.push('price ' + gbpTxt(p.priceGBP)); else if (p.priceEUR) b.push('price EUR ' + p.priceEUR); else if (p.priceUSD) b.push('price USD ' + p.priceUSD);
    if (p.line) b.push(p.line);
    if (p.weightKg) b.push(p.weightKg + ' kg'); if (p.gears) b.push(p.gears); if (p.wheelIn) b.push(p.wheelIn + ' in wheels'); if (p.category) b.push(p.category);
    return b.join(', ');
  }
  function buildBrief(items, opts) {
    opts = opts || {};
    const models = items.filter((x) => x.p), fresh = items.filter((x) => !x.p);
    const used = new Set(); models.forEach((x) => x.missing.forEach((f) => used.add(f.k)));
    if (fresh.length) FIELDS.forEach((f) => used.add(f.k));
    const guide = FIELDS.filter((f) => used.has(f.k)).map((f) => `- ${f.k}: ${f.l}. ${f.h}`).join('\n');
    const L = [];
    L.push('You are helping a UK bicycle retailer complete a competitor comparison sheet for folding bikes. Use a web search / browsing tool. Work through the items below one at a time.', '');
    L.push('RULES', '- Take values only from the manufacturer\'s own product page (UK edition and GBP when there is one). If that fails, use a large UK retailer and say so in notes.',
      '- Never guess, estimate or fill from memory. If you cannot find a value, use null.',
      '- Copy text values in the maker\'s own words, short. Numbers are plain numbers with no units or symbols.',
      '- If the page shows several variants, use the base model and name the variant in notes.',
      '- Put the exact page address you used in sourceUrl (must start with https://).', ...LINK_RULES, '- Only return the fields listed for each item. Do not change anything else.',
      '- Return ONLY valid JSON, nothing before or after it, in exactly this shape:', '',
      '{"products":[{"id":"<copy the id>","brand":"<brand>","model":"<model>","<field>":<value>,"sourceUrl":"https://...","notes":""}]}', '');
    if (models.length) {
      L.push('FIELD GUIDE (key: label. format)', guide, '', 'MODELS TO COMPLETE');
      models.forEach((x, i) => L.push(`${i + 1}. ${x.p.brand} ${x.p.model} (id: ${x.p.id})${x.p.sourceUrl || x.p.url ? ' | start here: ' + (x.p.sourceUrl || x.p.url) : ''}`,
        `   already known: ${knownFacts(x.p) || 'nothing yet'}`, `   missing: ${x.missing.map((f) => f.k).join(', ')}`));
    }
    if (fresh.length) {
      L.push('', models.length ? 'ALSO: NEW MODELS' : 'FIND MODELS', 'These brands have no models in the sheet yet. For each brand, find its main folding bike (and its main folding e-bike if it makes one), at most 2 per brand. Return them with "id":"" and as many of the fields in the guide as the page states.', '',
        'FIELD GUIDE (key: label. format)', guide, '', 'BRANDS');
      fresh.forEach((x, i) => L.push(`${i + 1}. ${x.brand}${x.website ? ' | ' + x.website : ''}`));
    }
    return L.join('\n');
  }

  const BKEY = ['units', 'revenueGBPm', 'skuCount', 'paSkus', 'paCategories', 'offers', 'figuresYear', 'hq', 'website', 'regionEMEA'];
  function buildBrandBrief(items) {
    const L = [], guide = BFIELDS.filter((f) => f.k !== 'sourceUrl').map((f) => `- ${f.k}: ${f.l}. ${f.h}`).join('\n');
    L.push('You are helping a UK bicycle retailer complete a competitor profile sheet for folding-bike and e-bike brands. Use a web search / browsing tool. Work through the brands below one at a time.', '',
      'RULES', '- Use the brand\'s own site, annual reports, filings or reputable trade press (BikeBiz, Cycling Industry News, Bike Europe, Bicycle Retailer). Prefer the most recent full year.',
      '- Never guess, estimate or fill from memory. If you cannot find a value, use null. Volumes (units) and revenue are often not published: null is the right answer then.',
      '- If a figure is the company\'s own claim rather than audited or reported, say so in notes and still give it.',
      '- Numbers are plain numbers with no units, symbols or commas. Revenue is in £ millions (convert and say how in notes). Give the year the figures are for in figuresYear.',
      '- sourceUrl is the exact page address you used (must start with https://). Only return the fields listed for each brand.',
      '- Return ONLY valid JSON, nothing before or after it, in exactly this shape:', '',
      '{"brands":[{"brand":"<brand>","<field>":<value>,"sourceUrl":"https://...","notes":""}]}', '', 'FIELD GUIDE (key: label. format)', guide, '', 'BRANDS');
    items.forEach((x, i) => L.push(`${i + 1}. ${x.brand}${x.website ? ' | ' + x.website : ''}`, `   already known: ${x.known || 'nothing yet'}`, `   missing: ${x.missing.join(', ')}`));
    return L.join('\n');
  }
  // Links are where AI answers most often go wrong: a wrong or outdated address quietly leads to a general list page with no specs.
  const LINK_RULES = [
    '- The link after "page:" (or "start here:") is where to start for that model. If it leads to a general list page, shows no specification table, or is for a different model or generation, find THIS model\'s own page on the maker\'s site, open its Specifications / Tech specs section, and give that page\'s exact address in sourceUrl.',
    '- Some makers put a number in the address that changes with the model generation. A wrong number sends you to the general list page: look for the model\'s name on that list and use the address of its own page.',
    '- Never give a category page, list page, search page or shop home page as sourceUrl. If no page for the model can be opened, use null and say why in notes.'
  ];
  /* ---------- ONE request for everything that is missing ----------
     input: { date, brands: [{ brand, website, known, keys[] }], models: [{ p, missing[] }], fresh: [{ brand, website }] }
     The answer rules come first AND last (long prompts lose the middle), every key is spelled out per item, and a worked example
     shows the exact shape. The reader (extractJson) copes with a long answer that is split over several replies. */
  function buildMasterBrief(input) {
    input = input || {}; const brands = input.brands || [], models = (input.models || []).filter((x) => x.p), fresh = input.fresh || [];
    const date = input.date || new Date().toISOString().slice(0, 10), L = [];
    const usedB = new Set(), usedM = new Set(); brands.forEach((b) => b.keys.forEach((k) => usedB.add(k))); models.forEach((x) => x.missing.forEach((f) => usedM.add(f.k)));
    if (fresh.length) FIELDS.forEach((f) => usedM.add(f.k));
    const total = brands.length + models.length + fresh.length;
    const CONTRACT = [
      'Reply with ONE JSON object and nothing else: no introduction, no explanation, no markdown, no code fences.',
      'The object has exactly two keys: "brands" (a list) and "products" (a list). Use an empty list if there is nothing for it.',
      'Use straight double quotes (") for every key and every text value. No curly quotes, no trailing commas, no comments.',
      'Numbers are bare numbers: 12.5 (not "12.5 kg"), 1809 (not "£1,809" or "1,809"). No units, symbols or thousands separators.',
      'A value you could not find is null. Never write "N/A", "unknown", "TBC", "-" or an empty string.',
      'Text values are short, in the maker\'s own words, one line, under 120 characters.',
      'Use only the keys listed for that item. Do not add other keys. Copy "brand", "model" and "id" exactly as written below.',
      'Every item below appears exactly once in your answer, even if all its values are null. Do not skip, merge or reorder items.',
      'Each item gets "sourceUrl": the exact page you took its values from (starts with https://), or null.',
      'Anything else you want to tell us goes in that item\'s "notes" (short). Never outside the JSON.'
    ];
    L.push('TASK', `You are a research assistant completing a competitor database for a UK folding-bike retailer. Today is ${date}. Below are ${brands.length} brand${brands.length === 1 ? '' : 's'}, ${models.length} model${models.length === 1 ? '' : 's'}${fresh.length ? ` and ${fresh.length} brand${fresh.length === 1 ? '' : 's'} with no models yet` : ''} (${total} items). For each, find only the missing values listed, using web search, then answer in the format below. Work through the items in order.`, '',
      'ANSWER FORMAT (a program reads your answer, so follow every line)', ...CONTRACT.map((x, i) => `${i + 1}. ${x}`), '',
      'HOW TO FIND VALUES',
      '- Models: the maker\'s own product page first (UK site, prices in GBP incl. VAT). If that fails, a large UK retailer, and say so in notes.', ...LINK_RULES,
      '- Brands: the brand\'s own site, annual reports or filings, then trade press (BikeBiz, Cycling Industry News, Bike Europe). Use the latest full year and put it in figuresYear.',
      '- Never guess, estimate or answer from memory. Many makers (private companies especially) publish only 10 to 15 of these specs, and sales and revenue are often unpublished. null is the right and expected answer then. Do not keep searching: check the maker\'s page and one retailer, then move on.',
      '- Spend your effort on the headline keys (price, weight, fold size, wheel size, gears, material, launch, colours, handlebars), fit and warranty keys, and the electric keys. Component keys (frame, fork, contact points, drivetrain, wheels, brakes) are usually only on a full spec table: null if the page does not list them.',
      '- A company\'s own claim is allowed: say "company claim" in notes.',
      '- Several variants on one page: use the base model and name the variant in notes. If only EUR or USD is shown, use priceEUR / priceUSD and leave priceGBP null.',
      '- Fold size: give foldH, foldW and foldL in cm (three separate numbers). Revenue in GBP millions. Battery in Wh (volts x amp-hours if only those are given).',
      '- For a model, if its page exists but clearly does not state a field, put that key in a list "na" for the item (for example "na":["rollerWheels"]) and leave the field out. Use null only when you could not find the page.', '');
    L.push('KEYS AND FORMATS');
    if (usedB.size) L.push('Brand keys:', ...BFIELDS.filter((f) => usedB.has(f.k) && f.k !== 'sourceUrl').map((f) => `- ${f.k}: ${f.l}. ${f.h}`));
    if (usedM.size) L.push('Model keys:', ...FIELDS.filter((f) => usedM.has(f.k)).map((f) => `- ${f.k}: ${f.l}. ${f.h}`), '- na: list of keys the maker does not publish');
    L.push('', 'EXAMPLE OF THE SHAPE (invented values, do not copy them)',
      '{"brands":[{"brand":"Example Bikes","units":12000,"figuresYear":2024,"hq":"Leeds, UK","sourceUrl":"https://example.com/about","notes":"company claim"}],',
      ' "products":[{"id":"abc123","brand":"Example Bikes","model":"Fold 8","priceGBP":899,"weightKg":12.8,"foldH":62,"foldW":55,"foldL":28,"gears":"8-speed","na":["lighting"],"sourceUrl":"https://example.com/fold-8","notes":""}]}', '');
    if (brands.length) {
      L.push(`PART 1. BRANDS (${brands.length})`, 'For each brand return an object with "brand" plus only its missing keys.');
      brands.forEach((b, i) => L.push(`B${i + 1}. ${b.brand}${b.website ? ' | ' + b.website : ''} | known: ${b.known || 'nothing yet'} | keys: ${b.keys.join(', ')}`));
      L.push('');
    }
    if (models.length) {
      L.push(`PART 2. MODELS WE ALREADY TRACK (${models.length})`, 'For each model return an object with "id", "brand", "model" plus only its missing keys.');
      models.forEach((x, i) => L.push(`M${i + 1}. ${x.p.brand} | ${x.p.model} | id: ${x.p.id}${x.p.sourceUrl || x.p.url ? ' | start here: ' + (x.p.sourceUrl || x.p.url) : ''} | known: ${knownFacts(x.p) || 'nothing yet'} | keys: ${x.missing.map((f) => (f.k === 'fold' ? 'foldH, foldW, foldL' : f.k)).join(', ')}`));
      L.push('');
    }
    if (fresh.length) {
      L.push(`PART 3. BRANDS WITH NO MODELS YET (${fresh.length})`, 'For each brand add to "products": its main folding bike and, if it makes one, its main folding e-bike (at most 2 per brand). Use "id":"" and fill as many model keys as the page states.');
      fresh.forEach((x, i) => L.push(`N${i + 1}. ${x.brand}${x.website ? ' | ' + x.website : ''}`));
      L.push('');
    }
    L.push('IF THE ANSWER IS TOO LONG FOR ONE REPLY',
      'Finish the item you are on, close every bracket so the JSON is valid, and write on a new line: CONTINUE FROM <the item number, e.g. M14>. When I reply "continue", send the next items in exactly the same format (one JSON object, same two keys).', '',
      'BEFORE YOU REPLY, CHECK', '- One valid JSON object, nothing before or after it (apart from the CONTINUE line if needed).', '- All numbers bare, all unknowns null, straight quotes, no trailing commas.', `- All ${total} items present, in order, with the exact names and ids.`);
    return L.join('\n');
  }
  const api = { emptyFor, buildMasterBrief, extractJson, repairJson, BFIELDS, BKEY, bkeyOf, toBrandRecord, diffBrand, buildBrandBrief, FIELDS, LABEL, ALIASES, keyOf, coerce, parseFold, parseSpecText, parseDelimited, detect, readInput, toRecord, isElectric, filled, applicable, missingFor, progress, findExisting, diffRecord, buildBrief, knownFacts };

  /* ===================================================================  PAGE  ===================================================================
     v3.11: one brand at a time, in three steps on one card:
       1. What is missing  - brand facts and model specs still empty, each one clickable
       2. Get the details  - read a product page automatically, ask an AI (copy, or open it with the request filled in), paste text or a file, or type it in
       3. Check and save   - every value is checked (units, formats, links); new values are ticked, replacements are not, problems are listed with the reason */
  api.mount = function (X) {
    const { S, api: call, RENDER, mkView, mkNav, go, C } = X, { $, esc, toast } = C;
    const today = () => new Date().toISOString().slice(0, 10);
    const ui = { text: '', model: '', modelSel: '', imp: null, naEmpty: true, scope: 'all', bb: '', size: 8, page: 0, wb: '', allFacts: false, method: 'ai', url: '', fetching: false, fetchMsg: '', open: new Set(), aiMode: 'gaps', recheckRead: false, pageImage: '', usePic: true, rc: { results: {}, running: false, done: 0, total: 0, off: {}, failed: [] } };
    const STALE = 90, age = (d) => (d ? Math.floor((Date.now() - Date.parse(d)) / 864e5) : Infinity), stale = (p) => p.status !== 'discontinued' && age(p.lastVerified) > STALE, disc = (p) => p.status === 'discontinued';
    const pageOf = (p) => [p.url, p.sourceUrl].find((u) => /^https:\/\//i.test(String(u || ''))) || '';
    const fmtD = (d) => (d ? new Date(d + (d.length === 10 ? 'T12:00:00' : '')).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : 'never');
    const thumb = (p, cls) => { const m = X.modelPic(p); return m ? `<img class="${cls}" src="${esc(m)}" alt="" loading="lazy">` : `<span class="${cls} empty" aria-hidden="true"></span>`; };
    try { const m = localStorage.getItem('cih_cl_method'); if (['fetch', 'ai', 'paste', 'type'].includes(m)) ui.method = m; } catch (e) { /* private mode */ }
    const root = mkView('collect', ''); mkNav('collect', 'Collect data', 'sources');
    const us = () => X.usName();
    const rank = (p) => (p.brand === us() ? 0 : (S.brands[p.brand] || {}).watch ? 1 : 2);
    const sorted = () => S.products.slice().sort((a, b) => rank(a) - rank(b) || a.brand.localeCompare(b.brand) || a.model.localeCompare(b.model));
    const bar = (pct) => `<div class="cl-bar" role="img" aria-label="${pct}% complete"><i style="width:${pct}%"></i></div>`;
    const pl = (n, one, many) => `${n} ${n === 1 ? one : many || one + 's'}`;
    const METHODS = [['fetch', 'Read a product page', 'Paste a link; the specs are read from the page for you'], ['ai', 'Ask an AI', 'Best for company facts and whole ranges'], ['paste', 'Paste text or a file', 'A spec table, CSV rows or a saved AI answer'], ['type', 'Type it in', 'Only the empty fields are shown']];

    function skeleton() {
      root.innerHTML = `<div class="head"><div><h2>Collect data</h2><div class="sub">Pick a brand, see what is missing, then get it from a product page, an AI or by typing it. Every value is checked before it is saved, and nothing you already have is replaced unless you tick it.</div></div><div class="source-actions"><button type="button" class="imagebtn" id="clBulkBtn">Many brands at once</button></div></div>
        <div id="clOverview"></div><div id="clRc"></div><div id="clLinkRes"></div><div id="clWork"></div><datalist id="clShops">${['Evans Cycles', 'Halfords', 'Cycle Republic', 'Tredz', 'Sigma Sports', 'Wiggle', 'Leisure Lakes', 'Rutland Cycling', 'Mike\'s Bikes', 'Brompton Junction', 'Amazon UK'].map((x) => `<option value="${x}">`).join('')}</datalist>
        <details class="panel cl-bulk" id="clBulk"><summary><strong>Many brands at once</strong> <span class="muted">spreadsheets and bulk AI requests</span></summary>
          <div class="sub">Download an Excel workbook (or a CSV) with every brand and model, fill in what you know, then choose it here. Type “Not published” where a maker does not publish a value. The check-and-save step opens in the brand card above, so nothing is saved until you have looked at it.</div>
          <div class="source-actions"><button type="button" class="imagebtn" id="clXlsx" title="One Excel file with every model and brand. Fill in the blanks, then choose it again here.">Download Excel workbook</button><button type="button" class="imagebtn" id="clTplM">Download models to fill in</button><button type="button" class="imagebtn" id="clTplB">Download brands to fill in</button><button type="button" class="imagebtn" id="clPick">Choose a filled-in file</button><input type="file" id="clFile" accept=".csv,.xlsx,.json,.txt,.tsv,text/*,application/json,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" hidden></div>
          <div id="clBriefBox"></div></details>`;
      root.dataset.ready = '1';
    }
    // Excel workbook (made by the Download Excel workbook button): read here in the browser, then previewed like any other import.
    async function loadWorkbook(f) {
      try {
        const r = CIEXCEL.recordsFromSheets(await CIEXCEL.readFile(f), api);
        if (!r.products.length && !r.brands.length) { toast('No models or brands with values were found in that workbook'); return; }
        ui.text = r.text; setMethod('paste', true); const t = $('#clText', root); if (t) t.value = ui.text; readNow(); scrollToPreview();
        toast(`Read ${pl(r.products.length, 'model')} and ${pl(r.brands.length, 'brand')} from the workbook${r.warnings.length ? '. ' + r.warnings[0] : ''}`);
      } catch (e) { toast('Could not read that workbook: ' + e.message); }
    }
    async function downloadWorkbook() {
      try {
        toast('Making the workbook…');
        await CIEXCEL.download([CIEXCEL.modelSheet(S.products, C.brands, api), CIEXCEL.brandSheet(C.brands, X.brandNow, api), CIEXCEL.readmeSheet(api)], `brompton-enemies-data-${today()}.xlsx`);
        toast('Workbook downloaded. Fill in the blanks, then choose it again with “Choose a filled-in file”.');
      } catch (e) { toast('Could not make the workbook: ' + e.message); }
    }
    async function loadFile(f) { if (/\.xlsx$/i.test(f.name)) return loadWorkbook(f); ui.text = await f.text(); setMethod('paste', true); const t = $('#clText', root); if (t) t.value = ui.text; readNow(); scrollToPreview(); }
    const scrollToPreview = () => { const pv = $('#clPreview', root); if (pv && pv.firstElementChild) pv.scrollIntoView({ behavior: 'smooth', block: 'start' }); };

    /* ----- step 3: check and save ----- */
    function readNow(ctxModel) {
      const ta = $('#clText', root); if (ta) ui.text = ta.value; if (ctxModel == null) ui.pageImage = '';
      const sel = ui.modelSel, typed = (($('#clModel', root) || {}).value || '').trim();
      ui.model = ctxModel != null ? ctxModel : sel && sel !== '__new' && sel !== '__auto' ? sel : sel === '__new' ? typed : '';
      if (!ui.text.trim()) { ui.imp = null; return renderPreview(); }
      const r = readInput(ui.text, { brand: ui.wb || '', model: ui.model });
      ui.recheckRead = ui.method === 'ai' && ui.aiMode === 'recheck'; const rcOn = (x) => x.status === 'new' || (ui.recheckRead && x.status === 'differs');
      r.recs.forEach((rec) => {
        const m = findExisting(rec, S.products, C.brands); rec.brand = m.brand || rec.brand; rec.match = m.p; rec.how = m.how;
        rec.rows = diffRecord(rec, m.p); rec.rows.forEach((x) => { x.on = rcOn(x); });
        rec.disc = !!(m.p && !disc(m.p) && /discontinued|no longer (sold|available|made)|not (sold|available) any ?more/i.test(String(rec.values.notes || ''))); rec.discOn = rec.disc;
        rec.problem = !rec.brand ? 'No brand found: every model in the answer needs a brand.' : !rec.model && !m.p ? 'Which model is this? Choose it in “This is for” above, then check again.' : '';
      });
      (r.brandRecs || []).forEach((rec) => {
        const nm = C.brands.find((b) => norm(b) === norm(rec.brand)); rec.exists = !!nm; rec.brand = nm || rec.brand;
        rec.rows = diffBrand(rec, nm ? X.brandNow(nm) : {}); rec.rows.forEach((x) => { x.on = rcOn(x) || !nm; });
        // The year belongs to the volume/revenue figures. If those would not be replaced, do not stamp the old figure with the new year.
        const stale = rec.rows.some((x) => (x.k === 'units' || x.k === 'revenueGBPm') && x.status === 'differs' && !x.on), yr = rec.rows.find((x) => x.k === 'figuresYear');
        if (stale && yr && yr.status !== 'same') { yr.on = false; yr.hint = 'Left off: it would label the figure you already have with a different year. Tick bikes sold per year / revenue as well to use it.'; }
      });
      ui.imp = r; renderPreview(); if (r.notice) toast(r.notice);
    }
    const emptyKeys = (rec) => (ui.naEmpty ? emptyFor(rec) : []);
    X.missingKeys = (p) => new Set(missingFor(p).map((f) => f.k));
    const nConfirm = () => (ui.imp && ui.recheckRead ? ui.imp.recs.filter((r) => r.match && !r.problem).length + (ui.imp.brandRecs || []).filter((r) => r.exists).length : 0);
    function nChosen() { return ui.imp ? ui.imp.recs.filter((r) => r.disc && r.discOn).length + (ui.imp.brandRecs || []).reduce((n, r) => n + r.rows.filter((x) => x.on && x.k !== 'sourceUrl').length + (r.exists ? 0 : 1), 0) + ui.imp.recs.reduce((n, r) => n + (r.problem ? 0 : r.rows.filter((x) => x.on).length) + (r.problem ? 0 : r.na.length || emptyKeys(r).length ? 1 : 0), 0) : 0; }
    const stTag = (x) => (x.status === 'new' ? '<span class="cl-st-new">New</span>' : '<span class="cl-st-diff" title="You already have a different value. Tick to replace it.">Replaces</span>');
    function recTable(rows, attr, labels) {
      const body = rows.filter((x) => x.status !== 'same').map((x) => `<tr class="${x.on ? '' : 'off'}"><td class="cl-ck"><input type="checkbox" ${attr}="${x.i}" data-k="${esc(x.k)}"${x.on ? ' checked' : ''} aria-label="Use ${esc(x.label)}"></td><td>${esc(x.label)}${x.hint ? `<div class="muted cl-hint">${esc(x.hint)}</div>` : ''}</td><td class="muted">${esc(x.cur) || '—'}</td><td class="cl-next">${esc(x.next)}</td><td>${stTag(x)}</td></tr>`).join('');
      const bad = labels.rejected.map((x) => `<tr class="cl-badrow"><td class="cl-ck"><span aria-hidden="true">✕</span></td><td>${esc(labels.L[x.key] || x.key)}</td><td colspan="2"><span class="cl-raw">“${esc(x.raw)}”</span></td><td><span class="cl-st-bad">${esc(x.why)}</span></td></tr>`).join('');
      return body || bad ? `<div class="tbl-wrap"><table class="pm-table cl-table"><thead><tr><th class="cl-ck"></th><th>Field</th><th>Now</th><th>Checked value</th><th>Result</th></tr></thead><tbody>${body}${bad}</tbody></table></div>` : '<div class="muted">Nothing new here: every value matches what is already saved.</div>';
    }
    function renderPreview() {
      const box = $('#clPreview', root); if (!box) return;
      const r = ui.imp; if (!r) { box.innerHTML = ''; return; }
      if (r.error || (!r.recs.length && !(r.brandRecs || []).length)) { box.innerHTML = `<div class="cl-sec cl-check"><div class="cl-sec-h"><span class="cl-num">3</span><h3>Check and save</h3></div><div class="cl-warn"><strong>Nothing could be read.</strong> ${esc(r.error || 'No models or values were found in that text.')}</div></div>`; return; }
      const all = [...r.recs, ...(r.brandRecs || [])], nNew = all.reduce((n, x) => n + x.rows.filter((y) => y.status === 'new').length, 0), nDiff = all.reduce((n, x) => n + x.rows.filter((y) => y.status === 'differs').length, 0), nBad = all.reduce((n, x) => n + x.rejected.length, 0), nSame = all.reduce((n, x) => n + x.rows.filter((y) => y.status === 'same').length, 0);
      const kindTxt = { json: 'an AI answer (JSON)', table: 'spreadsheet rows', text: 'spec text' }[r.kind];
      const recs = r.recs.map((rec, i) => {
        rec.rows.forEach((x) => { x.i = i; });
        const tag = rec.match ? `<span class="cl-tag">${rec.how === 'near' ? 'Matched to an existing model by name' : 'Existing model'}</span>` : '<span class="cl-tag new">New model: it will be added</span>';
        return `<div class="cl-rec"><div class="cl-rec-h"><h4>${esc(rec.brand || '?')} ${esc(rec.match ? rec.match.model : rec.model || '?')}</h4>${tag}${rec.na.length + emptyKeys(rec).length ? `<span class="muted">${rec.na.length + emptyKeys(rec).length} marked not published</span>` : ''}</div>
          ${rec.disc ? `<label class="cl-picoffer"><input type="checkbox" data-discr="${i}"${rec.discOn ? ' checked' : ''}><span><strong>Mark as discontinued.</strong> The answer says: “${esc(String(rec.values.notes).slice(0, 160))}”</span></label>` : ''}
          ${rec.problem ? `<div class="cl-warn">${esc(rec.problem)}</div>` : recTable(rec.rows, 'data-r', { rejected: rec.rejected, L: LABEL })}
          ${rec.notes.length ? `<div class="sub cl-conv">Converted: ${esc(rec.notes.join('; '))}</div>` : ''}
          ${rec.unknown && rec.unknown.length ? `<details class="gaps"><summary>${pl(rec.unknown.length, 'line was', 'lines were')} not recognised as a spec</summary><div class="sub">${rec.unknown.slice(0, 40).map(esc).join('<br>')}</div></details>` : ''}</div>`;
      }).join('');
      const brs = (r.brandRecs || []).map((rec, i) => {
        rec.rows.forEach((x) => { x.i = i; });
        return `<div class="cl-rec"><div class="cl-rec-h"><h4>${esc(rec.brand)} <span class="muted">company facts</span></h4>${rec.exists ? '<span class="cl-tag">Existing competitor</span>' : '<span class="cl-tag new">New competitor: it will be added, with news sources</span>'}</div>${recTable(rec.rows, 'data-br', { rejected: rec.rejected, L: BLABEL })}</div>`;
      }).join('');
      const n = nChosen();
      box.innerHTML = `<div class="cl-sec cl-check"><div class="cl-sec-h"><span class="cl-num">3</span><div><h3>Check and save</h3><div class="sub">Read as ${kindTxt}. ${ui.recheckRead ? 'This is a re-check: new values and values that have changed are ticked. Everything in the answer is marked verified today when you save.' : 'New values are ticked; values that would replace what you have are not.'}</div></div></div>
        <div class="cl-sum"><span class="ok">${nNew} new</span>${nDiff ? `<span class="warn">${nDiff} would replace</span>` : ''}${nBad ? `<span class="bad">${nBad} could not be used</span>` : ''}${nSame ? `<span class="muted">${nSame} already saved</span>` : ''}</div>
        ${recs}${brs}
        <div class="cl-savebar">${picRow()}${ui.imp && ui.imp.recs.some((r) => emptyFor(Object.assign({}, r, { empty: r.empty })).length) ? `<label class="chk cl-naempty" title="Many makers do not publish every spec. Ticked: values the AI could not find stop showing as missing. You can still add them later."><input type="checkbox" id="clNaEmpty"${ui.naEmpty ? ' checked' : ''}> Mark the ${ui.imp.recs.reduce((n, r) => n + emptyFor(r).length, 0)} values the AI could not find as “not published”</label>` : ''}<button type="button" class="primary" id="clApply"${n || nConfirm() ? '' : ' disabled'}>${saveLabel(n)}</button><button type="button" class="imagebtn" id="clClear">Discard</button><span class="sub">AI answers and web pages can be wrong: glance down the “Checked value” column before saving.</span></div></div>`;
    }
    const saveLabel = (n) => (ui.recheckRead ? (n ? `Save ${pl(n, 'change')} and mark as verified` : 'Mark as verified today') : `Save ${pl(n, 'value')}`);
    // A picture found when reading a product page: offered for the model it belongs to.
    function picRow() {
      if (!ui.pageImage || !ui.imp || ui.imp.recs.length !== 1) return '';
      const rec = ui.imp.recs[0], has = rec.match && X.modelPic(rec.match);
      return `<label class="cl-picoffer"><input type="checkbox" id="clUsePic"${ui.usePic ? ' checked' : ''}><img src="/api/brand-photos?src=${encodeURIComponent(ui.pageImage)}" alt="" loading="lazy"><span>${has ? 'Replace the model\'s picture with the one on the page' : 'Use the picture on the page as the model\'s picture'}</span></label>`;
    }
    async function apply() {
      const list = [], bups = {}, news = []; let nb = 0;
      ui.imp.recs.forEach((rec) => {
        if (rec.problem) return;
        const o = { brand: rec.brand, model: rec.match ? rec.match.model : rec.model }; if (rec.match) o.id = rec.match.id;
        let n = 0; rec.rows.filter((x) => x.on).forEach((x) => x.keys.forEach((k) => { o[k] = rec.values[k]; n++; }));
        const base = rec.match ? (rec.match.na || []) : [], na = [...new Set([...base, ...rec.na, ...emptyKeys(rec)])].filter((k) => !(k in o) && !(k === 'fold' && 'foldH' in o));
        if (na.length !== base.length || na.some((k) => !base.includes(k))) { o.na = na; n++; }
        if (rec.disc && rec.discOn) { o.status = 'discontinued'; n++; }
        if (n || (ui.recheckRead && rec.match)) { o.lastVerified = today(); list.push(o); }
      });
      (ui.imp.brandRecs || []).forEach((rec) => {
        const f = {}, on = rec.rows.filter((x) => x.on);
        if (!on.length && rec.exists) { if (ui.recheckRead) { bups[rec.brand] = { lastVerified: today() }; nb++; } return; }
        if (!rec.exists) news.push(rec);
        let regions = null;
        on.forEach((x) => {
          const v = rec.values[x.k];
          if (/^region/.test(x.k)) { regions = regions || X.brandNow(rec.brand).regionsObj || {}; regions[x.k.slice(6)] = v; }
          else if (x.k === 'sourceUrl') { const cur = (X.brandNow(rec.brand).sourcesList || []); f.sources = [...new Set([...cur, v])].join('\n'); }
          else f[x.k] = v;
        });
        if (regions) f.regions = regions;
        if (rec.note) f.dataNote = [X.brandNow(rec.brand).dataNote || '', rec.note].filter(Boolean).join(' ').slice(0, 1200);
        if (Object.keys(f).length) { f.lastVerified = today(); bups[rec.brand] = f; nb++; }
      });
      const pic = ui.pageImage && ui.usePic && ui.imp.recs.length === 1 && !ui.imp.recs[0].problem ? ui.pageImage : '', picRec = pic ? ui.imp.recs[0] : null;
      if (!list.length && !nb && !news.length && !pic) return toast('Nothing ticked');
      const btn = $('#clApply', root); if (btn) { btn.disabled = true; btn.textContent = 'Saving…'; }
      try {
        for (const rec of news) { const w = (rec.rows.find((x) => x.k === 'website') || {}).on ? rec.values.website : ''; const r0 = await call('POST', '/api/brands', { addCompetitor: { name: rec.brand, category: 'Folding bike', website: w || '', createSources: true } }); X.setBrandData(r0); }
        if (news.length) X.applyBrands();
        const msg = [];
        if (list.length) { const r = await call('POST', '/api/products', { products: list, via: ui.recheckRead ? 'ai-check' : 'collect', lenient: true }); S.products = r.products; msg.push(`${pl(r.added, 'model')} added, ${r.updated} updated`); const sk = [...new Set((r.dropped || []).flatMap((d) => d.fields))]; if (sk.length) msg.push(`skipped values in a format that could not be accepted: ${sk.join(', ')}`); }
        if (nb) { const r = await call('POST', '/api/brands', { updates: bups, via: ui.recheckRead ? 'ai-check' : 'collect' }); X.setBrandData(r); X.applyBrands(); msg.push(`${pl(nb, 'brand')} updated`); }
        if (news.length) msg.push(pl(news.length, 'new competitor'));
        if (pic) { const m = picRec.match || S.products.find((p) => p.brand === picRec.brand && p.model.toLowerCase() === String(picRec.model || '').toLowerCase()); if (m) { try { await X.autoPicture(m.id, pic); msg.push('picture saved'); } catch (err) { msg.push('the picture could not be saved (' + err.message + ')'); } } }
        ui.pageImage = '';
        toast(msg.join(', ')); ui.done = { models: list.length, brands: nb, fresh: news.length };
        ui.imp = null; ui.text = ''; const t = $('#clText', root); if (t) t.value = ''; renderList(); renderBrief(); showDone();
      } catch (e) { toast('Not saved: ' + e.message); if (btn) { btn.disabled = false; btn.textContent = `Save ${pl(nChosen(), 'value')}`; } }
    }
    // After a save: say where the data now shows up, so the person can see the link between features
    function showDone() {
      const d = ui.done; if (!d) return; const box = $('#clPreview', root); if (!box) return;
      box.innerHTML = `<div class="cl-sec cl-check cl-done"><div class="cl-sec-h"><span class="cl-num ok">✓</span><div><h3>Saved</h3><div class="sub">One save, used everywhere. It now shows in:</div></div></div><div class="cl-links">
        ${d.models ? '<button type="button" class="imagebtn" data-go="matrix">Product Comparison</button><button type="button" class="imagebtn" data-go="insights" data-itab-go="chart">Insights › Charts</button>' : ''}
        ${d.brands ? '<button type="button" class="imagebtn" data-go="insights" data-itab-go="portfolio">Insights › Portfolio</button><button type="button" class="imagebtn" data-go="insights" data-itab-go="markets">Insights › Markets map</button><button type="button" class="imagebtn" data-go="competitors">Competitor profiles</button>' : ''}
        ${d.fresh ? '<button type="button" class="imagebtn" data-go="news">News (new sources start on the next scan)</button>' : ''}</div></div>`;
      ui.done = null;
    }

    /* ----- brand facts and model specs ----- */
    const FACT_KEYS = ['units', 'figuresYear', 'revenueGBPm', 'skuCount', 'paSkus', 'paCategories', 'offers', 'hq', 'founded', 'employees', 'ownership', 'website', 'regions'];
    const REGION_KEYS = ['regionUS', 'regionEMEA', 'regionAPAC', 'regionCHINA'];
    const FACT_GROUPS = [['Size and volume', ['units', 'figuresYear', 'revenueGBPm', 'skuCount']], ['Accessories (P&A)', ['paSkus', 'paCategories']], ['What it sells', ['offers']], ['Where it sells', ['regions']], ['Company', ['hq', 'founded', 'employees', 'ownership', 'website']]];
    const FACT_LABEL = Object.assign({}, BLABEL, { regions: 'Countries it sells in', offers: 'What it sells' });
    const SHORT = new Set(['units', 'figuresYear', 'revenueGBPm', 'skuCount', 'paSkus', 'founded', 'employees', 'priceGBP', 'priceEUR', 'priceUSD', 'weightKg', 'wheelIn', 'gears', 'launch', 'maxLoadKg', 'batteryWh', 'rangeKm']);
    const OFFER_LIST = ['Folding bike', 'Folding e-bike', 'E-bike', 'Cargo e-bike', 'Accessories', 'Spare parts'];
    function factState(b) {
      const n = X.brandNow(b), na = n.na || [];
      const val = (k) => (k === 'regions' ? REGION_KEYS.some((r) => (n[r] || '') !== '') : n[k] != null && n[k] !== '');
      const missing = FACT_KEYS.filter((k) => !val(k) && !na.includes(k));
      return { n, na, val, missing, pct: Math.round(((FACT_KEYS.length - missing.length) / FACT_KEYS.length) * 100) };
    }
    function brandProgress(b) {
      const f = factState(b), ms = S.products.filter((p) => p.brand === b && !disc(p)); let d = 0, t = 0;
      ms.forEach((p) => { const g = progress(p); d += g.done; t += g.total; });
      return { facts: f, models: ms.length, specs: t ? Math.round((d / t) * 100) : null, gaps: f.missing.length + ms.reduce((a, p) => a + missingFor(p).length, 0) };
    }
    const tier = (b) => (b === us() ? 0 : (S.brands[b] || {}).watch ? 1 : 2);
    const rankBrands = () => C.brands.slice().sort((a, b) => tier(a) - tier(b) || brandProgress(b).gaps - brandProgress(a).gaps || a.localeCompare(b));
    const miniBar = (label, pct) => `<div class="cl-mini"><span>${label}</span>${pct == null ? '<em class="muted">no models yet</em>' : `${bar(pct)}<b>${pct}%</b>`}</div>`;

    function renderOverview() {
      const box = $('#clOverview', root); if (!box) return;
      const all = C.brands.map((b) => ({ b, p: brandProgress(b) })), avgFacts = all.length ? Math.round(all.reduce((a, x) => a + x.p.facts.pct, 0) / all.length) : 0;
      const tot = S.products.reduce((a, p) => { const g = progress(p); return [a[0] + g.done, a[1] + g.total]; }, [0, 0]), specs = tot[1] ? Math.round((tot[0] / tot[1]) * 100) : 0;
      const noModels = all.filter((x) => !x.p.models).length, start = rankBrands().filter((b) => brandProgress(b).gaps).slice(0, 6);
      const old = S.products.filter(stale), oldLinked = old.filter(pageOf), nPend = Object.values(ui.rc.results).filter((r) => (r.status === 'changed' || r.status === 'new' || r.status === 'gone') && S.products.some((p) => p.id === r.id && !disc(p))).length;
      box.innerHTML = `<div class="cl-stats"><div><span>Brand facts filled</span><b>${avgFacts}%</b></div><div><span>Model specs filled</span><b>${specs}%</b></div><div><span>Brands with no models</span><b>${noModels} <small>of ${all.length}</small></b></div><div><span>Models tracked</span><b>${S.products.length}</b></div><div><span>Specs checked in the last ${STALE} days</span><b>${S.products.length - old.length} <small>of ${S.products.length}</small></b></div>
        <div class="cl-stat-act">${oldLinked.length ? `<button type="button" class="imagebtn" id="clRcStale" title="Re-read the product page of every model not verified for ${STALE} days. Changes wait for you to approve them.">Re-check ${pl(oldLinked.length, 'out-of-date model')}</button>` : `<span class="ok-badge" title="Every model with a product link was verified in the last ${STALE} days">✓ Every model is up to date</span>`}${nPend && !ui.rc.running ? `<button type="button" class="linkbtn" id="clRcShow">${pl(nPend, 'model has', 'models have')} changes to review</button>` : ''}</div></div>
        <div class="cl-brandbar"><label class="ctl"><span>Brand</span><select class="field" id="clWb">${rankBrands().map((b) => `<option value="${esc(b)}"${b === ui.wb ? ' selected' : ''}>${esc(b)}${b === us() ? ' (us)' : ''} · ${brandProgress(b).gaps} gaps</option>`).join('')}</select></label>
          <div class="cl-sugg"><span class="muted">Where to start</span>${start.length ? start.map((b) => `<button type="button" class="cl-chip${b === ui.wb ? ' on' : ''}" data-wb="${esc(b)}" title="${esc(b)}: ${brandProgress(b).gaps} values missing">${esc(b)}${b === us() ? ' <span class="pm-us">US</span>' : (S.brands[b] || {}).watch ? ' ★' : ''}<b>${brandProgress(b).gaps}</b></button>`).join('') : '<span class="muted">Every brand is complete.</span>'}</div>
          <button type="button" class="imagebtn" id="clNext" title="Go to the next brand that still has gaps">Next brand with gaps →</button></div>`;
    }

    function buildWorkBrief(b) {
      const f = factState(b), keys = f.missing.flatMap((k) => (k === 'regions' ? REGION_KEYS : [k])), ms = S.products.filter((p) => p.brand === b), items = ms.map((p) => ({ p, missing: missingFor(p) })).filter((x) => x.missing.length).slice(0, 12);
      const site = (S.brands[b] || {}).website, L = [];
      L.push(`You are helping a UK bicycle retailer complete a competitor profile for the folding-bike / e-bike brand "${b}"${site ? ' (' + site + ')' : ''}. Use a web search / browsing tool.`, '',
        'RULES', '- Use the brand\'s own site, annual reports or filings, or reputable trade press (BikeBiz, Cycling Industry News, Bike Europe). Prefer the most recent full year.',
        '- Never guess or fill from memory. If you cannot find a value, use null. Volumes and revenue are often unpublished: null is then the right answer.',
        '- If a figure is the company\'s own claim rather than audited, say so in notes and still give it.',
        '- Numbers are plain numbers with no units, symbols or commas. Money is GBP for models (if only EUR or USD is published use priceEUR / priceUSD instead). Revenue is in £ millions. Dimensions: foldH, foldW, foldL in cm.',
        '- sourceUrl is the exact page you used (starting https://). Keep each model\'s exact name.', ...LINK_RULES,
        '- Return ONLY valid JSON, nothing before or after, in exactly this shape:', '',
        `{"brands":[{"brand":"${b}","<field>":<value>,"sourceUrl":"https://...","notes":""}],"products":[{"brand":"${b}","model":"<exact model name>","<field>":<value>,"sourceUrl":"https://...","notes":""}]}`, '');
      L.push('1. BRAND FACTS (only the missing ones)');
      if (keys.length) { L.push(...BFIELDS.filter((x) => keys.includes(x.k)).map((x) => `- ${x.k}: ${x.l}. ${x.h}`)); } else L.push('Nothing is missing: return "brands": [] .');
      L.push('', '2. MODELS WE ALREADY TRACK (fill only the missing fields)');
      if (items.length) {
        const used = new Set(); items.forEach((x) => x.missing.forEach((m) => used.add(m.k)));
        items.forEach((x, i) => L.push(`${i + 1}. ${x.p.model}${pageOf(x.p) ? ' | page: ' + pageOf(x.p) : ' | page: none saved, find it on the maker\'s site'} | known: ${knownFacts(x.p) || 'nothing yet'} | missing: ${x.missing.map((m) => m.k).join(', ')}`));
        L.push('', 'MODEL FIELD GUIDE (key: label. format)', ...FIELDS.filter((x) => used.has(x.k)).map((x) => `- ${x.k}: ${x.l}. ${x.h}`));
      } else L.push(ms.length ? 'No gaps in the models we track.' : 'We track no models for this brand yet.');
      L.push('', '3. OTHER MODELS', `If ${b} currently sells bike models that are not listed above, add each as a new object in "products": its model name, line (the family, e.g. "C Line"), priceGBP, weightKg and any other specs you can verify. Only models on sale now.`);
      return L.join('\n');
    }

    // Re-check request: everything we have, with the date it was last checked, for the AI to confirm or correct.
    function buildRecheckBrief(b) {
      const n = X.brandNow(b), ms = S.products.filter((p) => p.brand === b), site = (S.brands[b] || {}).website, L = [];
      const facts = BFIELDS.filter((f) => n[f.k] != null && n[f.k] !== '' && f.k !== 'sourceUrl');
      L.push(`You are helping a UK bicycle retailer keep a competitor profile up to date for the folding-bike / e-bike brand "${b}"${site ? ' (' + site + ')' : ''}. Use a web search / browsing tool.`, '',
        'TASK: check every value below against the latest information. Prices, specs and line-ups change: models get new prices, new versions or are discontinued.', '',
        'RULES', '- Check the brand\'s own site first (UK site for prices in £), then annual reports or reputable trade press.',
        '- Give the CURRENT value for every field listed, also when it has not changed. If you cannot verify a value, leave that field out (do not guess).',
        '- If a model is no longer sold, add "notes": "discontinued" for it. If the brand now sells models not listed, add them.',
        '- Numbers are plain numbers with no units or symbols. Money in GBP (priceEUR / priceUSD if no £ price). Revenue in £ millions. Folded size as foldH, foldW, foldL in cm.',
        '- sourceUrl is the exact page you used. Keep each model\'s exact name.', '- Return ONLY valid JSON in exactly this shape:', '',
        `{"brands":[{"brand":"${b}","<field>":<value>,"sourceUrl":"https://...","notes":""}],"products":[{"brand":"${b}","model":"<exact model name>","<field>":<value>,"sourceUrl":"https://...","notes":""}]}`, '',
        `1. COMPANY FACTS (last checked ${fmtD((S.brands[b] || {}).lastVerified)})`);
      L.push(...(facts.length ? facts.map((f) => `- ${f.k}: ${n[f.k]}   (${f.l})`) : ['- nothing recorded yet']));
      L.push('', '2. MODELS');
      ms.forEach((p, i) => { const have = FIELDS.filter((f) => filled(p, f.k) && f.k !== 'sourceUrl' && f.k !== 'url').map((f) => `${f.k}=${f.k === 'fold' ? [p.foldH, p.foldW, p.foldL].join('x') : p[f.k]}`); L.push(`${i + 1}. ${p.model} (last checked ${fmtD(p.lastVerified)}${pageOf(p) ? ', page: ' + pageOf(p) : ''}) | ${have.join(' | ') || 'no specs yet'}`); });
      if (!ms.length) L.push('- none yet: list the models on sale now with their specs.');
      return L.join('\n');
    }
    const naBox = (attr, k, on, label) => `<label class="cl-na" title="Tick when the company does not publish this, so it stops showing as missing"><input type="checkbox" ${attr}="${esc(k)}"${on ? ' checked' : ''}${label ? ` aria-label="${esc(label)} not published"` : ''}> Not published</label>`;
    function factsForm(b) {
      const st = factState(b), n = st.n, all = ui.allFacts, show = (k) => all || st.missing.includes(k) || st.na.includes(k);
      const one = (k) => {
        if (!show(k)) return ''; const f = BFIELDS.find((x) => x.k === k), na = st.na.includes(k), v = n[k] == null ? '' : n[k];
        return `<div class="bf${st.missing.includes(k) ? ' miss' : ''}${SHORT.has(k) ? ' short' : ''}" id="bf-${k}"><div class="bf-top"><label class="bf-l" for="bfi-${k}">${esc(f.l)}</label>${naBox('data-bna', k, na, f.l)}</div><input class="field" id="bfi-${k}" data-bf="${k}" value="${esc(v)}" placeholder="${esc(f.h)}"${SHORT.has(k) ? ' inputmode="decimal"' : ''}${na ? ' disabled' : ''}><div class="bf-msg" aria-live="polite"></div></div>`;
      };
      const offers = () => { if (!show('offers')) return ''; const have = String(n.offers || '').split(',').map((x) => x.trim()), na = st.na.includes('offers'); return `<div class="bf wide${st.missing.includes('offers') ? ' miss' : ''}" id="bf-offers"><div class="bf-top"><span class="bf-l">What ${esc(b)} sells</span>${naBox('data-bna', 'offers', na)}</div><div class="offers">${OFFER_LIST.map((o) => `<label class="chk"><input type="checkbox" data-boffer="${o}"${have.includes(o) ? ' checked' : ''}${na ? ' disabled' : ''}> ${o}</label>`).join('')}</div></div>`; };
      const regions = () => { if (!show('regions')) return ''; const na = st.na.includes('regions'); return `<div class="bf wide${st.missing.includes('regions') ? ' miss' : ''}" id="bf-regions"><div class="bf-top"><span class="bf-l">Countries it sells in <span class="muted">(comma separated)</span></span>${naBox('data-bna', 'regions', na)}</div><div class="bf-reg">${[['regionUS', 'Americas'], ['regionEMEA', 'Europe, Middle East, Africa'], ['regionAPAC', 'Asia Pacific'], ['regionCHINA', 'Greater China']].map(([k, l]) => `<label><span class="muted">${l}</span><input class="field" data-bf="${k}" value="${esc(n[k] || '')}" placeholder="e.g. UK, Germany"${na ? ' disabled' : ''}></label>`).join('')}</div></div>`; };
      const groups = FACT_GROUPS.map(([t, ks]) => { const body = ks.map((k) => (k === 'offers' ? offers() : k === 'regions' ? regions() : one(k))).join(''); return body ? `<fieldset class="cl-group"><legend>${esc(t)}</legend><div class="bf-grid">${body}</div></fieldset>` : ''; }).join('');
      return `<div class="cl-sub-h"><h4>About ${esc(b)}</h4><span class="muted">${st.missing.length ? pl(st.missing.length, 'fact') + ' missing' : 'Every fact is filled in or marked not published.'}</span><label class="chk cl-all"><input type="checkbox" id="clAllFacts"${all ? ' checked' : ''}> Show every fact</label></div>
        ${groups || '<div class="muted cl-none">Nothing missing. Tick “Show every fact” to edit what is filled in.</div>'}
        ${groups ? `<div class="cl-factfoot"><label class="bf src"><span class="bf-l">Where did these figures come from? <span class="muted">optional</span></span><input class="field" data-bf="sourceUrl" placeholder="https://" inputmode="url"><span class="bf-msg"></span></label><button type="button" class="primary" id="clSaveFacts">Save facts</button></div>` : ''}`;
    }
    // Inline check while typing a brand fact: the same rules the save uses, shown under the box.
    function checkFact(inp) {
      const k = inp.dataset.bf, v = inp.value.trim(), msg = inp.parentElement.querySelector('.bf-msg'); inp.classList.remove('cl-bad', 'cl-good'); if (msg) { msg.textContent = ''; msg.className = 'bf-msg'; }
      const bad = (t) => { inp.classList.add('cl-bad'); if (msg) { msg.textContent = t; msg.className = 'bf-msg bad'; } return false; };
      if (!v || /^region/.test(k)) return true;
      if (k === 'sourceUrl') return /^https:\/\//i.test(v) ? true : bad('Must start with https://');
      const r = bcoerce(k, v); if (r.why) return bad(r.why);
      const shown = r.set && r.set[k] != null ? String(r.set[k]) : ''; inp.classList.add('cl-good'); if (msg && shown && shown !== v) msg.textContent = 'Saved as ' + (k === 'units' || k === 'skuCount' || k === 'paSkus' ? Number(shown).toLocaleString('en-GB') : shown);
      return true;
    }
    async function saveFacts() {
      const b = ui.wb, st = factState(b), f = {}, na = new Set(st.na); let bad = 0;
      root.querySelectorAll('#clFacts [data-bf]').forEach((inp) => {
        const k = inp.dataset.bf; if (inp.disabled || /^region/.test(k)) return; const v = inp.value.trim(); if (!v) return;
        if (!checkFact(inp)) { bad++; return; } if (k === 'sourceUrl') return;
        Object.assign(f, bcoerce(k, v).set);
      });
      if (bad) { const el = root.querySelector('#clFacts .cl-bad'); if (el) el.focus(); return toast(`${pl(bad, 'box needs', 'boxes need')} fixing first`); }
      const typed = {}; REGION_KEYS.forEach((k) => { const el = root.querySelector(`#clFacts [data-bf="${k}"]`); if (el && !el.disabled && el.value.trim() !== (st.n[k] || '')) typed[k.slice(6)] = el.value.trim(); });
      if (Object.keys(typed).length) f.regions = Object.assign({}, st.n.regionsObj || {}, typed);
      const offs = [...root.querySelectorAll('#clFacts [data-boffer]:checked')].map((x) => x.dataset.boffer); const hadOffers = root.querySelector('#clFacts [data-boffer]'); if (hadOffers && offs.length && offs.join(', ') !== (st.n.offers || '')) f.offers = offs.join(', ');
      root.querySelectorAll('#clFacts [data-bna]').forEach((x) => { if (x.checked) na.add(x.dataset.bna); else na.delete(x.dataset.bna); });
      Object.keys(f).forEach((k) => { if (k === 'regions') na.delete('regions'); else if (na.has(k)) na.delete(k); });
      f.na = [...na];
      const src = (root.querySelector('#clFacts [data-bf="sourceUrl"]') || {}).value; if (src && /^https:\/\//i.test(src.trim())) f.sources = [...new Set([...(st.n.sourcesList || []), src.trim()])].join('\n');
      const changed = Object.keys(f).filter((k) => k !== 'na' && k !== 'sources').length || JSON.stringify([...na].sort()) !== JSON.stringify(st.na.slice().sort()) || f.sources;
      if (!changed) return toast('Nothing to save yet: fill in a box or tick Not published');
      f.lastVerified = today();
      try { const r = await call('POST', '/api/brands', { updates: { [b]: f }, via: 'collect' }); X.setBrandData(r); X.applyBrands(); toast(`${b} saved`); renderList(); renderBrief(); }
      catch (e) { toast('Not saved: ' + e.message); }
    }

    // On sale or discontinued (v3.13). A discontinued model stays saved, out of the gaps, re-checks and charts.
    function statusBlock(p) {
      return disc(p) ? `<div class="cl-disc"><strong>Discontinued${p.discontinuedAt ? ' since ' + fmtD(p.discontinuedAt) : ''}.</strong> <span class="muted">It is kept for the history and comparisons, and left out of gaps, re-checks and charts.</span><button type="button" class="linkbtn" data-disc="${esc(p.id)}" data-on="0">Back on sale</button></div>`
        : `<div class="cl-disc-row"><button type="button" class="linkbtn" data-disc="${esc(p.id)}" data-on="1" title="No longer sold: keep it, but leave it out of gaps, re-checks and charts">Mark as discontinued</button></div>`;
    }
    // Street prices at shops (v3.13): read every Monday with the re-check, or now.
    function streetBlock(p) {
      if (disc(p)) return '';
      const r = p.retail || [], list = p.priceGBP, pct = (v) => (list && v ? Math.round(((v - list) / list) * 1000) / 10 : null);
      const rows = r.map((x, i) => { const d = pct(x.price); return `<tr><td><a href="${esc(x.url)}" target="_blank" rel="noopener noreferrer">${esc(x.shop)}</a></td><td class="num">${x.price != null ? '£' + Number(x.price).toLocaleString('en-GB') : '—'}</td><td class="num">${d == null ? '' : `<span class="${d < 0 ? 'pc-down' : d > 0 ? 'pc-up' : 'muted'}">${d > 0 ? '+' : ''}${d}%</span>`}</td><td class="muted">${x.error ? `<span class="cl-st-bad">${esc(x.error)}</span>` : x.at ? 'checked ' + fmtD(x.at.slice(0, 10)) : 'not checked yet'}</td><td><button type="button" class="linkbtn" data-shopdel="${esc(p.id)}" data-i="${i}" aria-label="Remove ${esc(x.shop)}">Remove</button></td></tr>`; }).join('');
      return `<div class="cl-street"><div class="cl-street-h"><strong>Street prices</strong><span class="muted">What shops charge now${list ? `, against the list price of £${Number(list).toLocaleString('en-GB')}` : ''}. Read every Monday.</span>${r.length ? `<button type="button" class="linkbtn" data-rcone="${esc(p.id)}">Check now</button>` : ''}</div>
        ${r.length ? `<div class="tbl-wrap"><table class="pm-table cl-table"><thead><tr><th>Shop</th><th class="num">Price</th><th class="num">vs list</th><th>Checked</th><th></th></tr></thead><tbody>${rows}</tbody></table></div>` : ''}
        <div class="cl-add-row cl-shop-row"><input class="field" data-shopname="${esc(p.id)}" placeholder="Shop, e.g. Evans Cycles" list="clShops"><input class="field" data-shopurl="${esc(p.id)}" placeholder="Link to this model on the shop's site (https://…)" inputmode="url"><button type="button" class="imagebtn" data-shopadd="${esc(p.id)}">Add shop</button></div></div>`;
    }
    async function saveRetail(p, retail, msg) {
      try { const r = await call('POST', '/api/products', { product: { id: p.id, brand: p.brand, model: p.model, retail }, via: 'collect' }); S.products = r.products; ui.open.add(p.id); renderList(); if (msg) toast(msg); }
      catch (e) { toast('Not saved: ' + e.message); }
    }
    async function setDisc(id, on) {
      const p = S.products.find((x) => x.id === id); if (!p) return;
      if (on && !confirm(`Mark ${p.model} as discontinued?\n\nIt stays saved (with its history) but is left out of gaps, re-checks and charts. You can put it back on sale at any time.`)) return;
      try { const r = await call('POST', '/api/products', { product: { id, brand: p.brand, model: p.model, status: on ? 'discontinued' : '' }, via: 'collect' }); S.products = r.products; ui.open.add(id); toast(on ? `${p.model} marked as discontinued` : `${p.model} is on sale again`); renderList(); }
      catch (e) { toast('Not saved: ' + e.message); }
    }
    function modelCard(p) {
      const g = progress(p), miss = missingFor(p), na = (p.na || []).filter((k) => FIELDS.some((f) => f.k === k)), open = ui.open.has(p.id);
      const groups = []; miss.forEach((f) => { let gr = groups.find((x) => x[0] === f.g); if (!gr) groups.push(gr = [f.g, []]); gr[1].push(f); });
      const body = groups.map(([t, fs]) => `<fieldset class="cl-group"><legend>${esc(t)}</legend><div class="bf-grid">${fs.map((f) => `<div class="bf${SHORT.has(f.k) ? ' short' : ''}"><div class="bf-top"><label class="bf-l" for="ms-${esc(p.id)}-${f.k}">${esc(f.l)}</label>${naBox(`data-id="${esc(p.id)}" data-na`, f.k, false, f.l)}</div><input class="field" id="ms-${esc(p.id)}-${f.k}" data-id="${esc(p.id)}" data-k="${esc(f.k)}" placeholder="${esc(f.h)}" maxlength="400"><div class="bf-msg" aria-live="polite"></div></div>`).join('')}</div></fieldset>`).join('');
      const pg = pageOf(p), pic = X.modelPic(p), old = stale(p);
      return `<details class="cl-model" data-id="${esc(p.id)}"${open ? ' open' : ''}><summary>${thumb(p, 'cl-mthumb')}<span class="cl-name">${esc(p.model)}${p.line ? ` <span class="muted">${esc(p.line)}</span>` : ''}</span>${disc(p) ? `<span class="disc-tag">Discontinued${p.discontinuedAt ? ' ' + fmtD(p.discontinuedAt) : ''}</span>` : ''}<span class="cl-ver${old ? ' old' : ''}" title="Specs last verified">${old ? (p.lastVerified ? `Checked ${fmtD(p.lastVerified)}` : 'Never checked') : `Checked ${fmtD(p.lastVerified)}`}</span><span class="cl-meta">${bar(g.pct)}<span class="muted">${g.pct}% · ${miss.length ? miss.length + ' missing' : 'complete'}</span></span></summary>
        <div class="cl-model-b"><div class="cl-mtools"><div class="cl-pic">${pic ? `<img src="${esc(pic)}" alt="${esc(p.model)}">` : '<span class="cl-pic-empty">No picture yet</span>'}<div class="cl-pic-b"><strong>Picture</strong><span class="muted">${pic ? 'Shown on comparisons, charts and the brand card.' : `Each model has its own picture, e.g. a C Line and a G Line look different.`}</span><div class="cl-row tight"><button type="button" class="imagebtn" data-mpic="${esc(p.id)}">${pic ? 'Change or adjust' : 'Upload a picture'}</button>${pg ? `<button type="button" class="imagebtn" data-mpicpage="${esc(p.id)}">Use the product page's picture</button>` : ''}${pic ? `<button type="button" class="linkbtn" data-mpicdel="${esc(p.id)}">Remove</button>` : ''}</div></div></div>
          <div class="cl-chk"><strong>Is it still right?</strong><span class="muted">${p.lastVerified ? `Specs last verified ${fmtD(p.lastVerified)} (${age(p.lastVerified)} days ago).` : 'Never verified.'} ${pg ? `Re-reading <a href="${esc(pg)}" target="_blank" rel="noopener noreferrer">its product page</a> shows anything that has changed; you choose what to save.` : 'Add a product page link (Edit on the Product Comparison) to re-check it automatically, or use Ask an AI › Re-check.'}</span><div class="cl-row tight">${pg ? `<button type="button" class="imagebtn" data-rcone="${esc(p.id)}">Re-check now</button>` : ''}<button type="button" class="linkbtn" data-verify="${esc(p.id)}" title="You have checked it yourself and it is still right">Mark as verified today</button></div></div></div>
          ${statusBlock(p)}${streetBlock(p)}
          ${miss.length ? `<div class="sub">Type a value and press Enter (or leave the box): it is checked and saved straight away.</div>${body}` : '<div class="muted">Every spec is filled in or marked not published.</div>'}
        ${na.length ? `<div class="cl-nalist">Not published: ${na.map((k) => `<button type="button" class="chip" data-undo="${esc(k)}" data-id="${esc(p.id)}" title="Put back on the list">${esc(LABEL[k] || k)} ×</button>`).join(' ')}</div>` : ''}</div></details>`;
    }
    async function saveField(id, k, raw, inp) {
      const p = S.products.find((x) => x.id === id); if (!p) return;
      const msg = inp.parentElement.querySelector('.bf-msg'); inp.classList.remove('cl-bad'); if (msg) { msg.textContent = ''; msg.className = 'bf-msg'; }
      const r = coerce(k, raw); if (r.skip) return; if (r.why) { inp.classList.add('cl-bad'); if (msg) { msg.textContent = r.why; msg.className = 'bf-msg bad'; } return; }
      const o = { id, brand: p.brand, model: p.model, ...r.set, lastVerified: today() }, na = (p.na || []).filter((x) => x !== k); if (na.length !== (p.na || []).length) o.na = na;
      try { const res = await call('POST', '/api/products', { product: o, via: 'collect' }); S.products = res.products; ui.open.add(id); renderList(); renderBrief(); focusFirst(id); toast(`${LABEL[k] || k} saved${r.note ? ' (' + r.note + ')' : ''}`); }
      catch (e) { inp.classList.add('cl-bad'); if (msg) { msg.textContent = 'Not saved: ' + e.message; msg.className = 'bf-msg bad'; } }
    }
    async function setNa(id, k, on) {
      const p = S.products.find((x) => x.id === id); if (!p) return;
      const na = on ? [...new Set([...(p.na || []), k])] : (p.na || []).filter((x) => x !== k);
      try { const res = await call('POST', '/api/products', { product: { id, brand: p.brand, model: p.model, na }, via: 'collect' }); S.products = res.products; ui.open.add(id); renderList(); renderBrief(); focusFirst(id); }
      catch (e) { toast('Not saved: ' + e.message); }
    }
    const focusFirst = (id) => { const el = root.querySelector(`details[data-id="${id}"] input.field`); if (el) el.focus({ preventScroll: true }); };
    function renderModelsBox() {
      const b = ui.wb, ms = S.products.filter((p) => p.brand === b).sort((x, y) => disc(x) - disc(y) || missingFor(y).length - missingFor(x).length || x.model.localeCompare(y.model));
      return `<div class="cl-sub-h"><h4>${esc(b)} models <span class="muted">${ms.length}</span></h4><span class="muted">${ms.length ? 'Open a model to fill its empty specs.' : 'No models yet: add the first one below, or read a product page.'}</span></div>
        <div id="clModelsList">${ms.map(modelCard).join('')}</div>
        <div class="cl-add"><span class="bf-l">Add a model</span><div class="cl-add-row"><input class="field" id="nmName" placeholder="Model name, e.g. C Line 4-speed"><input class="field" id="nmLine" placeholder="Line, e.g. C Line"><input class="field" id="nmPrice" placeholder="Price £ (optional)" inputmode="decimal"><button type="button" class="imagebtn" id="clAddModel">Add model</button></div></div>`;
    }

    async function markRestNa() {
      const ms = S.products.filter((p) => p.brand === ui.wb && !disc(p)).map((p) => ({ p, m: missingFor(p) })).filter((x) => x.m.length);
      if (!ms.length) return;
      const n = ms.reduce((a, x) => a + x.m.length, 0);
      if (!confirm(`Mark ${n} unfilled specs across ${pl(ms.length, 'model')} of ${ui.wb} as “not published”?\n\nThey stop counting as missing. You can still fill any of them in later.`)) return;
      try {
        const list = ms.map((x) => ({ id: x.p.id, brand: x.p.brand, model: x.p.model, na: [...new Set([...(x.p.na || []), ...x.m.map((f) => f.k)])], lastVerified: today() }));
        const r = await call('POST', '/api/products', { products: list, via: 'collect', lenient: true }); S.products = r.products; toast(`${n} specs marked as not published`); renderList(); renderBrief();
      } catch (e) { toast('Not saved: ' + e.message); }
    }

    /* ----- step 1: what is missing ----- */
    function missingHtml(b) {
      const st = factState(b), ms = S.products.filter((p) => p.brand === b && !disc(p)).map((p) => ({ p, m: missingFor(p) })).sort((x, y) => y.m.length - x.m.length);
      const facts = st.missing.length ? st.missing.map((k) => `<button type="button" class="cl-gap" data-gofact="${k}">${esc(FACT_LABEL[k] || k)}</button>`).join('') : '<span class="cl-okline">All filled in</span>';
      const models = ms.length ? ms.map((x) => `<button type="button" class="cl-gap${x.m.length ? '' : ' done'}" data-gomodel="${esc(x.p.id)}">${esc(x.p.model)} <b>${x.m.length || '✓'}</b></button>`).join('') : '<span class="muted">No models tracked yet. Read a product page or ask an AI to find them.</span>';
      const old = S.products.filter((x) => x.brand === b && stale(x)), fOld = age((S.brands[b] || {}).lastVerified) > STALE;
      const oldHtml = old.length || fOld ? `<div class="cl-miss-old"><div class="cl-miss-l">Out of date <span class="muted">not verified for ${STALE} days</span></div><div class="cl-gaps">${fOld ? '<button type="button" class="cl-gap old" data-rcai="1">Company facts</button>' : ''}${old.map((x) => `<button type="button" class="cl-gap old" data-gomodel="${esc(x.id)}">${esc(x.model)}</button>`).join('')}</div></div>` : '';
      return `${oldHtml}<div class="cl-miss"><div><div class="cl-miss-l">Company facts <span class="muted">${st.missing.length}</span></div><div class="cl-gaps">${facts}</div></div><div><div class="cl-miss-l">Model specs <span class="muted">${ms.reduce((a, x) => a + x.m.length, 0)}</span></div><div class="cl-gaps">${models}</div>${ms.some((x) => x.m.length) ? `<div class="cl-naall"><button type="button" class="linkbtn" id="clNaAll" title="For makers that do not publish these details. They stop showing as missing; you can still fill any of them in later.">Cannot be found: mark the rest as not published</button></div>` : ''}</div></div>`;
    }

    /* ----- step 2: the four ways to get the details ----- */
    function modelPicker(auto) {
      const ms = S.products.filter((p) => p.brand === ui.wb).sort((a, b) => a.model.localeCompare(b.model)), sel = ui.modelSel || (auto ? '__auto' : '');
      return `<label class="ctl cl-for"><span>This is for</span><select class="field" id="clModelSel">${auto ? `<option value="__auto"${sel === '__auto' ? ' selected' : ''}>Work it out from the page</option>` : '<option value="">Brand facts, or the AI answer says</option>'}${ms.map((p) => `<option value="${esc(p.model)}"${sel === p.model ? ' selected' : ''}>${esc(p.model)}</option>`).join('')}<option value="__new"${sel === '__new' ? ' selected' : ''}>A new model…</option></select></label><input class="field cl-newname" id="clModel" placeholder="New model name" value="${esc(ui.model && sel === '__new' ? ui.model : '')}"${sel === '__new' ? '' : ' hidden'} autocomplete="off">`;
    }
    const aiLinks = (brief) => {
      const q = encodeURIComponent(brief), ok = q.length < 7000;
      const L = [['ChatGPT', 'https://chatgpt.com/?hints=search&q=', 'https://chatgpt.com/'], ['Claude', 'https://claude.ai/new?q=', 'https://claude.ai/new'], ['Perplexity', 'https://www.perplexity.ai/search?q=', 'https://www.perplexity.ai/']];
      // Short requests open the AI with the request already typed in; long ones (many models) are too long for a link, so the button just opens the AI to paste into.
      return L.map(([n, u, home]) => `<a class="imagebtn" href="${ok ? u + q : home}" target="_blank" rel="noopener noreferrer"${ok ? ' title="Opens a new chat with the request filled in"' : ' title="Copy the request first, then paste it into the new chat"'}>${ok ? 'Open in ' : 'Open '}${n}</a>`).join('');
    };
    function methodHtml(b) {
      const m = ui.method;
      if (m === 'fetch') return `<div class="cl-m-b"><p class="sub">Paste a link to a model's page on the maker's or a retailer's site. Its price, weight and specification table are read for you, then checked below.</p>
        <div class="cl-row"><label class="ctl cl-url"><span>Product page</span><input class="field" id="clUrl" type="url" inputmode="url" placeholder="https://www.ternbicycles.com/en/bikes/verge-x11" value="${esc(ui.url)}"></label>${modelPicker(true)}<button type="button" class="primary" id="clFetch"${ui.fetching ? ' disabled' : ''}>${ui.fetching ? 'Reading…' : 'Read page'}</button></div>
        <div class="cl-status${/^Could not/.test(ui.fetchMsg) ? ' bad' : ''}" role="status">${esc(ui.fetchMsg)}</div></div>`;
      if (m === 'ai') { const rc = ui.aiMode === 'recheck', brief = rc ? buildRecheckBrief(b) : buildWorkBrief(b); return `<div class="cl-m-b"><div class="cl-row"><div class="seg" role="group" aria-label="What to ask for"><button type="button" data-aimode="gaps" class="${rc ? '' : 'on'}" aria-pressed="${!rc}">Fill the gaps</button><button type="button" data-aimode="recheck" class="${rc ? 'on' : ''}" aria-pressed="${rc}">Re-check what we have</button></div><span class="muted">${rc ? 'Asks the AI to confirm or correct every saved value. Values that changed are ticked; everything confirmed is marked verified today.' : 'Asks only for what is missing.'}</span></div><ol class="cl-how"><li><div><strong>Send the request.</strong> ${rc ? `It lists everything saved for ${esc(b)} with the date it was last checked` : `It lists exactly what is missing for ${esc(b)}`} and asks for an answer this page can read. Use an AI with web search on.</div><div class="cl-row tight"><button type="button" class="primary" id="clWbCopy">Copy the request</button>${aiLinks(brief)}<button type="button" class="linkbtn" id="clShowReq">Show the request</button></div><textarea class="field cl-text cl-req" id="clWbBrief" readonly hidden>${esc(brief)}</textarea></li>
        <li><div><strong>Paste the AI's answer.</strong> It is checked as soon as you paste it.</div><textarea class="field cl-text" id="clText" spellcheck="false" placeholder='Paste the answer here. It starts with {"brands": … or {"products": …'></textarea></li></ol></div>`; }
      if (m === 'paste') return `<div class="cl-m-b"><p class="sub">Copy a specification table from a product page, CSV rows from a spreadsheet, or an AI answer you saved. Labels like “Weight: 12.5 kg” or a label on one line and its value on the next both work.</p>
        <div class="cl-row">${modelPicker(false)}<button type="button" class="imagebtn" id="clPick">Use a file instead</button></div>
        <textarea class="field cl-text" id="clText" spellcheck="false" placeholder="Weight: 12.5 kg&#10;Folded size: 64.5 x 58.5 x 27 cm&#10;Gears: 12-speed"></textarea><div class="cl-row tight"><button type="button" class="primary" id="clRead">Check it</button><span class="muted">or drop a .csv / .json file on the box</span></div></div>`;
      return `<div class="cl-m-b"><div id="clFacts">${factsForm(b)}</div><div id="clModelsBox">${renderModelsBox()}</div></div>`;
    }
    /* ----- link check: is each model's saved page link any good? ----- */
    function renderLinkRes() {
      const box = $('#clLinkRes', root); if (!box) return; const L = ui.links;
      if (!L) { box.innerHTML = ''; return; }
      const done = L.rows.filter((r) => r.res), bad = done.filter((r) => !r.res.ok).length;
      const icon = (r) => (!r.res ? '<span class="lk-wait" title="Checking">…</span>' : r.res.ok ? '<span class="lk-ok" title="Works">✓</span>' : ['to-listing', 'no-specs', 'moved', 'blocked', 'other-site'].includes(r.res.kind) ? '<span class="lk-warn" title="Needs attention">!</span>' : '<span class="lk-bad" title="Problem">✕</span>');
      const rows = L.rows.map((r) => `<div class="lk-row"><div>${icon(r)}</div><div><strong>${esc(r.model)}</strong></div><div class="lk-msg">${r.url ? `<a class="lk-url" href="${esc(r.url)}" target="_blank" rel="noopener noreferrer">${esc(r.url.length > 78 ? r.url.slice(0, 77) + '…' : r.url)}</a><br>` : ''}${r.res ? esc(r.res.message) : 'Checking…'}${r.res && r.res.suggestion ? `<br><span class="lk-sug">${esc(r.res.suggestion)}</span>` : ''}</div><div>${r.res && r.res.suggestion ? `<button type="button" class="imagebtn" data-uselink="${esc(r.res.suggestion)}" data-id="${esc(r.id)}">Use this link</button>` : ''}</div></div>`).join('');
      box.innerHTML = `<div class="panel cl-links"><div class="chart-head"><div><h3>Link check: ${esc(L.brand)}</h3><div class="sub">${L.busy ? `Checking… ${done.length} of ${L.rows.filter((r) => r.url).length}` : `${bad ? `${bad} of ${L.rows.length} need attention.` : 'All saved links work.'}`} The saved link is what the AI requests and the re-checker start from, so a wrong one costs you every time.</div></div><button type="button" class="linkbtn" id="clLinkClose">Close</button></div>${rows}</div>`;
    }
    async function checkLinks(b) {
      if (!b) return;
      const ms = S.products.filter((p) => p.brand === b && !disc(p));
      ui.links = { brand: b, busy: true, rows: ms.map((p) => ({ id: p.id, model: p.model, url: pageOf(p), res: pageOf(p) ? null : { ok: false, kind: 'none', message: 'No page link saved yet. Add the address of the model\'s own page on the maker\'s site (Edit the model).' } })) };
      renderLinkRes();
      const L = ui.links;
      for (const row of L.rows) {
        if (!row.url) continue; if (ui.links !== L) return;
        try { row.res = await call('POST', '/api/linkcheck', { url: row.url }); } catch (e) { row.res = { ok: false, kind: 'error', message: e.message }; }
        renderLinkRes();
      }
      L.busy = false; renderLinkRes();
    }
    async function useLink(id, link) {
      const p = S.products.find((x) => x.id === id); if (!p || !ui.links) return;
      try {
        const r = await call('POST', '/api/products', { products: [{ id: p.id, brand: p.brand, model: p.model, url: link }], via: 'collect', lenient: true }); S.products = r.products;
        const row = ui.links.rows.find((x) => x.id === id); if (row) { row.url = link; row.res = null; renderLinkRes(); try { row.res = await call('POST', '/api/linkcheck', { url: link }); } catch (e) { row.res = { ok: true, kind: 'ok', message: 'Saved.' }; } }
        toast('Link saved'); renderLinkRes(); try { renderBrief(); } catch (e) { /* ignore */ }
      } catch (e) { toast('Not saved: ' + e.message); }
    }
    function verLine(b) {
      const ms = S.products.filter((x) => x.brand === b), linked = ms.filter(pageOf), f = (S.brands[b] || {}).lastVerified;
      return `<span class="muted">Facts checked ${fmtD(f)} · ${ms.filter(stale).length ? `${ms.filter(stale).length} of ${ms.length} models out of date` : ms.length ? 'models up to date' : 'no models'}</span><button type="button" class="imagebtn" id="clRcBrand"${linked.length ? '' : ' disabled'} title="Re-read the product page of every ${esc(b)} model now">Re-check ${esc(b)}</button><button type="button" class="imagebtn" id="clChkLinks" title="Open each model's saved page link and report links that lead to a general list page or a page with no specs, with a suggested fix">Check links</button>`;
    }
    function renderWork() {
      const box = $('#clWork', root); if (!box) return; const b = ui.wb; if (!b) { box.innerHTML = ''; return; }
      const p = brandProgress(b), ta = box.querySelector('#clText'), keep = ta ? ta.value : ui.text, hadFocus = document.activeElement && root.contains(document.activeElement) ? document.activeElement.id : '';
      const isUs = b === us(), w = (S.brands[b] || {}).watch;
      box.innerHTML = `<div class="panel cl-work"><div class="cl-wh"><div><h2>${esc(b)}${isUs ? ' <span class="pm-us">US</span>' : w ? ' <span class="chip">watching</span>' : ''}</h2><div class="sub">${p.gaps ? `${pl(p.facts.missing.length, 'company fact')} and ${pl(p.gaps - p.facts.missing.length, 'model spec')} still missing.` : 'Complete. Nothing is missing.'}</div></div><div class="cl-wbars">${miniBar('Facts', p.facts.pct)}${miniBar('Models', p.specs)}<div class="cl-wver">${verLine(b)}</div></div></div>
        <div class="cl-sec"><div class="cl-sec-h"><span class="cl-num">1</span><div><h3>What is missing</h3><div class="sub">Select an item to fill it in.</div></div></div>${missingHtml(b)}</div>
        <div class="cl-sec"><div class="cl-sec-h"><span class="cl-num">2</span><div><h3>Get the details</h3></div></div>
          <div class="cl-methods" role="tablist" aria-label="How to get the details">${METHODS.map(([k, l, d]) => `<button type="button" role="tab" aria-selected="${ui.method === k}" class="cl-method${ui.method === k ? ' on' : ''}" data-method="${k}"><strong>${l}</strong><small>${d}</small></button>`).join('')}</div>
          <div id="clMethod">${methodHtml(b)}</div></div>
        <div id="clPreview"></div></div>`;
      const t = $('#clText', box); if (t) { t.value = keep || ''; t.addEventListener('dragover', (e) => e.preventDefault()); t.addEventListener('drop', async (e) => { e.preventDefault(); if (e.dataTransfer.files[0]) loadFile(e.dataTransfer.files[0]); }); }
      renderPreview();
      if (hadFocus) { const el = document.getElementById(hadFocus); if (el && root.contains(el)) el.focus({ preventScroll: true }); }
    }
    function setMethod(m, quiet) {
      if (ui.method === m) return; const ta = $('#clText', root); if (ta) ui.text = ta.value;
      ui.method = m; try { localStorage.setItem('cih_cl_method', m); } catch (e) { /* private mode */ }
      if (!quiet) { root.querySelectorAll('.cl-method').forEach((x) => { const on = x.dataset.method === m; x.classList.toggle('on', on); x.setAttribute('aria-selected', on); }); const mb = $('#clMethod', root); if (mb) { mb.innerHTML = methodHtml(ui.wb); const t = $('#clText', root); if (t) t.value = ui.text; } }
      else renderWork();
    }
    function renderList() { renderOverview(); renderWork(); }
    function selectBrand(b, scroll) { if (!C.brands.includes(b)) return; ui.wb = b; ui.imp = null; ui.text = ''; ui.url = ''; ui.fetchMsg = ''; ui.modelSel = ''; ui.model = ''; ui.allFacts = false; ui.pageImage = ''; renderList(); if (scroll) { const w = $('#clWork', root); if (w) w.scrollIntoView({ behavior: 'smooth', block: 'start' }); } }
    async function addModel() {
      const name = ($('#nmName', root).value || '').trim(), line = ($('#nmLine', root).value || '').trim(), price = ($('#nmPrice', root).value || '').trim();
      if (!name) { $('#nmName', root).focus(); return toast('Give the model a name'); }
      const o = { brand: ui.wb, model: name }; if (line) o.line = line; if (price) { const r = coerce('priceGBP', price); if (r.why) return toast('Price: ' + r.why); Object.assign(o, r.set); }
      try { const r = await call('POST', '/api/products', { product: o, via: 'collect' }); S.products = r.products; const m = S.products.find((p) => p.brand === ui.wb && p.model.toLowerCase() === name.toLowerCase()); if (m) ui.open.add(m.id); toast(`${name} added`); renderList(); renderBrief(); } catch (e) { toast(e.message); }
    }
    async function fetchPage() {
      const u = (($('#clUrl', root) || {}).value || '').trim(); ui.url = u;
      if (!/^https:\/\//i.test(u)) { ui.fetchMsg = 'Could not read that: the link must start with https://'; return setMethodBody(); }
      ui.fetching = true; ui.fetchMsg = 'Reading the page…'; setMethodBody();
      try {
        const d = await call('POST', '/api/extract', { url: u });
        const sel = ui.modelSel || '__auto', typed = (($('#clModel', root) || {}).value || '').trim();
        let model = sel === '__auto' ? String(d.title || '').replace(new RegExp('^' + ui.wb.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\s*', 'i'), '').trim() : sel === '__new' ? typed : sel;
        if (!model) model = d.title || '';
        ui.fetchMsg = d.lines.length > 1 ? `Found ${pl(d.lines.length - 1, 'value')} on “${d.title || u}”${d.structured ? ' (from the page’s product data and tables)' : ''}. Check them below.` : 'Could not find a specification table on that page. Copy the specs from the page and use “Paste text or a file” instead.';
        ui.text = d.lines.join('\n'); ui.pageImage = d.image || ''; readNow(model);
        const r0 = ui.imp && ui.imp.recs[0]; ui.usePic = !!ui.pageImage && !(r0 && r0.match && X.modelPic(r0.match)); renderPreview();
      } catch (e) { ui.fetchMsg = e.message; ui.imp = null; renderPreview(); }
      ui.fetching = false; setMethodBody(); scrollToPreview();
    }
    function setMethodBody() { const mb = $('#clMethod', root); if (!mb) return; const keep = (($('#clText', root) || {}).value); mb.innerHTML = methodHtml(ui.wb); const t = $('#clText', root); if (t && keep != null) t.value = keep; }
    function jumpTo(el) { if (!el) return; el.scrollIntoView({ behavior: 'smooth', block: 'center' }); const f = el.matches('input,select,textarea') ? el : el.querySelector('input.field:not([disabled]),select,textarea') || el.querySelector('input:not([disabled])'); if (f) setTimeout(() => f.focus({ preventScroll: true }), 250); el.classList.add('cl-flash'); setTimeout(() => el.classList.remove('cl-flash'), 1300); }

    /* ----- re-check: read each model's product page again and show what changed (lib/recheck.js does the work) ----- */
    async function loadPending() { try { const d = await call('GET', '/api/recheck'); ui.rc.results = d.results || {}; renderOverview(); renderRc(); } catch (e) { /* the list just stays empty */ } }
    async function runRecheck(ids, label) {
      if (ui.rc.running) return toast('A re-check is already running');
      ids = ids.filter((id) => { const p = S.products.find((x) => x.id === id); return p && (pageOf(p) || (p.retail || []).length); }); if (!ids.length) return toast('None of these models has a product page or shop link to re-read');
      Object.assign(ui.rc, { running: true, done: 0, total: ids.length, label, same: 0, failed: [] }); renderOverview(); renderRc(); scrollRc();
      for (let i = 0; i < ids.length; i += 4) {
        try {
          const r = await call('POST', '/api/recheck', { ids: ids.slice(i, i + 4) });
          (r.results || []).forEach((x) => { if (x.status === 'same') ui.rc.same++; if (x.status === 'failed' || x.status === 'no-link') ui.rc.failed.push(x); });
          ui.rc.results = r.pending || ui.rc.results; if (r.products) S.products = r.products.map((np) => Object.assign({}, S.products.find((o) => o.id === np.id) || {}, np));
        } catch (e) { ids.slice(i, i + 4).forEach((id) => { const p = S.products.find((x) => x.id === id); ui.rc.failed.push({ id, model: p.model, brand: p.brand, error: e.message, status: 'failed' }); }); }
        ui.rc.done = Math.min(ids.length, i + 4); renderRc();
      }
      ui.rc.running = false; renderList(); renderRc();
      const ch = Object.values(ui.rc.results).filter((x) => ids.includes(x.id) && (x.status === 'changed' || x.status === 'new')).length;
      toast(`Re-check done: ${ui.rc.same} unchanged (verified today)${ch ? `, ${ch} with changes to review` : ''}${ui.rc.failed.length ? `, ${ui.rc.failed.length} could not be read` : ''}`);
    }
    const scrollRc = () => { const b = $('#clRc', root); if (b) b.scrollIntoView({ behavior: 'smooth', block: 'start' }); };
    const rcKey = (id, k) => id + '|' + k;
    function rcChosen() { let n = 0; Object.values(ui.rc.results).forEach((r) => { [...(r.changes || []), ...(r.fills || [])].forEach((x) => { if (!ui.rc.off[rcKey(r.id, x.k)]) n++; }); if (r.image && !ui.rc.off[rcKey(r.id, 'picture')]) n++; }); return n; }
    function renderRc() {
      const box = $('#clRc', root); if (!box) return; const rc = ui.rc, list = Object.values(rc.results).filter((r) => (r.status === 'changed' || r.status === 'new') && S.products.some((p) => p.id === r.id));
      const goneL = Object.values(rc.results).filter((r) => r.status === 'gone' && S.products.some((p) => p.id === r.id && !disc(p)));
      if (!rc.running && !list.length && !goneL.length && !rc.failed.length && !rc.total) { box.innerHTML = ''; return; }
      const prog = rc.running ? `<div class="cl-rc-prog"><div class="cl-bar"><i style="width:${rc.total ? Math.round(rc.done / rc.total * 100) : 0}%"></i></div><span>Re-reading product pages: ${rc.done} of ${rc.total}…</span></div>` : rc.total ? `<div class="sub">${esc(rc.label || 'Re-check')}: ${rc.total} checked · ${rc.same} unchanged and marked verified today · ${list.length} with changes · ${rc.failed.length} could not be read</div>` : '';
      const tbl = (r) => { const rows = [...(r.changes || []).map((x) => ({ ...x, st: 'changed' })), ...(r.fills || []).map((x) => ({ ...x, st: 'new' }))];
        return `<div class="tbl-wrap"><table class="pm-table cl-table"><thead><tr><th class="cl-ck"></th><th>Field</th><th>Saved</th><th>On the page now</th><th></th></tr></thead><tbody>${rows.map((x) => { const on = !rc.off[rcKey(r.id, x.k)]; return `<tr class="${on ? '' : 'off'}"><td class="cl-ck"><input type="checkbox" data-rck="${esc(rcKey(r.id, x.k))}"${on ? ' checked' : ''} aria-label="Use ${esc(x.label)}"></td><td>${esc(x.label)}</td><td class="muted">${esc(x.cur) || '—'}</td><td class="cl-next">${esc(x.next)}</td><td>${x.st === 'changed' ? '<span class="cl-st-diff">Changed</span>' : '<span class="cl-st-new">New</span>'}</td></tr>`; }).join('')}</tbody></table></div>`; };
      const cards = list.map((r) => { const p = S.products.find((x) => x.id === r.id); const pon = r.image && !rc.off[rcKey(r.id, 'picture')];
        return `<div class="cl-rec"><div class="cl-rec-h">${thumb(p, 'cl-mthumb')}<h4>${esc(p.brand)} ${esc(p.model)}</h4><span class="cl-tag">${r.changes && r.changes.length ? pl(r.changes.length, 'change') : 'new details'}</span><a class="muted" href="${esc(r.url)}" target="_blank" rel="noopener noreferrer">product page</a><span class="muted">checked ${fmtD(r.at)}</span><button type="button" class="linkbtn" data-rcdismiss="${esc(r.id)}">Dismiss</button></div>${tbl(r)}${r.image ? `<label class="cl-picoffer"><input type="checkbox" data-rck="${esc(rcKey(r.id, 'picture'))}"${pon ? ' checked' : ''}><img src="/api/brand-photos?src=${encodeURIComponent(r.image)}" alt="" loading="lazy"><span>Use the page's picture for this model (it has none yet)</span></label>` : ''}</div>`; }).join('');
      const fails = rc.failed.length ? `<details class="gaps"${list.length ? '' : ' open'}><summary>${pl(rc.failed.length, 'model')} could not be re-read automatically</summary><ul class="cl-fails">${rc.failed.map((x) => `<li><strong>${esc(x.brand)} ${esc(x.model)}</strong> <span class="muted">${esc(x.status === 'no-link' ? 'no product page link' : x.error || 'could not be read')}</span> <button type="button" class="linkbtn" data-rcai="${esc(x.brand)}">Re-check ${esc(x.brand)} with an AI</button></li>`).join('')}</ul></details>` : '';
      const n = rcChosen();
      box.innerHTML = `<div class="panel cl-rcpanel"><div class="cl-sec-h"><span class="cl-num">↻</span><div><h3>Re-check results</h3><div class="sub">What the product pages say now, against what is saved. Nothing changes until you save. Pages can be wrong too: glance down “On the page now”.</div></div>${rc.running ? '' : '<button type="button" class="linkbtn cl-rcclose" id="clRcClose">Close</button>'}</div>${prog}${goneL.length ? `<div class="cl-gone"><strong>Product pages that have gone</strong><span class="muted">Usually the model has been dropped from the range.</span>${goneL.map((r) => `<div class="cl-gone-r">${esc(r.brand)} ${esc(r.model)} <a class="muted" href="${esc(r.url)}" target="_blank" rel="noopener noreferrer">old link</a><button type="button" class="imagebtn" data-gone="${esc(r.id)}">Mark as discontinued</button><button type="button" class="linkbtn" data-rcdismiss="${esc(r.id)}">Dismiss</button></div>`).join('')}</div>` : ''}${cards}${fails}
        ${list.length ? `<div class="cl-savebar"><button type="button" class="primary" id="clRcSave"${n ? '' : ' disabled'}>Save ${pl(n, 'change')}</button><button type="button" class="imagebtn" id="clRcDismissAll">Dismiss all</button></div>` : ''}</div>`;
    }
    async function saveRc() {
      const list = Object.values(ui.rc.results).filter((r) => r.status === 'changed' || r.status === 'new'), prods = [], pics = [], done = [];
      list.forEach((r) => {
        const p = S.products.find((x) => x.id === r.id); if (!p) return; done.push(r.id);
        const o = { id: p.id, brand: p.brand, model: p.model, lastVerified: today() };
        [...(r.changes || []), ...(r.fills || [])].forEach((x) => { if (!ui.rc.off[rcKey(r.id, x.k)]) Object.assign(o, x.values); });
        prods.push(o); if (r.image && !ui.rc.off[rcKey(r.id, 'picture')]) pics.push([p.id, r.image]);
      });
      const btn = $('#clRcSave', root); if (btn) { btn.disabled = true; btn.textContent = 'Saving…'; }
      try {
        if (prods.length) { const r = await call('POST', '/api/products', { products: prods, via: 're-check' }); S.products = r.products; }
        let pf = 0; for (const [id, src] of pics) { try { await X.autoPicture(id, src); } catch (e) { pf++; } }
        const q = await call('POST', '/api/recheck', { resolve: done }); ui.rc.results = q.pending || {}; ui.rc.off = {};
        toast(`${pl(prods.length, 'model')} updated and marked verified${pics.length ? `, ${pics.length - pf} picture${pics.length - pf === 1 ? '' : 's'} saved` : ''}`);
        ui.rc.total = 0; ui.rc.failed = []; renderList(); renderRc();
      } catch (e) { toast('Not saved: ' + e.message); renderRc(); }
    }
    async function dismissRc(ids) { try { const q = await call('POST', '/api/recheck', { resolve: ids }); ui.rc.results = q.pending || {}; } catch (e) { toast(e.message); } renderOverview(); renderRc(); }
    async function verifyNow(id) { const p = S.products.find((x) => x.id === id); if (!p) return; try { const r = await call('POST', '/api/products', { product: { id, brand: p.brand, model: p.model, lastVerified: today() }, via: 'collect' }); S.products = r.products; ui.open.add(id); toast(`${p.model} marked as verified today`); renderList(); } catch (e) { toast(e.message); } }

    /* ----- bulk AI requests ----- */
    const brandKnown = (b) => { const n = X.brandNow(b), k = []; if (n.units) k.push(n.units.toLocaleString('en-GB') + ' bikes/yr'); if (n.skuCount) k.push(n.skuCount + ' models'); if (n.paSkus != null) k.push(n.paSkus + ' P&A products'); if (n.hq) k.push(n.hq); return k.join(', '); };
    const brandMissing = (b) => factState(b).missing.map((k) => (k === 'regions' ? 'regionEMEA (and regionUS, regionAPAC, regionCHINA)' : k));
    // Everything missing, for every brand (or the chosen one), as a single request.
    function masterInput() {
      const only = (b) => !ui.bb || b === ui.bb;
      const brands = C.brands.filter(only).slice().sort((a, b) => (b === us()) - (a === us()) || ((S.brands[b] || {}).watch ? 0 : 1) - ((S.brands[a] || {}).watch ? 0 : 1) || a.localeCompare(b)).map((b) => ({ brand: b, website: (S.brands[b] || {}).website || '', known: brandKnown(b), keys: factState(b).missing.flatMap((k) => (k === 'regions' ? REGION_KEYS : [k])) })).filter((x) => x.keys.length);
      const models = sorted().filter((p) => only(p.brand) && !disc(p)).map((p) => ({ p, missing: missingFor(p) })).filter((x) => x.missing.length);
      const fresh = C.brands.filter((b) => only(b) && !S.products.some((p) => p.brand === b)).map((b) => ({ brand: b, website: (S.brands[b] || {}).website || '' }));
      return { brands, models, fresh };
    }
    function briefItems() {
      if (ui.scope === 'brands') return C.brands.filter((b) => !ui.bb || b === ui.bb).slice().sort((a, b) => (b === us()) - (a === us()) || ((S.brands[b] || {}).watch ? 0 : 1) - ((S.brands[a] || {}).watch ? 0 : 1) || a.localeCompare(b)).map((b) => ({ brandFacts: true, brand: b, website: (S.brands[b] || {}).website || '', known: brandKnown(b), missing: brandMissing(b) })).filter((x) => x.missing.length);
      if (ui.scope === 'new') return C.brands.filter((b) => !S.products.some((p) => p.brand === b) && (!ui.bb || b === ui.bb)).map((b) => ({ p: null, brand: b, website: (S.brands[b] || {}).website || '' }));
      return sorted().filter((p) => (!ui.bb || p.brand === ui.bb)).map((p) => ({ p, missing: missingFor(p) })).filter((x) => x.missing.length);
    }
    function renderBrief() {
      const box = $('#clBriefBox', root); if (!box) return;
      const all = ui.scope === 'all', mi = all ? masterInput() : null;
      const items = all ? [...mi.brands, ...mi.models, ...mi.fresh] : briefItems(), pages = all ? 1 : Math.max(1, Math.ceil(items.length / ui.size)); ui.page = Math.min(ui.page, pages - 1);
      const chunk = all ? items : items.slice(ui.page * ui.size, ui.page * ui.size + ui.size), txt = all ? (items.length ? buildMasterBrief(Object.assign({ date: today() }, mi)) : '') : chunk.length ? (ui.scope === 'brands' ? buildBrandBrief(chunk) : buildBrief(chunk)) : '';
      const bl = all ? C.brands : ui.scope === 'brands' ? C.brands.filter((b) => brandMissing(b).length) : ui.scope === 'new' ? C.brands.filter((b) => !S.products.some((p) => p.brand === b)) : [...new Set(S.products.filter((p) => missingFor(p).length).map((p) => p.brand))];
      box.innerHTML = `<div class="cl-sub-h"><h4>Bulk AI requests</h4><span class="muted">Copy a request into an AI that can browse the web, then paste its answer into “Paste text or a file” above.</span></div>
        <div class="cl-row"><label class="ctl"><span>Ask for</span><select class="field" id="clScope"><option value="all"${ui.scope === 'all' ? ' selected' : ''}>Everything missing: brands and models, in one request</option><option value="gaps"${ui.scope === 'gaps' ? ' selected' : ''}>Missing values in existing models</option><option value="new"${ui.scope === 'new' ? ' selected' : ''}>Models for brands that have none</option><option value="brands"${ui.scope === 'brands' ? ' selected' : ''}>Brand facts: volumes, SKUs, P&amp;A, markets</option></select></label>
          <label class="ctl"><span>Brand</span><select class="field" id="clBb"><option value="">All</option>${bl.sort((a, b) => a.localeCompare(b)).map((b) => `<option${b === ui.bb ? ' selected' : ''}>${esc(b)}</option>`).join('')}</select></label>
          <label class="ctl"${all ? ' hidden' : ''}><span>Per request</span><select class="field" id="clSize">${[4, 8, 12, 20].map((n) => `<option${n === ui.size ? ' selected' : ''}>${n}</option>`).join('')}</select></label>
          <label class="ctl"${all ? ' hidden' : ''}><span>Request</span><select class="field" id="clPage">${Array.from({ length: pages }, (_, i) => `<option value="${i}"${i === ui.page ? ' selected' : ''}>${i + 1} of ${pages}</option>`).join('')}</select></label></div>
        ${txt ? `<textarea class="field cl-text cl-req" id="clBrief" readonly>${esc(txt)}</textarea><div class="cl-row tight"><button type="button" class="primary" id="clCopy">Copy request</button><button type="button" class="imagebtn" id="clDl">Download as text</button><span class="muted">${all ? `${pl(items.length, 'item')} in one request: ${pl(mi.brands.length, 'brand')}, ${pl(mi.models.length, 'model')}${mi.fresh.length ? `, ${pl(mi.fresh.length, 'new brand')}` : ''}. If the AI stops part way, tell it to continue and paste each part under the last.` : `${chunk.length} of ${pl(items.length, 'item')} in this request`}</span></div>` : `<div class="pm-empty"><strong>Nothing to ask for</strong><span>${ui.scope === 'new' ? 'Every tracked brand has at least one model.' : 'No model has missing values.'}</span></div>`}`;
    }

    /* ----- events ----- */
    let pasteTimer = null;
    root.addEventListener('click', async (e) => {
      const t = e.target.closest('button'); if (!t) return;
      if (t.dataset.method) return setMethod(t.dataset.method);
      if (t.dataset.aimode) { ui.aiMode = t.dataset.aimode; return setMethodBody(); }
      if (t.id === 'clRcStale') return runRecheck(S.products.filter((p) => stale(p) && pageOf(p)).map((p) => p.id), 'Out-of-date models');
      if (t.id === 'clChkLinks') return checkLinks(ui.wb);
      if (t.id === 'clLinkClose') { ui.links = null; return renderLinkRes(); }
      if (t.dataset.uselink) return useLink(t.dataset.id, t.dataset.uselink);
      if (t.id === 'clRcBrand') return runRecheck(S.products.filter((p) => p.brand === ui.wb && !disc(p)).map((p) => p.id), `Re-check of ${ui.wb}`);
      if (t.dataset.rcone) return runRecheck([t.dataset.rcone], 'Re-check');
      if (t.id === 'clRcShow') { ui.rc.total = 0; renderRc(); return scrollRc(); }
      if (t.id === 'clRcSave') return saveRc();
      if (t.id === 'clRcDismissAll') return dismissRc(Object.keys(ui.rc.results));
      if (t.dataset.rcdismiss) return dismissRc([t.dataset.rcdismiss]);
      if (t.dataset.gone) { const id = t.dataset.gone; await setDisc(id, true); return dismissRc([id]); }
      if (t.id === 'clRcClose') { ui.rc.total = 0; ui.rc.failed = []; const b = $('#clRc', root); if (b) b.innerHTML = ''; return; }
      if (t.dataset.verify) return verifyNow(t.dataset.verify);
      if (t.dataset.disc) return setDisc(t.dataset.disc, t.dataset.on === '1');
      if (t.dataset.shopdel) { const p = S.products.find((x) => x.id === t.dataset.shopdel); if (!p) return; const r = (p.retail || []).filter((_, i) => i !== +t.dataset.i); return saveRetail(p, r, 'Shop removed'); }
      if (t.dataset.shopadd) { const id = t.dataset.shopadd, p = S.products.find((x) => x.id === id); if (!p) return; const n = root.querySelector(`[data-shopname="${id}"]`), u = root.querySelector(`[data-shopurl="${id}"]`), name = n.value.trim(), url = u.value.trim();
        if (!name) { n.focus(); return toast('Give the shop a name'); } if (!/^https:\/\//i.test(url)) { u.focus(); return toast('The link must start with https://'); }
        if ((p.retail || []).some((x) => x.url === url)) return toast('That link is already on the list');
        await saveRetail(p, [...(p.retail || []), { shop: name, url }], `${name} added. Select Check now to read its price.`); return; }
      if (t.dataset.rcai) { if (t.dataset.rcai !== '1' && t.dataset.rcai !== ui.wb) selectBrand(t.dataset.rcai, false); ui.aiMode = 'recheck'; if (ui.method !== 'ai') setMethod('ai'); else setMethodBody(); const mb = $('#clMethod', root); if (mb) mb.scrollIntoView({ behavior: 'smooth', block: 'start' }); return; }
      if (t.id === 'clRead') return readNow(), scrollToPreview();
      if (t.id === 'clFetch') return fetchPage();
      if (t.id === 'clPick') return $('#clFile', root).click();
      if (t.id === 'clClear') { ui.text = ''; ui.imp = null; ui.pageImage = ''; const ta = $('#clText', root); if (ta) ta.value = ''; return renderPreview(); }
      if (t.id === 'clApply') return apply();
      if (t.dataset.wb) return selectBrand(t.dataset.wb, false);
      if (t.id === 'clSaveFacts') return saveFacts();
      if (t.id === 'clBulkBtn') { const d = $('#clBulk', root); d.open = true; return d.scrollIntoView({ behavior: 'smooth', block: 'start' }); }
      if (t.dataset.gofact) { ui.allFacts = false; if (ui.method !== 'type') setMethod('type'); return jumpTo($('#bf-' + t.dataset.gofact, root)); }
      if (t.id === 'clNaAll') return markRestNa();
      if (t.dataset.gomodel) { ui.open.add(t.dataset.gomodel); if (ui.method !== 'type') setMethod('type'); else setMethodBody(); const d = root.querySelector(`details.cl-model[data-id="${t.dataset.gomodel}"]`); if (d) d.open = true; return jumpTo(d); }
      if (t.id === 'clNext') { const order = rankBrands().filter((b) => brandProgress(b).gaps && b !== ui.wb), i = order.findIndex((b) => tier(b) > tier(ui.wb) || (tier(b) === tier(ui.wb) && brandProgress(b).gaps <= brandProgress(ui.wb).gaps)); const n = order[i >= 0 ? i : 0]; return n ? selectBrand(n, true) : toast('Every other brand is complete'); }
      if (t.id === 'clAddModel') return addModel();
      if (t.id === 'clShowReq') { const r = $('#clWbBrief', root); r.hidden = !r.hidden; t.textContent = r.hidden ? 'Show the request' : 'Hide the request'; return; }
      if (t.id === 'clWbCopy') { const v = ui.aiMode === 'recheck' ? buildRecheckBrief(ui.wb) : buildWorkBrief(ui.wb); try { await navigator.clipboard.writeText(v); t.textContent = 'Copied ✓'; setTimeout(() => { t.textContent = 'Copy the request'; }, 1600); toast(`Request for ${ui.wb} copied. Paste it into your AI, then paste its answer in step 2.`); } catch (err) { const r = $('#clWbBrief', root); r.hidden = false; r.select(); toast('Press Ctrl+C to copy the request'); } return; }
      if (t.id === 'clXlsx') return downloadWorkbook();
      if (t.id === 'clTplM') return X.exportCsv();
      if (t.id === 'clTplB') return X.exportBrandsCsv();
      if (t.id === 'clCopy') { const v = $('#clBrief', root).value; try { await navigator.clipboard.writeText(v); toast('Request copied'); } catch (err) { $('#clBrief', root).select(); toast('Press Ctrl+C to copy'); } return; }
      if (t.id === 'clDl') { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([$('#clBrief', root).value], { type: 'text/plain;charset=utf-8' })); a.download = `ai-request-${ui.scope}-${ui.page + 1}.txt`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 800); return; }
      if (t.dataset.undo) return setNa(t.dataset.id, t.dataset.undo, false);
    });
    root.addEventListener('change', (e) => {
      const t = e.target;
      if (t.id === 'clFile') { if (t.files[0]) loadFile(t.files[0]); t.value = ''; return; }
      if (t.id === 'clWb') return selectBrand(t.value, false);
      if (t.id === 'clModelSel') { ui.modelSel = t.value; const n = $('#clModel', root); if (n) { n.hidden = t.value !== '__new'; if (!n.hidden) n.focus(); } if (ui.imp && ui.method === 'paste') readNow(); return; }
      if (t.id === 'clAllFacts') { ui.allFacts = t.checked; const f = $('#clFacts', root); f.innerHTML = factsForm(ui.wb); return; }
      if (t.dataset.bna != null) { const row = t.closest('.bf'); if (row) row.querySelectorAll('input.field,input[data-boffer]').forEach((i) => { i.disabled = t.checked; }); return; }
      if (t.dataset.discr != null) { const rec = ui.imp.recs[+t.dataset.discr]; rec.discOn = t.checked; return updateSave(); }
      if (t.id === 'clUsePic') { ui.usePic = t.checked; return updateSave(); }
      if (t.id === 'clNaEmpty') { ui.naEmpty = t.checked; return renderPreview(); }
      if (t.dataset.rck) { if (t.checked) delete ui.rc.off[t.dataset.rck]; else ui.rc.off[t.dataset.rck] = 1; t.closest('tr, label').classList.toggle('off', !t.checked); const b = $('#clRcSave', root), n = rcChosen(); if (b) { b.disabled = !n; b.textContent = `Save ${pl(n, 'change')}`; } return; }
      if (t.dataset.r != null && t.dataset.k) { const rec = ui.imp.recs[+t.dataset.r], row = rec.rows.find((x) => x.k === t.dataset.k); if (row) row.on = t.checked; t.closest('tr').classList.toggle('off', !t.checked); return updateSave(); }
      if (t.dataset.br != null && t.dataset.k) { const rec = ui.imp.brandRecs[+t.dataset.br], row = rec.rows.find((x) => x.k === t.dataset.k); if (row) row.on = t.checked; t.closest('tr').classList.toggle('off', !t.checked); if (row && t.checked && (row.k === 'units' || row.k === 'revenueGBPm')) { const y = rec.rows.find((x) => x.k === 'figuresYear'); if (y && y.status !== 'same') { y.on = true; const cb = root.querySelector(`input[data-br="${t.dataset.br}"][data-k="figuresYear"]`); if (cb) { cb.checked = true; cb.closest('tr').classList.remove('off'); } } } return updateSave(); }
      if (t.id === 'clScope') { ui.scope = t.value; ui.bb = ''; ui.page = 0; return renderBrief(); }
      if (t.id === 'clBb') { ui.bb = t.value; ui.page = 0; return renderBrief(); }
      if (t.id === 'clSize') { ui.size = +t.value; ui.page = 0; return renderBrief(); }
      if (t.id === 'clPage') { ui.page = +t.value; return renderBrief(); }
      if (t.dataset.na) return setNa(t.dataset.id, t.dataset.na, t.checked);
      if (t.dataset.k && t.dataset.id && t.classList.contains('field') && t.value.trim()) return saveField(t.dataset.id, t.dataset.k, t.value, t);
    });
    const updateSave = () => { const b = $('#clApply', root), n = nChosen(); if (b) { b.disabled = !n && !nConfirm() && !(ui.pageImage && ui.usePic); b.textContent = saveLabel(n); } };
    root.addEventListener('input', (e) => {
      const t = e.target;
      // An AI answer is checked as soon as it is pasted (a short pause after typing stops too).
      if (t.id === 'clText' && ui.method === 'ai') { clearTimeout(pasteTimer); pasteTimer = setTimeout(() => { readNow(); if (e.inputType === 'insertFromPaste') scrollToPreview(); }, e.inputType === 'insertFromPaste' ? 50 : 700); }
      if (t.dataset && t.dataset.bf && t.classList.contains('cl-bad')) checkFact(t);
    });
    root.addEventListener('focusout', (e) => { const t = e.target; if (t.dataset && t.dataset.bf) checkFact(t); });
    root.addEventListener('toggle', (e) => { const d = e.target; if (d.classList && d.classList.contains('cl-model')) { if (d.open) ui.open.add(d.dataset.id); else ui.open.delete(d.dataset.id); } }, true);
    root.addEventListener('keydown', (e) => {
      if (e.key !== 'Enter') return; const t = e.target;
      if (t.id === 'clUrl') { e.preventDefault(); return fetchPage(); }
      if (t.id === 'nmName' || t.id === 'nmLine' || t.id === 'nmPrice') { e.preventDefault(); return addModel(); }
      if (t.dataset && t.dataset.k && t.dataset.id && t.classList.contains('field')) { e.preventDefault(); t.blur(); }
    });

    RENDER.collect = () => { const first = !root.dataset.ready; if (first) skeleton(); if (!ui.wb || !C.brands.includes(ui.wb)) ui.wb = rankBrands()[0] || ''; renderList(); renderBrief(); if (first) loadPending(); };
    X.collectOpen = (brand, model) => { if (brand && C.brands.includes(brand)) { ui.wb = brand; ui.imp = null; } if (model) { ui.modelSel = model; ui.method = 'paste'; } go('collect'); };
  };
  return api;
});
