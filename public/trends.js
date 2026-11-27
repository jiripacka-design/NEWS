/* Search interest screen (v3.16.0): Insights > Search interest.
   You pick what to look up in Google Trends (free), download the Top and Rising lists, and add them here. The app keeps them,
   says what stands out, suggests what to research next, and flags what is new since the last upload. Nothing runs by itself.
   Mounted on pm.js's window.CIPM like collect.js and history.js. Logic lives in trends-core.js. */
(function () {
  'use strict';
  const X = window.CIPM, T = window.CITRENDS; if (!X || !T) return;
  const { S, api, C } = X, { esc, toast } = C;
  const GEOS = [['GB', 'United Kingdom'], ['DE', 'Germany'], ['WORLD', 'Worldwide'], ['CN', 'China'], ['US', 'United States'], ['FR', 'France']];
  const geoName = (g) => (GEOS.find((x) => x[0] === g) || [g, g])[1];
  const ui = { doc: null, loading: false, err: '', geo: 'GB', pack: '', picked: null, list: 'rising', type: 'queries', showHidden: false, combo: '', staged: [], upTerm: 'folding bike', upGeo: '', ai: [] };
  const day = (iso) => (iso ? new Date(iso + (iso.length === 10 ? 'T00:00:00Z' : '')).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }) : '');
  const ago = (iso) => { if (!iso) return 'never'; const d = Math.round((Date.now() - Date.parse(iso)) / 864e5); return d <= 0 ? 'today' : d === 1 ? 'yesterday' : `${d} days ago`; };
  const rerender = () => { if (S.insTab === 'search' && X.renderInsights) X.renderInsights(); };

  async function load() {
    ui.loading = true; ui.err = '';
    try { ui.doc = await api('GET', '/api/trends'); } catch (e) { ui.err = e.message; ui.doc = { snapshots: [], hidden: [], research: [], used: {} }; }
    ui.loading = false; rerender();
  }
  async function save() {
    try { ui.doc = (await api('POST', '/api/trends', { doc: ui.doc })); } catch (e) { toast('Not saved: ' + e.message); return false; }
    return true;
  }
  function ctx() {
    const models = new Set(); (S.products || []).forEach((p) => { if (p.line) models.add(p.line); if (p.model && p.model.length <= 22) models.add(p.model.replace(new RegExp('^' + String(p.brand).replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\s+', 'i'), '')); });
    return { us: X.usName ? X.usName() : '', brands: C.brands || Object.keys(S.brands || {}), models: [...models], hidden: ui.doc ? ui.doc.hidden : [] };
  }
  const packOf = (k) => T.PACKS.find((p) => p.key === k) || T.PACKS[0];
  // Suggest the pack opened least recently (never opened first), so the weeks rotate through the topics.
  const suggestPack = () => [...T.PACKS].sort((a, b) => ((ui.doc.used || {})[a.key] || '').localeCompare((ui.doc.used || {})[b.key] || ''))[0].key;
  const picked = () => { const p = packOf(ui.pack); if (!ui.picked) ui.picked = p.terms.slice(0, 4); return ui.picked; };
  const selTerms = () => [packOf(ui.pack).ref, ...picked().filter((t) => t !== packOf(ui.pack).ref)].slice(0, 5);

  /* ---------- pieces of the screen ---------- */
  const chg = (r, compact) => {
    if (r.b) return '<span class="sx-chip bo" title="Google: more than +5,000%. On a small base this is an early signal, not proof.">Breakout</span>';
    if (r.c == null) return '<span class="sx-chip">n/a</span>';
    const t = T.pct(r), cls = r.c >= 25 ? 'up' : r.c <= -25 ? 'dn' : '';
    return `<span class="sx-chip ${cls}${r.base === 'tiny' ? ' tiny' : ''}" ${r.base === 'tiny' ? 'title="Tiny base: a handful of searches can swing this a lot"' : ''}>${t}${r.base === 'tiny' && !compact ? ' <em>tiny base</em>' : ''}</span>`;
  };
  const KIND = { brand: 'Brand', retail: 'Shop', model: 'Model', 'name?': 'New name?', feature: '', generic: '' };
  const bar = (i) => `<span class="sx-bar"><i style="width:${Math.max(2, Math.min(100, i))}%"></i></span>`;

  function pickPanel() {
    const p = packOf(ui.pack), sel = picked(), link = T.trendsLink(selTerms(), ui.geo), full = sel.length >= 4;
    const next = [...new Set(((ui.analysis && ui.analysis.cards) || []).flatMap((c) => c.look || []))].filter((t) => !sel.includes(t) && t !== p.ref).slice(0, 6);
    return `<div class="panel sx-pick"><div class="chart-head"><div><h3>1. Choose what to look up</h3><div class="sub">Google Trends compares up to five phrases. The first is the reference: keep it the same each week so weeks can be compared. Suggested this week: <strong>${esc(packOf(suggestPack()).label)}</strong> (last opened ${esc(ago((ui.doc.used || {})[suggestPack()]))}).</div></div></div>
      <div class="cl-row">
        <label class="ctl"><span>Market</span><select class="field" id="sxGeo">${GEOS.map(([k, l]) => `<option value="${k}"${k === ui.geo ? ' selected' : ''}>${esc(l)}</option>`).join('')}</select></label>
        <label class="ctl"><span>Topic</span><select class="field" id="sxPack">${T.PACKS.map((x) => `<option value="${x.key}"${x.key === ui.pack ? ' selected' : ''}>${esc(x.label)}</option>`).join('')}</select></label>
      </div>
      ${ui.geo === 'CN' ? '<div class="sub sx-warn">Google is largely unavailable in mainland China, so Google Trends shows little there. Baidu Index is the usual source for China; you can still add files here.</div>' : ''}
      <div class="sx-terms"><label class="chk sx-ref"><input type="checkbox" checked disabled> ${esc(p.ref)} <small class="muted">reference</small></label>${p.terms.concat(sel.filter((t) => !p.terms.includes(t))).map((t) => `<label class="chk"><input type="checkbox" data-sx-term="${esc(t)}"${sel.includes(t) ? ' checked' : ''}${!sel.includes(t) && full ? ' disabled' : ''}> ${esc(t)}</label>`).join('')}</div>
      <div class="cl-row"><label class="ctl"><span>Or add your own phrase</span><input class="field" id="sxExtra" placeholder="for example brompton vs strida" autocomplete="off"></label><button type="button" class="imagebtn" data-sx="add">Add</button></div>
      ${next.length ? `<div class="found-hint"><span class="muted">From your last upload</span>${next.map((t) => `<button type="button" class="chip" data-sx-addterm="${esc(t)}">${esc(t)}</button>`).join('')}</div>` : ''}
      <div class="sx-go"><a class="imagebtn primary" data-sx="link" href="${esc(link)}" target="_blank" rel="noopener noreferrer">Open in Google Trends</a><button type="button" class="linkbtn" data-sx="copylink">Copy link</button><span class="sub">${esc(selTerms().join(' · '))}</span></div>
      <div class="sub">Then scroll to <strong>Related queries</strong> and <strong>Related topics</strong> on that page, switch each to <strong>Rising</strong> and <strong>Top</strong>, and use the download icon on each. Add the files below.</div></div>`;
  }

  function uploadPanel() {
    const terms = [...new Set((ui.doc.snapshots || []).map((s) => s.term))];
    const rows = ui.staged.map((s, i) => `<tr><td class="sx-file">${esc(s.file)}</td><td>${s.error ? `<span class="lk-bad">${esc(s.error)}</span>` : `${s.list === 'rising' ? 'Rising' : 'Top'} · ${s.type === 'topics' ? 'topics' : 'searches'} · ${s.rows.length} rows${s.from ? ` · ${esc(day(s.from))} to ${esc(day(s.to))}` : ''}`}</td><td>${s.error ? '' : `<select class="field" data-sx-sgeo="${i}">${GEOS.map(([k, l]) => `<option value="${k}"${k === s.geo ? ' selected' : ''}>${esc(l)}</option>`).join('')}</select>`}</td></tr>`).join('');
    const ok = ui.staged.filter((s) => !s.error).length;
    return `<div class="panel sx-up"><div class="chart-head"><div><h3>2. Add the lists you downloaded</h3><div class="sub">The file does not say what you were looking at, so tell me below. The market and dates are read from the file name.</div></div></div>
      <div class="cl-row"><label class="ctl"><span>These lists are about (the search or topic)</span><input class="field" id="sxTerm" list="sxTerms" value="${esc(ui.upTerm)}" autocomplete="off"><datalist id="sxTerms">${terms.map((t) => `<option value="${esc(t)}">`).join('')}</datalist></label>
      <label class="ctl"><span>Files (Top and Rising, queries and topics)</span><input class="field" id="sxFiles" type="file" accept=".csv,text/csv" multiple></label></div>
      ${ui.staged.length ? `<div class="tbl-wrap"><table class="pm-table"><thead><tr><th>File</th><th>What it is</th><th>Market</th></tr></thead><tbody>${rows}</tbody></table></div><div class="cl-row"><button type="button" class="primary" data-sx="save"${ok ? '' : ' disabled'}>Save ${ok} ${ok === 1 ? 'list' : 'lists'}</button><button type="button" class="linkbtn" data-sx="clear">Clear</button></div>` : ''}</div>`;
  }

  function cardHtml(c, i) {
    const link = T.trendsLink((c.look || []).slice(0, 5), ui.combo ? ui.combo.split('|')[0] : ui.geo);
    return `<div class="sx-card"><div class="sx-card-h"><strong>${esc(c.title)}</strong><span class="sx-conf ${c.confidence}" title="${c.confidence === 'low' ? 'Small numbers: a hint to watch, not a result' : 'Enough searches behind it to take seriously'}">${c.confidence === 'low' ? 'Early hint' : c.confidence === 'medium' ? 'Worth a look' : 'Strong'}</span></div>
      <p>${esc(c.why)}</p>${c.evidence.length ? `<div class="sx-ev">${c.evidence.slice(0, 6).map((e) => `<span class="sx-evrow"><span>${esc(e.l)}</span>${bar(e.i)}${chg(e)}</span>`).join('')}</div>` : ''}
      <div class="sx-act">${c.look && c.look.length ? `<a class="linkbtn" href="${esc(link)}" target="_blank" rel="noopener noreferrer">Check in Google Trends</a>` : ''}<button type="button" class="linkbtn" data-sx-ai="${i}">Copy AI prompt</button><button type="button" class="linkbtn" data-sx-research="${i}">Save to research list</button></div></div>`;
  }

  function resultsPanel() {
    const snaps = ui.doc.snapshots, combos = T.combos(snaps);
    if (!combos.length) return '<div class="panel"><div class="source-empty">Nothing added yet. Do steps 1 and 2 above, and this is where the ideas, themes and tables appear.</div></div>';
    if (!combos.some((c) => c.key === ui.combo)) ui.combo = combos[0].key;
    const [geo, ...rest] = ui.combo.split('|'), cur = combos.find((c) => c.key === ui.combo), term = cur.term;
    const sets = T.latest(snaps, geo, term), a = T.analyse(sets, ctx()); ui.analysis = a; ui.ai = a.cards;
    const key = `${ui.list}-${ui.type}`, s = sets[key];
    const fresh = s ? T.newSince(s.cur, s.prev).filter((r) => !(ui.doc.hidden || []).includes(T.lc(r.l))) : [];
    const rows = s ? T.annotate(s.cur.rows, ctx(), ui.doc.hidden).filter((r) => ui.showHidden || (!r.hidden && r.kind !== 'noise')) : [];
    const hiddenN = s ? T.annotate(s.cur.rows, ctx(), ui.doc.hidden).filter((r) => r.hidden || r.kind === 'noise').length : 0;
    const tab = (l, k, v, lab) => `<button type="button" class="${ui[k] === v ? 'on' : ''}" data-sx-${k}="${v}">${lab}</button>`;
    return `<div class="panel"><div class="chart-head"><div><h3>What stands out</h3><div class="sub">${esc(geoName(geo))} · ${esc(term)} · lists to ${esc(day(cur.last))}. Each list is scaled 0 to 100 against its own biggest item, so these are relative figures, not search counts.</div></div>
      <label class="ctl"><span>Showing</span><select class="field" id="sxCombo">${combos.map((c) => `<option value="${esc(c.key)}"${c.key === ui.combo ? ' selected' : ''}>${esc(geoName(c.geo))} · ${esc(c.term)} · to ${esc(day(c.last))}</option>`).join('')}</select></label></div>
      ${a.cards.length ? `<div class="sx-cards">${a.cards.map(cardHtml).join('')}</div>` : '<div class="sub">Nothing stands out in these lists. Add the Rising lists as well as the Top lists.</div>'}</div>
      ${a.themes.length ? `<div class="panel"><div class="chart-head"><div><h3>What people look for</h3><div class="sub">Share of the searches in these lists that mention each theme, and which way they are moving (searches with a base of 3 or more only).</div></div></div><div class="sx-themes">${a.themes.map((t) => `<div class="sx-theme"><strong>${esc(t.label)}</strong>${bar(Math.min(100, t.share * 3))}<span class="muted">${t.share}%</span><span>${t.change == null ? '<span class="muted">too small to say</span>' : t.change >= 25 ? `<span class="sx-chip up">rising</span>` : t.change <= -25 ? `<span class="sx-chip dn">falling</span>` : '<span class="sx-chip">steady</span>'}</span><span class="muted sx-ex">${esc(t.examples.join(', '))}</span></div>`).join('')}</div></div>` : ''}
      <div class="panel"><div class="chart-head"><div><h3>The lists</h3><div class="sub">${s ? `${rows.length} shown from ${esc(s.cur.file || 'upload')}.${fresh.length ? ` <strong>${fresh.length} new since the previous upload:</strong> ${esc(fresh.slice(0, 8).map((r) => r.l).join(', '))}${fresh.length > 8 ? '…' : ''}` : s.prev ? ' Nothing new since the previous upload.' : ' This is the first upload of this list.'}` : 'Not added yet.'}</div></div>
        <div class="source-actions"><div class="rangebar" role="group" aria-label="List">${tab('Rising', 'list', 'rising', 'Rising')}${tab('Top', 'list', 'top', 'Top')}</div><div class="rangebar" role="group" aria-label="Kind">${tab('Searches', 'type', 'queries', 'Searches')}${tab('Topics', 'type', 'topics', 'Topics')}</div></div></div>
        ${rows.length ? `<div class="tbl-wrap"><table class="pm-table sx-table"><thead><tr><th>${ui.type === 'topics' ? 'Topic' : 'Search'}</th><th>Interest</th><th>Change</th><th>About</th><th></th></tr></thead><tbody>${rows.map((r) => `<tr class="${r.hidden || r.kind === 'noise' ? 'sx-hid' : ''}"><td>${esc(r.l)}</td><td class="sx-i">${bar(r.i)} <span class="muted">${r.i}</span></td><td>${chg(r, true)}</td><td class="muted">${esc(KIND[r.kind] || '')}${r.themes && r.themes.length && r.kind !== 'brand' ? ' ' + esc(r.themes.slice(0, 2).join(', ')) : ''}</td><td>${r.kind === 'noise' && !r.hidden ? '<span class="muted" title="Off-topic: a general word, a chemical element, and so on">off-topic</span>' : `<button type="button" class="linkbtn" data-sx-hide="${esc(r.l)}" title="${r.hidden ? 'Show again' : 'Hide this (not about folding bikes)'}">${r.hidden ? 'Show' : 'Hide'}</button>`}</td></tr>`).join('')}</tbody></table></div><div class="sub">Faded change figures have a tiny base (interest below 3): a handful of searches can move them a lot, so read them as hints.</div>` : '<div class="sub">Nothing to show for this choice.</div>'}
        ${hiddenN ? `<div class="sub"><button type="button" class="linkbtn" data-sx="hidden">${ui.showHidden ? 'Hide' : 'Show'} ${hiddenN} hidden or off-topic ${hiddenN === 1 ? 'row' : 'rows'}</button></div>` : ''}</div>`;
  }

  function researchPanel() {
    const rs = ui.doc.research || [];
    return `<div class="panel"><div class="chart-head"><div><h3>Research list</h3><div class="sub">Ideas you saved. ${rs.filter((r) => r.status !== 'done').length} open.</div></div></div>${rs.length ? rs.slice().reverse().map((r) => `<div class="sx-rl ${r.status}"><label class="chk"><input type="checkbox" data-sx-rdone="${esc(r.id)}"${r.status === 'done' ? ' checked' : ''}> <strong>${esc(r.title)}</strong></label><div class="sub">${esc(r.evidence)} <span class="muted">${esc(geoName(r.geo))} · ${esc(day((r.at || '').slice(0, 10)))}</span></div><button type="button" class="linkbtn" data-sx-rdel="${esc(r.id)}">Remove</button></div>`).join('') : '<div class="sub">Nothing saved yet. Use "Save to research list" on an idea.</div>'}</div>`;
  }
  function historyPanel() {
    const sn = (ui.doc.snapshots || []).slice().reverse();
    if (!sn.length) return '';
    return `<details class="panel sx-hist"><summary>Uploaded lists (${sn.length})</summary><div class="tbl-wrap"><table class="pm-table"><thead><tr><th>Added</th><th>About</th><th>Market</th><th>List</th><th>To</th><th></th></tr></thead><tbody>${sn.map((s) => `<tr><td>${esc(day((s.savedAt || '').slice(0, 10)))}</td><td>${esc(s.term)}</td><td>${esc(geoName(s.geo))}</td><td>${s.list === 'rising' ? 'Rising' : 'Top'} ${s.type === 'topics' ? 'topics' : 'searches'} (${s.rows.length})</td><td>${esc(day(s.to))}</td><td><button type="button" class="linkbtn" data-sx-sdel="${esc(s.id)}">Delete</button></td></tr>`).join('')}</tbody></table></div></details>`;
  }

  X.insSearch = () => {
    if (!ui.doc) { if (!ui.loading) load(); return '<div class="panel"><div class="skel-wrap"><div class="skel skel-h"></div><div class="skel skel-t"></div><div class="skel skel-p"></div></div></div>'; }
    if (!ui.pack) ui.pack = suggestPack();
    const results = resultsPanel();   // computed first so the picker can suggest follow-ups from it
    return `${ui.err ? `<div class="sub sx-warn">Could not load saved lists: ${esc(ui.err)}</div>` : ''}${pickPanel()}${uploadPanel()}${results}${researchPanel()}${historyPanel()}`;
  };

  /* ---------- actions ---------- */
  async function stage(files) {
    const out = [];
    for (const f of files) {
      const m = T.parseFileName(f.name) || {}, e = { file: f.name, list: m.list, type: m.type, geo: m.geo || ui.geo, from: m.from || '', to: m.to || '', rows: [] };
      try { const r = T.parseList(await f.text()); e.rows = r.rows; e.type = r.type; if (!e.list) e.list = /rising/i.test(f.name) ? 'rising' : 'top'; if (!r.rows.length) e.error = 'The file has no rows'; } catch (err) { e.error = err.message; }
      out.push(e);
    }
    ui.staged = out; if (out[0] && !out[0].error) ui.upGeo = out[0].geo; rerender();
  }
  async function saveStaged() {
    const term = (ui.upTerm || '').trim(); if (!term) { toast('Say what the lists are about first'); return; }
    const now = new Date().toISOString(), add = ui.staged.filter((s) => !s.error).map((s) => ({ id: Math.random().toString(36).slice(2, 12), savedAt: now, term, geo: s.geo, from: s.from, to: s.to, list: s.list, type: s.type, file: s.file, rows: s.rows }));
    if (!add.length) return;
    // the same lists for the same period replace the earlier copy
    ui.doc.snapshots = ui.doc.snapshots.filter((o) => !add.some((n) => n.geo === o.geo && T.lc(n.term) === T.lc(o.term) && n.list === o.list && n.type === o.type && n.to === o.to)).concat(add);
    if (await save()) { ui.staged = []; ui.geo = add[0].geo; ui.combo = `${add[0].geo}|${T.lc(term)}`; toast(`Saved ${add.length} ${add.length === 1 ? 'list' : 'lists'}`); rerender(); }
  }
  async function markUsed() { ui.doc.used = Object.assign({}, ui.doc.used, { [ui.pack]: new Date().toISOString() }); await save(); }
  const copy = async (text, ok) => { try { await navigator.clipboard.writeText(text); toast(ok); } catch (e) { toast('Could not copy. Select and copy by hand.'); } };

  document.addEventListener('click', async (e) => {
    const t = e.target.closest ? e.target.closest('[data-sx],[data-sx-addterm],[data-sx-list],[data-sx-type],[data-sx-hide],[data-sx-ai],[data-sx-research],[data-sx-rdel],[data-sx-sdel]') : null; if (!t || !ui.doc) return;
    const d = t.dataset;
    if (d.sx === 'link') return void markUsed();
    if (d.sx === 'copylink') return copy(T.trendsLink(selTerms(), ui.geo), 'Link copied');
    if (d.sx === 'add') { const i = document.getElementById('sxExtra'), v = (i && i.value || '').trim().toLowerCase(); if (v && !picked().includes(v) && picked().length < 4) { ui.picked = [...picked(), v]; } return rerender(); }
    if (d.sxAddterm) { if (picked().length < 4 && !picked().includes(d.sxAddterm)) ui.picked = [...picked(), d.sxAddterm]; return rerender(); }
    if (d.sx === 'save') return saveStaged();
    if (d.sx === 'clear') { ui.staged = []; return rerender(); }
    if (d.sx === 'hidden') { ui.showHidden = !ui.showHidden; return rerender(); }
    if (d.sxList) { ui.list = d.sxList; return rerender(); }
    if (d.sxType) { ui.type = d.sxType; return rerender(); }
    if (d.sxHide != null) { const k = T.lc(d.sxHide), h = ui.doc.hidden || []; ui.doc.hidden = h.includes(k) ? h.filter((x) => x !== k) : [...h, k]; await save(); return rerender(); }
    if (d.sxAi != null) { const c = ui.ai[+d.sxAi]; if (c) return copy(T.aiPrompt(c, geoName(ui.combo.split('|')[0]), (T.combos(ui.doc.snapshots).find((x) => x.key === ui.combo) || {}).term || '', ctx().us), 'AI prompt copied. Paste it into your AI.'); }
    if (d.sxResearch != null) { const c = ui.ai[+d.sxResearch]; if (!c) return; ui.doc.research = [...(ui.doc.research || []), { id: Math.random().toString(36).slice(2, 12), at: new Date().toISOString(), title: c.title, why: c.why, evidence: c.evidence.slice(0, 4).map((x) => `${x.l} (${x.i}, ${T.pct(x)})`).join('; '), geo: ui.combo.split('|')[0], term: '', status: 'open', note: '' }]; if (await save()) { toast('Saved to the research list'); rerender(); } return; }
    if (d.sxRdel) { ui.doc.research = ui.doc.research.filter((r) => r.id !== d.sxRdel); await save(); return rerender(); }
    if (d.sxSdel) { if (!confirm('Delete this uploaded list?')) return; ui.doc.snapshots = ui.doc.snapshots.filter((s) => s.id !== d.sxSdel); await save(); return rerender(); }
  });
  document.addEventListener('change', async (e) => {
    const t = e.target; if (!t || !ui.doc) return;
    if (t.id === 'sxGeo') { ui.geo = t.value; return rerender(); }
    if (t.id === 'sxPack') { ui.pack = t.value; ui.picked = null; return rerender(); }
    if (t.id === 'sxCombo') { ui.combo = t.value; return rerender(); }
    if (t.id === 'sxFiles') return stage([...t.files]);
    if (t.dataset && t.dataset.sxTerm != null) { const v = t.dataset.sxTerm; ui.picked = t.checked ? [...picked().filter((x) => x !== v), v].slice(0, 4) : picked().filter((x) => x !== v); return rerender(); }
    if (t.dataset && t.dataset.sxSgeo != null) { ui.staged[+t.dataset.sxSgeo].geo = t.value; return; }
    if (t.dataset && t.dataset.sxRdone != null) { const r = ui.doc.research.find((x) => x.id === t.dataset.sxRdone); if (r) { r.status = t.checked ? 'done' : 'open'; await save(); rerender(); } }
  });
  document.addEventListener('input', (e) => { if (e.target && e.target.id === 'sxTerm') ui.upTerm = e.target.value; });
})();
