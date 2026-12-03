/* ==========================================================
   Auditoría: registro de quién hizo qué, cuándo, desde dónde
   y qué valores cambió
   ========================================================== */
const AUD_MAX = 6000;
const AUD_MODULOS = [
  [/ingreso|salida del sistema|contraseña|bloqueo/i, 'Seguridad'], [/usuario/i, 'Usuarios'], [/pedido/i, 'Pedidos'],
  [/hoja de ruta|cami[oó]n|entrega/i, 'Logística'], [/rendici/i, 'Rendición'], [/cobro|nota de crédito|caja|recibo/i, 'Finanzas'],
  [/stock|vencimiento|comodato|nc de proveedor|envases/i, 'Depósito'], [/orden de compra|mercader[ií]a recibida/i, 'Compras'],
  [/precio|producto/i, 'Precios y productos'], [/cliente/i, 'Clientes'], [/promoci/i, 'Promociones'], [/visita/i, 'Repositores'],
  [/auditor/i, 'Auditoría'], [/gps/i, 'GPS'], [/export/i, 'Exportaciones'], [/configuraci|copia|datos de demostraci/i, 'Sistema']
];
const AUD_SENSIBLE = /liberado|anulado|ajuste de stock|baja por vencimiento|nota de crédito|precio|configuraci|usuario (creado|modificado)|comodato.*retir|límite|eliminad|fallido/i;
const AUD_CRITICO = /con faltante|bloqueo temporal|regenerad|importad|usuario desactivado|cambio de perfil/i;
const NIVELES = { info: ['Normal', 'b-gray'], sensible: ['Sensible', 'b-warn'], critico: ['Crítico', 'b-bad'] };
function moduloDe(accion) { const m = AUD_MODULOS.find(([re]) => re.test(accion)); return m ? m[1] : 'General'; }
function dispositivo() {
  const ua = navigator.userAgent || '';
  const so = /Android/i.test(ua) ? 'Android' : /iPhone|iPad/i.test(ua) ? 'iOS' : /Windows/i.test(ua) ? 'Windows' : /Mac OS/i.test(ua) ? 'macOS' : /Linux/i.test(ua) ? 'Linux' : 'Otro';
  const nav = /Edg\//.test(ua) ? 'Edge' : /Chrome\//.test(ua) ? 'Chrome' : /Firefox\//.test(ua) ? 'Firefox' : /Safari\//.test(ua) ? 'Safari' : 'Navegador';
  return `${nav} · ${so}${/Mobi/i.test(ua) ? ' (celular)' : ''}`;
}
function nivelDe(accion, detalle, cambios) {
  const t = accion + ' ' + detalle;
  return AUD_CRITICO.test(t) ? 'critico' : AUD_SENSIBLE.test(t) || (cambios && cambios.length) ? 'sensible' : 'info';
}
/* audit(accion, detalle, { cambios: [{ campo, antes, despues }], nivel, modulo, entidad, usuario, nombre, rol }) */
function audit(accion, detalle = '', opts = {}) {
  if ((!USER && !opts.usuario) || CLOCK.date || !DB) return;
  if (!DB.auditoria) DB.auditoria = [];
  const u = opts.usuario ? { usuario: opts.usuario, nombre: opts.nombre || '—', rol: opts.rol || '' } : USER;
  DB.auditoria.push({
    id: nextId('aud', 'AU-', 6), ts: Date.now(), fecha: today(), hora: nowTime(), usuario: u.usuario, nombre: u.nombre, rol: u.rol,
    modulo: opts.modulo || moduloDe(accion), accion, detalle, nivel: opts.nivel || nivelDe(accion, detalle, opts.cambios),
    entidad: opts.entidad || (String(detalle).match(/\b(PED-\d+|HR-\d+|OC-\d+|ACT-\d+|BV-\d+|C\d{4}|\d{4}-\d{8})\b/) || [])[0] || '',
    cambios: opts.cambios && opts.cambios.length ? opts.cambios : null, dispositivo: dispositivo()
  });
  if (DB.auditoria.length > AUD_MAX) DB.auditoria = DB.auditoria.slice(-AUD_MAX);
  save();
}
// Compara dos objetos y devuelve los campos modificados con etiqueta legible
function diffCampos(antes, despues, etiquetas, fmt = {}) {
  const out = [];
  Object.entries(etiquetas).forEach(([k, label]) => {
    const a = antes?.[k], d = despues?.[k];
    const sa = Array.isArray(a) ? a.join(', ') : a, sd = Array.isArray(d) ? d.join(', ') : d;
    if (String(sa ?? '') !== String(sd ?? '')) out.push({ campo: label, antes: fmt[k] ? fmt[k](a) : String(sa ?? ''), despues: fmt[k] ? fmt[k](d) : String(sd ?? '') });
  });
  return out;
}
const fmtSiNo = v => v ? 'Sí' : 'No';
const fmtPlata = v => v === undefined || v === null || v === '' ? '' : money(v);

/* Historial de ejemplo reconstruido a partir de la operación de los últimos 14 días */
function sembrarAuditoria() {
  if (DB.auditoriaSembrada) return;
  const U = rol => DB.usuarios.find(u => u.rol === rol);
  const porEmp = id => DB.usuarios.find(u => u.empleadoId === id);
  const desde = addDays(today(), -13);
  const ev = [];
  const movil = 'Chrome · Android (celular)';
  const push = (u, fecha, hora, accion, detalle, extra = {}) => {
    if (!u || !fecha || fecha < desde) return;
    ev.push({ fecha, hora: hora || '09:00', usuario: u.usuario, nombre: u.nombre, rol: u.rol, modulo: moduloDe(accion), accion, detalle, nivel: extra.nivel || nivelDe(accion, detalle, extra.cambios), entidad: extra.entidad || '', cambios: extra.cambios || null, dispositivo: extra.disp || 'Chrome · Windows' });
  };
  const hm = (h, m) => `${pad(h)}:${pad(m)}`;
  const rr = mulberry32(777);
  for (let d = desde; d <= today(); d = addDays(d, 1)) {
    if (dayName(d) === 'Dom' && d !== today()) continue;
    ['deposito', 'administrativo', 'supervisor', 'gerente', 'compras'].forEach((r, i) => push(U(r), d, hm(6 + i, Math.floor(rr() * 50)), 'Ingreso al sistema', ''));
    DB.usuarios.filter(u => ['preventista', 'chofer', 'repositor'].includes(u.rol)).forEach(u => push(u, d, hm(u.rol === 'chofer' ? 6 : 7, 30 + Math.floor(rr() * 25)), 'Ingreso al sistema', '', { disp: movil }));
  }
  DB.pedidos.forEach(p => {
    push(porEmp(p.preventistaId), p.fecha, p.hora, 'Pedido tomado', `${p.id} · ${cli(p.clienteId).razon} · ${money(p.calc.total)}${p.historial.some(h => /Bloqueado/.test(h.txt)) ? ' (bloqueado por crédito)' : ''}`, { disp: movil, entidad: p.id });
    p.historial.forEach(h => {
      if (/Liberado/.test(h.txt)) push(U('administrativo'), h.fecha, h.hora, 'Pedido liberado', `${p.id} · ${cli(p.clienteId).razon} · ${money(p.calc.total)}`, { entidad: p.id });
      if (/Anulado/.test(h.txt)) push(U('administrativo'), h.fecha, h.hora, 'Pedido anulado', `${p.id} · ${cli(p.clienteId).razon} · ${h.txt}`, { entidad: p.id });
    });
  });
  DB.hojas.forEach(h => {
    const [f, hr] = (h.creada || '').split(' ');
    push(U('deposito'), f || h.fecha, hr, 'Hoja de ruta creada', `${h.id} · ${h.pedidos.length} pedidos · ${veh(h.vehiculoId).patente}`, { entidad: h.id });
    if (h.salida) push(U('deposito'), h.fecha, h.salida, 'Camión despachado', `${h.id} · ${h.pedidos.length} facturas · COT ${h.cot}`, { entidad: h.id });
    const ents = Object.values(h.entregas).filter(e => e.estado !== 'pendiente');
    if (ents.length) push(porEmp(h.choferId), h.fecha, h.regreso || ents[ents.length - 1].hora, 'Entregas registradas', `${h.id} · ${ents.filter(e => e.estado === 'entregado').length} entregadas, ${ents.filter(e => e.estado === 'parcial').length} parciales, ${ents.filter(e => e.estado === 'rechazado').length} rechazadas`, { disp: movil, entidad: h.id });
    if (h.rendicion) { const fal = h.rendicion.dif.efectivo < -0.5; push(U('administrativo'), h.rendicion.fecha, h.rendicion.hora, fal ? 'Rendición cerrada con faltante' : 'Rendición cerrada', `${h.id} · ${emp(h.choferId)?.nombre}${fal ? ' · faltante ' + money(-h.rendicion.dif.efectivo) : ''}`, { entidad: h.id }); }
  });
  DB.recibos.filter(r => r.origen === 'Oficina').forEach(r => push(U('administrativo'), r.fecha, r.hora, 'Cobro registrado', `${r.numero} · ${cli(r.clienteId).razon} · ${money(r.importe)} ${r.medio}`, { entidad: r.numero }));
  Object.entries(groupBy(DB.visitas, v => v.repositorId + '|' + v.fecha)).forEach(([k, vs]) => { const [rep, f] = k.split('|'); const ult = vs.slice().sort((a, b) => b.hora.localeCompare(a.hora))[0]; push(porEmp(rep), f, ult.hora, 'Visitas a punto de venta', `${vs.length} comercios · ${sum(vs, v => v.quiebres.length)} faltantes detectados`, { disp: movil }); });
  DB.ocs.forEach(o => { push(U('compras'), o.fecha, '10:15', 'Orden de compra emitida', `${o.id} · ${prov(o.proveedorId).nombre} · ${money(o.total)}`, { entidad: o.id }); if (o.recepcion) push(U('deposito'), o.recepcion.fecha, '08:40', 'Mercadería recibida', `${o.id} · remito ${o.recepcion.remito}${o.diferencias ? ' · ' + o.diferencias + ' diferencia(s)' : ''}`, { entidad: o.id }); });
  const d3 = addDays(today(), -3), d6 = addDays(today(), -6), d9 = addDays(today(), -9);
  const mg = { usuario: 'mgomez', nombre: 'Martín Gómez', rol: 'preventista' };
  push(mg, d3, '07:31', 'Intento de ingreso fallido', 'Contraseña incorrecta', { disp: movil });
  push(mg, d3, '07:32', 'Intento de ingreso fallido', 'Contraseña incorrecta', { disp: movil });
  push({ usuario: 'admin1', nombre: '—', rol: '' }, d6, '22:47', 'Intento de ingreso fallido', 'Usuario inexistente', { nivel: 'critico' });
  const coca = DB.productos.filter(p => p.marca === 'Coca-Cola');
  push(U('compras'), d9, '11:05', 'Actualización masiva de precios', `Marca Coca-Cola · +4,5% · ${coca.length} productos`, { cambios: coca.map(p => ({ campo: p.nombre + ' · precio de lista', antes: money(Math.round(p.precio / 1.045)), despues: money(p.precio) })) });
  const cl = DB.clientes.find(c => c.canal === 'Supermercado');
  if (cl) push(U('gerente'), d6, '12:20', 'Cliente modificado', cl.razon, { entidad: cl.id, cambios: [{ campo: 'Límite de crédito', antes: money(cl.limite * .8), despues: money(cl.limite) }] });
  push(U('administrador'), d9, '09:12', 'Configuración modificada', 'Comercial', { cambios: [{ campo: 'Lista Supermercado %', antes: '-8', despues: '-9' }] });
  ev.forEach(e => { const [h, m] = e.hora.split(':').map(Number); e.ts = parseISO(e.fecha).getTime() + (h * 60 + m) * 60000; });
  DB.auditoria = ev.concat(DB.auditoria || []).sort((a, b) => (a.ts || 0) - (b.ts || 0)).slice(-AUD_MAX);
  DB.auditoria.forEach(a => { if (!a.id) a.id = nextId('aud', 'AU-', 6); if (!a.modulo) a.modulo = moduloDe(a.accion); if (!a.nivel) a.nivel = nivelDe(a.accion, a.detalle || '', a.cambios); if (!a.ts) a.ts = parseISO(a.fecha).getTime(); });
  DB.auditoriaSembrada = true;
}

/* ================= VISTA ================= */
const AU = { tab: 'eventos', desde: null, hasta: null, usuario: '', modulo: '', nivel: '', q: '', pag: 0, entidad: '' };
function filtrarAuditoria() {
  const q = AU.q.trim().toLowerCase();
  return DB.auditoria.filter(a => a.fecha >= AU.desde && a.fecha <= AU.hasta && (!AU.usuario || a.usuario === AU.usuario) && (!AU.modulo || a.modulo === AU.modulo) && (!AU.nivel || a.nivel === AU.nivel)
    && (!q || (a.accion + ' ' + a.detalle + ' ' + a.nombre + ' ' + a.usuario + ' ' + (a.entidad || '')).toLowerCase().includes(q))).slice().reverse();
}
VIEWS.auditoria = {
  title: 'Auditoría', sub: 'Quién hizo qué, cuándo, desde qué dispositivo y qué valores cambió', icon: 'audit', group: 'Gestión',
  badge: () => (DB.auditoria || []).filter(a => a.nivel === 'critico' && !a.revisado && a.fecha > addDays(today(), -7)).length || '',
  render(el) {
    if (!AU.desde) { AU.desde = addDays(today(), -6); AU.hasta = today(); }
    const rows = filtrarAuditoria();
    const tabs = [['eventos', 'Eventos'], ['revisar', `Para revisar${rows.filter(a => a.nivel === 'critico' && !a.revisado).length ? ` <span class="badge b-bad plain" style="margin-left:4px">${rows.filter(a => a.nivel === 'critico' && !a.revisado).length}</span>` : ''}`], ['usuarios', 'Actividad por usuario'], ['traza', 'Trazabilidad']];
    const modulos = [...new Set(DB.auditoria.map(a => a.modulo))].sort();
    const usuarios = [...new Set(DB.auditoria.map(a => a.usuario))].sort();
    const dias = []; for (let d = AU.desde; d <= AU.hasta && dias.length < 62; d = addDays(d, 1)) dias.push(d);
    const porDia = groupBy(rows, a => a.fecha);
    const porMod = Object.entries(groupBy(rows, a => a.modulo)).map(([l, v]) => ({ l, v: v.length })).sort((a, b) => b.v - a.v);
    const fallidos = rows.filter(a => a.accion === 'Intento de ingreso fallido' || a.accion === 'Bloqueo temporal de ingreso');
    const filtros = `<div class="card-h" style="flex-wrap:wrap;gap:8px">
      ${field('Desde', `<input class="input sm" type="date" id="auD" value="${AU.desde}">`)}
      ${field('Hasta', `<input class="input sm" type="date" id="auH" value="${AU.hasta}">`)}
      ${field('Usuario', `<select class="input sm" id="auU"><option value="">Todos</option>${opt(usuarios, AU.usuario, u => [u, (DB.usuarios.find(x => x.usuario === u)?.nombre || u) + ' (' + u + ')'])}</select>`)}
      ${field('Módulo', `<select class="input sm" id="auM"><option value="">Todos</option>${opt(modulos, AU.modulo)}</select>`)}
      ${field('Nivel', `<select class="input sm" id="auN"><option value="">Todos</option>${opt(Object.entries(NIVELES), AU.nivel, ([k, v]) => [k, v[0]])}</select>`)}
      ${field('Buscar', `<div class="search-box"><span class="s-ico">${icon('search', 'ico-sm')}</span><input class="input sm" id="auQ" value="${esc(AU.q)}" placeholder="Acción, detalle, Nº de pedido…" style="width:220px"></div>`)}
      <div class="right" style="align-self:flex-end"><button class="btn sm ghost" id="auClr">Limpiar</button><button class="btn sm" id="auCsv">${icon('download', 'ico-sm')} Exportar</button></div>
    </div>`;
    let body = '';
    if (AU.tab === 'eventos' || AU.tab === 'revisar') {
      const lista = AU.tab === 'revisar' ? rows.filter(a => a.nivel === 'critico' || (a.nivel === 'sensible' && /fallido|anulado|ajuste|faltante|liberado/i.test(a.accion))) : rows;
      const pp = 100, pag = Math.min(AU.pag, Math.max(0, Math.ceil(lista.length / pp) - 1));
      body = filtros + table([
        { h: 'Fecha y hora', f: a => `<span class="strong">${fmtDate(a.fecha)}</span> <span class="muted small">${a.hora}</span>` },
        { h: 'Usuario', f: a => `${esc(a.nombre)}<div class="small muted"><span class="mono">${esc(a.usuario)}</span>${a.rol ? ' · ' + (ROLES[a.rol]?.nombre || a.rol) : ''}</div>` },
        { h: 'Módulo', f: a => badge(a.modulo, 'b-sky', true) },
        { h: 'Acción', f: a => `<span class="strong">${esc(a.accion)}</span>${a.cambios ? ` <span class="badge b-indigo plain" title="Tiene detalle de cambios">${a.cambios.length} cambio(s)</span>` : ''}` },
        { h: 'Detalle', f: a => `<span class="small">${esc(String(a.detalle || '').slice(0, 110))}${String(a.detalle || '').length > 110 ? '…' : ''}</span>` },
        { h: 'Nivel', f: a => badge(NIVELES[a.nivel]?.[0] || a.nivel, NIVELES[a.nivel]?.[1] || 'b-gray') + (a.revisado ? ' ' + badge('Revisado', 'b-ok', true) : '') },
        { h: 'Dispositivo', f: a => `<span class="small muted">${esc(a.dispositivo || '')}</span>` }
      ], lista.slice(pag * pp, pag * pp + pp), { onRow: a => detalleAuditoria(a.id), empty: AU.tab === 'revisar' ? 'No hay eventos que requieran revisión en este período' : 'No hay eventos con estos filtros' }) +
        (lista.length > pp ? `<div class="card-b flex between" style="border-top:1px solid var(--line)"><span class="small muted">Mostrando ${pag * pp + 1}–${Math.min(lista.length, pag * pp + pp)} de ${lista.length}</span><div class="flex"><button class="btn sm" id="auPrev" ${pag === 0 ? 'disabled' : ''}>Anterior</button><button class="btn sm" id="auNext" ${pag * pp + pp >= lista.length ? 'disabled' : ''}>Siguiente</button></div></div>` : '');
    } else if (AU.tab === 'usuarios') {
      const g = groupBy(rows, a => a.usuario);
      const us = Object.entries(g).map(([u, evs]) => ({ u, evs, user: DB.usuarios.find(x => x.usuario === u) })).sort((a, b) => b.evs.length - a.evs.length);
      body = filtros + table([
        { h: 'Usuario', f: x => `<div class="flex">${avatar(x.user?.nombre || x.u, ROLES[x.user?.rol]?.color || '#64748b', 30)}<div><span class="strong">${esc(x.user?.nombre || x.u)}</span><div class="small muted mono">${esc(x.u)}</div></div></div>` },
        { h: 'Perfil', f: x => x.user ? ROLES[x.user.rol].nombre : '<span class="down small">No existe</span>' },
        { h: 'Eventos', cls: 'r', f: x => `<span class="strong">${x.evs.length}</span>` },
        { h: 'Sensibles', cls: 'r', f: x => { const n = x.evs.filter(a => a.nivel === 'sensible').length; return n ? `<span class="strong" style="color:#b45309">${n}</span>` : '—'; } },
        { h: 'Críticos', cls: 'r', f: x => { const n = x.evs.filter(a => a.nivel === 'critico').length; return n ? `<span class="strong down">${n}</span>` : '—'; } },
        { h: 'Ingresos', cls: 'r', f: x => x.evs.filter(a => a.accion === 'Ingreso al sistema').length },
        { h: 'Fallidos', cls: 'r', f: x => { const n = x.evs.filter(a => a.accion === 'Intento de ingreso fallido').length; return n ? `<span class="down strong">${n}</span>` : '—'; } },
        { h: 'Última actividad', f: x => { const a = x.evs[0]; return `${fmtDate(a.fecha)} ${a.hora}<div class="small muted">${esc(a.accion)}</div>`; } },
        { h: 'Dispositivo habitual', f: x => { const d = Object.entries(groupBy(x.evs, a => a.dispositivo || '—')).sort((a, b) => b[1].length - a[1].length)[0]; return `<span class="small">${esc(d ? d[0] : '—')}</span>`; } }
      ], us, { onRow: x => { AU.usuario = x.u; AU.tab = 'eventos'; AU.pag = 0; rerender(); } });
    } else {
      const ent = AU.entidad.trim().toUpperCase();
      const evs = ent ? DB.auditoria.filter(a => (a.entidad || '').toUpperCase() === ent || (a.detalle || '').toUpperCase().includes(ent)).slice().reverse() : [];
      body = `<div class="card-h" style="flex-wrap:wrap"><div class="search-box" style="flex:1;max-width:420px"><span class="s-ico">${icon('search', 'ico-sm')}</span><input class="input" id="auE" value="${esc(AU.entidad)}" placeholder="Nº de pedido, hoja de ruta, orden de compra, comprobante…"></div><button class="btn primary" id="auEgo">Ver recorrido</button>
        <div class="right small muted">Ejemplos: ${[DB.pedidos.at(-30)?.id, DB.hojas.at(-3)?.id, DB.ocs[0]?.id].filter(Boolean).map(x => `<a href="#" data-ej="${x}">${x}</a>`).join(' · ')}</div></div>
        <div class="card-b">${ent ? (evs.length ? `<div class="timeline">${evs.slice().reverse().map(a => `<div class="tl-item ${a.nivel === 'critico' ? 'bad' : a.nivel === 'info' ? 'ok' : ''}"><div class="flex wrap" style="gap:8px"><span class="strong small">${esc(a.accion)}</span>${badge(a.modulo, 'b-sky', true)}${a.nivel !== 'info' ? badge(NIVELES[a.nivel][0], NIVELES[a.nivel][1]) : ''}</div><div class="small">${esc(a.detalle)}</div><div class="small muted">${fmtDate(a.fecha)} ${a.hora} · ${esc(a.nombre)} (${esc(a.usuario)}) · ${esc(a.dispositivo || '')}</div></div>`).join('')}</div>` : emptyState(`No hay eventos registrados para ${esc(ent)}`, 'search')) : emptyState('Ingresá un número para ver todo su recorrido: quién lo tomó, liberó, despachó, entregó y cobró.', 'route')}</div>`;
    }
    el.innerHTML = `
      <div class="grid g-5">
        ${kpi('Eventos en el período', num(rows.length), { ico: 'audit', tone: 'sky', foot: `${fmtDate(AU.desde)} al ${fmtDate(AU.hasta)}` })}
        ${kpi('Acciones sensibles', num(rows.filter(a => a.nivel === 'sensible').length), { ico: 'shield', tone: 'warn', foot: 'Liberaciones, anulaciones, ajustes, precios' })}
        ${kpi('Eventos críticos', num(rows.filter(a => a.nivel === 'critico').length), { ico: 'alert', tone: 'bad', foot: `${rows.filter(a => a.nivel === 'critico' && !a.revisado).length} sin revisar` })}
        ${kpi('Ingresos fallidos', num(fallidos.length), { ico: 'xCircle', tone: fallidos.length ? 'bad' : 'ok', foot: `${new Set(fallidos.map(a => a.usuario)).size} usuario(s) distintos` })}
        ${kpi('Usuarios con actividad', new Set(rows.map(a => a.usuario).filter(u => DB.usuarios.some(x => x.usuario === u))).size, { ico: 'users', tone: 'indigo', foot: `de ${DB.usuarios.filter(u => u.activo).length} usuarios activos` })}
      </div>
      <div class="grid g-21 mt">
        ${card('Actividad por día', barChart(dias.map(d => ({ l: fmtDateShort(d), v: (porDia[d] || []).length })), { h: 190, valueFmt: v => num(Math.round(v)), labelEvery: Math.ceil(dias.length / 10) }), { sub: 'Cantidad de eventos registrados' })}
        ${card('Eventos por módulo', porMod.length ? hbars(porMod.slice(0, 8), { fmt: v => num(v) }) : emptyState('Sin eventos'), { sub: 'En el período filtrado' })}
      </div>
      <div class="card mt"><div class="pill-tabs">${tabs.map(([k, t]) => `<button class="${AU.tab === k ? 'on' : ''}" data-tab="${k}">${t}</button>`).join('')}</div><div class="card-b flush">${body}</div></div>
      <div class="note mt">${icon('shield')}<div>El registro de auditoría no se puede editar ni borrar desde el sistema: solo se agregan eventos. Se conservan los últimos ${num(AUD_MAX)} eventos. En una versión con servidor se guarda en la base de datos con la IP de cada conexión.</div></div>`;
    $$('[data-tab]', el).forEach(b => b.onclick = () => { AU.tab = b.dataset.tab; AU.pag = 0; rerender(); });
    const set = (id, k) => { const i = $(id, el); if (i) i.onchange = () => { AU[k] = i.value; AU.pag = 0; rerender(); }; };
    set('#auD', 'desde'); set('#auH', 'hasta'); set('#auU', 'usuario'); set('#auM', 'modulo'); set('#auN', 'nivel');
    const q = $('#auQ', el); if (q) q.oninput = () => { AU.q = q.value; AU.pag = 0; clearTimeout(q._t); q._t = setTimeout(() => { rerender(); const n = $('#auQ'); if (n) { n.focus(); n.setSelectionRange(n.value.length, n.value.length); } }, 350); };
    const cl = $('#auClr', el); if (cl) cl.onclick = () => { Object.assign(AU, { desde: addDays(today(), -6), hasta: today(), usuario: '', modulo: '', nivel: '', q: '', pag: 0 }); rerender(); };
    const pv = $('#auPrev', el); if (pv) pv.onclick = () => { AU.pag--; rerender(); };
    const nx = $('#auNext', el); if (nx) nx.onclick = () => { AU.pag++; rerender(); };
    const cs = $('#auCsv', el); if (cs) cs.onclick = () => {
      downloadFile(`auditoria_${AU.desde}_${AU.hasta}.csv`, toCSV(rows, [{ h: 'Fecha', v: a => a.fecha }, { h: 'Hora', v: a => a.hora }, { h: 'Usuario', v: a => a.usuario }, { h: 'Nombre', v: a => a.nombre }, { h: 'Perfil', v: a => ROLES[a.rol]?.nombre || a.rol }, { h: 'Módulo', v: a => a.modulo }, { h: 'Acción', v: a => a.accion }, { h: 'Detalle', v: a => a.detalle }, { h: 'Nivel', v: a => NIVELES[a.nivel]?.[0] }, { h: 'Cambios', v: a => (a.cambios || []).map(c => `${c.campo}: ${c.antes} → ${c.despues}`).join(' | ') }, { h: 'Dispositivo', v: a => a.dispositivo }]), 'text/csv');
      audit('Exportación de auditoría', `${rows.length} eventos · ${fmtDate(AU.desde)} al ${fmtDate(AU.hasta)}`);
    };
    const eg = $('#auEgo', el); if (eg) eg.onclick = () => { AU.entidad = $('#auE', el).value; rerender(); };
    const ei = $('#auE', el); if (ei) ei.onkeydown = e => { if (e.key === 'Enter') { AU.entidad = ei.value; rerender(); } };
    $$('[data-ej]', el).forEach(a => a.onclick = e => { e.preventDefault(); AU.entidad = a.dataset.ej; rerender(); });
  }
};
function detalleAuditoria(id) {
  const a = DB.auditoria.find(x => x.id === id);
  const rel = a.entidad ? DB.auditoria.filter(x => x.id !== a.id && (x.entidad === a.entidad)).slice(-8).reverse() : [];
  openModal({
    title: `${esc(a.accion)} · ${a.id}`,
    body: `<div class="flex wrap" style="margin-bottom:12px">${badge(NIVELES[a.nivel]?.[0] || a.nivel, NIVELES[a.nivel]?.[1] || 'b-gray')} ${badge(a.modulo, 'b-sky', true)} ${a.revisado ? badge(`Revisado por ${a.revisado.usuario} el ${fmtDate(a.revisado.fecha)}`, 'b-ok', true) : ''}</div>
      ${[['Fecha y hora', `${fmtDate(a.fecha)} ${a.hora}`], ['Usuario', `${a.nombre} (${a.usuario})`], ['Perfil', ROLES[a.rol]?.nombre || '—'], ['Dispositivo', a.dispositivo || '—'], ['Referencia', a.entidad || '—'], ['Detalle', a.detalle || '—']].map(([k, v]) => `<div class="info-row"><span>${k}</span><span class="strong" style="text-align:right;max-width:70%">${esc(v)}</span></div>`).join('')}
      ${a.cambios ? `<h4 style="margin:18px 0 8px">Valores modificados</h4>${table([{ h: 'Campo', f: c => `<span class="strong">${esc(c.campo)}</span>` }, { h: 'Antes', f: c => `<span class="down">${esc(c.antes)}</span>` }, { h: 'Después', f: c => `<span class="up">${esc(c.despues)}</span>` }], a.cambios, { maxH: 300 })}` : ''}
      ${rel.length ? `<h4 style="margin:18px 0 8px">Otros eventos de ${esc(a.entidad)}</h4><div class="timeline">${rel.map(x => `<div class="tl-item"><div class="small strong">${esc(x.accion)}</div><div class="small muted">${fmtDate(x.fecha)} ${x.hora} · ${esc(x.nombre)}</div></div>`).join('')}</div>` : ''}`,
    footer: `${a.nivel !== 'info' && !a.revisado && can('verAuditoria') ? `<button class="btn teal" id="adRev">${icon('check', 'ico-sm')} Marcar como revisado</button>` : ''}<button class="btn" data-close>Cerrar</button>`,
    onMount: m => { const b = $('#adRev', m); if (b) b.onclick = () => { a.revisado = { usuario: USER.usuario, fecha: today(), hora: nowTime() }; audit('Evento de auditoría revisado', `${a.id} · ${a.accion} de ${a.usuario}`, { nivel: 'info', modulo: 'Auditoría' }); closeModal(); toast('Evento marcado como revisado'); rerender(); }; }
  });
}
