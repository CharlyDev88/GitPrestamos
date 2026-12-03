/* ==========================================================
   Componentes de interfaz reutilizables
   ========================================================== */
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const VIEWS = {};
let CURRENT = { view: 'tablero', params: {} };

function go(view, params = {}) {
  const q = Object.keys(params).length ? '?' + new URLSearchParams(params).toString() : '';
  location.hash = '#/' + view + q;
}
function rerender() { if (window.renderRoute) window.renderRoute(); }

/* ---------- Toast ---------- */
function toast(msg, kind = 'ok') {
  const t = document.createElement('div');
  t.className = 'toast ' + kind;
  t.innerHTML = icon(kind === 'bad' ? 'xCircle' : kind === 'warn' ? 'alert' : 'checkCircle') + `<div>${msg}</div>`;
  $('#toasts').appendChild(t);
  setTimeout(() => { t.style.opacity = '0'; t.style.transition = 'opacity .3s'; setTimeout(() => t.remove(), 300); }, 3400);
}

/* ---------- Modal ---------- */
function openModal({ title, body, footer = '', size = '', onMount }) {
  const m = $('#modal');
  m.className = 'modal ' + size;
  m.innerHTML = `<div class="modal-h"><h2>${title}</h2><button class="icon-btn x" data-close>${icon('x')}</button></div>
    <div class="modal-b">${body}</div>${footer ? `<div class="modal-f">${footer}</div>` : ''}`;
  $('#modalBackdrop').classList.add('open'); document.body.classList.add('modal-open');
  $$('[data-close]', m).forEach(b => b.onclick = closeModal);
  if (onMount) onMount(m);
  return m;
}
function closeModal() { $('#modalBackdrop').classList.remove('open'); $('#modal').innerHTML = ''; document.body.classList.remove('modal-open'); }
function confirmBox(title, text, okLabel = 'Confirmar', kind = 'primary') {
  return new Promise(res => {
    openModal({
      title, size: 'narrow', body: `<p style="margin:0;color:var(--text-2);line-height:1.5">${text}</p>`,
      footer: `<button class="btn" data-close>Cancelar</button><button class="btn ${kind}" id="cfOk">${okLabel}</button>`,
      onMount: m => { $('#cfOk', m).onclick = () => { closeModal(); res(true); }; $$('[data-close]', m).forEach(b => b.addEventListener('click', () => res(false))); }
    });
  });
}

/* ---------- Bloques ---------- */
function badge(txt, cls = 'b-gray', plain = false) { return `<span class="badge ${cls}${plain ? ' plain' : ''}">${esc(txt)}</span>`; }
function estadoPedidoBadge(e) { const [t, c] = ESTADOS_PEDIDO[e] || [e, 'b-gray']; return badge(t, c); }
function estadoHojaBadge(e) { const [t, c] = ESTADOS_HOJA[e] || [e, 'b-gray']; return badge(t, c); }
function estadoFacturaBadge(f) {
  const m = { 'Pendiente': 'b-warn', 'Parcial': 'b-sky', 'Pagada': 'b-ok', 'Anulada NC': 'b-gray' };
  let txt = f.estado;
  if (f.saldo > 0.5 && f.vto < today()) return badge(`Vencida (${diffDays(today(), f.vto)} d)`, 'b-bad');
  return badge(txt, m[f.estado] || 'b-gray');
}
function card(title, body, { sub = '', right = '', flush = false, cls = '', id = '' } = {}) {
  return `<div class="card ${cls}" ${id ? `id="${id}"` : ''}>${title ? `<div class="card-h"><div><h3>${title}</h3>${sub ? `<div class="sub">${sub}</div>` : ''}</div>${right ? `<div class="right">${right}</div>` : ''}</div>` : ''}<div class="card-b ${flush ? 'flush' : ''}">${body}</div></div>`;
}
function kpi(label, value, { ico = 'chart', tone = 'sky', foot = '' } = {}) {
  return `<div class="card kpi"><div class="kpi-top"><div class="kpi-label">${label}</div><div class="kpi-ico tone-${tone}">${icon(ico)}</div></div><div class="kpi-value">${value}</div>${foot ? `<div class="kpi-foot">${foot}</div>` : ''}</div>`;
}
function delta(curr, prev, suf = '') {
  if (!prev || Math.abs(prev) < Math.abs(curr) * 0.05) return '<span class="muted">Sin historial del período anterior para comparar</span>';
  const d = (curr - prev) / Math.abs(prev) * 100;
  return `<span class="${d >= 0 ? 'up' : 'down'}">${d >= 0 ? '▲' : '▼'} ${num(Math.abs(d))}%</span>${suf}`;
}
function emptyState(txt, ico = 'info') { return `<div class="empty">${icon(ico)}<div>${txt}</div></div>`; }
function progress(v, max, cls = '') { const p = max ? Math.min(100, v / max * 100) : 0; return `<div class="bar ${cls}"><i style="width:${p}%"></i></div>`; }
function prodDot(p, size = 30) {
  const c = p.color || '#0ea5e9';
  return `<div class="bottle" style="width:${size}px;height:${size}px;background:${c}1f;color:${c}">${icon(p.categoria === 'Cerveza' ? 'bottle' : p.categoria === 'Agua' ? 'bottle' : 'bottle', 'ico-sm')}</div>`;
}
function avatar(nombre, color = '#0ea5e9', size = 30) {
  const ini = nombre.split(' ').map(x => x[0]).slice(0, 2).join('');
  return `<div class="avatar" style="width:${size}px;height:${size}px;font-size:${size * .38}px;background:linear-gradient(135deg, ${color}, ${color}cc)">${ini}</div>`;
}

/* ---------- Tablas ---------- */
/* cols: [{ h, f: row => html, cls, sort: row => value }] */
function table(cols, rows, { onRow = null, empty = 'Sin datos', foot = null, id = '', maxH = null } = {}) {
  if (!rows.length) return emptyState(empty, 'clipboard');
  const tid = id || 't' + Math.random().toString(36).slice(2, 8);
  const html = `<div class="table-wrap" ${maxH ? `style="max-height:${maxH}px;overflow-y:auto"` : ''}><table class="t" id="${tid}"><thead><tr>${cols.map(c => `<th class="${c.cls || ''}">${c.h}</th>`).join('')}</tr></thead>
    <tbody>${rows.map((r, i) => `<tr class="${onRow ? 'click' : ''}" data-i="${i}">${cols.map(c => { const v = c.f(r); return `<td class="${c.cls || ''}${v === '' || v == null ? ' td-empty' : ''}" data-label="${esc(String(c.h).replace(/<[^>]*>/g, ''))}"><div class="td-v">${v}</div></td>`; }).join('')}</tr>`).join('')}</tbody>
    ${foot ? `<tfoot><tr>${foot.map((f, k) => `<td class="${f.cls || ''}${f.v === undefined || f.v === '' ? ' td-empty' : ''}" data-label="${k ? esc(String(cols[k]?.h || '').replace(/<[^>]*>/g, '')) : ''}">${f.v ?? ''}</td>`).join('')}</tr></tfoot>` : ''}</table></div>`;
  if (onRow) setTimeout(() => { const t = document.getElementById(tid); if (t) t.querySelectorAll('tbody tr').forEach(tr => tr.onclick = e => { if (e.target.closest('button,a,input,select')) return; onRow(rows[+tr.dataset.i]); }); });
  return html;
}

/* ---------- Gráficos SVG ---------- */
const isPhone = () => window.innerWidth < 640;
function barChart(data, { h = 220, valueFmt = moneyK, color = 'url(#gBar)', labelEvery = 1, highlightLast = true } = {}) {
  const W = isPhone() ? 420 : 760, pl = 52, pr = 12, pt = 14, pb = 28;
  if (isPhone()) labelEvery = Math.max(labelEvery, Math.ceil(data.length / 6));
  const max = Math.max(1, ...data.map(d => d.v)) * 1.12;
  const bw = (W - pl - pr) / data.length;
  const ticks = 4;
  let s = `<svg class="chart" viewBox="0 0 ${W} ${h}" preserveAspectRatio="none" style="height:${h}px"><defs>
    <linearGradient id="gBar" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#22d3ee"/><stop offset="1" stop-color="#0284c7"/></linearGradient>
    <linearGradient id="gBar2" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#a5b4fc"/><stop offset="1" stop-color="#6366f1"/></linearGradient></defs>`;
  for (let i = 0; i <= ticks; i++) {
    const y = pt + (h - pt - pb) * (1 - i / ticks);
    s += `<line class="grid-line" x1="${pl}" x2="${W - pr}" y1="${y}" y2="${y}"/><text x="${pl - 8}" y="${y + 4}" text-anchor="end">${valueFmt(max * i / ticks)}</text>`;
  }
  data.forEach((d, i) => {
    const bh = (h - pt - pb) * d.v / max;
    const x = pl + i * bw + bw * .18, y = h - pb - bh;
    const last = highlightLast && i === data.length - 1;
    s += `<rect x="${x}" y="${y}" width="${bw * .64}" height="${Math.max(0, bh)}" rx="4" fill="${last ? 'url(#gBar2)' : color}"><title>${d.l}: ${valueFmt(d.v)}</title></rect>`;
    if (i % labelEvery === 0 || i === data.length - 1) s += `<text x="${x + bw * .32}" y="${h - 9}" text-anchor="middle">${d.l}</text>`;
  });
  return s + '</svg>';
}
function lineChart(series, labels, { h = 220, valueFmt = moneyK } = {}) {
  const W = isPhone() ? 420 : 760, pl = 52, pr = 14, pt = 14, pb = 28;
  const max = Math.max(1, ...series.flatMap(s => s.data)) * 1.12;
  const n = labels.length;
  const X = i => pl + (W - pl - pr) * (n === 1 ? .5 : i / (n - 1));
  const Y = v => pt + (h - pt - pb) * (1 - v / max);
  let s = `<svg class="chart" viewBox="0 0 ${W} ${h}" style="height:${h}px">`;
  for (let i = 0; i <= 4; i++) { const y = pt + (h - pt - pb) * (1 - i / 4); s += `<line class="grid-line" x1="${pl}" x2="${W - pr}" y1="${y}" y2="${y}"/><text x="${pl - 8}" y="${y + 4}" text-anchor="end">${valueFmt(max * i / 4)}</text>`; }
  labels.forEach((l, i) => { if (i % Math.ceil(n / (isPhone() ? 5 : 10)) === 0 || i === n - 1) s += `<text x="${X(i)}" y="${h - 9}" text-anchor="middle">${l}</text>`; });
  series.forEach((se, k) => {
    const pts = se.data.map((v, i) => `${X(i)},${Y(v)}`).join(' ');
    if (se.area) s += `<defs><linearGradient id="ga${k}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${se.color}" stop-opacity=".28"/><stop offset="1" stop-color="${se.color}" stop-opacity="0"/></linearGradient></defs><polygon points="${X(0)},${h - pb} ${pts} ${X(n - 1)},${h - pb}" fill="url(#ga${k})"/>`;
    s += `<polyline points="${pts}" fill="none" stroke="${se.color}" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round" ${se.dash ? 'stroke-dasharray="5 5"' : ''}/>`;
    se.data.forEach((v, i) => s += `<circle cx="${X(i)}" cy="${Y(v)}" r="3" fill="var(--card)" stroke="${se.color}" stroke-width="2"><title>${labels[i]} · ${se.name}: ${valueFmt(v)}</title></circle>`);
  });
  return s + '</svg>';
}
const PALETTE = ['#0ea5e9', '#6366f1', '#14b8a6', '#8b5cf6', '#06b6d4', '#3b82f6', '#64748b', '#22c55e'];
function donut(parts, { size = 170, thick = 26, center = '', centerSub = '' } = {}) {
  const total = sum(parts, p => p.v) || 1;
  const r = (size - thick) / 2, C = 2 * Math.PI * r;
  let off = 0;
  let s = `<svg viewBox="0 0 ${size} ${size}" style="width:${size}px;height:${size}px;flex:none"><circle cx="${size / 2}" cy="${size / 2}" r="${r}" fill="none" stroke="var(--bg-2)" stroke-width="${thick}"/>`;
  parts.forEach((p, i) => {
    const len = C * p.v / total;
    s += `<circle cx="${size / 2}" cy="${size / 2}" r="${r}" fill="none" stroke="${p.c || PALETTE[i % PALETTE.length]}" stroke-width="${thick}" stroke-dasharray="${Math.max(0, len - 2)} ${C}" stroke-dashoffset="${-off}" transform="rotate(-90 ${size / 2} ${size / 2})"><title>${p.l}: ${pct(p.v / total * 100)}</title></circle>`;
    off += len;
  });
  s += `<text x="50%" y="${size / 2 - 2}" text-anchor="middle" style="font-size:18px;font-weight:700;fill:var(--text)">${center}</text><text x="50%" y="${size / 2 + 16}" text-anchor="middle" style="font-size:11px;fill:var(--text-3)">${centerSub}</text></svg>`;
  const legend = `<div class="col" style="gap:7px;flex:1;min-width:0">${parts.map((p, i) => `<div class="flex between small"><span class="flex" style="gap:7px;min-width:0"><i style="width:10px;height:10px;border-radius:3px;background:${p.c || PALETTE[i % PALETTE.length]};flex:none"></i><span style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${p.l}</span></span><b>${pct(p.v / total * 100)}</b></div>`).join('')}</div>`;
  return `<div class="donut-wrap">${s}${legend}</div>`;
}
function hbars(items, { fmt = money, color = null } = {}) {
  const max = Math.max(1, ...items.map(i => i.v));
  return items.map((it, i) => `<div class="hbar-row"><div class="lbl" title="${esc(it.l)}">${esc(it.l)}</div><div class="bar lg"><i style="width:${it.v / max * 100}%;${color || it.c ? `background:${it.c || color}` : ''}"></i></div><div class="r strong small" style="text-align:right">${fmt(it.v)}</div></div>`).join('');
}
function sparkline(data, color = '#0ea5e9', w = 120, h = 34) {
  const max = Math.max(1, ...data), min = Math.min(...data);
  const pts = data.map((v, i) => `${i / (data.length - 1) * w},${h - 3 - (v - min) / (max - min || 1) * (h - 6)}`).join(' ');
  return `<svg viewBox="0 0 ${w} ${h}" style="width:${w}px;height:${h}px"><polyline points="${pts}" fill="none" stroke="${color}" stroke-width="2" stroke-linecap="round"/></svg>`;
}

/* ---------- Mapa de la ciudad (SVG propio, sin internet) ---------- */
/* Mapa base: San Salvador de Jujuy.
   Capa 1 (sin conexión): ríos, avenidas principales y nombres de barrios.
   Capa 2 (con internet): calles reales de OpenStreetMap (teselas CARTO), en el mismo plano que los pines. */
function cityMapBase(vb) {
  if (typeof vb === 'string') { const a = vb.trim().split(/\s+/).map(Number); vb = { x: a[0], y: a[1], w: a[2], h: a[3] }; }
  vb = vb || { x: 0, y: 0, w: 1000, h: 640 };
  const P = (lat, lon) => GEO.xy(lat, lon);
  let s = `<rect x="-200" y="-200" width="1400" height="1040" class="map-land"/>`;
  // relieve: cerros al oeste y al este del valle
  s += `<path class="map-hill" d="M0 0 H250 C220 140 300 260 260 380 C230 470 300 560 260 640 H0 Z"/><path class="map-hill" d="M1000 0 H760 C800 120 720 220 770 330 C800 400 760 470 820 640 H1000 Z"/>`;
  // ríos
  Object.entries(GEO.rios).forEach(([nom, pts]) => {
    const xy = pts.map(([la, lo]) => P(la, lo));
    const d = 'M' + xy.map(p => p.x + ' ' + p.y).join(' L');
    s += `<path class="map-river" d="${d}" stroke-width="${nom === 'Río Grande' ? 9 : 6}"/>`;
    const m = xy[Math.floor(xy.length / 2) - 1];
    s += `<text class="map-river-lbl" x="${m.x}" y="${m.y - 8}">${nom}</text>`;
  });
  // rutas principales (aproximadas)
  const via = (pts, cls = 'map-road') => `<path class="${cls}" d="M${pts.map(([la, lo]) => { const p = P(la, lo); return p.x + ' ' + p.y; }).join(' L')}"/>`;
  s += via([[-24.150, -65.318], [-24.165, -65.312], [-24.178, -65.306], [-24.1856, -65.2995], [-24.196, -65.298], [-24.207, -65.290], [-24.218, -65.279], [-24.232, -65.266], [-24.247, -65.255]]);
  s += via([[-24.1856, -65.2995], [-24.188, -65.330], [-24.190, -65.370]]);
  s += via([[-24.218, -65.279], [-24.214, -65.250], [-24.208, -65.215]]);
  // barrios
  GEO.barrios.forEach(b => { const p = P(b.lat, b.lon); s += `<circle class="map-barrio" cx="${p.x}" cy="${p.y}" r="${Math.max(18, b.r / 17)}"/><text class="map-barrio-lbl" x="${p.x}" y="${p.y + 3}">${b.n}</text>`; });
  // teselas reales (se ven cuando hay conexión a internet)
  const z = Math.max(13, Math.min(16, 13 + Math.round(Math.log2(1000 / Math.max(vb.w, 60)) + 0.15)));
  const f = Math.pow(2, GEO.Z - z), tpx = GEO.TS * f, tu = tpx * GEO.esc;
  const px0 = GEO.ox + vb.x / GEO.esc, py0 = GEO.oy + vb.y / GEO.esc, px1 = GEO.ox + (vb.x + vb.w) / GEO.esc, py1 = GEO.oy + (vb.y + vb.h) / GEO.esc;
  let t = '';
  for (let tx = Math.floor(px0 / tpx); tx <= Math.floor(px1 / tpx); tx++) for (let ty = Math.floor(py0 / tpx); ty <= Math.floor(py1 / tpx); ty++) {
    const x = (tx * tpx - GEO.ox) * GEO.esc, y = (ty * tpx - GEO.oy) * GEO.esc;
    t += `<image href="https://${'abcd'[(tx + ty) % 4]}.basemaps.cartocdn.com/light_all/${z}/${tx}/${ty}.png" x="${x.toFixed(2)}" y="${y.toFixed(2)}" width="${(tu + 0.4).toFixed(2)}" height="${(tu + 0.4).toFixed(2)}" preserveAspectRatio="none"/>`;
  }
  s += `<g class="map-tiles">${t}</g>`;
  return s;
}
/* Al acercar un mapa (viewBox chico), los pines, textos y líneas se achican en proporción
   para verse siempre del mismo tamaño en pantalla */
function ajustarMapas(root = document) {
  $$('svg.map-svg', root).forEach(svg => {
    const vb = (svg.getAttribute('viewBox') || '0 0 1000 640').split(/\s+/).map(Number);
    const k = Math.max(0.08, Math.min(1, vb[2] / 1000));
    if (svg.dataset.k === String(k) && svg.dataset.n === String(svg.childElementCount)) return;
    svg.dataset.k = k; svg.dataset.n = svg.childElementCount;
    svg.querySelectorAll('[transform]').forEach(g => {
      if (g.closest('.map-tiles')) return;
      let tr = g.dataset.tr; if (!tr) { tr = g.getAttribute('transform'); g.dataset.tr = tr; }
      if (/^translate\([^)]*\)$/.test(tr.trim()) && g.parentNode === svg || /^translate\([^)]*\)$/.test(tr.trim()) && g.parentNode.tagName === 'g' && !g.parentNode.getAttribute('transform')) g.setAttribute('transform', k < 1 ? `${tr} scale(${k})` : tr);
    });
    svg.querySelectorAll('.map-barrio-lbl, .map-river-lbl').forEach(el => el.style.fontSize = ((el.classList.contains('map-river-lbl') ? 10 : 11) * k) + 'px');
    svg.querySelectorAll('polyline, line, path:not(.map-hill)').forEach(el => {
      if (el.closest('[data-tr]') || el.closest('.map-tiles')) return;
      const sw = el.dataset.sw || el.getAttribute('stroke-width'); if (sw) { el.dataset.sw = sw; el.setAttribute('stroke-width', (parseFloat(sw) * k).toFixed(2)); }
      const da = el.dataset.da || el.getAttribute('stroke-dasharray'); if (da) { el.dataset.da = da; el.setAttribute('stroke-dasharray', da.split(/[ ,]+/).map(v => (parseFloat(v) * k).toFixed(2)).join(' ')); }
    });
  });
}
(() => { const go = () => { const mo = new MutationObserver(() => { clearTimeout(mo._t); mo._t = setTimeout(() => ajustarMapas(), 0); }); mo.observe(document.body, { childList: true, subtree: true }); };
  if (document.body) go(); else document.addEventListener('DOMContentLoaded', go); })();

// Encuadre de la ciudad: todos los comercios y el depósito, con margen
let _vbC = null;
function vbCiudad() {
  const n = DB.clientes.length;
  if (_vbC && _vbC.n === n) return _vbC.vb;
  const pts = DB.clientes.map(c => ({ x: c.x, y: c.y })).concat([DB.config.deposito]);
  const vb = typeof encuadre === 'function' ? encuadre(pts, 45, 35) : '0 0 1000 640';
  _vbC = { n, vb }; return vb;
}
function depotPin() {
  const d = DB.config.deposito;
  return `<g transform="translate(${d.x},${d.y})"><rect x="-17" y="-17" width="34" height="34" rx="9" fill="#0b1f33" stroke="#22d3ee" stroke-width="2.5"/><g transform="translate(-10,-10)" style="color:#22d3ee">${icon('warehouse').replace('class="ico"', 'width="20" height="20"')}</g><text class="lbl" y="32" text-anchor="middle">Depósito</text></g>`;
}
function clientPin(c, color, { label = false, size = 8, ring = false, title = '' } = {}) {
  return `<g class="pin" data-cli="${c.id}" transform="translate(${c.x},${c.y})">${ring ? `<circle r="${size + 6}" fill="${color}" opacity=".18"/>` : ''}<circle r="${size}" fill="${color}" stroke="#fff" stroke-width="2.5"/><title>${esc(title || c.razon)}</title>${label ? `<text class="lbl" y="${-size - 6}" text-anchor="middle">${esc(label)}</text>` : ''}</g>`;
}
function truckPin(x, y, color, label) {
  return `<g transform="translate(${x},${y})"><circle r="16" fill="${color}" class="pulse"/><circle r="15" fill="${color}" stroke="#fff" stroke-width="3"/><g transform="translate(-9,-9)" style="color:#fff">${icon('truck').replace('class="ico"', 'width="18" height="18"')}</g><text class="lbl" y="-22" text-anchor="middle">${esc(label)}</text></g>`;
}

/* ---------- Formularios ---------- */
function opt(list, sel, f = x => [x, x]) { return list.map(x => { const [v, t] = f(x); return `<option value="${esc(v)}" ${String(v) === String(sel) ? 'selected' : ''}>${esc(t)}</option>`; }).join(''); }
function field(label, inner, cls = '') { return `<div class="field ${cls}"><label>${label}</label>${inner}</div>`; }
function formData(root) {
  const o = {};
  $$('[name]', root).forEach(el => {
    if (el.type === 'checkbox') { if (el.dataset.multi) { o[el.name] = o[el.name] || []; if (el.checked) o[el.name].push(el.value); } else o[el.name] = el.checked; }
    else if (el.type === 'number') o[el.name] = el.value === '' ? null : Number(el.value);
    else o[el.name] = el.value;
  });
  return o;
}
function qtyControl(name, val = 0) {
  return `<span class="qty"><button type="button" data-q="-1">−</button><input name="${name}" value="${val}" inputmode="numeric"><button type="button" data-q="1">+</button></span>`;
}
function bindQty(root, onChange) {
  $$('.qty', root).forEach(q => {
    const inp = $('input', q);
    $$('button', q).forEach(b => b.onclick = () => { inp.value = Math.max(0, (parseInt(inp.value) || 0) + Number(b.dataset.q)); onChange && onChange(inp); });
    inp.oninput = () => { inp.value = inp.value.replace(/\D/g, ''); onChange && onChange(inp); };
  });
}
function downloadFile(name, content, type = 'text/plain') {
  if (typeof audit === 'function' && !/^auditoria_/.test(name)) audit('Exportación de datos', name);
  const blob = new Blob([content], { type }); const a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500);
}
function toCSV(rows, cols) {
  const e = v => `"${String(typeof v === 'number' ? v.toLocaleString('es-AR', { useGrouping: false, maximumFractionDigits: 2 }) : (v ?? '')).replace(/"/g, '""')}"`;
  return '﻿' + [cols.map(c => e(c.h)).join(';'), ...rows.map(r => cols.map(c => e(c.v(r))).join(';'))].join('\n');
}
