/* ==========================================================
   Vistas comerciales: tablero, preventa, pedidos, promociones,
   clientes y productos
   ========================================================== */

/* ================= TABLERO ================= */
VIEWS.tablero = {
  title: 'Tablero', sub: 'Resumen operativo y comercial del día', icon: 'dashboard', group: 'General',
  render(el) {
    const hoy = today();
    const vHoy = ventasEntre(hoy, hoy);
    const ini = hoy.slice(0, 8) + '01';
    const mes = ventasEntre(ini, hoy);
    const diasMes = diffDays(hoy, ini) + 1;
    const mPrevIni = isoDate(new Date(parseISO(ini).getFullYear(), parseISO(ini).getMonth() - 1, 1));
    const mPrev = ventasEntre(mPrevIni, addDays(mPrevIni, diasMes - 1));
    const v30 = ventasEntre(addDays(hoy, -29), hoy);
    const saldo = sum(DB.facturas, f => f.saldo);
    const vencido = sum(DB.facturas.filter(f => f.saldo > 0.5 && f.vto < hoy), f => f.saldo);
    const stockVal = sum(DB.productos, p => stockTotal(p) * p.costo);
    const cobradoHoy = sum(DB.recibos.filter(r => r.fecha === hoy), r => r.importe);
    const hojasHoy = DB.hojas.filter(h => h.fecha === hoy);
    const enRuta = hojasHoy.filter(h => h.estado === 'en_ruta').length;
    const pedHoy = DB.pedidos.filter(p => p.fecha === hoy && p.estado !== 'anulado');
    const activos = DB.clientes.filter(c => c.estado === 'Activo');
    const compradores7 = new Set(DB.facturas.filter(f => f.fecha > addDays(hoy, -7)).map(f => f.clienteId));
    const positivacion = compradores7.size / activos.length * 100;

    const serie = ventasPorDia(21).filter(d => dayName(d.fecha) !== 'Dom' || d.fecha === hoy);
    const porCat = {};
    DB.facturas.filter(f => f.fecha > addDays(hoy, -30)).forEach(f => f.lineas.forEach(l => { const c = prod(l.prodId).categoria; porCat[c] = (porCat[c] || 0) + l.neto; }));
    const catParts = Object.entries(porCat).sort((a, b) => b[1] - a[1]).map(([l, v]) => ({ l, v }));
    const topP = {};
    DB.facturas.filter(f => f.fecha > addDays(hoy, -30)).forEach(f => f.lineas.forEach(l => topP[l.prodId] = (topP[l.prodId] || 0) + l.cant));
    const top = Object.entries(topP).sort((a, b) => b[1] - a[1]).slice(0, 7).map(([id, v]) => ({ l: prod(id).nombre, v, c: prod(id).color }));
    const rk = empleadosRol('Preventista').map(e => {
      const fs = DB.facturas.filter(f => f.fecha > addDays(hoy, -30) && pedido(f.pedidoId)?.preventistaId === e.id);
      return { e, v: sum(fs, f => f.neto), n: fs.length };
    }).sort((a, b) => b.v - a.v);
    const al = alertas();

    const ciclo = [
      ['Preventa', pedHoy.length, 'clipboard', 'tone-sky', 'preventa', 'pedidos tomados hoy'],
      ['Aprobados', DB.pedidos.filter(p => p.estado === 'aprobado').length, 'checkCircle', 'tone-teal', 'pedidos', 'listos para armar'],
      ['Bloqueados', DB.pedidos.filter(p => p.estado === 'bloqueado').length, 'shield', 'tone-bad', 'pedidos', 'revisar crédito'],
      ['En armado', DB.hojas.filter(h => h.estado === 'armada').length, 'box', 'tone-indigo', 'armado', 'hojas de ruta'],
      ['En ruta', enRuta, 'truck', 'tone-teal', 'reparto', 'camiones'],
      ['A rendir', DB.hojas.filter(h => h.estado === 'finalizada').length, 'coins', 'tone-warn', 'rendicion', 'hojas finalizadas'],
      ['Cobrado hoy', moneyK(cobradoHoy), 'wallet', 'tone-violet', 'cobranzas', 'recibos del día']
    ];
    const hr = new Date().getHours();
    const saludo = hr >= 5 && hr < 13 ? 'Buen día' : hr >= 13 && hr < 20 ? 'Buenas tardes' : 'Buenas noches';
    const nombreUsuario = (USER?.nombre || '').split(' ')[0];

    el.innerHTML = `
      <div class="hero"><div class="hero-bg"></div>
        <div style="position:relative">
          <h2>${saludo} ${esc(nombreUsuario)}, bienvenido a ${esc(nombreNegocio())}</h2>
          <p>${DIAS_LARGO[parseISO(hoy).getDay()]} ${fmtDate(hoy)} · ${hojasHoy.length} hojas de ruta hoy · ${al.length} alertas para revisar</p>
          <div class="hero-stats">
            <div><div class="hs-v">${money(vHoy.neto)}</div><div class="hs-l">Facturado hoy (neto)</div></div>
            <div><div class="hs-v">${num(vHoy.bultos)}</div><div class="hs-l">Bultos despachados</div></div>
            <div><div class="hs-v">${enRuta}/${hojasHoy.length}</div><div class="hs-l">Camiones en ruta</div></div>
            <div><div class="hs-v">${pedHoy.length}</div><div class="hs-l">Pedidos para mañana</div></div>
          </div>
        </div>
      </div>
      <div class="card mt"><div class="cycle">${ciclo.map((c, i) => `${i ? `<div class="cycle-arrow">${icon('chevronRight')}</div>` : ''}<div class="cycle-step" data-go="${c[4]}"><div class="cs-ico ${c[3]}">${icon(c[2])}</div><div class="cs-n">${c[1]}</div><div class="cs-l">${c[0]}</div><div class="small muted">${c[5]}</div></div>`).join('')}</div></div>
      <div class="grid g-4 mt">
        ${kpi('Ventas del mes (neto)', moneyK(mes.neto), { ico: 'chart', tone: 'sky', foot: delta(mes.neto, mPrev.neto, ' vs. mismo período del mes anterior') })}
        ${kpi('Margen bruto 30 días', pct(v30.neto ? v30.margen / v30.neto * 100 : 0), { ico: 'percent', tone: 'teal', foot: `${moneyK(v30.margen)} de margen sobre ${moneyK(v30.neto)}` })}
        ${kpi('Deuda en la calle', moneyK(saldo), { ico: 'wallet', tone: vencido > 0 ? 'warn' : 'indigo', foot: `<span class="${vencido ? 'down' : ''}">${moneyK(vencido)} vencido</span>` })}
        ${kpi('Cobertura de clientes (7 días)', pct(positivacion), { ico: 'target', tone: 'violet', foot: `${compradores7.size} de ${activos.length} clientes compraron` })}
      </div>
      <div class="grid g-21 mt">
        ${card('Ventas diarias', barChart(serie.map(d => ({ l: fmtDateShort(d.fecha), v: d.neto })), { labelEvery: 2 }), { sub: 'Facturación neta de los últimos 21 días', right: `<span class="badge b-sky plain">Stock valorizado ${moneyK(stockVal)}</span>` })}
        ${card('Ventas por categoría', donut(catParts, { center: moneyK(sum(catParts, p => p.v)), centerSub: '30 días' }), { sub: 'Participación en la facturación neta' })}
      </div>
      <div class="grid g-32 mt">
        ${card('Flota en vivo', `<div class="map-wrap">${miniFleetMap()}</div>`, { flush: true, sub: 'Posición simulada de camiones y entregas del día', right: `<button class="btn sm" data-go="reparto">${icon('map', 'ico-sm')} Abrir seguimiento</button>` })}
        ${card('Hojas de ruta de hoy', hojasHoy.length ? `<div class="list">${hojasHoy.map(h => { const done = h.pedidos.filter(id => h.entregas[id].estado !== 'pendiente').length; const v = veh(h.vehiculoId); return `<div class="li click" data-go="reparto"><div class="dot-ico tone-sky">${icon('truck')}</div><div class="grow"><div class="t1">${h.id} · ${esc(emp(h.choferId)?.nombre)}</div><div class="t2">${v.patente} · Zona ${ruta(h.rutaId)?.nombre || ''} · ${done}/${h.pedidos.length} entregas</div><div class="mt-s">${progress(done, h.pedidos.length, done === h.pedidos.length ? 'ok' : '')}</div></div>${estadoHojaBadge(h.estado)}</div>`; }).join('')}</div>` : emptyState('No hay hojas de ruta para hoy', 'truck'), { flush: true })}
      </div>
      <div class="grid g-3 mt">
        ${card('Productos más vendidos', hbars(top, { fmt: v => num(v) + ' bultos' }), { sub: 'Bultos facturados, 30 días' })}
        ${card('Ranking de preventistas', `<div class="list">${rk.map((r, i) => `<div class="li">${avatar(r.e.nombre, r.e.color, 34)}<div class="grow"><div class="t1">${i + 1}. ${esc(r.e.nombre)}</div><div class="t2">${r.n} facturas · promedio ${money(r.n ? r.v / r.n : 0)} por factura</div></div><div class="strong">${moneyK(r.v)}</div></div>`).join('')}</div>`, { flush: true, sub: 'Venta neta 30 días' })}
        ${card('Alertas', al.length ? `<div class="list" style="max-height:330px;overflow:auto">${al.slice(0, 12).map(a => `<div class="li click" data-go="${a.ir}"><div class="dot-ico tone-${a.nivel === 'bad' ? 'bad' : 'warn'}">${icon(a.tipo === 'venc' ? 'clock' : a.tipo === 'stock' ? 'box' : a.tipo === 'pedido' ? 'shield' : a.tipo === 'rendicion' ? 'coins' : 'alert')}</div><div class="grow"><div class="t2" style="color:var(--text);font-size:12.8px;white-space:normal">${esc(a.txt)}</div></div></div>`).join('')}</div>` : emptyState('Todo en orden', 'checkCircle'), { flush: true, sub: `${al.length} pendientes` })}
      </div>`;
    $$('[data-go]', el).forEach(b => { if (puedeVer(b.dataset.go)) b.onclick = () => go(b.dataset.go); else b.style.cursor = 'default'; });
  }
};

function truckPosition(h) {
  const dep = DB.config.deposito;
  const pts = [dep, ...h.pedidos.map(id => cli(pedido(id).clienteId))];
  if (h.estado === 'finalizada' || h.estado === 'rendida') return { x: dep.x + 22, y: dep.y + 18 };
  const done = h.pedidos.filter(id => h.entregas[id].estado !== 'pendiente').length;
  const a = pts[done], b = pts[done + 1] || dep;
  const t = h._t ?? 0.45;
  return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
}
function miniFleetMap() {
  const hs = DB.hojas.filter(h => h.fecha === today());
  let s = `<svg class="map-svg" viewBox="${vbCiudad()}">${cityMapBase(vbCiudad())}`;
  hs.forEach(h => {
    const col = ruta(h.rutaId)?.color || '#0ea5e9';
    const pts = [DB.config.deposito, ...h.pedidos.map(id => cli(pedido(id).clienteId))];
    s += `<polyline points="${pts.map(p => p.x + ',' + p.y).join(' ')}" fill="none" stroke="${col}" stroke-width="4" stroke-dasharray="2 9" stroke-linecap="round" opacity=".8"/>`;
    h.pedidos.forEach(id => { const e = h.entregas[id]; const c = cli(pedido(id).clienteId); s += clientPin(c, e.estado === 'pendiente' ? '#94a3b8' : e.estado === 'rechazado' ? '#ef4444' : e.estado === 'parcial' ? '#f59e0b' : '#10b981', { size: 7 }); });
  });
  s += depotPin();
  hs.filter(h => h.estado === 'en_ruta').forEach(h => { const p = truckPosition(h); s += truckPin(p.x, p.y, ruta(h.rutaId)?.color || '#0ea5e9', veh(h.vehiculoId).patente); });
  return s + `</svg><div class="map-legend"><span><i style="background:#10b981"></i>Entregado</span><span><i style="background:#f59e0b"></i>Parcial</span><span><i style="background:#ef4444"></i>Rechazado</span><span><i style="background:#94a3b8"></i>Pendiente</span></div>`;
}

/* ================= PREVENTA ================= */
const PV = { rutaId: 'RN', dia: null, cli: null, cart: {}, cat: 'Todas', q: '', formaPago: null, obs: '', tab: 'pedido' };
VIEWS.preventa = {
  title: 'Preventa', sub: 'Toma de pedidos en ruta con promociones automáticas', icon: 'clipboard', group: 'Comercial',
  render(el, params) {
    if (!PV.dia) PV.dia = dayName(today()) === 'Dom' ? 'Lun' : dayName(today());
    if (USER.rol === 'preventista') PV.rutaId = miRuta();
    if (params.cli) { const c = cli(params.cli); if (c) { PV.rutaId = c.rutaId; if (PV.cli !== c.id) { PV.cli = c.id; PV.cart = {}; PV.formaPago = null; } } }
    const r = ruta(PV.rutaId);
    const clientes = DB.clientes.filter(c => c.rutaId === PV.rutaId && c.diasVisita.includes(PV.dia) && c.estado !== 'Inactivo').sort((a, b) => a.secuencia - b.secuencia);
    const hoy = today();
    const estadoVisita = c => {
      if (DB.pedidos.some(p => p.clienteId === c.id && p.fecha === hoy && p.estado !== 'anulado')) return ['Pedido tomado', 'b-ok'];
      const nc = DB.noCompras.find(n => n.clienteId === c.id && n.fecha === hoy); if (nc) return ['No compra: ' + nc.motivo, 'b-warn'];
      return ['Pendiente', 'b-gray'];
    };
    const visitados = clientes.filter(c => estadoVisita(c)[0] !== 'Pendiente').length;
    const ventaRuta = sum(DB.pedidos.filter(p => p.fecha === hoy && p.estado !== 'anulado' && cli(p.clienteId).rutaId === PV.rutaId), p => p.calc.total);

    el.innerHTML = `
      <div class="toolbar">
        <div class="seg">${DB.rutas.filter(x => x.tipo === 'Preventa' && (USER.rol !== 'preventista' || x.id === PV.rutaId)).map(x => `<button class="${x.id === PV.rutaId ? 'on' : ''}" data-ruta="${x.id}">Ruta ${x.nombre}</button>`).join('')}</div>
        <div class="seg">${['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'].map(d => `<button class="${d === PV.dia ? 'on' : ''}" data-dia="${d}">${d}</button>`).join('')}</div>
        <div class="spacer"></div>
        <div class="flex small muted">${avatar(emp(r.empleadoId).nombre, emp(r.empleadoId).color, 28)} <span><b style="color:var(--text)">${esc(emp(r.empleadoId).nombre)}</b> · ${visitados}/${clientes.length} visitados · ${money(ventaRuta)} vendido hoy</span></div>
      </div>
      <div class="grid pv-layout ${PV.cli && cli(PV.cli) ? 'has-cli' : ''}" style="grid-template-columns: 280px minmax(0,1fr); align-items:start">
        <div class="card">
          <div class="card-h"><div><h3>Hoja de ruta del preventista</h3><div class="sub">${clientes.length} clientes · orden de visita sugerido</div></div></div>
          <div style="padding:10px 12px 0">${progress(visitados, clientes.length, 'ok')}</div>
          <div class="list" style="max-height:calc(100vh - 290px);overflow:auto;margin-top:6px">
            ${clientes.map((c, i) => { const [t, b] = estadoVisita(c); const mora = diasMoraMax(c.id); return `<div class="li click ${PV.cli === c.id ? 'sel' : ''}" data-cli="${c.id}"><div class="dot-ico tone-sky" style="font-weight:700;font-size:12.5px">${i + 1}</div><div class="grow"><div class="t1">${esc(c.razon)}</div><div class="t2">${esc(c.canal)} · ${esc(c.direccion)}</div><div style="margin-top:5px" class="flex wrap">${badge(t, b)}${mora > 15 ? badge('Mora ' + mora + ' d', 'b-bad') : ''}</div></div></div>`; }).join('') || emptyState('Sin clientes para este día')}
          </div>
        </div>
        <div id="pvMain">${PV.cli && cli(PV.cli) ? '' : mapaRutaPreventa(clientes, estadoVisita, r)}</div>
      </div>`;
    $$('[data-ruta]', el).forEach(b => b.onclick = () => { PV.rutaId = b.dataset.ruta; PV.cli = null; PV.cart = {}; go('preventa'); rerender(); });
    $$('[data-dia]', el).forEach(b => b.onclick = () => { PV.dia = b.dataset.dia; PV.cli = null; PV.cart = {}; rerender(); });
    $$('[data-cli]', el).forEach(b => b.onclick = () => { if (PV.cli !== b.dataset.cli) { PV.cli = b.dataset.cli; PV.cart = {}; PV.formaPago = null; PV.obs = ''; } if (location.hash.includes('cli=')) go('preventa'); else rerender(); });
    if (PV.cli && cli(PV.cli)) renderPedidoCliente($('#pvMain', el));
  }
};
function mapaRutaPreventa(clientes, estadoVisita, r) {
  const dep = DB.config.deposito;
  const col = { 'Pedido tomado': '#10b981', 'Pendiente': '#94a3b8' };
  const est = c => { const t = estadoVisita(c)[0]; return t.startsWith('No compra') ? 'No compra' : t; };
  const color = c => est(c) === 'No compra' ? '#f59e0b' : col[est(c)];
  const proxIdx = clientes.findIndex(c => est(c) === 'Pendiente');
  const prox = proxIdx >= 0 ? clientes[proxIdx] : null;
  const km = distanciaRuta(clientes.map(c => c.id));
  // posición simulada del preventista: entre el último visitado y el próximo pendiente
  let pos = dep;
  if (prox) { const prev = proxIdx > 0 ? clientes[proxIdx - 1] : dep; pos = { x: prev.x + (prox.x - prev.x) * .55, y: prev.y + (prox.y - prev.y) * .55 }; }
  else if (clientes.length) { const u = clientes[clientes.length - 1]; pos = { x: u.x + 14, y: u.y + 14 }; }
  const pts = [dep, ...clientes, dep];
  const hechos = proxIdx < 0 ? clientes.length : proxIdx;
  const pendientes = clientes.filter(c => est(c) === 'Pendiente').length;
  // encuadre automático sobre la zona de la ruta (manteniendo la proporción del mapa)
  const fr = clientes.length ? clientes : pts; // encuadre sobre los clientes (el depósito queda fuera si está lejos)
  const xs = fr.map(p => p.x), ys = fr.map(p => p.y);
  let x0 = Math.min(...xs) - 22, x1 = Math.max(...xs) + 22, y0 = Math.min(...ys) - 22, y1 = Math.max(...ys) + 18;
  if (x1 - x0 < 100) { const m = (x0 + x1) / 2; x0 = m - 50; x1 = m + 50; }
  let w = x1 - x0, hh = y1 - y0; const ar = 1000 / 640;
  if (w / hh < ar) { const nw = hh * ar; x0 -= (nw - w) / 2; w = nw; } else { const nh = w / ar; y0 -= (nh - hh) / 2; hh = nh; }
  w = Math.min(w, 1000); hh = Math.min(hh, 640); x0 = Math.max(0, Math.min(x0, 1000 - w)); y0 = Math.max(0, Math.min(y0, 640 - hh));
  let s = `<svg class="map-svg" viewBox="${Math.round(x0)} ${Math.round(y0)} ${Math.round(w)} ${Math.round(hh)}">${cityMapBase({ x: x0, y: y0, w, h: hh })}
    <polyline points="${pts.map(p => p.x + ',' + p.y).join(' ')}" fill="none" stroke="${r.color}" stroke-width="4" stroke-dasharray="3 9" stroke-linecap="round" opacity=".75"/>
    ${hechos ? `<polyline points="${[dep, ...clientes.slice(0, hechos)].map(p => p.x + ',' + p.y).join(' ')}" fill="none" stroke="#10b981" stroke-width="5" stroke-linecap="round" stroke-linejoin="round" opacity=".9"/>` : ''}`;
  clientes.forEach((c, i) => {
    const isProx = prox && c.id === prox.id;
    s += `<g class="pin" data-cli="${c.id}" transform="translate(${c.x},${c.y})">${isProx ? `<circle r="22" fill="${r.color}" class="pulse"/>` : ''}<circle r="${isProx ? 15 : 13}" fill="${isProx ? r.color : color(c)}" stroke="#fff" stroke-width="3"/><text y="4.5" text-anchor="middle" style="fill:#fff;font-size:12px;font-weight:700">${i + 1}</text>${isProx ? `<text class="lbl" y="-24" text-anchor="middle">${esc(c.razon.length > 26 ? c.razon.slice(0, 25) + '…' : c.razon)}</text>` : ''}<title>${esc(c.razon)} · ${esc(estadoVisita(c)[0])} · tocá para tomar el pedido</title></g>`;
  });
  s += depotPin();
  const e = emp(r.empleadoId);
  s += `<g transform="translate(${pos.x},${pos.y})"><circle r="17" fill="${e.color}" class="pulse"/><circle r="15" fill="${e.color}" stroke="#fff" stroke-width="3"/><text y="4.5" text-anchor="middle" style="fill:#fff;font-size:11px;font-weight:700">${e.nombre.split(' ').map(x => x[0]).join('')}</text><text class="lbl" y="-22" text-anchor="middle">${esc(e.nombre.split(' ')[0])} (vos)</text></g></svg>`;
  const legend = `<div class="map-legend"><span><i style="background:#10b981"></i>Pedido tomado</span><span><i style="background:#f59e0b"></i>No compra</span><span><i style="background:#94a3b8"></i>Pendiente</span><span><i style="background:${r.color}"></i>Próximo cliente</span></div>`;
  const tomados = clientes.filter(c => est(c) === 'Pedido tomado').length;
  return `<div class="card">
    <div class="card-h"><div class="dot-ico tone-sky">${icon('map')}</div><div><h3>Mapa de la ruta · ${esc(PV.dia === dayName(today()) ? 'hoy' : DIAS_LARGO[DIAS.indexOf(PV.dia)])}</h3><div class="sub">Ruta ${esc(r.nombre)} · ${clientes.length} clientes en orden de visita · ${num(km)} km estimados</div></div>
      <div class="right">${badge(tomados + ' con pedido', 'b-ok')}${badge(pendientes + ' por visitar', 'b-gray')}</div></div>
    ${prox ? `<div class="card-b" style="display:flex;gap:14px;align-items:center;border-bottom:1px solid var(--line);background:var(--primary-soft)">
      <div class="dot-ico" style="background:${r.color};color:#fff;font-weight:700">${proxIdx + 1}</div>
      <div style="flex:1;min-width:0"><div class="small muted">Próximo cliente</div><div class="strong">${esc(prox.razon)}</div><div class="small muted">${esc(prox.direccion)} · recibe ${esc(prox.horario)}${saldoCliente(prox.id) > 0.5 ? ' · saldo ' + money(saldoCliente(prox.id)) : ''}${diasMoraMax(prox.id) > 15 ? ' · <span class="down">deuda vencida</span>' : ''}</div></div>
      <button class="btn primary" data-cli="${prox.id}">${icon('clipboard', 'ico-sm')} Tomar pedido</button></div>`
    : clientes.length ? `<div class="card-b" style="border-bottom:1px solid var(--line)"><div class="note ok">${icon('checkCircle')}<div>Ruta completa: visitaste a todos los clientes del día.</div></div></div>` : ''}
    <div class="map-wrap" style="border-radius:0 0 var(--radius) var(--radius)">${s}${legend}</div>
  </div>
  <div class="small muted" style="margin-top:8px">Tocá un cliente en el mapa o en la lista para tomar su pedido. La posición del preventista es simulada; en la app del celular se toma del GPS.</div>`;
}
function sugerido(c) {
  const fs = DB.facturas.filter(f => f.clienteId === c.id).slice(-4);
  const m = {};
  fs.forEach(f => f.lineas.forEach(l => m[l.prodId] = (m[l.prodId] || 0) + l.cant));
  const out = {};
  Object.entries(m).forEach(([k, v]) => out[k] = Math.max(1, Math.round(v / Math.max(1, fs.length))));
  return out;
}
function renderPedidoCliente(box) {
  const c = cli(PV.cli);
  const saldo = saldoCliente(c.id), mora = diasMoraMax(c.id);
  const dispCred = c.condPago > 0 ? c.limite - saldo : null;
  const env = c.envases || {};
  const ult = DB.facturas.filter(f => f.clienteId === c.id).slice(-1)[0];
  const formaPago = PV.formaPago || (c.condPago > 0 ? 'Cuenta corriente' : 'Contado');
  const items = Object.entries(PV.cart).map(([prodId, cant]) => ({ prodId, cant })).filter(i => i.cant > 0);
  const calc = calcPedido(c.id, items, { formaPago });
  const cats = ['Todas', ...new Set(DB.productos.map(p => p.categoria))];
  const sug = sugerido(c);
  const prods = DB.productos.filter(p => p.activo && (PV.cat === 'Todas' || p.categoria === PV.cat) && (!PV.q || (p.nombre + p.codigo).toLowerCase().includes(PV.q.toLowerCase())));
  const promosCli = DB.promociones.filter(pr => promoVigente(pr, c));
  const cr = evalCredito(c, calc.total);

  box.innerHTML = `
    <div class="card">
      <div class="card-h">
        <div class="dot-ico tone-indigo">${icon('store')}</div>
        <div><h3>${esc(c.razon)}</h3><div class="sub">${esc(c.direccion)} · ${esc(c.canal)} · ${esc(c.condIva)} · Lista ${esc(c.lista)} · Recibe ${esc(c.horario)}</div></div>
        <div class="right"><button class="btn sm" id="pvMapa">${icon('map', 'ico-sm')} Mapa de la ruta</button><button class="btn sm" id="pvFicha">${icon('eye', 'ico-sm')} Ficha</button><button class="btn sm" id="pvNoCompra">${icon('xCircle', 'ico-sm')} No compra</button></div>
      </div>
      <div class="card-b"><div class="grid g-5" style="gap:12px">
        <div><div class="small muted">Saldo cuenta corriente</div><div class="strong">${money(saldo)}</div></div>
        <div><div class="small muted">Crédito disponible</div><div class="strong ${dispCred !== null && dispCred < 0 ? 'down' : ''}">${dispCred === null ? 'Contado' : money(dispCred)}</div></div>
        <div><div class="small muted">Deuda vencida</div><div class="strong ${mora ? 'down' : ''}">${mora ? mora + ' días' : 'Al día'}</div></div>
        <div><div class="small muted">Envases en su poder</div><div class="strong">${Object.entries(env).filter(([, v]) => v > 0).map(([k, v]) => `${v} ${k === 'BOT1L' ? 'bot.' : k === 'CAJ12' ? 'caj.' : k === 'BAR30' ? 'barr.' : 'bid.'}`).join(' · ') || '—'}</div></div>
        <div><div class="small muted">Última compra</div><div class="strong">${ult ? fmtDate(ult.fecha) + ' · ' + moneyK(ult.total) : '—'}</div></div>
      </div></div>
    </div>
    <div class="grid mt pv-order" style="grid-template-columns: minmax(0,1fr) 350px; align-items:start">
      <div class="card">
        <div class="card-h" style="flex-wrap:wrap">
          <div class="seg" style="flex-wrap:wrap">${cats.map(x => `<button class="${x === PV.cat ? 'on' : ''}" data-cat="${x}">${x}</button>`).join('')}</div>
          <div class="right"><div class="search-box"><span class="s-ico">${icon('search', 'ico-sm')}</span><input class="input sm" id="pvQ" placeholder="Buscar producto" value="${esc(PV.q)}" style="width:180px"></div><button class="btn sm teal" id="pvSug">${icon('sparkles', 'ico-sm')} Pedido sugerido</button></div>
        </div>
        <div class="card-b"><div class="prod-grid">
          ${prods.map(p => { const d = disponible(p); const inCart = PV.cart[p.id] || 0; const pr = promosCli.find(x => enAlcance(x, p) && x.tipo !== 'contado'); return `<div class="prod-card" data-add="${p.id}" style="${inCart ? 'border-color:var(--primary);background:var(--primary-soft)' : ''}">
            ${pr ? `<span class="pc-badge promo-tag">${icon('tag', 'ico-sm')}Promo</span>` : ''}
            <div class="flex">${prodDot(p, 30)}<div class="pc-cat">${p.categoria}</div></div>
            <div class="pc-name">${esc(p.nombre)}</div>
            <div class="small muted">${p.presentacion} · x${p.unidadesBulto}${p.envase ? ' · retornable' : ''}</div>
            <div class="flex between"><div class="pc-price">${money(precioLista(p, c))}</div>${inCart ? `<span class="badge b-sky plain">${inCart} en pedido</span>` : ''}</div>
            <div class="pc-stock ${d < 10 ? 'down' : ''}">Disponible: ${d} bultos${sug[p.id] ? ` · suele llevar ${sug[p.id]}` : ''}</div>
          </div>`; }).join('')}
        </div></div>
      </div>
      <div class="card pv-cart" style="position:sticky;top:84px">
        <div class="card-h"><div><h3>Pedido</h3><div class="sub">Entrega ${fmtDate(nextWorkday(today()))}</div></div><div class="right">${items.length ? `<button class="btn xs ghost" id="pvClear">Vaciar</button>` : ''}</div></div>
        <div class="card-b">
          ${items.length ? calc.lineas.map(l => { const p = prod(l.prodId); return `<div class="cart-line"><div style="min-width:0"><div class="strong small" style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(p.nombre)}</div><div class="small muted">${money(l.precio)} c/u${l.desc ? ` · <span class="promo-tag">-${num(l.desc)}%</span>` : ''}</div></div>${qtyControl('q_' + l.prodId, l.cant)}<div class="r strong small" style="text-align:right">${money(l.neto)}</div><button class="btn xs ghost" data-del="${l.prodId}">${icon('x', 'ico-sm')}</button></div>`; }).join('') : emptyState('Tocá un producto para agregarlo', 'cart')}
          ${calc.bonifs.map(b => `<div class="cart-line"><div class="small"><span class="promo-tag">${icon('gift', 'ico-sm')} Bonificado</span> <b>${esc(prod(b.prodId).nombre)}</b></div><div class="c strong">${b.cant}</div><div class="r small up" style="text-align:right">sin cargo</div><div></div></div>`).join('')}
          ${calc.hints.slice(0, 3).map(h => `<div class="promo-hint">${icon('sparkles', 'ico-sm')}<span>${esc(h.txt)}</span></div>`).join('')}
          ${items.length ? `
          <div class="divider"></div>
          <div class="form-grid">
            ${field('Forma de pago', `<select class="input sm" id="pvPago">${opt(c.condPago > 0 ? ['Cuenta corriente', 'Contado'] : ['Contado'], formaPago)}</select>`)}
            ${field('Bultos / Peso', `<div class="input sm" style="display:flex;align-items:center;background:var(--card-2)">${calc.bultos} b · ${num(calc.kg)} kg</div>`)}
            ${field('Observaciones', `<input class="input sm" id="pvObs" value="${esc(PV.obs)}" placeholder="Ej: entregar antes de las 10">`, 'full')}
          </div>
          <div class="divider"></div>
          <div class="totals">
            <div class="row"><span class="muted">Subtotal lista</span><span>${money2(calc.bruto)}</span></div>
            ${calc.descuentos ? `<div class="row"><span class="muted">Descuentos promociones</span><span class="up">−${money2(calc.descuentos)}</span></div>` : ''}
            ${calc.bonifValor ? `<div class="row"><span class="muted">Bonificado en producto</span><span class="up">${money2(calc.bonifValor)}</span></div>` : ''}
            <div class="row"><span class="muted">Neto gravado</span><span>${money2(calc.neto)}</span></div>
            ${calc.internos ? `<div class="row"><span class="muted">Impuestos internos</span><span>${money2(calc.internos)}</span></div>` : ''}
            <div class="row"><span class="muted">IVA ${DB.config.impuestos.iva}%</span><span>${money2(calc.iva)}</span></div>
            ${calc.percep ? `<div class="row"><span class="muted">Percepción IIBB ${DB.config.impuestos.percepIIBB}%</span><span>${money2(calc.percep)}</span></div>` : ''}
            <div class="row grand"><span>Total</span><span>${money2(calc.total)}</span></div>
          </div>
          ${calc.aplicadas.length ? `<div class="mt-s col" style="gap:5px">${calc.aplicadas.map(a => `<div class="flex between small"><span class="promo-tag">${icon('tag', 'ico-sm')}${esc(a.nombre)}</span><span class="muted">${a.bultos ? a.bultos + ' b. sin cargo' : '−' + money(a.monto)}</span></div>`).join('')}</div>` : ''}
          ${DB.config.pedidoMinimo && calc.total < DB.config.pedidoMinimo ? `<div class="note warn mt-s">${icon('alert')}<div>El pedido mínimo es de <b>${money(DB.config.pedidoMinimo)}</b>. Faltan ${money(DB.config.pedidoMinimo - calc.total)}.</div></div>` : ''}
          ${!cr.ok ? `<div class="note bad mt-s">${icon('shield')}<div>El pedido quedará <b>bloqueado</b>: ${esc(cr.motivo)}. Administración debe liberarlo.</div></div>` : ''}
          ${can('tomarPedido') ? `<button class="btn primary w-100 mt" style="justify-content:center;height:42px" id="pvOk" ${DB.config.pedidoMinimo && calc.total < DB.config.pedidoMinimo ? 'disabled' : ''}>${icon('check')} Confirmar pedido</button>` : `<div class="note mt">${icon('info')}<div>Tu perfil puede consultar pero no confirmar pedidos.</div></div>`}` : ''}
        </div>
      </div>
    </div>
    ${items.length ? `<button class="pv-bar" id="pvBar"><span class="pv-bar-n">${calc.bultos} b</span><span style="flex:1;text-align:left;white-space:nowrap">Ver pedido</span><b>${money(calc.total)}</b>${icon('chevronDown', 'ico-sm')}</button>` : ''}`;

  const bar = $('#pvBar', box);
  if (bar) {
    bar.onclick = () => $('.pv-cart', box).scrollIntoView({ behavior: 'smooth', block: 'start' });
    if ('IntersectionObserver' in window) { const io = new IntersectionObserver(([e]) => bar.style.display = e.isIntersecting ? 'none' : '', { threshold: 0.15 }); io.observe($('.pv-cart', box)); }
  }
  $$('[data-cat]', box).forEach(b => b.onclick = () => { PV.cat = b.dataset.cat; renderPedidoCliente(box); });
  const q = $('#pvQ', box); q.oninput = () => { PV.q = q.value; clearTimeout(q._t); q._t = setTimeout(() => { renderPedidoCliente(box); const n = $('#pvQ', box); n.focus(); n.setSelectionRange(n.value.length, n.value.length); }, 250); };
  $$('[data-add]', box).forEach(b => b.onclick = () => { PV.cart[b.dataset.add] = (PV.cart[b.dataset.add] || 0) + 1; renderPedidoCliente(box); });
  $$('[data-del]', box).forEach(b => b.onclick = () => { delete PV.cart[b.dataset.del]; renderPedidoCliente(box); });
  bindQty(box, inp => { const id = inp.name.slice(2); PV.cart[id] = parseInt(inp.value) || 0; clearTimeout(box._t); box._t = setTimeout(() => renderPedidoCliente(box), 350); });
  $('#pvSug', box).onclick = () => { const s = sugerido(c); if (!Object.keys(s).length) return toast('El cliente no tiene historial de compras', 'warn'); PV.cart = { ...s }; renderPedidoCliente(box); toast('Pedido sugerido cargado según las últimas compras'); };
  const clr = $('#pvClear', box); if (clr) clr.onclick = () => { PV.cart = {}; renderPedidoCliente(box); };
  const pg = $('#pvPago', box); if (pg) pg.onchange = () => { PV.formaPago = pg.value; renderPedidoCliente(box); };
  const ob = $('#pvObs', box); if (ob) ob.oninput = () => PV.obs = ob.value;
  $('#pvFicha', box).onclick = () => fichaCliente(c.id);
  $('#pvMapa', box).onclick = () => { PV.cli = null; PV.cart = {}; if (location.hash.includes('cli=')) go('preventa'); else rerender(); };
  $('#pvNoCompra', box).onclick = () => openModal({
    title: 'Registrar no compra', size: 'narrow',
    body: `<p class="muted" style="margin-top:0">${esc(c.razon)}</p>${field('Motivo', `<select class="input" id="ncM">${opt(['Tiene stock', 'Cerrado', 'Sin dinero', 'Compró a la competencia', 'Encargado ausente', 'Otro'])}</select>`)}`,
    footer: `<button class="btn" data-close>Cancelar</button><button class="btn primary" id="ncOk">Registrar</button>`,
    onMount: m => $('#ncOk', m).onclick = () => { registrarNoCompra(c.id, $('#ncM', m).value, ruta(c.rutaId).empleadoId); closeModal(); toast('Visita registrada como no compra', 'warn'); PV.cli = null; rerender(); }
  });
  const ok = $('#pvOk', box);
  if (ok) ok.onclick = () => {
    const pe = crearPedido({ clienteId: c.id, items, formaPago, obs: PV.obs, preventistaId: ruta(c.rutaId).empleadoId });
    PV.cart = {}; PV.obs = ''; PV.formaPago = null;
    toast(pe.estado === 'bloqueado' ? `${pe.id} registrado pero BLOQUEADO: ${pe.motivoBloqueo}` : `${pe.id} confirmado · ${money(pe.calc.total)} · entrega ${fmtDate(pe.fechaEntrega)}`, pe.estado === 'bloqueado' ? 'warn' : 'ok');
    rerender();
  };
}

/* ================= PEDIDOS ================= */
const PD = { tab: 'todos', q: '', desde: null };
VIEWS.pedidos = {
  title: 'Pedidos', sub: 'Control, aprobación de crédito y seguimiento', icon: 'cart', group: 'Comercial',
  badge: () => pedidosVisibles().filter(p => p.estado === 'bloqueado').length || '',
  render(el) {
    if (!PD.desde) PD.desde = addDays(today(), -7);
    const tabs = [['todos', 'Todos'], ['bloqueado', 'Bloqueados'], ['aprobado', 'Aprobados'], ['en_carga', 'En armado'], ['en_reparto', 'En reparto'], ['entregado', 'Entregados'], ['problemas', 'Rechazos/parciales']];
    let rows = pedidosVisibles().filter(p => p.fecha >= PD.desde || ['bloqueado', 'aprobado', 'en_carga', 'en_reparto'].includes(p.estado));
    const cnt = k => k === 'todos' ? rows.length : k === 'problemas' ? rows.filter(p => ['rechazado', 'parcial'].includes(p.estado)).length : rows.filter(p => p.estado === k).length;
    if (PD.tab === 'problemas') rows = rows.filter(p => ['rechazado', 'parcial'].includes(p.estado));
    else if (PD.tab !== 'todos') rows = rows.filter(p => p.estado === PD.tab);
    if (PD.q) { const q = PD.q.toLowerCase(); rows = rows.filter(p => (p.id + cli(p.clienteId).razon).toLowerCase().includes(q)); }
    rows = rows.slice().sort((a, b) => (b.fecha + b.hora).localeCompare(a.fecha + a.hora));
    el.innerHTML = `
      <div class="grid g-4">
        ${kpi('Pedidos tomados hoy', pedidosVisibles().filter(p => p.fecha === today()).length, { ico: 'clipboard', tone: 'sky', foot: money(sum(pedidosVisibles().filter(p => p.fecha === today() && p.estado !== 'anulado'), p => p.calc.total)) + ' en total' })}
        ${kpi('Bloqueados por crédito', cnt('bloqueado'), { ico: 'shield', tone: 'bad', foot: 'Requieren liberación de administración' })}
        ${kpi('Listos para armar', cnt('aprobado'), { ico: 'box', tone: 'teal', foot: num(sum(pedidosVisibles().filter(p => p.estado === 'aprobado'), p => p.calc.bultos)) + ' bultos a cargar' })}
        ${kpi('Tasa de rechazo 7 días', pct(DB.pedidos.filter(p => p.fecha >= PD.desde && p.estado === 'rechazado').length / Math.max(1, DB.pedidos.filter(p => p.fecha >= PD.desde && ['entregado', 'parcial', 'rechazado'].includes(p.estado)).length) * 100), { ico: 'xCircle', tone: 'warn', foot: 'Sobre pedidos con entrega resuelta' })}
      </div>
      <div class="card mt">
        <div class="pill-tabs">${tabs.map(([k, t]) => `<button class="${PD.tab === k ? 'on' : ''}" data-tab="${k}">${t} <span class="muted">(${cnt(k)})</span></button>`).join('')}</div>
        <div class="card-h" style="border-bottom:1px solid var(--line)">
          <div class="search-box"><span class="s-ico">${icon('search', 'ico-sm')}</span><input class="input sm" id="pdQ" placeholder="Buscar por número o cliente" value="${esc(PD.q)}" style="width:280px"></div>
          ${field('', `<select class="input sm" id="pdDesde">${opt([[addDays(today(), -1), 'Desde ayer'], [addDays(today(), -7), 'Últimos 7 días'], [addDays(today(), -30), 'Últimos 30 días'], ['2000-01-01', 'Todo el historial']], PD.desde, x => x)}</select>`)}
          <div class="right"><button class="btn sm" id="pdCsv">${icon('download', 'ico-sm')} Exportar</button>${can('tomarPedido') && puedeVer('preventa') ? `<button class="btn sm primary" data-go="preventa">${icon('plus', 'ico-sm')} Nuevo pedido</button>` : ''}</div>
        </div>
        <div class="card-b flush">${table([
          { h: 'Pedido', f: p => `<span class="strong">${p.id}</span><div class="small muted">${fmtDate(p.fecha)} ${p.hora}</div>` },
          { h: 'Cliente', f: p => `${esc(cli(p.clienteId).razon)}<div class="small muted">${esc(cli(p.clienteId).canal)} · Ruta ${ruta(cli(p.clienteId).rutaId).nombre}</div>` },
          { h: 'Origen', f: p => `${esc(p.origen)}<div class="small muted">${esc(emp(p.preventistaId)?.nombre || '')}</div>` },
          { h: 'Bultos', cls: 'r', f: p => p.calc.bultos },
          { h: 'Promos', f: p => p.calc.aplicadas.length ? `<span class="promo-tag">${icon('tag', 'ico-sm')}${p.calc.aplicadas.length}</span>` : '<span class="muted">—</span>' },
          { h: 'Total', cls: 'r', f: p => `<span class="strong">${money(p.calc.total)}</span>` },
          { h: 'Entrega', f: p => fmtDate(p.fechaEntrega) },
          { h: 'Estado', f: p => estadoPedidoBadge(p.estado) + (p.estado === 'bloqueado' ? `<div class="small down" style="margin-top:3px">${esc(p.motivoBloqueo)}</div>` : '') },
          { h: '', cls: 'r', f: p => p.estado === 'bloqueado' && can('liberarPedido') ? `<button class="btn xs teal" data-lib="${p.id}">Liberar</button>` : '' }
        ], rows, { onRow: p => detallePedido(p.id), empty: 'No hay pedidos con estos filtros', maxH: 620 })}</div>
      </div>`;
    $$('[data-tab]', el).forEach(b => b.onclick = () => { PD.tab = b.dataset.tab; rerender(); });
    const q = $('#pdQ', el); q.oninput = () => { PD.q = q.value; clearTimeout(q._t); q._t = setTimeout(() => { rerender(); const n = $('#pdQ'); n.focus(); n.setSelectionRange(n.value.length, n.value.length); }, 300); };
    $('#pdDesde', el).onchange = e => { PD.desde = e.target.value; rerender(); };
    $$('[data-lib]', el).forEach(b => b.onclick = async () => { if (await confirmBox('Liberar pedido', `¿Liberar ${b.dataset.lib} pese al bloqueo de crédito? Quedará registrado en el historial.`, 'Liberar', 'teal')) { aprobarPedido(b.dataset.lib); toast('Pedido liberado'); rerender(); } });
    $$('[data-go]', el).forEach(b => { if (puedeVer(b.dataset.go)) b.onclick = () => go(b.dataset.go); else b.style.cursor = 'default'; });
    $('#pdCsv', el).onclick = () => downloadFile('pedidos.csv', toCSV(rows, [{ h: 'Pedido', v: p => p.id }, { h: 'Fecha', v: p => p.fecha }, { h: 'Cliente', v: p => cli(p.clienteId).razon }, { h: 'Bultos', v: p => p.calc.bultos }, { h: 'Neto', v: p => p.calc.neto }, { h: 'Total', v: p => p.calc.total }, { h: 'Estado', v: p => ESTADOS_PEDIDO[p.estado][0] }]), 'text/csv');
  }
};
function detallePedido(id) {
  const p = pedido(id); const c = cli(p.clienteId); const f = p.facturaId ? factura(p.facturaId) : null;
  openModal({
    title: `${p.id} · ${esc(c.razon)}`, size: 'wide',
    body: `<div class="grid g-21">
      <div>
        <div class="flex wrap" style="margin-bottom:12px">${estadoPedidoBadge(p.estado)} ${badge(p.origen, 'b-gray', true)} ${badge('Pago: ' + p.formaPago, 'b-gray', true)} ${p.hojaId ? badge(p.hojaId, 'b-indigo', true) : ''}</div>
        ${table([
          { h: 'Producto', f: l => `<div class="flex">${prodDot(prod(l.prodId), 26)}<div>${esc(prod(l.prodId).nombre)}<div class="small muted">${prod(l.prodId).codigo}</div></div></div>` },
          { h: 'Cant.', cls: 'r', f: l => l.cant },
          { h: 'Precio', cls: 'r', f: l => money2(l.precio) },
          { h: 'Desc.', cls: 'r', f: l => l.desc ? `<span class="promo-tag">-${num(l.desc)}%</span>` : '—' },
          { h: 'Neto', cls: 'r', f: l => money2(l.neto) }
        ], p.calc.lineas)}
        ${p.calc.bonifs.length ? `<div class="mt-s">${p.calc.bonifs.map(b => `<div class="promo-hint">${icon('gift', 'ico-sm')} ${b.cant} × ${esc(prod(b.prodId).nombre)} bonificado (${esc(promo(b.promoId)?.nombre || '')})</div>`).join('')}</div>` : ''}
        ${p.obs ? `<div class="note mt">${icon('info')}<div>${esc(p.obs)}</div></div>` : ''}
      </div>
      <div class="col">
        <div class="card"><div class="card-b totals">
          <div class="row"><span class="muted">Neto</span><span>${money2(p.calc.neto)}</span></div>
          <div class="row"><span class="muted">Internos</span><span>${money2(p.calc.internos)}</span></div>
          <div class="row"><span class="muted">IVA</span><span>${money2(p.calc.iva)}</span></div>
          ${p.calc.percep ? `<div class="row"><span class="muted">Percepción IIBB</span><span>${money2(p.calc.percep)}</span></div>` : ''}
          <div class="row grand"><span>Total</span><span>${money2(p.calc.total)}</span></div>
        </div></div>
        <div class="card"><div class="card-h"><h3>Historial</h3></div><div class="card-b"><div class="timeline">${p.historial.map(hh => `<div class="tl-item ${/rechaz|Bloque|Anul/i.test(hh.txt) ? 'bad' : /entregado|Liberado/i.test(hh.txt) ? 'ok' : ''}"><div class="small strong">${esc(hh.txt)}</div><div class="small muted">${fmtDate(hh.fecha)} ${hh.hora || ''}</div></div>`).join('')}</div></div></div>
      </div></div>`,
    footer: `${f && puedeVer('facturacion') ? `<button class="btn" id="dpFac">${icon('invoice', 'ico-sm')} Ver factura ${f.numero}</button>` : ''}
      ${['bloqueado', 'aprobado'].includes(p.estado) && can('anularPedido') ? `<button class="btn danger" id="dpAnu">Anular</button>` : ''}
      ${p.estado === 'bloqueado' && can('liberarPedido') ? `<button class="btn teal" id="dpLib">Liberar pedido</button>` : ''}
      <button class="btn" data-close>Cerrar</button>`,
    onMount: m => {
      const fb = $('#dpFac', m); if (fb) fb.onclick = () => verFactura(f.id);
      const an = $('#dpAnu', m); if (an) an.onclick = () => { anularPedido(p.id, 'Anulado por administración'); closeModal(); toast('Pedido anulado', 'warn'); rerender(); };
      const lb = $('#dpLib', m); if (lb) lb.onclick = () => { aprobarPedido(p.id); closeModal(); toast('Pedido liberado'); rerender(); };
    }
  });
}

/* ================= PROMOCIONES ================= */
VIEWS.promociones = {
  title: 'Promociones', sub: 'Motor de reglas, presupuesto y liquidación al fabricante', icon: 'tag', group: 'Comercial',
  render(el) {
    const hoy = today();
    const vig = DB.promociones.filter(p => p.activo && (!p.desde || p.desde <= hoy) && (!p.hasta || p.hasta >= hoy));
    // liquidación: suma de descuentos y bonificaciones facturados por promo
    const liq = {};
    DB.pedidos.filter(p => p.facturaId && !['rechazado', 'anulado'].includes(p.estado)).forEach(p => p.calc.aplicadas.forEach(a => { liq[a.id] = liq[a.id] || { monto: 0, bultos: 0, n: 0 }; liq[a.id].monto += a.monto; liq[a.id].bultos += a.bultos || 0; liq[a.id].n++; }));
    const liqRows = DB.promociones.filter(p => liq[p.id] && p.financiaFabricante > 0).map(p => ({ p, ...liq[p.id], reclamo: liq[p.id].monto * p.financiaFabricante / 100 }));
    el.innerHTML = `
      <div class="grid g-4">
        ${kpi('Promociones vigentes', vig.length, { ico: 'tag', tone: 'violet', foot: `${DB.promociones.length} configuradas` })}
        ${kpi('Inversión promocional 30 días', moneyK(sum(Object.values(liq), x => x.monto)), { ico: 'gift', tone: 'sky', foot: 'Descuentos + producto bonificado' })}
        ${kpi('A reclamar a fabricantes', moneyK(sum(liqRows, r => r.reclamo)), { ico: 'factory', tone: 'teal', foot: 'Según % financiado de cada promo' })}
        ${kpi('Pedidos con promo', pct(DB.pedidos.filter(p => p.calc.aplicadas.length).length / Math.max(1, DB.pedidos.length) * 100), { ico: 'percent', tone: 'indigo', foot: 'Sobre el total de pedidos' })}
      </div>
      <div class="toolbar mt"><h3 style="margin:0;font-size:15px">Reglas configuradas</h3><div class="spacer"></div>${can('gestionarPromos') ? `<button class="btn primary" id="prNew">${icon('plus', 'ico-sm')} Nueva promoción</button>` : ''}</div>
      <div class="grid g-3">${DB.promociones.map(p => {
        const vigente = p.activo && (!p.desde || p.desde <= hoy) && (!p.hasta || p.hasta >= hoy);
        const estado = !p.activo ? ['Pausada', 'b-gray'] : p.hasta && p.hasta < hoy ? ['Finalizada', 'b-gray'] : p.desde > hoy ? ['Programada', 'b-indigo'] : ['Vigente', 'b-ok'];
        return `<div class="card"><div class="card-h"><div class="dot-ico tone-violet">${icon(p.tipo === 'bonif' ? 'gift' : p.tipo === 'combo' ? 'layers' : p.tipo === 'contado' ? 'cash' : 'percent')}</div><div style="min-width:0"><h3 style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(p.nombre)}</h3><div class="sub">${PROMO_TIPOS[p.tipo]}</div></div><div class="right">${badge(estado[0], estado[1])}</div></div>
          <div class="card-b">
            <div class="strong" style="color:var(--violet)">${esc(promoDescripcion(p))}</div>
            <div class="small muted mt-s">${esc(alcanceTexto(p))}</div>
            <div class="info-row mt-s"><span>Vigencia</span><span>${fmtDate(p.desde)} → ${fmtDate(p.hasta)}</span></div>
            <div class="info-row"><span>Canales</span><span>${p.canales?.length ? esc(p.canales.join(', ')) : 'Todos'}</span></div>
            <div class="info-row"><span>Financia fabricante</span><span>${p.financiaFabricante || 0}%${p.proveedorId ? ' · ' + esc(prov(p.proveedorId)?.nombre.split(' ')[0] + ' ' + (prov(p.proveedorId)?.nombre.split(' ')[1] || '')) : ''}</span></div>
            <div class="info-row"><span>Usos</span><span>${p.usos || 0} pedidos</span></div>
            ${p.presupuesto ? `<div class="mt-s"><div class="flex between small"><span class="muted">Presupuesto</span><span>${p.unidadPresupuesto === 'bultos' ? num(p.consumido) + ' / ' + num(p.presupuesto) + ' bultos' : moneyK(p.consumido) + ' / ' + moneyK(p.presupuesto)}</span></div><div class="mt-s">${progress(p.consumido, p.presupuesto, p.consumido / p.presupuesto > .85 ? 'warn' : '')}</div></div>` : '<div class="small muted mt-s">Sin tope de presupuesto</div>'}
            ${can('gestionarPromos') ? `<div class="flex mt"><label class="check"><input type="checkbox" data-toggle="${p.id}" ${p.activo ? 'checked' : ''}> Activa</label><div class="spacer" style="flex:1"></div><button class="btn sm" data-edit="${p.id}">${icon('edit', 'ico-sm')} Editar</button></div>` : ''}
          </div></div>`;
      }).join('')}</div>
      ${card('Liquidación de promociones a fabricantes', table([
        { h: 'Promoción', f: r => `<span class="strong">${esc(r.p.nombre)}</span><div class="small muted">${PROMO_TIPOS[r.p.tipo]}</div>` },
        { h: 'Fabricante', f: r => esc(prov(r.p.proveedorId)?.nombre || '—') },
        { h: 'Pedidos', cls: 'r', f: r => r.n },
        { h: 'Bultos bonif.', cls: 'r', f: r => r.bultos || '—' },
        { h: 'Inversión total', cls: 'r', f: r => money(r.monto) },
        { h: '% financiado', cls: 'r', f: r => r.p.financiaFabricante + '%' },
        { h: 'A reclamar', cls: 'r', f: r => `<span class="strong up">${money(r.reclamo)}</span>` }
      ], liqRows, { foot: [{ v: 'Total' }, {}, {}, {}, { v: money(sum(liqRows, r => r.monto)), cls: 'r' }, {}, { v: money(sum(liqRows, r => r.reclamo)), cls: 'r' }] }), { flush: true, cls: 'mt', sub: 'Respaldado por las facturas emitidas con cada promoción', right: `<button class="btn sm" id="prCsv">${icon('download', 'ico-sm')} Exportar liquidación</button>` })}`;
    if ($('#prNew', el)) $('#prNew', el).onclick = () => editarPromo(null);
    $$('[data-edit]', el).forEach(b => b.onclick = () => editarPromo(b.dataset.edit));
    $$('[data-toggle]', el).forEach(b => b.onchange = () => { promo(b.dataset.toggle).activo = b.checked; save(); audit(b.checked ? 'Promoción activada' : 'Promoción pausada', promo(b.dataset.toggle).nombre); toast(b.checked ? 'Promoción activada' : 'Promoción pausada', b.checked ? 'ok' : 'warn'); rerender(); });
    $('#prCsv', el).onclick = () => downloadFile('liquidacion_promociones.csv', toCSV(liqRows, [{ h: 'Promoción', v: r => r.p.nombre }, { h: 'Fabricante', v: r => prov(r.p.proveedorId)?.nombre }, { h: 'Pedidos', v: r => r.n }, { h: 'Inversión', v: r => Math.round(r.monto) }, { h: '% financiado', v: r => r.p.financiaFabricante }, { h: 'A reclamar', v: r => Math.round(r.reclamo) }]), 'text/csv');
  }
};
function editarPromo(id) {
  const p = id ? clone(promo(id)) : { id: null, nombre: '', tipo: 'pct', alcance: { tipo: 'productos', valores: [] }, cond: { pct: 5, minimo: 0 }, canales: [], zonas: [], desde: today(), hasta: addDays(today(), 30), activo: true, presupuesto: 0, unidadPresupuesto: 'pesos', consumido: 0, financiaFabricante: 0, proveedorId: null, usos: 0 };
  const canales = [...new Set(DB.clientes.map(c => c.canal))];
  const marcas = [...new Set(DB.productos.map(x => x.marca))];
  const cats = [...new Set(DB.productos.map(x => x.categoria))];
  const render = m => {
    const a = p.alcance; const c = p.cond;
    const valoresOpts = a.tipo === 'productos' ? DB.productos.map(x => [x.id, x.nombre]) : a.tipo === 'marca' ? marcas.map(x => [x, x]) : a.tipo === 'categoria' ? cats.map(x => [x, x]) : [];
    $('.modal-b', m).innerHTML = `<div class="form-grid">
      ${field('Nombre de la promoción', `<input class="input" id="fNombre" value="${esc(p.nombre)}" placeholder="Ej: Verano 12+1">`, 'full')}
      ${field('Tipo', `<select class="input" id="fTipo">${opt(Object.entries(PROMO_TIPOS), p.tipo, x => x)}</select>`)}
      ${field('Aplica a', `<select class="input" id="fAlc">${opt([['productos', 'Productos puntuales'], ['marca', 'Marca'], ['categoria', 'Categoría'], ['todos', 'Todos los productos']], a.tipo, x => x)}</select>`)}
      ${a.tipo !== 'todos' ? field('Seleccionar', `<div style="display:flex;flex-wrap:wrap;gap:6px 14px;max-height:150px;overflow:auto;border:1px solid var(--line);border-radius:9px;padding:10px">${valoresOpts.map(([v, t]) => `<label class="check"><input type="checkbox" data-val="${esc(v)}" ${a.valores.includes(v) ? 'checked' : ''}> ${esc(t)}</label>`).join('')}</div>`, 'full') : ''}
      ${p.tipo === 'bonif' ? field('Cada (bultos)', `<input class="input" type="number" id="cCada" value="${c.cada || 10}">`) + field('Bonifica (bultos)', `<input class="input" type="number" id="cBon" value="${c.bonif || 1}">`) : ''}
      ${p.tipo === 'pct' ? field('Descuento %', `<input class="input" type="number" id="cPct" value="${c.pct || 5}">`) + field('Mínimo de bultos', `<input class="input" type="number" id="cMin" value="${c.minimo || 0}">`) : ''}
      ${p.tipo === 'contado' ? field('Descuento extra %', `<input class="input" type="number" id="cPct" value="${c.pct || 2}">`) : ''}
      ${p.tipo === 'escala' ? field('Tramos (desde bultos : %)', `<input class="input" id="cTr" value="${esc((c.tramos || [{ desde: 5, pct: 3 }, { desde: 10, pct: 6 }]).map(t => t.desde + ':' + t.pct).join(', '))}" placeholder="5:3, 10:6, 20:9">`, 'full') : ''}
      ${p.tipo === 'combo' ? field('Productos requeridos (código:cantidad)', `<input class="input" id="cReq" value="${esc((c.req || []).map(r => r.prodId + ':' + r.cant).join(', '))}" placeholder="CE-RUBRET:3, GA-COLRET:2">`, 'full') + field('Descuento %', `<input class="input" type="number" id="cPct" value="${c.pct || 5}">`) : ''}
      ${field('Desde', `<input class="input" type="date" id="fDesde" value="${p.desde || ''}">`)}
      ${field('Hasta', `<input class="input" type="date" id="fHasta" value="${p.hasta || ''}">`)}
      ${field('Canales (vacío = todos)', `<div style="display:flex;flex-wrap:wrap;gap:6px 14px">${canales.map(x => `<label class="check"><input type="checkbox" data-can="${esc(x)}" ${p.canales.includes(x) ? 'checked' : ''}> ${esc(x)}</label>`).join('')}</div>`, 'full')}
      ${field('Presupuesto (0 = sin tope)', `<input class="input" type="number" id="fPres" value="${p.presupuesto || 0}">`)}
      ${field('Unidad del presupuesto', `<select class="input" id="fUni">${opt([['pesos', 'Pesos'], ['bultos', 'Bultos bonificados']], p.unidadPresupuesto, x => x)}</select>`)}
      ${field('% que financia el fabricante', `<input class="input" type="number" id="fFin" value="${p.financiaFabricante || 0}">`)}
      ${field('Fabricante', `<select class="input" id="fProv"><option value="">—</option>${opt(DB.proveedores, p.proveedorId, x => [x.id, x.nombre])}</select>`)}
    </div>`;
    const sync = () => {
      p.nombre = $('#fNombre', m).value; p.desde = $('#fDesde', m).value; p.hasta = $('#fHasta', m).value;
      p.presupuesto = Number($('#fPres', m).value) || 0; p.unidadPresupuesto = $('#fUni', m).value; p.financiaFabricante = Number($('#fFin', m).value) || 0; p.proveedorId = $('#fProv', m).value || null;
      p.alcance.valores = $$('[data-val]', m).filter(x => x.checked).map(x => x.dataset.val);
      p.canales = $$('[data-can]', m).filter(x => x.checked).map(x => x.dataset.can);
      const g = s => $(s, m);
      if (p.tipo === 'bonif') p.cond = { cada: Number(g('#cCada').value) || 1, bonif: Number(g('#cBon').value) || 1 };
      if (p.tipo === 'pct') p.cond = { pct: Number(g('#cPct').value) || 0, minimo: Number(g('#cMin').value) || 0 };
      if (p.tipo === 'contado') p.cond = { pct: Number(g('#cPct').value) || 0 };
      if (p.tipo === 'escala') p.cond = { tramos: g('#cTr').value.split(',').map(s => s.split(':').map(Number)).filter(x => x.length === 2 && !isNaN(x[0]) && !isNaN(x[1])).map(([desde, pc]) => ({ desde, pct: pc })) };
      if (p.tipo === 'combo') p.cond = { pct: Number(g('#cPct').value) || 0, req: g('#cReq').value.split(',').map(s => s.trim().split(':')).filter(x => x.length === 2 && prod(x[0].trim())).map(([pid, n]) => ({ prodId: pid.trim(), cant: Number(n) || 1 })) };
    };
    $('#fTipo', m).onchange = e => { sync(); p.tipo = e.target.value; p.cond = {}; render(m); };
    $('#fAlc', m).onchange = e => { sync(); p.alcance = { tipo: e.target.value, valores: [] }; render(m); };
    m._sync = sync;
  };
  openModal({
    title: id ? 'Editar promoción' : 'Nueva promoción', body: '',
    footer: `${id ? `<button class="btn danger" id="prDel" style="margin-right:auto">${icon('trash', 'ico-sm')} Eliminar</button>` : ''}<button class="btn" data-close>Cancelar</button><button class="btn primary" id="prSave">Guardar promoción</button>`,
    onMount: m => {
      render(m);
      $('#prSave', m).onclick = () => {
        m._sync();
        if (!p.nombre.trim()) return toast('Poné un nombre a la promoción', 'bad');
        if (p.alcance.tipo !== 'todos' && !p.alcance.valores.length && p.tipo !== 'combo') return toast('Elegí al menos un producto, marca o categoría', 'bad');
        if (p.tipo === 'combo') p.alcance = { tipo: 'productos', valores: p.cond.req.map(r => r.prodId) };
        const antesPr = id ? clone(promo(id)) : null;
        if (id) Object.assign(promo(id), p); else { p.id = nextId('prm', 'PRM', 3); DB.promociones.push(p); }
        save(); audit(id ? 'Promoción modificada' : 'Promoción creada', p.nombre, { cambios: id ? diffCampos({ ...antesPr, desc: promoDescripcion(antesPr) }, { ...p, desc: promoDescripcion(p) }, { nombre: 'Nombre', desc: 'Condición', desde: 'Desde', hasta: 'Hasta', canales: 'Canales', presupuesto: 'Presupuesto', financiaFabricante: '% fabricante', activo: 'Activa' }, { activo: fmtSiNo }) : null }); closeModal(); toast('Promoción guardada. Ya se aplica en la toma de pedidos.'); rerender();
      };
      const d = $('#prDel', m); if (d) d.onclick = () => { DB.promociones = DB.promociones.filter(x => x.id !== id); save(); closeModal(); toast('Promoción eliminada', 'warn'); rerender(); };
    }
  });
}

/* ================= CLIENTES ================= */
const CL = { q: '', canal: '', ruta: '', estado: '' };
VIEWS.clientes = {
  title: 'Clientes', sub: 'Puntos de venta, condiciones comerciales y cuenta corriente', icon: 'store', group: 'Comercial',
  render(el) {
    let rows = misClientes().slice();
    if (CL.q) { const q = CL.q.toLowerCase(); rows = rows.filter(c => (c.razon + c.cuit + c.direccion + c.id).toLowerCase().includes(q)); }
    if (CL.canal) rows = rows.filter(c => c.canal === CL.canal);
    if (CL.ruta) rows = rows.filter(c => c.rutaId === CL.ruta);
    if (CL.estado) rows = rows.filter(c => c.estado === CL.estado);
    const canales = [...new Set(DB.clientes.map(c => c.canal))];
    const porCanal = groupBy(DB.clientes, c => c.canal);
    el.innerHTML = `
      <div class="grid g-4">
        ${kpi('Clientes activos', DB.clientes.filter(c => c.estado === 'Activo').length, { ico: 'store', tone: 'sky', foot: `${DB.clientes.length} en total` })}
        ${kpi('Con cuenta corriente', DB.clientes.filter(c => c.condPago > 0).length, { ico: 'wallet', tone: 'indigo', foot: 'Resto opera de contado' })}
        ${kpi('Con deuda vencida', DB.clientes.filter(c => vencidoCliente(c.id).length).length, { ico: 'alert', tone: 'warn', foot: moneyK(sum(DB.facturas.filter(f => f.saldo > 0.5 && f.vto < today()), f => f.saldo)) + ' vencidos' })}
        ${kpi('Activos en comodato', DB.comodatos.filter(x => x.estado === 'Instalada').length, { ico: 'fridge', tone: 'teal', foot: `Heladeras, choperas y exhibidores en clientes · ${DB.comodatos.filter(x => x.estado === 'En depósito').length} disponibles` })}
      </div>
      <div class="card mt">
        <div class="card-h" style="flex-wrap:wrap">
          <div class="search-box"><span class="s-ico">${icon('search', 'ico-sm')}</span><input class="input sm" id="clQ" placeholder="Razón social, CUIT, dirección" value="${esc(CL.q)}" style="width:260px"></div>
          <select class="input sm" id="clCanal" style="width:auto"><option value="">Todos los canales</option>${opt(canales, CL.canal)}</select>
          <select class="input sm" id="clRuta" style="width:auto"><option value="">Todas las rutas</option>${opt(DB.rutas.filter(r => r.tipo === 'Preventa'), CL.ruta, r => [r.id, 'Ruta ' + r.nombre])}</select>
          <select class="input sm" id="clEst" style="width:auto"><option value="">Todos los estados</option>${opt(['Activo', 'Bloqueado', 'Inactivo'], CL.estado)}</select>
          <div class="right"><span class="small muted">${rows.length} resultados</span><button class="btn sm" id="clCsv">${icon('download', 'ico-sm')} Exportar</button>${can('editarClientes') ? `<button class="btn sm primary" id="clNew">${icon('plus', 'ico-sm')} Nuevo cliente</button>` : ''}</div>
        </div>
        <div class="card-b flush">${table([
          { h: 'Cliente', f: c => `<div class="flex"><div class="dot-ico tone-sky" style="width:30px;height:30px">${icon('store', 'ico-sm')}</div><div><span class="strong">${esc(c.razon)}</span><div class="small muted">${c.id} · ${esc(c.cuit)}</div></div></div>` },
          { h: 'Canal', f: c => `${esc(c.canal)}<div class="small muted">Segmento ${c.segmento} · ${c.lista}</div>` },
          { h: 'Ruta / visita', f: c => `<span class="badge plain" style="background:${ruta(c.rutaId).color}22;color:${ruta(c.rutaId).color}">${ruta(c.rutaId).nombre}</span><div class="small muted">${c.diasVisita.join(' y ')}</div>` },
          { h: 'Condición', f: c => `${c.condPago ? c.condPago + ' días' : 'Contado'}<div class="small muted">${c.condIva === 'Responsable Inscripto' ? 'RI' : 'Monotributo'}</div>` },
          { h: 'Saldo', cls: 'r', f: c => { const s = saldoCliente(c.id); const v = diasMoraMax(c.id); return `<span class="strong">${money(s)}</span>${v ? `<div class="small down">vencido ${v} d</div>` : ''}`; } },
          { h: 'Envases', cls: 'r', f: c => { const e = c.envases || {}; const t = (e.BOT1L || 0) + (e.BID20 || 0) + (e.BAR30 || 0); return t ? num(t) + ' u.' : '<span class="muted">—</span>'; } },
          { h: 'Estado', f: c => badge(c.estado, c.estado === 'Activo' ? 'b-ok' : c.estado === 'Bloqueado' ? 'b-bad' : 'b-gray') }
        ], rows, { onRow: c => fichaCliente(c.id), maxH: 640 })}</div>
      </div>
      <div class="grid g-2 mt">
        ${card('Clientes por canal', donut(Object.entries(porCanal).map(([l, v]) => ({ l, v: v.length })), { center: DB.clientes.length, centerSub: 'clientes' }))}
        ${card('Mapa de puntos de venta', `<div class="map-wrap">${mapaClientes(rows)}</div>`, { flush: true, sub: 'Color por ruta de preventa' })}
      </div>`;
    const q = $('#clQ', el); q.oninput = () => { CL.q = q.value; clearTimeout(q._t); q._t = setTimeout(() => { rerender(); const n = $('#clQ'); n.focus(); n.setSelectionRange(n.value.length, n.value.length); }, 300); };
    $('#clCanal', el).onchange = e => { CL.canal = e.target.value; rerender(); };
    $('#clRuta', el).onchange = e => { CL.ruta = e.target.value; rerender(); };
    $('#clEst', el).onchange = e => { CL.estado = e.target.value; rerender(); };
    if ($('#clNew', el)) $('#clNew', el).onclick = () => editarCliente(null);
    $('#clCsv', el).onclick = () => downloadFile('clientes.csv', toCSV(rows, [{ h: 'Código', v: c => c.id }, { h: 'Razón social', v: c => c.razon }, { h: 'CUIT', v: c => c.cuit }, { h: 'Canal', v: c => c.canal }, { h: 'Ruta', v: c => ruta(c.rutaId).nombre }, { h: 'Dirección', v: c => c.direccion }, { h: 'Saldo', v: c => Math.round(saldoCliente(c.id)) }]), 'text/csv');
    $$('.pin', el).forEach(p => p.onclick = () => fichaCliente(p.dataset.cli));
  }
};
function mapaClientes(rows) {
  let s = `<svg class="map-svg" viewBox="${vbCiudad()}">${cityMapBase(vbCiudad())}`;
  rows.forEach(c => s += clientPin(c, ruta(c.rutaId).color, { size: 7 }));
  return s + depotPin() + `</svg><div class="map-legend">${DB.rutas.filter(r => r.tipo === 'Preventa').map(r => `<span><i style="background:${r.color}"></i>Ruta ${r.nombre}</span>`).join('')}</div>`;
}
function fichaCliente(id) {
  const c = cli(id);
  const mov = movimientosCtaCte(id).slice(-14).reverse();
  const ag = aging(id);
  const peds = DB.pedidos.filter(p => p.clienteId === id).slice(-8).reverse();
  const coms = DB.comodatos.filter(x => x.clienteId === id && x.estado === 'Instalada');
  const vis = DB.visitas.filter(v => v.clienteId === id).slice(0, 5);
  const env = c.envases || {};
  const compras90 = sum(DB.facturas.filter(f => f.clienteId === id && f.fecha > addDays(today(), -30)), f => f.neto);
  openModal({
    title: esc(c.razon), size: 'wide',
    body: `<div class="flex wrap" style="margin-bottom:14px">${badge(c.estado, c.estado === 'Activo' ? 'b-ok' : 'b-bad')} ${badge(c.canal, 'b-sky', true)} ${badge('Ruta ' + ruta(c.rutaId).nombre, 'b-indigo', true)} ${badge(c.condIva, 'b-gray', true)} ${c.padronIIBB ? badge('Padrón percepción IIBB', 'b-warn', true) : ''}</div>
      <div class="grid g-3">
        <div class="card"><div class="card-h"><h3>Datos</h3></div><div class="card-b">
          ${[['Código', c.id], ['CUIT', c.cuit], ['Titular', c.titular], ['Dirección', c.direccion], ['Teléfono', c.tel], ['Horario de recepción', c.horario], ['Días de visita', c.diasVisita.join(' y ') + ' (entrega al día siguiente)'], ['Repositor', c.repositorId ? (emp(c.repositorId)?.nombre || '—') + ' · ' + (c.diasReposicion || []).join(', ') : '—'], ['Lista de precios', c.lista], ['Condición de pago', c.condPago ? c.condPago + ' días' : 'Contado'], ['Límite de crédito', c.limite ? money(c.limite) : '—'], ['Coordenadas GPS', `${(-34.6 + c.y / 10000).toFixed(5)}, ${(-58.45 + c.x / 10000).toFixed(5)}`]].map(([k, v]) => `<div class="info-row"><span>${k}</span><span class="strong" style="text-align:right">${esc(v)}</span></div>`).join('')}
        </div></div>
        <div class="col">
          <div class="card"><div class="card-h"><h3>Cuenta corriente</h3><div class="right strong">${money(saldoCliente(id))}</div></div><div class="card-b">
            ${Object.entries(ag).map(([k, v]) => `<div class="info-row"><span>${k === 'a vencer' ? 'A vencer' : 'Vencido ' + k + ' días'}</span><span class="strong ${k !== 'a vencer' && v > 0 ? 'down' : ''}">${money(v)}</span></div>`).join('')}
            <div class="info-row"><span>Compras últimos 30 días</span><span class="strong">${money(compras90)}</span></div>
          </div></div>
          <div class="card"><div class="card-h"><h3>Envases en su poder</h3></div><div class="card-b">${DB.envases.map(e => `<div class="info-row"><span>${e.nombre}</span><span class="strong">${num(env[e.id] || 0)} <span class="muted small">(${money((env[e.id] || 0) * e.deposito)})</span></span></div>`).join('')}</div></div>
        </div>
        <div class="col">
          <div class="card"><div class="card-h"><h3>Comodatos</h3>${can('gestionarComodatos') ? `<div class="right"><button class="btn xs primary" id="fcCom">${icon('plus', 'ico-sm')} Asignar</button></div>` : ''}</div><div class="card-b flush">${coms.length ? `<div class="list">${coms.map(x => { const b = compraMensualCliente(id); return `<div class="li"><div class="dot-ico tone-teal">${icon('fridge')}</div><div class="grow"><div class="t1">${x.tipo} ${esc(x.marca)}</div><div class="t2">${x.id} · serie ${esc(x.serie)} · desde ${fmtDate(x.desde)}</div><div class="t2">Mínimo ${x.minimoMensual} b/mes · compró <span class="${b < x.minimoMensual ? 'down' : 'up'}">${b} b</span> en 30 días</div></div>${can('gestionarComodatos') ? `<button class="btn xs danger" data-fcret="${x.id}">Retirar</button>` : ''}</div>`; }).join('')}</div>` : emptyState('Sin activos en comodato', 'fridge')}</div></div>
          <div class="card"><div class="card-h"><h3>Últimas visitas de repositores</h3></div><div class="card-b flush">${vis.length ? `<div class="list">${vis.map(v => `<div class="li"><div class="grow"><div class="t1">${fmtDate(v.fecha)} · ${esc(emp(v.repositorId).nombre)}</div><div class="t2">Góndola ${v.share}% · ${v.quiebres.length} faltante(s) · heladera ${v.heladera}</div></div></div>`).join('')}</div>` : emptyState('Sin visitas registradas', 'camera')}</div></div>
        </div>
      </div>
      <div class="grid g-2 mt">
        ${card('Movimientos de cuenta corriente', table([{ h: 'Fecha', f: m => fmtDate(m.fecha) }, { h: 'Comprobante', f: m => `${m.tipo}<div class="small muted mono">${m.num}</div>` }, { h: 'Debe', cls: 'r', f: m => m.debe ? money(m.debe) : '' }, { h: 'Haber', cls: 'r', f: m => m.haber ? money(m.haber) : '' }, { h: 'Saldo', cls: 'r', f: m => `<span class="strong">${money(m.saldo)}</span>` }], mov, { maxH: 300 }), { flush: true })}
        ${card('Últimos pedidos', table([{ h: 'Pedido', f: p => `<span class="strong">${p.id}</span><div class="small muted">${fmtDate(p.fecha)}</div>` }, { h: 'Bultos', cls: 'r', f: p => p.calc.bultos }, { h: 'Total', cls: 'r', f: p => money(p.calc.total) }, { h: 'Estado', f: p => estadoPedidoBadge(p.estado) }], peds, { maxH: 300 }), { flush: true })}
      </div>`,
    footer: `${can('editarClientes') ? `<button class="btn" id="fcEdit">${icon('edit', 'ico-sm')} Editar</button>` : ''}${can('cobrar') ? `<button class="btn" id="fcCobro">${icon('wallet', 'ico-sm')} Registrar cobro</button>` : ''}${can('tomarPedido') && puedeVer('preventa') ? `<button class="btn primary" id="fcPed">${icon('cart', 'ico-sm')} Tomar pedido</button>` : ''}<button class="btn" data-close>Cerrar</button>`,
    onMount: m => {
      if ($('#fcEdit', m)) $('#fcEdit', m).onclick = () => editarCliente(id);
      if ($('#fcCom', m)) $('#fcCom', m).onclick = () => asignarComodatoModal({ clienteId: id });
      $$('[data-fcret]', m).forEach(b => b.onclick = () => retirarComodatoModal(b.dataset.fcret));
      if ($('#fcCobro', m)) $('#fcCobro', m).onclick = () => cobroModal(id);
      if ($('#fcPed', m)) $('#fcPed', m).onclick = () => { closeModal(); PV.cart = {}; PV.cli = id; PV.dia = c.diasVisita[0]; go('preventa', { cli: id }); };
    }
  });
}
function editarCliente(id) {
  const c = id ? clone(cli(id)) : { razon: '', cuit: '', condIva: 'Monotributo', canal: 'Kiosco', segmento: 'C', lista: 'Minorista', rutaId: 'RN', diasVisita: ['Lun', 'Jue'], repositorId: 'E9', diasReposicion: ['Lun', 'Jue'], direccion: '', tel: '', horario: '08:00 a 13:00', condPago: 0, limite: 0, estado: 'Activo', titular: '', padronIIBB: false, x: rint(80, 920), y: rint(60, 590), envases: {}, obs: '' };
  openModal({
    title: id ? 'Editar cliente' : 'Nuevo cliente',
    body: `<div class="form-grid" id="fc">
      ${field('Razón social', `<input class="input" name="razon" value="${esc(c.razon)}">`, 'full')}
      ${field('CUIT', `<input class="input" name="cuit" value="${esc(c.cuit)}" placeholder="20-12345678-9">`)}
      ${field('Condición IVA', `<select class="input" name="condIva">${opt(['Responsable Inscripto', 'Monotributo', 'Exento', 'Consumidor Final'], c.condIva)}</select>`)}
      ${field('Titular / contacto', `<input class="input" name="titular" value="${esc(c.titular)}">`)}
      ${field('Teléfono', `<input class="input" name="tel" value="${esc(c.tel)}">`)}
      ${field('Dirección', `<input class="input" name="direccion" value="${esc(c.direccion)}">`, 'full')}
      ${field('Canal', `<select class="input" name="canal">${opt(['Kiosco', 'Almacén', 'Autoservicio', 'Supermercado', 'Mayorista', 'Bar / Restaurante', 'Estación de servicio'], c.canal)}</select>`)}
      ${field('Segmento', `<select class="input" name="segmento">${opt(['A', 'B', 'C'], c.segmento)}</select>`)}
      ${field('Lista de precios', `<select class="input" name="lista">${opt(Object.keys(LISTAS), c.lista)}</select>`)}
      ${field('Ruta de preventa', `<select class="input" name="rutaId">${opt(DB.rutas.filter(r => r.tipo === 'Preventa'), c.rutaId, r => [r.id, 'Ruta ' + r.nombre])}</select>`)}
      ${field('Días de visita', `<div class="flex wrap">${['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'].map(d => `<label class="check"><input type="checkbox" name="diasVisita" data-multi="1" value="${d}" ${c.diasVisita.includes(d) ? 'checked' : ''}> ${d}</label>`).join('')}</div>`, 'full')}
      ${field('Repositor asignado', `<select class="input" name="repositorId">${opt(empleadosRol('Repositor'), c.repositorId, e => [e.id, e.nombre])}</select>`)}
      ${field('Días de reposición', `<div class="flex wrap">${['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'].map(d => `<label class="check"><input type="checkbox" name="diasReposicion" data-multi="1" value="${d}" ${(c.diasReposicion || []).includes(d) ? 'checked' : ''}> ${d}</label>`).join('')}</div>`)}
      ${field('Horario de recepción', `<input class="input" name="horario" value="${esc(c.horario)}">`)}
      ${field('Condición de pago (días, 0 = contado)', `<input class="input" type="number" name="condPago" value="${c.condPago}">`)}
      ${field('Límite de crédito', `<input class="input" type="number" name="limite" value="${c.limite}">`)}
      ${field('Estado', `<select class="input" name="estado">${opt(['Activo', 'Bloqueado', 'Inactivo'], c.estado)}</select>`)}
      ${field('', `<label class="check"><input type="checkbox" name="padronIIBB" ${c.padronIIBB ? 'checked' : ''}> Incluido en padrón de percepción IIBB</label>`, 'full')}
    </div>`,
    footer: `<button class="btn" data-close>Cancelar</button><button class="btn primary" id="ecOk">Guardar</button>`,
    onMount: m => $('#ecOk', m).onclick = () => {
      const d = formData($('#fc', m));
      if (!d.razon.trim()) return toast('La razón social es obligatoria', 'bad');
      if (!d.diasVisita.length) return toast('Elegí al menos un día de visita', 'bad');
      const antesC = id ? clone(cli(id)) : null;
      if (id) Object.assign(cli(id), d);
      else { const n = { ...c, ...d, id: 'C' + pad(DB.clientes.length + 1, 4), alta: today(), secuencia: DB.clientes.filter(x => x.rutaId === d.rutaId).length + 1, fantasia: d.razon, localidad: 'Ciudad' }; DB.clientes.push(n); }
      save();
      if (id) audit('Cliente modificado', d.razon, { entidad: id, cambios: diffCampos(antesC, cli(id), { razon: 'Razón social', cuit: 'CUIT', condIva: 'Condición IVA', canal: 'Canal', segmento: 'Segmento', lista: 'Lista de precios', rutaId: 'Ruta', diasVisita: 'Días de visita', repositorId: 'Repositor', diasReposicion: 'Días de reposición', direccion: 'Dirección', tel: 'Teléfono', horario: 'Horario', condPago: 'Condición de pago (días)', limite: 'Límite de crédito', estado: 'Estado', padronIIBB: 'Padrón IIBB' }, { limite: fmtPlata, padronIIBB: fmtSiNo, repositorId: e => emp(e)?.nombre || '—' }) });
      else audit('Cliente creado', d.razon);
      closeModal(); toast('Cliente guardado'); rerender();
    }
  });
}

/* ================= PRODUCTOS ================= */
const PR = { q: '', cat: '' };
VIEWS.productos = {
  title: 'Productos y precios', sub: 'Catálogo, listas de precios, costos e impuestos', icon: 'bottle', group: 'Comercial',
  render(el) {
    let rows = DB.productos.slice();
    if (PR.q) { const q = PR.q.toLowerCase(); rows = rows.filter(p => (p.nombre + p.codigo + p.marca + p.ean).toLowerCase().includes(q)); }
    if (PR.cat) rows = rows.filter(p => p.categoria === PR.cat);
    const cats = [...new Set(DB.productos.map(p => p.categoria))];
    el.innerHTML = `
      <div class="toolbar">
        <div class="search-box"><span class="s-ico">${icon('search', 'ico-sm')}</span><input class="input" id="prQ" placeholder="Nombre, código, marca o EAN" value="${esc(PR.q)}" style="width:280px"></div>
        <div class="seg"><button class="${!PR.cat ? 'on' : ''}" data-cat="">Todas</button>${cats.map(c => `<button class="${PR.cat === c ? 'on' : ''}" data-cat="${c}">${c}</button>`).join('')}</div>
        <div class="spacer"></div>
        ${can('editarPrecios') ? `<button class="btn" id="prMas">${icon('percent', 'ico-sm')} Actualización masiva</button>` : ''}
        <button class="btn" id="prCsv">${icon('download', 'ico-sm')} Exportar lista</button>
        ${can('editarPrecios') ? `<button class="btn primary" id="prNewP">${icon('plus', 'ico-sm')} Nuevo producto</button>` : ''}
      </div>
      <div class="card"><div class="card-b flush">${table([
        { h: 'Producto', f: p => `<div class="flex">${prodDot(p, 32)}<div><span class="strong">${esc(p.nombre)}</span><div class="small muted mono">${p.codigo} · EAN ${p.ean}</div></div></div>` },
        { h: 'Presentación', f: p => `${esc(p.presentacion)}<div class="small muted">Bulto x${p.unidadesBulto}${p.envase ? ' · ' + envase(p.envase).nombre : ''}</div>` },
        { h: 'Costo', cls: 'r', f: p => money(p.costo) },
        { h: 'Minorista', cls: 'r', f: p => `<span class="strong">${money(p.precio)}</span>` },
        { h: 'Mayorista', cls: 'r', f: p => money(Math.round(p.precio * (1 + LISTAS.Mayorista / 100))) },
        { h: 'Supermercado', cls: 'r', f: p => money(Math.round(p.precio * (1 + LISTAS.Supermercado / 100))) },
        { h: 'Margen', cls: 'r', f: p => { const m = margenPct(p); return `<span class="${m < 20 ? 'down' : 'up'}">${pct(m)}</span>`; } },
        { h: 'Internos', cls: 'r', f: p => internosPct(p) + '%' },
        { h: 'Stock', cls: 'r', f: p => { const d = disponible(p); return `<span class="strong ${d < p.stockMin ? 'down' : ''}">${d}</span><div class="small muted">mín. ${p.stockMin}</div>`; } },
        { h: 'Estado', f: p => badge(p.activo ? 'Activo' : 'Discontinuado', p.activo ? 'b-ok' : 'b-gray') }
      ], rows, { onRow: p => editarProducto(p.id), maxH: 680 })}</div></div>
      <div class="note mt">${icon('info')}<div>Precios por bulto, netos de impuestos. Las listas Mayorista (${LISTAS.Mayorista}%) y Supermercado (${LISTAS.Supermercado}%) se calculan sobre la lista Minorista. Las alícuotas de impuestos internos se configuran en Configuración.</div></div>`;
    const q = $('#prQ', el); q.oninput = () => { PR.q = q.value; clearTimeout(q._t); q._t = setTimeout(() => { rerender(); const n = $('#prQ'); n.focus(); n.setSelectionRange(n.value.length, n.value.length); }, 300); };
    $$('[data-cat]', el).forEach(b => b.onclick = () => { PR.cat = b.dataset.cat; rerender(); });
    if ($('#prNewP', el)) $('#prNewP', el).onclick = () => editarProducto(null);
    $('#prCsv', el).onclick = () => downloadFile('lista_precios.csv', toCSV(rows, [{ h: 'Código', v: p => p.codigo }, { h: 'Producto', v: p => p.nombre }, { h: 'Bulto', v: p => p.unidadesBulto }, { h: 'Minorista', v: p => p.precio }, { h: 'Mayorista', v: p => Math.round(p.precio * (1 + LISTAS.Mayorista / 100)) }, { h: 'Supermercado', v: p => Math.round(p.precio * (1 + LISTAS.Supermercado / 100)) }]), 'text/csv');
    if ($('#prMas', el)) $('#prMas', el).onclick = () => actualizacionMasiva();
  }
};
/* Actualización masiva de precios: por porcentaje o por monto fijo en pesos, con vista previa */
function actualizacionMasiva() {
  const st = { alc: 'todos', val: '', modo: 'pct', valor: 5, campo: 'precio', redondeo: 0 };
  const opciones = { marca: [...new Set(DB.productos.map(p => p.marca))], categoria: [...new Set(DB.productos.map(p => p.categoria))], proveedor: DB.proveedores.map(p => p.id) };
  const afectados = () => DB.productos.filter(x => st.alc === 'todos' || (st.alc === 'marca' && x.marca === st.val) || (st.alc === 'categoria' && x.categoria === st.val) || (st.alc === 'proveedor' && x.proveedorId === st.val));
  const nuevo = v => { let n = st.modo === 'pct' ? v * (1 + st.valor / 100) : v + st.valor; if (st.redondeo) n = Math.round(n / st.redondeo) * st.redondeo; return Math.round(n); };
  const calcular = () => afectados().map(p => {
    const precio = st.campo !== 'costo' ? nuevo(p.precio) : p.precio;
    const costo = st.campo !== 'precio' ? nuevo(p.costo) : p.costo;
    return { p, precio, costo, margen: precio ? (precio - costo) / precio * 100 : 0, invalido: precio <= 0 || costo <= 0, bajoCosto: precio <= costo };
  });
  const render = m => {
    const rows = calcular();
    const malos = rows.filter(r => r.invalido), bajo = rows.filter(r => r.bajoCosto && !r.invalido);
    $('.modal-b', m).innerHTML = `<div class="form-grid c3">
      ${field('Aplicar a', `<select class="input" id="amAlc">${opt([['todos', 'Todos los productos'], ['marca', 'Una marca'], ['categoria', 'Una categoría'], ['proveedor', 'Un proveedor']], st.alc, x => x)}</select>`)}
      ${st.alc !== 'todos' ? field(st.alc === 'marca' ? 'Marca' : st.alc === 'categoria' ? 'Categoría' : 'Proveedor', `<select class="input" id="amVal">${opt(opciones[st.alc], st.val, x => st.alc === 'proveedor' ? [x, prov(x).nombre] : [x, x])}</select>`) : `<div></div>`}
      ${field('Actualizar', `<select class="input" id="amCampo">${opt([['precio', 'Precio de lista'], ['costo', 'Costo'], ['ambos', 'Precio y costo']], st.campo, x => x)}</select>`)}
      ${field('Tipo de variación', `<div class="seg" style="width:100%"><button type="button" class="${st.modo === 'pct' ? 'on' : ''}" data-modo="pct" style="flex:1">Porcentaje (%)</button><button type="button" class="${st.modo === 'pesos' ? 'on' : ''}" data-modo="pesos" style="flex:1">Monto en pesos ($)</button></div>`)}
      ${field(st.modo === 'pct' ? 'Variación % (negativo para bajar)' : 'Variación en $ por bulto (negativo para bajar)', `<input class="input num" type="number" id="amValor" value="${st.valor}" step="${st.modo === 'pct' ? '0.5' : '50'}">`)}
      ${field('Redondeo del resultado', `<select class="input" id="amRed">${opt([[0, 'Sin redondeo'], [10, 'A $10'], [50, 'A $50'], [100, 'A $100']], st.redondeo, x => x)}</select>`)}
    </div>
    <div class="flex between mt"><div class="strong">${rows.length} producto(s) afectados</div><div class="small muted">Ejemplo: ${rows[0] ? `${esc(rows[0].p.nombre)} · ${money(st.campo === 'costo' ? rows[0].p.costo : rows[0].p.precio)} → <b>${money(st.campo === 'costo' ? rows[0].costo : rows[0].precio)}</b>` : '—'}</div></div>
    <div class="mt-s">${table([
      { h: 'Producto', f: r => `<span class="strong">${esc(r.p.nombre)}</span>` },
      ...(st.campo !== 'costo' ? [{ h: 'Precio actual', cls: 'r', f: r => money(r.p.precio) }, { h: 'Precio nuevo', cls: 'r', f: r => `<span class="strong ${r.invalido || r.bajoCosto ? 'down' : ''}">${money(r.precio)}</span>` }, { h: 'Dif.', cls: 'r', f: r => { const d = r.precio - r.p.precio; return `<span class="${d >= 0 ? 'up' : 'down'}">${d >= 0 ? '+' : '−'}${money(Math.abs(d))}</span>`; } }] : []),
      ...(st.campo !== 'precio' ? [{ h: 'Costo actual', cls: 'r', f: r => money(r.p.costo) }, { h: 'Costo nuevo', cls: 'r', f: r => `<span class="strong">${money(r.costo)}</span>` }] : []),
      { h: 'Margen nuevo', cls: 'r', f: r => `<span class="${r.margen < 15 ? 'down' : 'up'}">${pct(r.margen)}</span> <span class="muted small">(antes ${pct(margenPct(r.p))})</span>` }
    ], rows, { maxH: 300 })}</div>
    ${malos.length ? `<div class="note bad mt">${icon('alert')}<div>${malos.length} producto(s) quedarían con precio o costo en cero o negativo. Revisá el valor.</div></div>` : bajo.length ? `<div class="note warn mt">${icon('alert')}<div>${bajo.length} producto(s) quedarían con precio igual o menor al costo.</div></div>` : ''}
    <div class="note mt">${icon('info')}<div>Afecta a los pedidos nuevos; los pedidos ya tomados conservan su precio. El cambio queda registrado en Auditoría con el valor anterior y el nuevo de cada producto.</div></div>`;
    $('#amOk').disabled = !rows.length || !!malos.length || !st.valor;
    $('#amOk').innerHTML = `${icon('check', 'ico-sm')} Aplicar a ${rows.length} producto(s)`;
    $('#amAlc', m).onchange = e => { st.alc = e.target.value; st.val = st.alc === 'todos' ? '' : opciones[st.alc][0]; render(m); };
    const v = $('#amVal', m); if (v) v.onchange = e => { st.val = e.target.value; render(m); };
    $('#amCampo', m).onchange = e => { st.campo = e.target.value; render(m); };
    $('#amRed', m).onchange = e => { st.redondeo = Number(e.target.value); render(m); };
    $$('[data-modo]', m).forEach(b => b.onclick = () => { st.modo = b.dataset.modo; st.valor = st.modo === 'pct' ? 5 : 500; render(m); });
    const vi = $('#amValor', m); vi.oninput = () => { st.valor = Number(vi.value) || 0; clearTimeout(vi._t); vi._t = setTimeout(() => { render(m); const n = $('#amValor', m); n.focus(); }, 400); };
  };
  openModal({
    title: 'Actualización masiva de precios', size: 'wide', body: '',
    footer: `<button class="btn" data-close>Cancelar</button><button class="btn primary" id="amOk">Aplicar</button>`,
    onMount: m => {
      render(m);
      $('#amOk', m).onclick = () => {
        const rows = calcular(); if (!rows.length) return;
        const cambios = [];
        rows.forEach(r => {
          if (r.precio !== r.p.precio) cambios.push({ campo: `${r.p.nombre} · precio de lista`, antes: money(r.p.precio), despues: money(r.precio) });
          if (r.costo !== r.p.costo) cambios.push({ campo: `${r.p.nombre} · costo`, antes: money(r.p.costo), despues: money(r.costo) });
          r.p.precio = r.precio; r.p.costo = r.costo;
        });
        save();
        const alcTxt = st.alc === 'todos' ? 'Todos los productos' : st.alc === 'proveedor' ? 'Proveedor ' + prov(st.val).nombre : (st.alc === 'marca' ? 'Marca ' : 'Categoría ') + st.val;
        const varTxt = st.modo === 'pct' ? `${st.valor > 0 ? '+' : ''}${num(st.valor)}%` : `${st.valor > 0 ? '+' : '−'}${money(Math.abs(st.valor))} por bulto`;
        audit('Actualización masiva de precios', `${alcTxt} · ${varTxt} · ${st.campo === 'precio' ? 'precio de lista' : st.campo === 'costo' ? 'costo' : 'precio y costo'}${st.redondeo ? ' · redondeo $' + st.redondeo : ''} · ${rows.length} productos`, { cambios });
        closeModal(); toast(`${rows.length} productos actualizados ${varTxt}`); rerender();
      };
    }
  });
}
function editarProducto(id) {
  const p = id ? clone(prod(id)) : { id: '', codigo: '', ean: '', nombre: '', marca: '', categoria: 'Gaseosa', presentacion: '', unidadesBulto: 6, precio: 0, costo: 0, proveedorId: 'PR1', kgBulto: 10, stockMin: 20, envase: null, vidaUtil: 180, activo: true, lotes: [], color: '#0ea5e9' };
  openModal({
    title: id ? esc(p.nombre) : 'Nuevo producto',
    body: `<div class="form-grid" id="fp">
      ${field('Código interno', `<input class="input" name="codigo" value="${esc(p.codigo)}" ${id ? 'disabled' : ''}>`)}
      ${field('Código de barras (EAN)', `<input class="input" name="ean" value="${esc(p.ean)}">`)}
      ${field('Nombre', `<input class="input" name="nombre" value="${esc(p.nombre)}">`, 'full')}
      ${field('Marca', `<input class="input" name="marca" value="${esc(p.marca)}">`)}
      ${field('Categoría', `<select class="input" name="categoria">${opt(Object.keys(DB.config.impuestos.internos), p.categoria)}</select>`)}
      ${field('Presentación', `<input class="input" name="presentacion" value="${esc(p.presentacion)}">`)}
      ${field('Unidades por bulto', `<input class="input" type="number" name="unidadesBulto" value="${p.unidadesBulto}">`)}
      ${field('Precio lista minorista (bulto, neto)', `<input class="input" type="number" name="precio" value="${p.precio}">`)}
      ${field('Costo (bulto)', `<input class="input" type="number" name="costo" value="${p.costo}">`)}
      ${field('Proveedor', `<select class="input" name="proveedorId">${opt(DB.proveedores, p.proveedorId, x => [x.id, x.nombre])}</select>`)}
      ${field('Envase retornable', `<select class="input" name="envase"><option value="">No retornable</option>${opt(DB.envases, p.envase, x => [x.id, x.nombre])}</select>`)}
      ${field('Peso por bulto (kg)', `<input class="input" type="number" name="kgBulto" value="${p.kgBulto}">`)}
      ${field('Stock mínimo (bultos)', `<input class="input" type="number" name="stockMin" value="${p.stockMin}">`)}
      ${field('Vida útil (días)', `<input class="input" type="number" name="vidaUtil" value="${p.vidaUtil}">`)}
      ${field('Estado', `<label class="check" style="height:36px"><input type="checkbox" name="activo" ${p.activo ? 'checked' : ''}> Activo para la venta</label>`)}
    </div>
    ${id ? `<div class="divider"></div><h4 style="margin:0 0 8px">Lotes en stock</h4>${table([{ h: 'Lote', f: l => `<span class="mono">${l.lote}</span>` }, { h: 'Vencimiento', f: l => fmtDate(l.venc) + (diffDays(l.venc, today()) <= DB.config.alertaVencDias ? ' ' + badge('Próximo', 'b-warn') : '') }, { h: 'Bultos', cls: 'r', f: l => l.cant }], (p.lotes || []).slice().sort((a, b) => a.venc.localeCompare(b.venc)))}` : ''}`,
    footer: can('editarPrecios') ? `<button class="btn" data-close>Cancelar</button><button class="btn primary" id="epOk">Guardar</button>` : `<span class="small muted" style="margin-right:auto">Solo lectura para tu perfil</span><button class="btn" data-close>Cerrar</button>`,
    onMount: m => { if (!can('editarPrecios')) { $$('#fp input, #fp select', m).forEach(i => i.disabled = true); return; } $('#epOk', m).onclick = () => {
      const d = formData($('#fp', m)); d.envase = d.envase || null;
      if (!d.nombre.trim()) return toast('El nombre es obligatorio', 'bad');
      const antesP = id ? clone(prod(id)) : null;
      if (id) { delete d.codigo; Object.assign(prod(id), d); }
      else { if (!d.codigo || prod(d.codigo)) return toast('Código vacío o repetido', 'bad'); DB.productos.push({ ...p, ...d, id: d.codigo, lotes: [] }); }
      save();
      if (id) audit('Producto modificado', `${prod(id).nombre}`, { entidad: id, cambios: diffCampos(antesP, prod(id), { nombre: 'Nombre', precio: 'Precio de lista', costo: 'Costo', unidadesBulto: 'Unidades por bulto', stockMin: 'Stock mínimo', envase: 'Envase', proveedorId: 'Proveedor', activo: 'Activo', categoria: 'Categoría' }, { precio: fmtPlata, costo: fmtPlata, activo: fmtSiNo }) });
      else audit('Producto creado', d.nombre);
      closeModal(); toast('Producto guardado'); rerender();
    }; }
  });
}
