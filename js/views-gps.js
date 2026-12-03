/* ==========================================================
   Seguimiento GPS: dispositivos, mapa en vivo, recorridos,
   alertas y configuración (señales simuladas en el prototipo)
   ========================================================== */
const KM_POR_UNIDAD = 0.018;           // 1 unidad del mapa ≈ 18 metros
const GPS_TIPOS = { camion: 'Camión', preventista: 'Preventista', repositor: 'Repositor' };

function hashStr(s) { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
function rndDe(seed) { return mulberry32(hashStr(seed)); }
function minDe(hora) { const [h, m] = String(hora || '0:0').split(':').map(Number); return h * 60 + m; }
function horaDe(min) { min = Math.max(0, Math.round(min)); return `${pad(Math.floor(min / 60) % 24)}:${pad(min % 60)}`; }
function ahoraMinutos() { const d = new Date(); return d.getHours() * 60 + d.getMinutes(); }

/* ---------- Dispositivos y configuración ---------- */
function ensureGPS() {
  if (DB.gps && DB.gps.dispositivos) return;
  const disp = [];
  DB.vehiculos.forEach((v, i) => disp.push({ id: v.gpsId || 'GPS-' + (1001 + i), tipo: 'Rastreador vehicular', modelo: 'Rastreador 4G con corte de motor', imei: '35' + String(hashStr(v.id) % 1e13).padStart(13, '0'), linea: `11 6${pad(hashStr(v.patente) % 1000, 3)}-${pad(hashStr(v.id) % 10000, 4)}`, asignadoTipo: 'vehiculo', asignadoId: v.id, estado: 'Activo', alta: addDays(today(), -400 + i * 30) }));
  DB.empleados.filter(e => ['Preventista', 'Repositor', 'Chofer'].includes(e.rol)).forEach((e, i) => disp.push({ id: 'APP-' + pad(2001 + i, 4), tipo: 'Celular con app', modelo: ['Android 13', 'Android 14', 'Android 12'][i % 3], imei: '86' + String(hashStr(e.id) % 1e13).padStart(13, '0'), linea: e.tel, asignadoTipo: 'empleado', asignadoId: e.id, estado: 'Activo', alta: addDays(today(), -300 + i * 9) }));
  DB.gps = {
    dispositivos: disp,
    config: { velMax: 60, detencionMin: 15, radioGeocerca: 100, bateriaMin: 20, sinSenalMin: 10, horarioDesde: '07:00', horarioHasta: '19:00', alertas: { velocidad: true, detencion: true, secuencia: true, sinSenal: true, bateria: true, geocerca: true } },
    atendidas: {}
  };
  save();
}
const gpsCfg = () => DB.gps.config;
function dispositivoDe(tipo, id) { return DB.gps.dispositivos.find(d => d.estado === 'Activo' && d.asignadoTipo === tipo && d.asignadoId === id); }

/* ---------- Entidades rastreadas y su recorrido de un día ---------- */
function gpsEntidades(fecha = today()) {
  const out = [];
  const esHoy = fecha === today();
  const now = esHoy ? ahoraMinutos() : 24 * 60;
  const dn = dayName(fecha) === 'Dom' ? 'Lun' : dayName(fecha);
  const dep = DB.config.deposito;
  const cfg = gpsCfg();
  const enHorario = !esHoy || (now >= minDe(cfg.horarioDesde) && now <= minDe(cfg.horarioHasta));

  // Camiones: hojas de ruta del día
  DB.vehiculos.forEach(v => {
    const h = DB.hojas.find(x => x.vehiculoId === v.id && x.fecha === fecha && x.estado !== 'armada');
    const disp = dispositivoDe('vehiculo', v.id);
    const plan = h ? h.pedidos.map(id => cli(pedido(id).clienteId)) : [];
    const paradas = h ? h.pedidos.filter(id => h.entregas[id].estado !== 'pendiente' && h.entregas[id].hora).map(id => {
      const e = h.entregas[id]; const p = pedido(id);
      return { c: cli(p.clienteId), hora: e.hora, dur: 8 + hashStr(id) % 14, res: e.estado === 'entregado' ? `Entregado · ${money(factura(p.facturaId)?.total || p.calc.total)}` : e.estado === 'parcial' ? 'Entrega parcial' : `Rechazado · ${e.motivo || ''}`, ok: e.estado !== 'rechazado' };
    }).sort((a, b) => a.hora.localeCompare(b.hora)) : [];
    out.push(armarEntidad({ key: v.id, tipo: 'camion', nombre: `${v.patente} · ${emp(h?.choferId || v.choferId)?.nombre || ''}`, corto: v.patente, color: ruta(h?.rutaId)?.color || '#0ea5e9', disp, plan, paradas, inicio: h?.salida || '07:15', fin: h && ['finalizada', 'rendida'].includes(h.estado) ? (h.regreso || null) : null, sinActividad: !h, fecha, now, esHoy, enHorario: true, ref: h?.id, personaId: h?.choferId || v.choferId }));
  });
  // Preventistas: clientes del día y pedidos / no compras registrados
  DB.rutas.filter(r => r.tipo === 'Preventa').forEach(r => {
    const e = emp(r.empleadoId);
    const plan = DB.clientes.filter(c => c.rutaId === r.id && c.diasVisita.includes(dn)).sort((a, b) => a.secuencia - b.secuencia);
    const ids = new Set(plan.map(c => c.id));
    const paradas = [];
    DB.pedidos.filter(p => p.fecha === fecha && ids.has(p.clienteId) && p.origen === 'Preventa').forEach(p => paradas.push({ c: cli(p.clienteId), hora: p.hora, dur: 10 + hashStr(p.id) % 15, res: `Pedido ${p.id} · ${money(p.calc.total)}`, ok: true }));
    DB.noCompras.filter(n => n.fecha === fecha && ids.has(n.clienteId)).forEach(n => paradas.push({ c: cli(n.clienteId), hora: n.hora, dur: 4 + hashStr(n.id) % 5, res: `No compra · ${n.motivo}`, ok: false }));
    paradas.sort((a, b) => a.hora.localeCompare(b.hora));
    out.push(armarEntidad({ key: e.id, tipo: 'preventista', nombre: e.nombre, corto: e.nombre.split(' ')[0], color: e.color, disp: dispositivoDe('empleado', e.id), plan, paradas, inicio: '08:00', sinActividad: !plan.length, fecha, now, esHoy, enHorario, ref: 'Ruta ' + r.nombre, personaId: e.id }));
  });
  // Repositores: agenda y visitas
  DB.rutas.filter(r => r.tipo === 'Reposición').forEach(r => {
    const e = emp(r.empleadoId);
    const plan = agendaRepositor(e.id, dn);
    const paradas = DB.visitas.filter(v => v.repositorId === e.id && v.fecha === fecha).map(v => ({ c: cli(v.clienteId), hora: v.hora, dur: 20 + hashStr(v.id) % 16, res: `Visita · góndola ${v.share}% · ${v.quiebres.length} faltante(s)`, ok: !v.quiebres.length })).sort((a, b) => a.hora.localeCompare(b.hora));
    out.push(armarEntidad({ key: e.id, tipo: 'repositor', nombre: e.nombre, corto: e.nombre.split(' ')[0], color: e.color, disp: dispositivoDe('empleado', e.id), plan, paradas, inicio: '08:00', sinActividad: !plan.length, fecha, now, esHoy, enHorario, ref: r.nombre, personaId: e.id }));
  });
  return out;
}
function armarEntidad(o) {
  const dep = DB.config.deposito; const cfg = gpsCfg();
  const r = rndDe(o.key + o.fecha);
  const visit = new Set(o.paradas.map(p => p.c.id));
  const prox = o.plan.find(c => !visit.has(c.id)) || null;
  const ult = o.paradas[o.paradas.length - 1];
  const terminado = !prox && o.paradas.length > 0;
  // distancia planificada y real
  const dist = pts => { let d = 0; for (let i = 1; i < pts.length; i++) d += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y); return d * KM_POR_UNIDAD; };
  const kmPlan = dist([dep, ...o.plan, dep]);
  let pos = dep, estado = 'En depósito', vel = 0;
  const ultMin = ult ? minDe(ult.hora) : null;
  if (!o.disp) estado = 'Sin dispositivo';
  else if (o.sinActividad) estado = 'Sin recorrido hoy';
  else if (o.esHoy && !o.enHorario) estado = 'Fuera de horario';
  else if (terminado || o.fin) { estado = o.esHoy ? 'Recorrido finalizado' : 'Finalizado'; pos = o.tipo === 'camion' ? { x: dep.x - 45 + (hashStr(o.key) % 4) * 30, y: dep.y + 38 } : { x: ult.c.x + 10, y: ult.c.y + 10 }; }
  else if (o.esHoy) {
    const desde = ult ? ult.c : dep;
    const enCliente = ult && o.now - ultMin < ult.dur;
    if (enCliente) { pos = { x: ult.c.x + 6, y: ult.c.y - 6 }; estado = 'Detenido en cliente'; }
    else if (prox) { const t = Math.min(.9, Math.max(.15, ((o.now - (ultMin ?? minDe(o.inicio))) % 25) / 25)); pos = { x: desde.x + (prox.x - desde.x) * t, y: desde.y + (prox.y - desde.y) * t }; estado = 'En movimiento'; vel = o.tipo === 'camion' ? 22 + Math.floor(r() * 26) : 8 + Math.floor(r() * 30); }
  }
  // última señal y batería (celulares)
  let senal = o.esHoy ? Math.floor(r() * 4) : null;
  let bateria = null;
  if (o.disp && o.disp.tipo === 'Celular con app') {
    const horas = Math.max(0, ((o.esHoy ? o.now : 18 * 60) - 7 * 60) / 60);
    bateria = Math.max(4, Math.round(100 - horas * (5 + r() * 4)));
    if (o.key === 'E3') bateria = Math.min(bateria, 14);
  }
  if (o.esHoy && o.key === 'E13' && estado !== 'Fuera de horario') { senal = 26; estado = 'Sin señal'; vel = 0; }
  const realPts = [dep, ...o.paradas.map(p => p.c)]; if (o.esHoy && !terminado && !o.fin && !o.sinActividad) realPts.push(pos); else if (o.tipo === 'camion' && (terminado || o.fin)) realPts.push(dep);
  const kmReal = dist(realPts) * (1.06 + r() * .06);
  return { ...o, prox, pos, estado, vel, senal, bateria, kmPlan, kmReal, realPts, cumplimiento: o.plan.length ? o.paradas.filter(p => o.plan.some(c => c.id === p.c.id)).length / o.plan.length * 100 : 0, minClientes: sum(o.paradas, p => p.dur) };
}

/* ---------- Alertas por reglas ---------- */
function gpsAlertas(fecha = today()) {
  const cfg = gpsCfg(); const A = cfg.alertas; const out = [];
  const ents = gpsEntidades(fecha);
  const add = (tipo, e, hora, detalle, nivel = 'warn') => { const id = `${tipo}|${e.key}|${fecha}|${hora}`; out.push({ id, tipo, e, hora, detalle, nivel, atendida: DB.gps.atendidas[id] || null }); };
  const now = fecha === today() ? ahoraMinutos() : 24 * 60;
  ents.forEach(e => {
    if (!e.disp || e.sinActividad || e.estado === 'Fuera de horario') return;
    const r = rndDe('al' + e.key + fecha);
    const p0 = e.paradas[0];
    if (A.velocidad && e.tipo === 'camion' && r() < .55 && e.paradas.length > 1) { const v = cfg.velMax + 4 + Math.floor(r() * 14); add('Exceso de velocidad', e, horaDe(minDe(e.paradas[1].hora) - 6), `${v} km/h en zona urbana (máximo ${cfg.velMax} km/h) · ${SEED.calles[Math.floor(r() * SEED.calles.length)]}`, 'bad'); }
    if (A.detencion && e.paradas.length > 3 && r() < .2) { const m = cfg.detencionMin + 3 + Math.floor(r() * 15); const h = minDe(e.paradas[2].hora) - m - 4; if (h < now) add('Detención fuera de cliente', e, horaDe(h), `${m} minutos detenido a más de ${cfg.radioGeocerca} m de cualquier cliente`); }
    if (A.secuencia && e.tipo !== 'camion') {
      const idx = e.paradas.map(p => e.plan.findIndex(c => c.id === p.c.id)).filter(i => i >= 0);
      const salto = idx.findIndex((v, i) => i > 0 && v < idx[i - 1]);
      if (salto > 0) add('Visita fuera del orden planificado', e, e.paradas[salto].hora, `Visitó ${e.paradas[salto].c.razon} (puesto ${idx[salto] + 1}) después del puesto ${idx[salto - 1] + 1}`);
      const fuera = e.paradas.find(p => !e.plan.some(c => c.id === p.c.id));
      if (fuera) add('Visita fuera de agenda', e, fuera.hora, `${fuera.c.razon} no estaba en la agenda del día`);
    }
    if (A.geocerca && p0 && r() < .25) add('Registro lejos del cliente', e, p0.hora, `Registró la visita a ${p0.c.razon} a ${cfg.radioGeocerca + 40 + Math.floor(r() * 160)} m del punto de venta`);
    if (fecha === today() && A.sinSenal && e.senal !== null && e.senal >= cfg.sinSenalMin) add('Sin señal GPS', e, horaDe(now - e.senal), `Última posición recibida hace ${e.senal} minutos`, 'bad');
    if (fecha === today() && A.bateria && e.bateria !== null && e.bateria <= cfg.bateriaMin) add('Batería baja', e, horaDe(now - 3), `Batería del celular al ${e.bateria}%`);
  });
  return out.sort((a, b) => b.hora.localeCompare(a.hora));
}

/* ---------- Mapa ---------- */
function marcadorEntidad(e, sel) {
  const { x, y } = e.pos; const s = sel ? 1.25 : 1;
  const ring = e.estado === 'Sin señal' ? '#ef4444' : e.estado === 'En movimiento' ? '#10b981' : e.estado === 'Detenido en cliente' ? '#f59e0b' : '#94a3b8';
  if (e.tipo === 'camion') return `<g class="pin" data-ent="${e.key}" transform="translate(${x},${y}) scale(${s})">${e.estado === 'En movimiento' ? `<circle r="17" fill="${e.color}" class="pulse"/>` : ''}<rect x="-15" y="-15" width="30" height="30" rx="8" fill="${e.color}" stroke="#fff" stroke-width="3"/><g transform="translate(-9,-9)" style="color:#fff">${icon('truck').replace('class="ico"', 'width="18" height="18"')}</g><circle cx="13" cy="-13" r="5" fill="${ring}" stroke="#fff" stroke-width="2"/><text class="lbl" y="-24" text-anchor="middle">${esc(e.corto)}</text><title>${esc(e.nombre)} · ${e.estado}</title></g>`;
  const ini = e.nombre.split(' ').map(w => w[0]).slice(0, 2).join('');
  return `<g class="pin" data-ent="${e.key}" transform="translate(${x},${y}) scale(${s})">${e.estado === 'En movimiento' ? `<circle r="15" fill="${e.color}" class="pulse"/>` : ''}<circle r="14" fill="${e.color}" stroke="#fff" stroke-width="3"/>${e.tipo === 'repositor' ? `<circle r="14" fill="none" stroke="#fff" stroke-width="1.5" stroke-dasharray="3 3"/>` : ''}<text y="4" text-anchor="middle" style="fill:#fff;font-size:10.5px;font-weight:700">${ini}</text><circle cx="11" cy="-11" r="5" fill="${ring}" stroke="#fff" stroke-width="2"/><text class="lbl" y="-21" text-anchor="middle">${esc(e.corto)}</text><title>${esc(e.nombre)} · ${e.estado}</title></g>`;
}
function encuadre(pts, padX = 70, padY = 60) {
  const xs = pts.map(p => p.x), ys = pts.map(p => p.y);
  let x0 = Math.min(...xs) - padX, x1 = Math.max(...xs) + padX, y0 = Math.min(...ys) - padY, y1 = Math.max(...ys) + padY;
  let w = x1 - x0, h = y1 - y0; const ar = 1000 / 640;
  if (w / h < ar) { const nw = h * ar; x0 -= (nw - w) / 2; w = nw; } else { const nh = w / ar; y0 -= (nh - h) / 2; h = nh; }
  w = Math.min(w, 1000); h = Math.min(h, 640); x0 = Math.max(0, Math.min(x0, 1000 - w)); y0 = Math.max(0, Math.min(y0, 640 - h));
  return `${Math.round(x0)} ${Math.round(y0)} ${Math.round(w)} ${Math.round(h)}`;
}

/* ================= VISTA ================= */
const GP = { tab: 'vivo', filtro: 'todos', sel: null, rec: null, fecha: null, sim: false, timer: null, alFiltro: 'pendientes' };
VIEWS.gps = {
  title: 'Seguimiento GPS', sub: 'Ubicación en vivo, recorridos, alertas y dispositivos', icon: 'satellite', group: 'Logística',
  badge: () => DB.gps ? gpsAlertas().filter(a => !a.atendida).length || '' : '',
  render(el) {
    ensureGPS();
    if (!GP.fecha) GP.fecha = today();
    const tabs = [['vivo', 'Mapa en vivo'], ['recorridos', 'Recorridos'], ['alertas', 'Alertas'], ['dispositivos', 'Dispositivos'], ['config', 'Configuración']];
    const alertasHoy = gpsAlertas();
    const pend = alertasHoy.filter(a => !a.atendida).length;
    let body = '';
    if (GP.tab === 'vivo') body = gpsVivo();
    else if (GP.tab === 'recorridos') body = gpsRecorridos();
    else if (GP.tab === 'alertas') body = gpsAlertasView(alertasHoy);
    else if (GP.tab === 'dispositivos') body = gpsDispositivos();
    else body = gpsConfig();
    const ents = gpsEntidades();
    const activos = ents.filter(e => ['En movimiento', 'Detenido en cliente'].includes(e.estado));
    el.innerHTML = `
      <div class="grid g-5">
        ${kpi('Con señal ahora', `${ents.filter(e => e.disp && e.senal !== null && e.senal < gpsCfg().sinSenalMin && !['Fuera de horario', 'Sin recorrido hoy'].includes(e.estado)).length} <span class="muted" style="font-size:15px;font-weight:500">de ${ents.filter(e => e.disp).length}</span>`, { ico: 'satellite', tone: 'sky', foot: `${DB.gps.dispositivos.filter(d => d.estado === 'Activo').length} dispositivos activos` })}
        ${kpi('Camiones en ruta', ents.filter(e => e.tipo === 'camion' && ['En movimiento', 'Detenido en cliente'].includes(e.estado)).length, { ico: 'truck', tone: 'teal', foot: `${ents.filter(e => e.tipo === 'camion' && /finaliz/i.test(e.estado)).length} ya terminaron` })}
        ${kpi('Personal en la calle', activos.filter(e => e.tipo !== 'camion').length, { ico: 'users', tone: 'indigo', foot: 'Preventistas y repositores con recorrido activo' })}
        ${kpi('Km recorridos hoy', num(Math.round(sum(ents, e => e.kmReal))), { ico: 'route', tone: 'violet', foot: `${num(Math.round(sum(ents, e => e.kmPlan)))} km planificados` })}
        ${kpi('Alertas sin atender', pend, { ico: 'alert', tone: pend ? 'bad' : 'ok', foot: `${alertasHoy.length} alertas hoy` })}
      </div>
      <div class="card mt"><div class="pill-tabs">${tabs.map(([k, t]) => `<button class="${GP.tab === k ? 'on' : ''}" data-tab="${k}">${t}${k === 'alertas' && pend ? ` <span class="badge b-bad plain" style="margin-left:4px">${pend}</span>` : ''}</button>`).join('')}</div>${body}</div>
      <div class="note mt">${icon('info')}<div>Prototipo: las posiciones son simuladas a partir de los pedidos, visitas y entregas registrados. En producción los camiones informan desde su rastreador y el personal desde la app del celular, solo dentro del horario laboral configurado.</div></div>`;
    $$('[data-tab]', el).forEach(b => b.onclick = () => { GP.tab = b.dataset.tab; rerender(); });
    bindGps(el);
  }
};
function filtrarEnts(ents) { return ents.filter(e => GP.filtro === 'todos' || e.tipo === GP.filtro); }
function gpsVivo() {
  const ents = filtrarEnts(gpsEntidades());
  const sel = ents.find(e => e.key === GP.sel) || null;
  let s = `<svg class="map-svg" viewBox="${vbCiudad()}">${cityMapBase(vbCiudad())}`;
  if (sel && sel.plan.length) {
    s += `<polyline points="${[DB.config.deposito, ...sel.plan, DB.config.deposito].map(p => p.x + ',' + p.y).join(' ')}" fill="none" stroke="${sel.color}" stroke-width="3" stroke-dasharray="3 8" opacity=".7"/>`;
    s += `<polyline points="${sel.realPts.map(p => p.x + ',' + p.y).join(' ')}" fill="none" stroke="#10b981" stroke-width="4" stroke-linejoin="round" opacity=".9"/>`;
    sel.plan.forEach(c => { const v = sel.paradas.find(p => p.c.id === c.id); s += clientPin(c, v ? (v.ok ? '#10b981' : '#f59e0b') : '#94a3b8', { size: 6, title: c.razon + (v ? ' · ' + v.hora : ' · pendiente') }); });
  }
  s += depotPin();
  ents.filter(e => !['Fuera de horario', 'Sin recorrido hoy', 'Sin dispositivo'].includes(e.estado)).forEach(e => s += marcadorEntidad(e, e.key === GP.sel));
  s += `</svg><div class="map-legend"><span><i style="background:#10b981"></i>En movimiento</span><span><i style="background:#f59e0b"></i>Detenido en cliente</span><span><i style="background:#ef4444"></i>Sin señal</span><span><i style="background:#94a3b8"></i>Finalizó / en depósito</span></div>`;
  const lista = ents.slice().sort((a, b) => ['Sin señal', 'En movimiento', 'Detenido en cliente'].indexOf(b.estado) - ['Sin señal', 'En movimiento', 'Detenido en cliente'].indexOf(a.estado));
  const badgeEst = e => badge(e.estado, e.estado === 'En movimiento' ? 'b-ok' : e.estado === 'Detenido en cliente' ? 'b-warn' : e.estado === 'Sin señal' ? 'b-bad' : 'b-gray');
  return `<div class="card-h" style="flex-wrap:wrap"><div class="seg">${[['todos', 'Todos'], ['camion', 'Camiones'], ['preventista', 'Preventistas'], ['repositor', 'Repositores']].map(([k, t]) => `<button class="${GP.filtro === k ? 'on' : ''}" data-filtro="${k}">${t}</button>`).join('')}</div>
    <div class="right"><span class="small muted">Actualizado ${nowTime()}</span><button class="btn sm" id="gpSim">${icon(GP.sim ? 'pause' : 'play', 'ico-sm')} ${GP.sim ? 'Pausar' : 'Simular movimiento'}</button></div></div>
    <div class="grid" style="grid-template-columns:minmax(0,1fr) 340px;gap:0">
      <div class="map-wrap" id="gpMap" style="border-radius:0 0 0 var(--radius)">${s}</div>
      <div style="border-left:1px solid var(--line)">
        ${sel ? `<div class="card-b" style="border-bottom:1px solid var(--line);background:var(--primary-soft)">
          <div class="flex between"><div class="strong">${esc(sel.nombre)}</div><button class="btn xs ghost" data-desel="1">${icon('x', 'ico-sm')}</button></div>
          <div class="small muted">${GPS_TIPOS[sel.tipo]} · ${esc(sel.ref || '')} · ${esc(sel.disp?.id || 'sin dispositivo')}</div>
          <div class="mt-s flex wrap">${badgeEst(sel)}${sel.vel ? badge(sel.vel + ' km/h', 'b-sky', true) : ''}${sel.bateria !== null ? badge('Batería ' + sel.bateria + '%', sel.bateria <= gpsCfg().bateriaMin ? 'b-bad' : 'b-gray', true) : ''}</div>
          <div class="info-row mt-s"><span>Última señal</span><span class="strong">${sel.senal === null ? '—' : sel.senal === 0 ? 'ahora' : 'hace ' + sel.senal + ' min'}</span></div>
          <div class="info-row"><span>Avance</span><span class="strong">${sel.paradas.length} de ${sel.plan.length} clientes</span></div>
          <div class="info-row"><span>Próximo</span><span class="strong" style="text-align:right">${esc(sel.prox?.razon || '—')}</span></div>
          <div class="info-row"><span>Km real / plan</span><span class="strong">${num(sel.kmReal)} / ${num(sel.kmPlan)}</span></div>
          <button class="btn sm primary w-100 mt-s" style="justify-content:center" data-rec="${sel.key}">${icon('route', 'ico-sm')} Ver recorrido del día</button>
        </div>` : ''}
        <div class="list" style="max-height:${sel ? 300 : 560}px;overflow:auto">${lista.map(e => `<div class="li click ${e.key === GP.sel ? 'sel' : ''}" data-ent="${e.key}">${e.tipo === 'camion' ? `<div class="dot-ico" style="background:${e.color}22;color:${e.color}">${icon('truck', 'ico-sm')}</div>` : avatar(e.nombre, e.color, 34)}<div class="grow"><div class="t1">${esc(e.nombre)}</div><div class="t2">${GPS_TIPOS[e.tipo]} · ${e.paradas.length}/${e.plan.length} · ${e.senal === null ? '' : e.senal >= gpsCfg().sinSenalMin ? '<span class="down">sin señal ' + e.senal + ' min</span>' : 'señal ok'}${e.bateria !== null ? ' · 🔋' + e.bateria + '%' : ''}</div><div class="mt-s">${badgeEst(e)}</div></div></div>`).join('')}</div>
      </div>
    </div>`;
}
function gpsRecorridos() {
  const fechas = []; for (let d = today(); fechas.length < 7; d = addDays(d, -1)) if (dayName(d) !== 'Dom' || d === today()) fechas.push(d);
  const ents = gpsEntidades(GP.fecha);
  if (!GP.rec || !ents.find(e => e.key === GP.rec)) GP.rec = (ents.find(e => e.paradas.length) || ents[0]).key;
  const e = ents.find(x => x.key === GP.rec);
  const pts = [DB.config.deposito, ...e.plan, ...e.realPts];
  let s = `<svg class="map-svg" viewBox="${encuadre(pts)}">${cityMapBase(encuadre(pts))}`;
  if (e.plan.length) s += `<polyline points="${[DB.config.deposito, ...e.plan, DB.config.deposito].map(p => p.x + ',' + p.y).join(' ')}" fill="none" stroke="#94a3b8" stroke-width="3" stroke-dasharray="4 8"/>`;
  s += `<polyline points="${e.realPts.map(p => p.x + ',' + p.y).join(' ')}" fill="none" stroke="${e.color}" stroke-width="5" stroke-linejoin="round" stroke-linecap="round" opacity=".9"/>`;
  e.plan.filter(c => !e.paradas.some(p => p.c.id === c.id)).forEach(c => s += clientPin(c, '#cbd5e1', { size: 7, title: c.razon + ' · no visitado' }));
  e.paradas.forEach((p, i) => s += `<g class="pin" transform="translate(${p.c.x},${p.c.y})"><circle r="12" fill="${p.ok ? '#10b981' : '#f59e0b'}" stroke="#fff" stroke-width="2.5"/><text y="4" text-anchor="middle" style="fill:#fff;font-size:10.5px;font-weight:700">${i + 1}</text><title>${esc(p.c.razon)} · ${p.hora}</title></g>`);
  s += depotPin();
  if (GP.fecha === today() && ['En movimiento', 'Detenido en cliente', 'Sin señal'].includes(e.estado)) s += marcadorEntidad(e, true);
  s += '</svg>';
  const primera = e.paradas[0]?.hora, ultima = e.paradas.at(-1);
  const jornada = primera ? minDe(ultima.hora) + ultima.dur - minDe(e.inicio) : 0;
  return `<div class="card-h" style="flex-wrap:wrap;gap:8px">
      ${field('Persona o vehículo', `<select class="input sm" id="gpRec">${['camion', 'preventista', 'repositor'].map(t => `<optgroup label="${GPS_TIPOS[t]}s">${opt(ents.filter(x => x.tipo === t), GP.rec, x => [x.key, x.nombre])}</optgroup>`).join('')}</select>`)}
      ${field('Día', `<select class="input sm" id="gpFecha">${opt(fechas, GP.fecha, d => [d, (d === today() ? 'Hoy · ' : '') + DIAS_LARGO[parseISO(d).getDay()] + ' ' + fmtDate(d)])}</select>`)}
      <div class="right" style="align-self:flex-end"><div class="legend"><span><i style="background:${e.color}"></i>Recorrido real</span><span><i style="background:#94a3b8"></i>Planificado</span></div></div></div>
    <div class="card-b" style="border-bottom:1px solid var(--line)"><div class="grid g-5" style="gap:12px">
      <div><div class="small muted">Clientes visitados</div><div class="strong" style="font-size:18px">${e.paradas.length} de ${e.plan.length} <span class="small muted">(${pct(e.cumplimiento)})</span></div></div>
      <div><div class="small muted">Km real / planificado</div><div class="strong" style="font-size:18px">${num(e.kmReal)} / ${num(e.kmPlan)} km</div></div>
      <div><div class="small muted">Tiempo en clientes</div><div class="strong" style="font-size:18px">${Math.floor(e.minClientes / 60)} h ${pad(e.minClientes % 60)} min</div></div>
      <div><div class="small muted">Primera / última visita</div><div class="strong" style="font-size:18px">${primera || '—'} / ${ultima?.hora || '—'}</div></div>
      <div><div class="small muted">Jornada en la calle</div><div class="strong" style="font-size:18px">${jornada > 0 ? Math.floor(jornada / 60) + ' h ' + pad(jornada % 60) + ' min' : '—'}</div></div>
    </div></div>
    <div class="grid" style="grid-template-columns:minmax(0,1fr) 360px;gap:0">
      <div class="map-wrap" style="border-radius:0 0 0 var(--radius)">${s}</div>
      <div style="border-left:1px solid var(--line)"><div class="card-b" style="padding-bottom:4px"><div class="strong small">Paradas registradas</div></div>
        <div style="max-height:520px;overflow:auto;padding:6px 18px 14px">${e.paradas.length ? `<div class="timeline">${e.paradas.map((p, i) => { const prev = i ? e.paradas[i - 1].c : DB.config.deposito; const km = Math.hypot(p.c.x - prev.x, p.c.y - prev.y) * KM_POR_UNIDAD; return `<div class="tl-item ${p.ok ? 'ok' : ''}"><div class="flex between"><span class="small strong">${i + 1}. ${esc(p.c.razon)}</span><span class="small mono">${p.hora}</span></div><div class="small muted">${esc(p.res)}</div><div class="small muted">${p.dur} min en el lugar · ${num(km)} km desde la parada anterior</div></div>`; }).join('')}</div>` : emptyState('Sin paradas registradas ese día', 'route')}</div>
      </div>
    </div>`;
}
function gpsAlertasView(al) {
  const lista = GP.alFiltro === 'pendientes' ? al.filter(a => !a.atendida) : al;
  return `<div class="card-h"><div class="seg">${[['pendientes', 'Sin atender'], ['todas', 'Todas las de hoy']].map(([k, t]) => `<button class="${GP.alFiltro === k ? 'on' : ''}" data-alf="${k}">${t}</button>`).join('')}</div><div class="right small muted">Las reglas y los umbrales se ajustan en la solapa Configuración</div></div>` +
    table([
      { h: 'Hora', f: a => `<span class="strong mono">${a.hora}</span>` },
      { h: 'Alerta', f: a => `<span class="strong">${esc(a.tipo)}</span>` },
      { h: 'Quién', f: a => `${esc(a.e.nombre)}<div class="small muted">${GPS_TIPOS[a.e.tipo]}</div>` },
      { h: 'Detalle', f: a => `<span class="small">${esc(a.detalle)}</span>` },
      { h: 'Nivel', f: a => badge(a.nivel === 'bad' ? 'Alta' : 'Media', a.nivel === 'bad' ? 'b-bad' : 'b-warn') },
      { h: 'Estado', f: a => a.atendida ? `${badge('Atendida', 'b-ok')}<div class="small muted">${esc(a.atendida.usuario)} · ${a.atendida.hora}${a.atendida.nota ? ' · ' + esc(a.atendida.nota) : ''}</div>` : badge('Pendiente', 'b-gray') },
      { h: '', cls: 'r', f: a => `<div class="flex" style="justify-content:flex-end;gap:6px"><button class="btn xs" data-alver="${a.e.key}">${icon('map', 'ico-sm')} Ver</button>${!a.atendida && can('verGPS') ? `<button class="btn xs teal" data-alat="${esc(a.id)}">Atender</button>` : ''}</div>` }
    ], lista, { empty: 'No hay alertas pendientes' });
}
function gpsDispositivos() {
  const asig = d => d.asignadoTipo === 'vehiculo' ? (veh(d.asignadoId) ? `${veh(d.asignadoId).patente} · ${veh(d.asignadoId).modelo}` : '—') : (emp(d.asignadoId) ? `${emp(d.asignadoId).nombre} · ${emp(d.asignadoId).rol}` : '—');
  const ents = gpsEntidades();
  const entDe = d => ents.find(e => e.disp && e.disp.id === d.id);
  return `<div class="card-h"><div class="small muted">Rastreadores instalados en los camiones y celulares del personal con la app de seguimiento.</div><div class="right">${can('gestionarGPS') ? `<button class="btn sm primary" id="gpNew">${icon('plus', 'ico-sm')} Alta de dispositivo</button>` : ''}</div></div>` +
    table([
      { h: 'Dispositivo', f: d => `<div class="flex"><div class="dot-ico ${d.tipo === 'Rastreador vehicular' ? 'tone-sky' : 'tone-indigo'}">${icon(d.tipo === 'Rastreador vehicular' ? 'satellite' : 'phone', 'ico-sm')}</div><div><span class="strong mono">${d.id}</span><div class="small muted">${esc(d.tipo)} · ${esc(d.modelo)}</div></div></div>` },
      { h: 'Asignado a', f: d => esc(asig(d)) },
      { h: 'IMEI / línea', f: d => `<span class="mono small">${esc(d.imei)}</span><div class="small muted">${esc(d.linea || '')}</div>` },
      { h: 'Última señal', f: d => { const e = entDe(d); if (d.estado !== 'Activo') return '—'; if (!e || e.senal === null) return '<span class="muted small">—</span>'; return e.senal >= gpsCfg().sinSenalMin ? `<span class="down strong">hace ${e.senal} min</span>` : `<span class="up">${e.senal ? 'hace ' + e.senal + ' min' : 'ahora'}</span>`; } },
      { h: 'Batería', cls: 'r', f: d => { const e = entDe(d); return e && e.bateria !== null ? `<span class="${e.bateria <= gpsCfg().bateriaMin ? 'down strong' : ''}">${e.bateria}%</span>` : d.tipo === 'Rastreador vehicular' ? '<span class="small muted">a batería del camión</span>' : '—'; } },
      { h: 'Estado', f: d => badge(d.estado, d.estado === 'Activo' ? 'b-ok' : 'b-gray') },
      { h: '', cls: 'r', f: d => can('gestionarGPS') ? `<button class="btn xs" data-dedit="${d.id}">${icon('edit', 'ico-sm')} Editar</button>` : '' }
    ], DB.gps.dispositivos);
}
function gpsConfig() {
  const c = gpsCfg(); const ed = can('gestionarGPS');
  const A = [['velocidad', 'Exceso de velocidad'], ['detencion', 'Detención fuera de cliente'], ['secuencia', 'Visitas fuera de orden o fuera de agenda'], ['geocerca', 'Registro lejos del cliente (geocerca)'], ['sinSenal', 'Dispositivo sin señal'], ['bateria', 'Batería baja del celular']];
  return `<div class="card-b"><div class="grid g-2" style="align-items:start">
    <div><h4 style="margin:0 0 12px">Umbrales</h4><div class="form-grid" id="gcF">
      ${field('Velocidad máxima en zona urbana (km/h)', `<input class="input" type="number" name="velMax" value="${c.velMax}" ${ed ? '' : 'disabled'}>`)}
      ${field('Detención fuera de cliente (minutos)', `<input class="input" type="number" name="detencionMin" value="${c.detencionMin}" ${ed ? '' : 'disabled'}>`)}
      ${field('Radio de geocerca de cada cliente (metros)', `<input class="input" type="number" name="radioGeocerca" value="${c.radioGeocerca}" ${ed ? '' : 'disabled'}>`)}
      ${field('Batería mínima del celular (%)', `<input class="input" type="number" name="bateriaMin" value="${c.bateriaMin}" ${ed ? '' : 'disabled'}>`)}
      ${field('Sin señal después de (minutos)', `<input class="input" type="number" name="sinSenalMin" value="${c.sinSenalMin}" ${ed ? '' : 'disabled'}>`)}
    </div>
    <h4 style="margin:20px 0 6px">Horario de seguimiento del personal</h4>
    <div class="small muted" style="margin-bottom:10px">Fuera de este horario la app del celular no envía la ubicación de preventistas y repositores. Los camiones se rastrean siempre.</div>
    <div class="form-grid" id="gcH">${field('Desde', `<input class="input" type="time" name="horarioDesde" value="${c.horarioDesde}" ${ed ? '' : 'disabled'}>`)}${field('Hasta', `<input class="input" type="time" name="horarioHasta" value="${c.horarioHasta}" ${ed ? '' : 'disabled'}>`)}</div></div>
    <div><h4 style="margin:0 0 12px">Alertas activas</h4><div class="col">${A.map(([k, t]) => `<label class="check"><input type="checkbox" data-alk="${k}" ${c.alertas[k] ? 'checked' : ''} ${ed ? '' : 'disabled'}> ${t}</label>`).join('')}</div>
      <h4 style="margin:20px 0 8px">Quién puede ver el GPS</h4>
      ${table([{ h: 'Perfil', f: r => `<span class="strong">${ROLES[r].nombre}</span>` }, { h: 'Ver ubicaciones', cls: 'c', f: r => PERMISOS.verGPS.includes(r) ? icon('check', 'ico-sm') : '—' }, { h: 'Administrar', cls: 'c', f: r => PERMISOS.gestionarGPS.includes(r) ? icon('check', 'ico-sm') : '—' }], Object.keys(ROLES))}
      <div class="small muted mt-s">Cada consulta del recorrido de una persona queda registrada en Auditoría.</div>
    </div>
  </div></div>${ed ? `<div class="modal-f" style="border-radius:0 0 var(--radius) var(--radius)"><button class="btn primary" id="gcSave">${icon('check', 'ico-sm')} Guardar configuración</button></div>` : ''}`;
}
function bindGps(el) {
  $$('[data-filtro]', el).forEach(b => b.onclick = () => { GP.filtro = b.dataset.filtro; rerender(); });
  $$('[data-ent]', el).forEach(b => b.onclick = () => { GP.sel = b.dataset.ent; rerender(); });
  $$('[data-desel]', el).forEach(b => b.onclick = () => { GP.sel = null; rerender(); });
  $$('[data-rec]', el).forEach(b => b.onclick = () => { GP.rec = b.dataset.rec; GP.fecha = today(); GP.tab = 'recorridos'; registrarConsultaGPS(GP.rec); rerender(); });
  const sim = $('#gpSim', el); if (sim) sim.onclick = () => { GP.sim = !GP.sim; clearInterval(GP.timer); if (GP.sim) GP.timer = setInterval(() => { if (CURRENT.view !== 'gps' || GP.tab !== 'vivo') { clearInterval(GP.timer); GP.sim = false; return; } CLOCK_SIM_OFFSET += 2; rerender(); }, 1500); rerender(); };
  const rs = $('#gpRec', el); if (rs) rs.onchange = () => { GP.rec = rs.value; registrarConsultaGPS(GP.rec); rerender(); };
  const fs = $('#gpFecha', el); if (fs) fs.onchange = () => { GP.fecha = fs.value; registrarConsultaGPS(GP.rec); rerender(); };
  $$('[data-alf]', el).forEach(b => b.onclick = () => { GP.alFiltro = b.dataset.alf; rerender(); });
  $$('[data-alver]', el).forEach(b => b.onclick = () => { GP.sel = b.dataset.alver; GP.tab = 'vivo'; rerender(); });
  $$('[data-alat]', el).forEach(b => b.onclick = () => {
    const id = b.dataset.alat; const a = gpsAlertas().find(x => x.id === id);
    openModal({
      title: 'Atender alerta', size: 'narrow',
      body: `<div class="strong">${esc(a.tipo)}</div><div class="small muted" style="margin-bottom:12px">${esc(a.e.nombre)} · ${a.hora} · ${esc(a.detalle)}</div>${field('Qué se hizo', `<select class="input" id="atA">${opt(['Se habló con el empleado', 'Justificado (tránsito, desvío por obra, etc.)', 'Se avisó al supervisor', 'Falso positivo', 'Se envió a service el dispositivo'])}</select>`)}${field('Nota (opcional)', `<input class="input" id="atN">`, 'mt')}`,
      footer: `<button class="btn" data-close>Cancelar</button><button class="btn teal" id="atOk">Marcar como atendida</button>`,
      onMount: m => $('#atOk', m).onclick = () => { DB.gps.atendidas[id] = { usuario: USER.usuario, fecha: today(), hora: nowTime(), accion: $('#atA', m).value, nota: $('#atN', m).value || $('#atA', m).value }; save(); audit('Alerta GPS atendida', `${a.tipo} · ${a.e.nombre} · ${$('#atA', m).value}`, { modulo: 'GPS' }); closeModal(); toast('Alerta atendida'); rerender(); }
    });
  });
  const nw = $('#gpNew', el); if (nw) nw.onclick = () => editarDispositivo(null);
  $$('[data-dedit]', el).forEach(b => b.onclick = () => editarDispositivo(b.dataset.dedit));
  const gs = $('#gcSave', el);
  if (gs) gs.onclick = () => {
    const c = gpsCfg(); const antes = clone(c);
    Object.assign(c, formData($('#gcF', el)), formData($('#gcH', el)));
    $$('[data-alk]', el).forEach(i => c.alertas[i.dataset.alk] = i.checked);
    save(); audit('Configuración de GPS modificada', 'Umbrales y alertas', { modulo: 'GPS', cambios: diffCampos(antes, c, { velMax: 'Velocidad máxima', detencionMin: 'Detención (min)', radioGeocerca: 'Geocerca (m)', bateriaMin: 'Batería mínima', sinSenalMin: 'Sin señal (min)', horarioDesde: 'Horario desde', horarioHasta: 'Horario hasta' }) });
    toast('Configuración de GPS guardada'); rerender();
  };
}
let CLOCK_SIM_OFFSET = 0;
const _ahoraOrig = ahoraMinutos;
ahoraMinutos = function () { return _ahoraOrig() + CLOCK_SIM_OFFSET; };
function registrarConsultaGPS(key) {
  const e = emp(key); if (!e) return;
  audit('Consulta de recorrido GPS', `${e.nombre} · ${fmtDate(GP.fecha || today())}`, { modulo: 'GPS', nivel: 'info' });
}
function editarDispositivo(id) {
  const d = id ? clone(DB.gps.dispositivos.find(x => x.id === id)) : { id: '', tipo: 'Celular con app', modelo: 'Android 14', imei: '', linea: '', asignadoTipo: 'empleado', asignadoId: '', estado: 'Activo' };
  const render = m => {
    const esVeh = d.tipo === 'Rastreador vehicular';
    $('.modal-b', m).innerHTML = `<div class="form-grid">
      ${field('Tipo', `<select class="input" id="ddT">${opt(['Rastreador vehicular', 'Celular con app'], d.tipo)}</select>`)}
      ${field('Identificador', `<input class="input" id="ddI" value="${esc(d.id)}" ${id ? 'disabled' : ''} placeholder="${esVeh ? 'GPS-1005' : 'APP-2020'}">`)}
      ${field('Modelo', `<input class="input" id="ddM" value="${esc(d.modelo)}">`)}
      ${field('IMEI', `<input class="input" id="ddE" value="${esc(d.imei)}">`)}
      ${field('Línea / chip', `<input class="input" id="ddL" value="${esc(d.linea || '')}">`)}
      ${field(esVeh ? 'Vehículo' : 'Empleado', `<select class="input" id="ddA"><option value="">Sin asignar</option>${esVeh ? opt(DB.vehiculos, d.asignadoId, v => [v.id, `${v.patente} · ${v.modelo}`]) : opt(DB.empleados.filter(e => ['Preventista', 'Repositor', 'Chofer', 'Supervisor'].includes(e.rol)), d.asignadoId, e => [e.id, `${e.nombre} · ${e.rol}`])}</select>`)}
      ${field('Estado', `<select class="input" id="ddS">${opt(['Activo', 'En reparación', 'Dado de baja'], d.estado)}</select>`)}
    </div><div class="small muted mt-s">Un vehículo o un empleado puede tener un solo dispositivo activo: al asignar uno nuevo, el anterior queda sin asignar.</div>`;
    $('#ddT', m).onchange = e => { d.tipo = e.target.value; d.asignadoTipo = d.tipo === 'Rastreador vehicular' ? 'vehiculo' : 'empleado'; d.asignadoId = ''; render(m); };
  };
  openModal({
    title: id ? `Dispositivo ${id}` : 'Alta de dispositivo GPS', body: '',
    footer: `<button class="btn" data-close>Cancelar</button><button class="btn primary" id="ddOk">Guardar</button>`,
    onMount: m => {
      render(m);
      $('#ddOk', m).onclick = () => {
        const nuevo = { id: id || $('#ddI', m).value.trim().toUpperCase(), tipo: d.tipo, modelo: $('#ddM', m).value, imei: $('#ddE', m).value, linea: $('#ddL', m).value, asignadoTipo: d.tipo === 'Rastreador vehicular' ? 'vehiculo' : 'empleado', asignadoId: $('#ddA', m).value, estado: $('#ddS', m).value };
        if (!nuevo.id) return toast('Cargá el identificador', 'bad');
        if (!id && DB.gps.dispositivos.some(x => x.id === nuevo.id)) return toast('Ya existe un dispositivo con ese identificador', 'bad');
        if (nuevo.estado === 'Activo' && nuevo.asignadoId) DB.gps.dispositivos.forEach(x => { if (x.id !== nuevo.id && x.estado === 'Activo' && x.asignadoTipo === nuevo.asignadoTipo && x.asignadoId === nuevo.asignadoId) x.asignadoId = ''; });
        const prev = id ? DB.gps.dispositivos.find(x => x.id === id) : null;
        const cambios = prev ? diffCampos(prev, nuevo, { modelo: 'Modelo', imei: 'IMEI', linea: 'Línea', asignadoId: 'Asignado a', estado: 'Estado' }, { asignadoId: v => veh(v)?.patente || emp(v)?.nombre || 'Sin asignar' }) : null;
        if (prev) Object.assign(prev, nuevo); else DB.gps.dispositivos.push({ ...nuevo, alta: today() });
        if (nuevo.tipo === 'Rastreador vehicular' && nuevo.asignadoId) veh(nuevo.asignadoId).gpsId = nuevo.id;
        save(); audit(id ? 'Dispositivo GPS modificado' : 'Dispositivo GPS dado de alta', `${nuevo.id} · ${veh(nuevo.asignadoId)?.patente || emp(nuevo.asignadoId)?.nombre || 'sin asignar'}`, { modulo: 'GPS', cambios });
        closeModal(); toast('Dispositivo guardado'); rerender();
      };
    }
  });
}
