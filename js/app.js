/* ==========================================================
   Arranque, navegación, búsqueda global y alertas
   ========================================================== */
const NAV = [
  ['General', ['tablero']],
  ['Comercial', ['preventa', 'pedidos', 'clientes', 'productos', 'promociones', 'trade']],
  ['Logística', ['armado', 'reparto', 'gps', 'rendicion', 'deposito', 'rutas']],
  ['Abastecimiento', ['compras']],
  ['Finanzas', ['facturacion', 'cobranzas', 'caja']],
  ['Gestión', ['reportes', 'auditoria', 'usuarios', 'config']]
];

function showLoader() {
  let l = document.getElementById('loader');
  if (!l) { l = document.createElement('div'); l.id = 'loader'; l.innerHTML = `<div class="loader-box"><div class="brand-logo" style="width:54px;height:54px;margin:0 auto 14px"><svg viewBox="0 0 32 32" style="width:32px;height:32px"><path d="M11 5h10l-1.5 5v15.5A2.5 2.5 0 0 1 17 28h-2a2.5 2.5 0 0 1-2.5-2.5V10z" fill="currentColor"/></svg></div><div style="font-weight:700;font-size:17px">DistriFlow</div><div style="color:#8fb3d6;font-size:13px;margin-top:4px">Generando un mes de operación de ejemplo…</div><div class="loader-bar"><i></i></div></div>`; document.body.appendChild(l); }
  l.style.display = 'grid';
}
function hideLoader() { const l = document.getElementById('loader'); if (l) l.style.display = 'none'; }

function buildNav() {
  $('#nav').innerHTML = NAV.map(([g, ks]) => [g, ks.filter(k => VIEWS[k] && puedeVer(k))]).filter(([, ks]) => ks.length).map(([g, keys]) => `<div class="nav-group"><div class="nav-label">${g}</div>${keys.map(k => { const v = VIEWS[k]; const b = v.badge ? v.badge() : ''; return `<button class="nav-item ${CURRENT.view === k ? 'active' : ''}" data-view="${k}" title="${v.title}">${icon(v.icon)}<span class="nav-txt">${v.nav || v.title}</span>${b ? `<span class="badge-n">${b}</span>` : ''}</button>`; }).join('')}</div>`).join('');
  $$('#nav .nav-item').forEach(b => b.onclick = () => { go(b.dataset.view); $('#sidebar').classList.remove('open'); $('#sideBackdrop').classList.remove('open'); });
}

window.renderRoute = function () {
  const h = location.hash.replace(/^#\/?/, '');
  const [view, qs] = h.split('?');
  if (!USER) return;
  let key = VIEWS[view] ? view : ROLES[USER.rol].inicio;
  if (!puedeVer(key)) { if (view && VIEWS[view]) toast('Tu perfil no tiene acceso a esa pantalla', 'warn'); key = ROLES[USER.rol].inicio; history.replaceState(null, '', '#/' + key); }
  const params = Object.fromEntries(new URLSearchParams(qs || ''));
  if (CURRENT.view !== key && typeof stopSim === 'function' && key !== 'reparto') stopSim();
  CURRENT = { view: key, params };
  const v = VIEWS[key];
  $('#pageTitle').textContent = v.title;
  $('#pageSub').textContent = v.sub;
  document.title = `${v.title} · ${nombreNegocio()}`;
  const el = $('#view');
  const y = window.scrollY;
  try { v.render(el, params); } catch (err) { console.error(err); el.innerHTML = `<div class="card">${emptyState('Ocurrió un error al mostrar esta pantalla: ' + esc(err.message), 'alert')}</div>`; }
  if (renderRoute._last === key) window.scrollTo(0, y); else window.scrollTo(0, 0);
  renderRoute._last = key;
  buildNav();
  updateAlerts();
};

function updateAlerts() {
  const a = alertas().filter(x => puedeVer(x.ir));
  $('#alertDot').classList.toggle('on', a.length > 0);
  const d = $('#alertsDrawer');
  d.innerHTML = `<div class="modal-h"><h2>Alertas</h2><span class="badge b-bad plain">${a.length}</span><button class="icon-btn x" id="alClose">${icon('x')}</button></div>
    <div style="overflow:auto;flex:1">${a.length ? `<div class="list">${a.map(x => `<div class="li click" data-go="${x.ir}"><div class="dot-ico tone-${x.nivel === 'bad' ? 'bad' : 'warn'}">${icon(x.tipo === 'venc' ? 'clock' : x.tipo === 'stock' ? 'box' : x.tipo === 'pedido' ? 'shield' : x.tipo === 'rendicion' ? 'coins' : 'alert')}</div><div class="grow"><div class="t2" style="color:var(--text);font-size:13px;white-space:normal">${esc(x.txt)}</div></div></div>`).join('')}</div>` : emptyState('No hay alertas', 'checkCircle')}</div>`;
  $('#alClose').onclick = () => d.classList.remove('open');
  $$('[data-go]', d).forEach(b => b.onclick = () => { d.classList.remove('open'); go(b.dataset.go); });
}

function initSearch() {
  const inp = $('#globalSearch'), box = $('#searchResults');
  inp.oninput = () => {
    const q = inp.value.trim().toLowerCase();
    if (q.length < 2) { box.classList.remove('open'); return; }
    const res = [];
    if (puedeVer('clientes')) misClientes().filter(c => (c.razon + c.cuit + c.id).toLowerCase().includes(q)).slice(0, 5).forEach(c => res.push({ t: 'Cliente', l: c.razon, s: c.direccion, a: () => fichaCliente(c.id) }));
    if (puedeVer('productos') || puedeVer('deposito')) DB.productos.filter(p => (p.nombre + p.codigo + p.ean).toLowerCase().includes(q)).slice(0, 5).forEach(p => res.push({ t: 'Producto', l: p.nombre, s: `${p.codigo} · disponible ${disponible(p)}`, a: () => editarProducto(p.id) }));
    if (puedeVer('pedidos')) pedidosVisibles().filter(p => p.id.toLowerCase().includes(q)).slice(-4).forEach(p => res.push({ t: 'Pedido', l: p.id, s: cli(p.clienteId).razon, a: () => detallePedido(p.id) }));
    if (puedeVer('facturacion')) DB.facturas.filter(f => f.numero.includes(q)).slice(-4).forEach(f => res.push({ t: 'Factura', l: `${f.tipo} ${f.numero}`, s: cli(f.clienteId).razon, a: () => verFactura(f.id) }));
    box.innerHTML = res.length ? res.map((r, i) => `<div class="sr-item" data-i="${i}"><span class="sr-type">${r.t}</span><div style="min-width:0"><div class="strong" style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(r.l)}</div><div class="small muted">${esc(r.s)}</div></div></div>`).join('') : '<div class="sr-item muted">Sin resultados</div>';
    box.classList.add('open');
    $$('.sr-item[data-i]', box).forEach(el => el.onclick = () => { res[+el.dataset.i].a(); box.classList.remove('open'); inp.value = ''; $('.topbar').classList.remove('search-open'); });
  };
  document.addEventListener('click', e => { if (!e.target.closest('.topbar-search')) box.classList.remove('open'); });
}

/* Tamaño de la interfaz */
const DENSIDADES = { auto: ['Automático', 'Se ajusta al tamaño de la pantalla'], compact: ['Compacto', 'Más información en pantallas chicas'], normal: ['Normal', 'Tamaño estándar'], large: ['Amplio', 'Letras y botones más grandes'] };
function densidadPref() { try { return localStorage.getItem('distriflow_densidad') || 'auto'; } catch (e) { return 'auto'; } }
function aplicarDensidad() {
  const p = densidadPref();
  const d = p === 'auto' ? (window.innerHeight < 960 || window.innerWidth < 1500 ? 'compact' : 'normal') : p;
  const cambio = document.documentElement.dataset.density !== d;
  document.documentElement.dataset.density = d;
  return cambio;
}
function initDensidad() {
  const wrap = document.createElement('div'); wrap.style.position = 'relative';
  wrap.innerHTML = `<button class="icon-btn dens-btn" id="densBtn" title="Tamaño de la interfaz" aria-label="Tamaño de la interfaz">Aa</button><div class="dens-pop" id="densPop"></div>`;
  $('#themeBtn').before(wrap);
  const pop = $('#densPop');
  const pintar = () => { const p = densidadPref(); pop.innerHTML = `<div class="small muted" style="padding:6px 10px 4px">Tamaño de la interfaz</div>` + Object.entries(DENSIDADES).map(([k, [t, sub]]) => `<button class="${p === k ? 'on' : ''}" data-dens="${k}"><div><div>${t}</div><div class="dp-sub">${sub}</div></div></button>`).join(''); $$('[data-dens]', pop).forEach(b => b.onclick = () => { try { localStorage.setItem('distriflow_densidad', b.dataset.dens); } catch (e) { } aplicarDensidad(); pop.classList.remove('open'); if (USER) rerender(); }); };
  $('#densBtn').onclick = e => { e.stopPropagation(); pintar(); pop.classList.toggle('open'); };
  document.addEventListener('click', e => { if (!e.target.closest('#densPop')) pop.classList.remove('open'); });
  window.addEventListener('resize', () => { if (densidadPref() === 'auto' && aplicarDensidad() && USER) rerender(); });
}

/* Ventana del navegador más grande que el monitor: ajustar la vista a la parte visible */
let _avisoVentana = false;
function ajustarAPantalla() {
  try {
    const ow = window.outerWidth, oh = window.outerHeight, iw = window.innerWidth;
    if (!ow || !iw || !screen.availWidth) return;
    const zoom = Math.max(0.25, (ow - 16) / iw);
    const derecha = (screen.availLeft || 0) + screen.availWidth;
    const abajo = (screen.availTop || 0) + screen.availHeight;
    const sobraX = (window.screenX + ow - 8) - derecha;
    const sobraY = (window.screenY + oh - 8) - abajo;
    const cx = sobraX > 12 && sobraX < ow * 0.4 ? Math.round(sobraX / zoom) : 0;
    const cy = sobraY > 12 && sobraY < oh * 0.4 ? Math.round(sobraY / zoom) : 0;
    const r = document.documentElement.style;
    if (r.getPropertyValue('--recorte-x') !== cx + 'px') r.setProperty('--recorte-x', cx + 'px');
    if (r.getPropertyValue('--recorte-y') !== cy + 'px') r.setProperty('--recorte-y', cy + 'px');
    if ((cx || cy) && !_avisoVentana && typeof toast === 'function' && USER) { _avisoVentana = true; toast('La ventana del navegador es más grande que tu pantalla: ajusté la vista. Para aprovecharla mejor, maximizá la ventana (tecla Windows + ↑).', 'info'); }
  } catch (e) { }
}

function setTheme(t) {
  document.documentElement.dataset.theme = t;
  try { localStorage.setItem('distriflow_theme', t); } catch (e) { }
  $('#themeBtn').innerHTML = icon(t === 'dark' ? 'sun' : 'moon');
}

(function init() {
  let theme = 'light';
  try { theme = localStorage.getItem('distriflow_theme') || 'light'; } catch (e) { }
  aplicarDensidad();
  setTheme(theme);
  initDensidad();
  ajustarAPantalla(); window.addEventListener('resize', ajustarAPantalla); setInterval(ajustarAPantalla, 1500);
  $('#themeBtn').onclick = () => setTheme(document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark');
  $('#menuBtn').innerHTML = icon('menu');
  const side = open => { $('#sidebar').classList.toggle('open', open); $('#sideBackdrop').classList.toggle('open', open); };
  $('#menuBtn').onclick = () => side(!$('#sidebar').classList.contains('open'));
  $('#sideBackdrop').onclick = () => side(false);
  $('#searchBtn').onclick = () => { const t = $('.topbar'); t.classList.toggle('search-open'); if (t.classList.contains('search-open')) $('#globalSearch').focus(); };
  let lastPhone = window.innerWidth < 640;
  window.addEventListener('resize', () => { const ph = window.innerWidth < 640; if (ph !== lastPhone && USER) { lastPhone = ph; rerender(); } if (window.innerWidth > 820) side(false); });
  $$('[data-icon]').forEach(e => e.innerHTML = icon(e.dataset.icon, e.classList.contains('search-ico') ? 'ico-sm' : 'ico'));
  $('#alertsBtn').onclick = () => $('#alertsDrawer').classList.toggle('open');
  $('#modalBackdrop').addEventListener('mousedown', e => { if (e.target.id === 'modalBackdrop') closeModal(); });
  document.addEventListener('keydown', e => { if (e.key === 'Escape') { closeModal(); $('#alertsDrawer').classList.remove('open'); } });
  const d = new Date();
  $('#todayChip').textContent = `${DIAS_LARGO[d.getDay()]} ${d.toLocaleDateString('es-AR', { day: 'numeric', month: 'long' })}`;
  initSearch();
  const startApp = () => {
    applyBranding();
    renderUserChip();
    if (!startApp._bound) { window.addEventListener('hashchange', renderRoute); startApp._bound = true; }
    const v = location.hash.replace(/^#\/?/, '').split('?')[0];
    if (!v || !puedeVer(v)) history.replaceState(null, '', '#/' + ROLES[USER.rol].inicio);
    renderRoute();
  };
  const ready = () => {
    migrarDatos(); ensureUsuarios(); ensureGPS(); ensureCaja(); save();
    if (restaurarSesion()) startApp(); else mostrarLogin(startApp);
  };
  if (load() && DB && DB.version === 3) ready();
  else { showLoader(); setTimeout(() => { generateDemo(); hideLoader(); ready(); }, 60); }
})();
