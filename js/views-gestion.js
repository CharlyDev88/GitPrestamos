/* ==========================================================
   Vistas de gestión: compras, trade marketing, reportes y
   configuración
   ========================================================== */

/* ================= COMPRAS ================= */
const CP = { tab: 'sugerencia', prov: '' };
VIEWS.compras = {
  title: 'Compras y proveedores', nav: 'Compras', sub: 'Reposición sugerida, órdenes de compra y recepción', icon: 'shopping', group: 'Abastecimiento',
  badge: () => DB.ocs.filter(o => o.estado === 'Enviada').length || '',
  render(el) {
    const sug = sugerenciaCompra();
    const tabs = [['sugerencia', 'Reposición sugerida'], ['ocs', 'Órdenes de compra'], ['proveedores', 'Proveedores']];
    let body = '';
    if (CP.tab === 'sugerencia') {
      const porProv = groupBy(sug.filter(s => s.sug > 0), s => s.p.proveedorId);
      body = `<div class="card-b"><div class="note">${icon('info')}<div>Sugerencia = venta diaria promedio de los últimos 14 días × (tiempo de entrega del proveedor + ${DB.config.diasCoberturaObjetivo} días de cobertura) − stock disponible − pedidos en tránsito. Se redondea a múltiplos de 10 bultos.</div></div></div>` +
        table([
          { h: 'Producto', f: s => `<div class="flex">${prodDot(s.p, 28)}<div><span class="strong">${esc(s.p.nombre)}</span><div class="small muted">${esc(prov(s.p.proveedorId).nombre)}</div></div></div>` },
          { h: 'Venta diaria', cls: 'r', f: s => num(s.vd) + ' b' },
          { h: 'Disponible', cls: 'r', f: s => s.st },
          { h: 'En tránsito', cls: 'r', f: s => s.tr || '—' },
          { h: 'Cobertura', cls: 'r', f: s => `<span class="${s.cobertura < s.lt + 2 ? 'down strong' : ''}">${s.cobertura >= 99 ? '—' : num(s.cobertura) + ' días'}</span>` },
          { h: 'Plazo de entrega', cls: 'r', f: s => s.lt + ' días' },
          { h: 'Sugerido', cls: 'r', f: s => s.sug ? `<span class="strong" style="color:var(--primary-2)">${s.sug} b</span>` : '<span class="muted">—</span>' },
          { h: 'Costo estimado', cls: 'r', f: s => s.sug ? money(s.sug * s.p.costo) : '' }
        ], sug.sort((a, b) => b.sug - a.sug || a.cobertura - b.cobertura), { maxH: 460 }) +
        `<div class="card-b" style="border-top:1px solid var(--line)"><div class="strong" style="margin-bottom:10px">Generar órdenes de compra por proveedor</div><div class="grid g-3">${Object.entries(porProv).map(([pid, ss]) => `<div class="card kpi"><div class="kpi-top"><div class="kpi-label">${esc(prov(pid).nombre)}</div><div class="kpi-ico tone-indigo">${icon('factory')}</div></div><div class="kpi-value" style="font-size:20px">${num(sum(ss, s => s.sug))} bultos</div><div class="kpi-foot">${ss.length} productos · ${money(sum(ss, s => s.sug * s.p.costo))}</div>${can('comprar') ? `<button class="btn sm primary mt-s" data-oc="${pid}">${icon('plus', 'ico-sm')} Crear orden de compra</button>` : ''}</div>`).join('') || emptyState('No hay reposición sugerida en este momento', 'checkCircle')}</div></div>`;
    } else if (CP.tab === 'ocs') {
      body = table([
        { h: 'Orden', f: o => `<span class="strong">${o.id}</span><div class="small muted">${fmtDate(o.fecha)}</div>` },
        { h: 'Proveedor', f: o => esc(prov(o.proveedorId).nombre) },
        { h: 'Ítems', f: o => o.items.map(i => `${i.cant} × ${esc(prod(i.prodId).nombre)}`).join('<br>') },
        { h: 'Total', cls: 'r', f: o => `<span class="strong">${money(o.total)}</span>` },
        { h: 'Entrega estimada', f: o => fmtDate(o.entregaEstimada) },
        { h: 'Estado', f: o => badge(o.estado, o.estado === 'Recibida' ? (o.diferencias ? 'b-warn' : 'b-ok') : 'b-sky') + (o.diferencias ? `<div class="small" style="color:#b45309;margin-top:3px">${o.diferencias} diferencia(s)</div>` : '') },
        { h: '', cls: 'r', f: o => o.estado === 'Enviada' && can('comprar') ? `<button class="btn xs teal" data-rec="${o.id}">Recibir</button>` : '' }
      ], DB.ocs.slice().reverse(), { empty: 'Sin órdenes de compra' });
    } else {
      body = table([
        { h: 'Proveedor', f: p => `<span class="strong">${esc(p.nombre)}</span><div class="small muted">${p.cuit}</div>` },
        { h: 'Contacto', f: p => `${esc(p.contacto)}<div class="small muted">${p.tel} · ${p.email}</div>` },
        { h: 'Plazo de entrega', cls: 'r', f: p => p.leadTime + ' días' },
        { h: 'Pago', cls: 'r', f: p => p.condPago + ' días' },
        { h: 'Mínimo', f: p => esc(p.minimo) },
        { h: 'Productos', cls: 'r', f: p => DB.productos.filter(x => x.proveedorId === p.id).length },
        { h: 'Compras 30 días', cls: 'r', f: p => money(sum(DB.ocs.filter(o => o.proveedorId === p.id && o.fecha > addDays(today(), -30)), o => o.total)) }
      ], DB.proveedores);
    }
    el.innerHTML = `
      <div class="grid g-4">
        ${kpi('Productos a reponer', sug.filter(s => s.sug > 0).length, { ico: 'shopping', tone: 'sky', foot: money(sum(sug, s => s.sug * s.p.costo)) + ' estimados' })}
        ${kpi('Órdenes en tránsito', DB.ocs.filter(o => o.estado === 'Enviada').length, { ico: 'truck', tone: 'indigo', foot: money(sum(DB.ocs.filter(o => o.estado === 'Enviada'), o => o.total)) })}
        ${kpi('Riesgo de quiebre', sug.filter(s => s.cobertura < s.lt + 2).length, { ico: 'alert', tone: 'warn', foot: 'Cobertura menor al tiempo de reposición' })}
        ${kpi('Proveedores', DB.proveedores.length, { ico: 'factory', tone: 'teal', foot: 'Fabricantes y embotelladoras' })}
      </div>
      <div class="card mt"><div class="pill-tabs">${tabs.map(([k, t]) => `<button class="${CP.tab === k ? 'on' : ''}" data-tab="${k}">${t}</button>`).join('')}</div><div class="card-b flush">${body}</div></div>`;
    $$('[data-tab]', el).forEach(b => b.onclick = () => { CP.tab = b.dataset.tab; rerender(); });
    $$('[data-oc]', el).forEach(b => b.onclick = () => ocModal(b.dataset.oc, sug.filter(s => s.p.proveedorId === b.dataset.oc && s.sug > 0)));
    $$('[data-rec]', el).forEach(b => b.onclick = () => recepcionModal(b.dataset.rec));
  }
};
function ocModal(pid, ss) {
  const items = DB.productos.filter(p => p.proveedorId === pid);
  openModal({
    title: 'Orden de compra · ' + esc(prov(pid).nombre), size: 'wide',
    body: `<div class="small muted" style="margin-bottom:10px">Mínimo del proveedor: ${esc(prov(pid).minimo)} · entrega estimada ${fmtDate(addDays(today(), prov(pid).leadTime))}</div>
      ${table([{ h: 'Producto', f: p => esc(p.nombre) }, { h: 'Disponible', cls: 'r', f: p => disponible(p) }, { h: 'Costo', cls: 'r', f: p => `<input class="input sm num" type="number" data-costo="${p.id}" value="${p.costo}" style="width:110px">` }, { h: 'Cantidad', cls: 'r', f: p => `<input class="input sm num" type="number" min="0" data-cant="${p.id}" value="${ss.find(s => s.p.id === p.id)?.sug || 0}" style="width:90px">` }], items)}
      <div class="flex between mt"><span class="muted">Total estimado</span><span class="strong" id="ocTot" style="font-size:17px"></span></div>`,
    footer: `<button class="btn" data-close>Cancelar</button><button class="btn primary" id="ocOk">${icon('check', 'ico-sm')} Emitir y enviar OC</button>`,
    onMount: m => {
      const upd = () => $('#ocTot', m).textContent = money(sum(items, p => (Number($(`[data-cant="${p.id}"]`, m).value) || 0) * (Number($(`[data-costo="${p.id}"]`, m).value) || 0)));
      $$('input', m).forEach(i => i.oninput = upd); upd();
      $('#ocOk', m).onclick = () => {
        const its = items.map(p => ({ prodId: p.id, cant: Number($(`[data-cant="${p.id}"]`, m).value) || 0, costo: Number($(`[data-costo="${p.id}"]`, m).value) || p.costo })).filter(i => i.cant > 0);
        if (!its.length) return toast('Cargá al menos una cantidad', 'bad');
        const oc = crearOC(pid, its); closeModal(); toast(`${oc.id} enviada a ${prov(pid).nombre} por ${money(oc.total)}`); CP.tab = 'ocs'; rerender();
      };
    }
  });
}
function recepcionModal(id) {
  const oc = DB.ocs.find(o => o.id === id);
  openModal({
    title: `Recepción de mercadería · ${oc.id}`, size: 'wide',
    body: `<div class="form-grid" style="margin-bottom:12px">${field('Remito del proveedor', `<input class="input" id="rcRem" placeholder="R-0001-00012345">`)}${field('Proveedor', `<div class="input" style="display:flex;align-items:center;background:var(--card-2)">${esc(prov(oc.proveedorId).nombre)}</div>`)}</div>
      ${table([{ h: 'Producto', f: i => esc(prod(i.prodId).nombre) }, { h: 'Pedido', cls: 'r', f: i => i.cant }, { h: 'Recibido', cls: 'r', f: i => `<input class="input sm num" type="number" min="0" data-rc="${i.prodId}" value="${i.cant}" style="width:90px">` }, { h: 'Lote', f: i => `<input class="input sm" data-lote="${i.prodId}" value="L${today().replace(/-/g, '').slice(2)}" style="width:110px">` }, { h: 'Vencimiento', f: i => `<input class="input sm" type="date" data-venc="${i.prodId}" value="${addDays(today(), prod(i.prodId).vidaUtil)}">` }], oc.items)}
      <div class="note mt">${icon('info')}<div>Control de tres vías: orden de compra ↔ remito ↔ factura del proveedor. Las diferencias quedan registradas para reclamo y el costo se actualiza por promedio ponderado.</div></div>`,
    footer: `<button class="btn" data-close>Cancelar</button><button class="btn teal" id="rcOk">${icon('check', 'ico-sm')} Confirmar ingreso a stock</button>`,
    onMount: m => $('#rcOk', m).onclick = () => {
      const rec = oc.items.map(i => ({ prodId: i.prodId, cant: Number($(`[data-rc="${i.prodId}"]`, m).value) || 0, lote: $(`[data-lote="${i.prodId}"]`, m).value, venc: $(`[data-venc="${i.prodId}"]`, m).value }));
      recibirOC(oc.id, rec, $('#rcRem', m).value);
      closeModal(); toast(`Mercadería de ${oc.id} ingresada al depósito${oc.diferencias ? ' con ' + oc.diferencias + ' diferencia(s)' : ''}`, oc.diferencias ? 'warn' : 'ok'); rerender();
    }
  });
}

/* ================= REPOSITORES Y PUNTO DE VENTA ================= */
const TR = { rep: '', dia: null, tab: 'agenda' };
function mapaAgenda(agenda, visitados, color, persona) {
  const dep = DB.config.deposito;
  const pts = [dep, ...agenda, dep];
  const fr = agenda.length ? agenda : pts; // encuadre sobre los clientes (el depósito queda fuera si está lejos)
  const xs = fr.map(p => p.x), ys = fr.map(p => p.y);
  let x0 = Math.min(...xs) - 22, x1 = Math.max(...xs) + 22, y0 = Math.min(...ys) - 22, y1 = Math.max(...ys) + 18;
  if (x1 - x0 < 100) { const m = (x0 + x1) / 2; x0 = m - 50; x1 = m + 50; }
  let w = x1 - x0, hh = y1 - y0; const ar = 1000 / 640;
  if (w / hh < ar) { const nw = hh * ar; x0 -= (nw - w) / 2; w = nw; } else { const nh = w / ar; y0 -= (nh - hh) / 2; hh = nh; }
  w = Math.min(w, 1000); hh = Math.min(hh, 640); x0 = Math.max(0, Math.min(x0, 1000 - w)); y0 = Math.max(0, Math.min(y0, 640 - hh));
  const proxIdx = agenda.findIndex(c => !visitados[c.id]);
  const hechos = agenda.filter(c => visitados[c.id]);
  let s = `<svg class="map-svg" viewBox="${Math.round(x0)} ${Math.round(y0)} ${Math.round(w)} ${Math.round(hh)}">${cityMapBase({ x: x0, y: y0, w, h: hh })}
    <polyline points="${pts.map(p => p.x + ',' + p.y).join(' ')}" fill="none" stroke="${color}" stroke-width="4" stroke-dasharray="3 9" stroke-linecap="round" opacity=".7"/>
    ${hechos.length ? `<polyline points="${[dep, ...agenda.slice(0, proxIdx < 0 ? agenda.length : proxIdx)].map(p => p.x + ',' + p.y).join(' ')}" fill="none" stroke="#10b981" stroke-width="5" stroke-linecap="round" stroke-linejoin="round" opacity=".85"/>` : ''}`;
  agenda.forEach((c, i) => {
    const v = visitados[c.id]; const isProx = i === proxIdx;
    const col = v ? (v.quiebres.length ? '#f59e0b' : '#10b981') : isProx ? color : '#94a3b8';
    s += `<g class="pin" data-vcli="${c.id}" transform="translate(${c.x},${c.y})">${isProx ? `<circle r="21" fill="${color}" class="pulse"/>` : ''}<circle r="${isProx ? 14 : 12}" fill="${col}" stroke="#fff" stroke-width="3"/><text y="4.3" text-anchor="middle" style="fill:#fff;font-size:11.5px;font-weight:700">${i + 1}</text><title>${esc(c.razon)}${v ? ' · visitado ' + v.hora : ' · pendiente'}</title></g>`;
  });
  s += depotPin();
  if (persona) {
    let pos = dep;
    if (proxIdx > 0) { const a = agenda[proxIdx - 1], b = agenda[proxIdx]; pos = { x: a.x + (b.x - a.x) * .55, y: a.y + (b.y - a.y) * .55 }; }
    else if (proxIdx === 0) { const b = agenda[0]; pos = { x: dep.x + (b.x - dep.x) * .6, y: dep.y + (b.y - dep.y) * .6 }; }
    else if (agenda.length) { const u = agenda[agenda.length - 1]; pos = { x: u.x + 14, y: u.y + 14 }; }
    s += `<g transform="translate(${pos.x},${pos.y})"><circle r="16" fill="${persona.color}" class="pulse"/><circle r="14" fill="${persona.color}" stroke="#fff" stroke-width="3"/><text y="4.3" text-anchor="middle" style="fill:#fff;font-size:10.5px;font-weight:700">${persona.nombre.split(' ').map(x => x[0]).join('')}</text></g>`;
  }
  return s + `</svg><div class="map-legend"><span><i style="background:#10b981"></i>Visitado</span><span><i style="background:#f59e0b"></i>Visitado con faltantes</span><span><i style="background:#94a3b8"></i>Pendiente</span><span><i style="background:${color}"></i>Próximo</span></div>`;
}
function statsRepositor(empId) {
  const dias = []; for (let d = addDays(today(), -1); dias.length < 6; d = addDays(d, -1)) if (dayName(d) !== 'Dom') dias.push(d);
  let plan = 0, real = 0;
  dias.forEach(d => { const ag = agendaRepositor(empId, dayName(d)); plan += ag.length; real += new Set(DB.visitas.filter(v => v.repositorId === empId && v.fecha === d).map(v => v.clienteId)).size; });
  const vs = DB.visitas.filter(v => v.repositorId === empId && dias.includes(v.fecha));
  return { promedio: real / dias.length, cumplimiento: plan ? real / plan * 100 : 0, share: vs.length ? sum(vs, v => v.share) / vs.length : 0, faltantes: sum(vs, v => v.quiebres.length), zona: DB.clientes.filter(c => c.repositorId === empId).length };
}
VIEWS.trade = {
  title: 'Repositores', sub: 'Agenda diaria, góndola, heladeras y material promocional', icon: 'camera', group: 'Comercial',
  render(el) {
    if (USER.rol === 'repositor') TR.rep = miEmpleado();
    if (!TR.dia) TR.dia = dayName(today()) === 'Dom' ? 'Lun' : dayName(today());
    const esHoy = TR.dia === dayName(today());
    const reps = empleadosRol('Repositor');
    let vs = DB.visitas.slice();
    if (TR.rep) vs = vs.filter(v => v.repositorId === TR.rep);
    const v14 = vs.filter(v => v.fecha > addDays(today(), -14));
    const hoyV = vs.filter(v => v.fecha === today());
    const planHoy = TR.rep ? agendaRepositor(TR.rep, dayName(today()) === 'Dom' ? 'Lun' : dayName(today())).length : sum(reps, r => agendaRepositor(r.id, dayName(today()) === 'Dom' ? 'Lun' : dayName(today())).length);
    const partProm = v14.length ? sum(v14, v => v.share) / v14.length : 0;
    const faltPct = v14.length ? sum(v14, v => v.quiebres.length) / Math.max(1, sum(v14, v => v.surtido.length)) * 100 : 0;
    const helOk = v14.length ? v14.filter(v => v.heladera === 'OK').length / v14.length * 100 : 0;
    const falt = {}; v14.forEach(v => v.quiebres.forEach(q => falt[q] = (falt[q] || 0) + 1));
    const tabs = [['agenda', TR.rep ? 'Agenda del día' : 'Equipo y agendas'], ['visitas', 'Visitas registradas'], ['analisis', 'Góndola y heladeras']];

    let body = '';
    if (TR.tab === 'agenda' && TR.rep) {
      const e = emp(TR.rep); const r = DB.rutas.find(x => x.empleadoId === TR.rep);
      const agenda = agendaRepositor(TR.rep, TR.dia);
      const fechaAg = esHoy ? today() : null;
      const visitados = {}; if (fechaAg) DB.visitas.filter(v => v.repositorId === TR.rep && v.fecha === fechaAg).forEach(v => visitados[v.clienteId] = v);
      const hechos = agenda.filter(c => visitados[c.id]).length;
      const prox = agenda.find(c => !visitados[c.id]);
      body = `<div class="grid" style="grid-template-columns: 330px minmax(0,1fr); gap:0">
        <div style="border-right:1px solid var(--line)">
          <div class="card-b"><div class="flex between small"><span class="muted">${esHoy ? 'Avance de hoy' : 'Agenda planificada'}</span><span class="strong">${esHoy ? `${hechos} de ${agenda.length} visitados` : `${agenda.length} comercios`}</span></div>${esHoy ? `<div class="mt-s">${progress(hechos, agenda.length, 'ok')}</div>` : ''}</div>
          <div class="list" style="max-height:560px;overflow:auto;border-top:1px solid var(--line)">${agenda.map((c, i) => { const v = visitados[c.id]; return `<div class="li ${v ? '' : 'click'}" ${v ? `data-ver="${v.id}"` : `data-vcli="${c.id}"`} style="cursor:pointer"><div class="dot-ico ${v ? (v.quiebres.length ? 'tone-warn' : 'tone-ok') : 'tone-sky'}" style="width:30px;height:30px;font-weight:700;font-size:12.5px">${i + 1}</div><div class="grow"><div class="t1">${esc(c.razon)}</div><div class="t2">${esc(c.canal)} · ${esc(c.direccion)} · segmento ${c.segmento}</div><div class="mt-s">${v ? badge('Visitado ' + v.hora + (v.quiebres.length ? ' · ' + v.quiebres.length + ' faltante(s)' : ''), v.quiebres.length ? 'b-warn' : 'b-ok') : badge(esHoy ? 'Pendiente' : 'Planificado', 'b-gray')}</div></div></div>`; }).join('') || emptyState('Sin comercios en la agenda de este día')}</div>
        </div>
        <div>
          ${esHoy && prox ? `<div class="card-b" style="display:flex;gap:14px;align-items:center;border-bottom:1px solid var(--line);background:var(--primary-soft);flex-wrap:wrap">
            <div class="dot-ico" style="background:${r.color};color:#fff;font-weight:700">${agenda.indexOf(prox) + 1}</div>
            <div style="flex:1;min-width:180px"><div class="small muted">Próximo comercio</div><div class="strong">${esc(prox.razon)}</div><div class="small muted">${esc(prox.direccion)} · recibe ${esc(prox.horario)}</div></div>
            ${can('registrarVisita') ? `<button class="btn primary" data-vcli="${prox.id}">${icon('camera', 'ico-sm')} Registrar visita</button>` : ''}</div>` : esHoy && agenda.length ? `<div class="card-b" style="border-bottom:1px solid var(--line)"><div class="note ok">${icon('checkCircle')}<div>Agenda completa: visitó todos los comercios del día.</div></div></div>` : ''}
          <div class="map-wrap" style="border-radius:0 0 var(--radius) 0">${mapaAgenda(agenda, visitados, r.color, esHoy ? e : null)}</div>
        </div>
      </div>`;
    } else if (TR.tab === 'agenda') {
      const dHoy = dayName(today()) === 'Dom' ? 'Lun' : dayName(today());
      body = table([
        { h: 'Repositor', f: e => `<div class="flex" style="white-space:nowrap">${avatar(e.nombre, e.color, 32)}<div><span class="strong">${esc(e.nombre)}</span><div class="small muted">${esc(DB.rutas.find(x => x.empleadoId === e.id)?.nombre || '')}</div></div></div>` },
        { h: 'Comercios', cls: 'r', f: e => statsRepositor(e.id).zona },
        { h: 'Agenda de hoy', f: e => { const ag = agendaRepositor(e.id, dHoy); const hv = new Set(DB.visitas.filter(v => v.repositorId === e.id && v.fecha === today()).map(v => v.clienteId)).size; return `<div style="min-width:150px"><div class="flex between small"><span>${hv} de ${ag.length}</span><span class="muted">${pct(ag.length ? hv / ag.length * 100 : 0)}</span></div><div class="mt-s">${progress(hv, ag.length, 'ok')}</div></div>`; } },
        { h: 'Promedio diario', cls: 'r', f: e => `<span class="strong">${num(statsRepositor(e.id).promedio)}</span> <span class="muted small">por día</span>` },
        { h: 'Cumplimiento', cls: 'r', f: e => { const c = statsRepositor(e.id).cumplimiento; return `<span class="strong ${c < 85 ? 'down' : 'up'}">${pct(c)}</span>`; } },
        { h: 'Góndola', cls: 'r', f: e => pct(statsRepositor(e.id).share) },
        { h: 'Faltantes', cls: 'r', f: e => statsRepositor(e.id).faltantes },
        { h: '', cls: 'r', f: e => `<button class="btn xs" data-rep="${e.id}">${icon('map', 'ico-sm')} Ver agenda</button>` }
      ], reps) + `<div class="card-b" style="border-top:1px solid var(--line)"><div class="small muted">Promedio diario, cumplimiento, participación en góndola y faltantes: últimos 6 días hábiles. Cada repositor tiene asignada una zona fija. Los comercios de segmento A y B se visitan 3 veces por semana y los de segmento C, 2 veces; los días se reparten para que cada agenda tenga entre 12 y 15 comercios.</div></div>`;
    } else if (TR.tab === 'visitas') {
      body = table([
        { h: 'Fecha', f: v => `${fmtDate(v.fecha)}<div class="small muted">${v.hora}</div>` },
        { h: 'Punto de venta', f: v => `<span class="strong">${esc(cli(v.clienteId).razon)}</span><div class="small muted">${esc(cli(v.clienteId).canal)}</div>` },
        ...(TR.rep ? [] : [{ h: 'Repositor', f: v => esc(emp(v.repositorId).nombre) }]),
        { h: 'Particip.', cls: 'r', f: v => `<span class="${v.share < 35 ? 'down' : 'strong'}">${v.share}%</span>` },
        { h: 'Faltantes', cls: 'r', f: v => v.quiebres.length ? `<span class="down strong">${v.quiebres.length}</span>` : '<span class="up">0</span>' },
        { h: 'Heladera', f: v => badge(v.heladera, v.heladera === 'OK' ? 'b-ok' : 'b-warn') },
        { h: 'Material promocional', cls: 'c', f: v => v.pop ? badge('Colocado', 'b-sky', true) : '<span class="muted">—</span>' },
        { h: 'Observación', f: v => `<span class="small">${esc(v.obs)}</span>` }
      ], vs.slice(0, 300), { onRow: v => verVisita(v.id), maxH: 600, empty: 'Todavía no hay visitas registradas' });
    } else {
      body = `<div class="card-b"><div class="grid g-2">
        ${card('Productos con más faltantes', Object.keys(falt).length ? hbars(Object.entries(falt).sort((a, b) => b[1] - a[1]).slice(0, 8).map(([k, v]) => ({ l: prod(k).nombre, v, c: '#ef4444' })), { fmt: v => v + (v === 1 ? ' local' : ' locales') }) : emptyState('Sin faltantes registrados', 'checkCircle'), { sub: 'Últimos 14 días' })}
        ${card('Estado de las heladeras', v14.length ? donut(Object.entries(groupBy(v14, v => v.heladera)).map(([l, x], i) => ({ l, v: x.length, c: l === 'OK' ? '#10b981' : i % 2 ? '#f59e0b' : '#fb923c' })), { center: v14.length, centerSub: 'visitas' }) : emptyState('Sin datos'), { sub: 'Últimos 14 días' })}
      </div>
      <div class="note mt">${icon('info')}<div><b>Participación en góndola</b>: de todos los frentes (unidades visibles de cara al público) de la categoría, qué porcentaje corresponde a nuestras marcas. <b>Faltante</b>: un producto que el local debería exhibir según su canal y no estaba en la góndola o la heladera.</div></div></div>`;
    }

    el.innerHTML = `
      ${USER.rol === 'repositor' ? bannerPropio('Ves tu agenda, tus visitas y los comercios de tu zona.') : ''}
      <div class="toolbar">
        ${USER.rol !== 'repositor' ? `<div class="seg"><button class="${!TR.rep ? 'on' : ''}" data-rep="">Todo el equipo</button>${reps.map(r => `<button class="${TR.rep === r.id ? 'on' : ''}" data-rep="${r.id}">${esc(r.nombre.split(' ')[0])}</button>`).join('')}</div>` : ''}
        ${TR.rep && TR.tab === 'agenda' ? `<div class="seg">${['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'].map(d => `<button class="${d === TR.dia ? 'on' : ''}" data-dia="${d}">${d}</button>`).join('')}</div>` : ''}
        <div class="spacer"></div>${can('registrarVisita') ? `<button class="btn primary" id="trNew">${icon('plus', 'ico-sm')} Registrar visita</button>` : ''}
      </div>
      <div class="grid g-4">
        ${kpi('Visitas de hoy', `${hoyV.length} <span class="muted" style="font-size:15px;font-weight:500">de ${planHoy}</span>`, { ico: 'camera', tone: 'violet', foot: TR.rep ? 'Comercios de la agenda del día' : `${reps.length} repositores · agenda de 12 a 15 comercios cada uno` })}
        ${kpi('Participación en góndola', pct(partProm), { ico: 'layers', tone: 'sky', foot: 'Promedio de los últimos 14 días' })}
        ${kpi('Faltantes en góndola', pct(faltPct), { ico: 'alert', tone: faltPct > 10 ? 'bad' : 'warn', foot: 'Productos obligatorios no exhibidos' })}
        ${kpi('Heladeras en condiciones', pct(helOk), { ico: 'fridge', tone: 'teal', foot: 'Limpias, funcionando y solo con productos propios' })}
      </div>
      <div class="card mt"><div class="pill-tabs">${tabs.map(([k, t]) => `<button class="${TR.tab === k ? 'on' : ''}" data-tab="${k}">${t}</button>`).join('')}</div>
        ${TR.rep && TR.tab === 'agenda' ? `<div class="card-h"><div>${avatar(emp(TR.rep).nombre, emp(TR.rep).color, 34)}</div><div><h3>Agenda de ${esc(emp(TR.rep).nombre)} · ${esHoy ? 'hoy' : DIAS_LARGO[DIAS.indexOf(TR.dia)]}</h3><div class="sub">${esc(DB.rutas.find(x => x.empleadoId === TR.rep)?.nombre || '')} · ${agendaRepositor(TR.rep, TR.dia).length} comercios en orden de recorrido · ${num(distanciaRuta(agendaRepositor(TR.rep, TR.dia).map(c => c.id)))} km</div></div></div>` : ''}
        <div class="card-b flush">${body}</div></div>`;
    $$('[data-rep]', el).forEach(b => b.onclick = () => { TR.rep = b.dataset.rep; TR.tab = 'agenda'; rerender(); });
    $$('[data-dia]', el).forEach(b => b.onclick = () => { TR.dia = b.dataset.dia; rerender(); });
    $$('[data-tab]', el).forEach(b => b.onclick = () => { TR.tab = b.dataset.tab; rerender(); });
    $$('[data-vcli]', el).forEach(b => b.onclick = () => { if (can('registrarVisita') && esHoy) nuevaVisita(b.dataset.vcli); else fichaCliente(b.dataset.vcli); });
    $$('[data-ver]', el).forEach(b => b.onclick = () => verVisita(b.dataset.ver));
    if ($('#trNew', el)) $('#trNew', el).onclick = () => nuevaVisita();
  }
};
function verVisita(id) {
  const v = DB.visitas.find(x => x.id === id); const c = cli(v.clienteId);
  const si = b => b ? 'Sí' : 'No';
  openModal({
    title: `Visita ${v.id} · ${esc(c.razon)}`,
    body: `<div class="grid g-2"><div>
      ${[['Fecha', fmtDate(v.fecha) + ' ' + v.hora], ['Repositor', emp(v.repositorId).nombre], ['Participación en góndola', v.share + '%'], ['Estado de la heladera', v.heladera], ['Material promocional colocado', si(v.pop)], ['Precios correctos en góndola', si(v.precioOk)], ['Exhibición adicional (punta de góndola)', si(v.exhibicionExtra)], ['Bultos repuestos', v.repuso]].map(([k, x]) => `<div class="info-row"><span>${k}</span><span class="strong">${esc(x)}</span></div>`).join('')}
      </div><div><div class="strong small" style="margin-bottom:8px">Surtido obligatorio</div>${v.surtido.map(s => `<div class="info-row"><span>${esc(prod(s).nombre)}</span>${v.quiebres.includes(s) ? badge('Faltante', 'b-bad') : badge('Exhibido', 'b-ok')}</div>`).join('')}</div></div>
      <div class="grid g-4 mt">${Array.from({ length: Math.min(4, v.fotos) }, (_, i) => `<div class="photo-ph">${icon('camera', 'ico-sm')} Foto ${i + 1}</div>`).join('')}</div>
      ${v.obs ? `<div class="note mt">${icon('info')}<div>${esc(v.obs)}</div></div>` : ''}`,
    footer: `<button class="btn" data-close>Cerrar</button>`
  });
}
function nuevaVisita(cidPre) {
  const repSel = USER.rol === 'repositor' ? miEmpleado() : TR.rep;
  const clientes = (repSel ? DB.clientes.filter(c => c.repositorId === repSel) : misClientes()).slice().sort((a, b) => a.razon.localeCompare(b.razon));
  const st = { cid: cidPre || (clientes.find(c => ['Supermercado', 'Autoservicio'].includes(c.canal)) || clientes[0]).id };
  const render = m => {
    const c = cli(st.cid);
    const sku = DB.productos.filter(p => p.activo).filter(p => DB.facturas.some(f => f.clienteId === c.id && f.lineas.some(l => l.prodId === p.id))).slice(0, 10);
    const repDef = USER.rol === 'repositor' ? miEmpleado() : (c.repositorId || 'E9');
    $('.modal-b', m).innerHTML = `<div class="form-grid">
      ${field('Punto de venta', `<select class="input" id="vCli">${opt(clientes, st.cid, x => [x.id, x.razon + ' · ' + x.canal])}</select>`, 'full')}
      ${field('Repositor', `<select class="input" id="vRep" ${USER.rol === 'repositor' ? 'disabled' : ''}>${opt(empleadosRol('Repositor'), repDef, x => [x.id, x.nombre])}</select>`)}
      ${field('Participación en góndola (%)', `<input class="input" type="number" id="vShare" value="40" min="0" max="100">`)}
      ${field('Surtido: destildá los productos que faltaban en góndola', `<div style="display:flex;flex-wrap:wrap;gap:6px 14px;border:1px solid var(--line);border-radius:9px;padding:10px">${sku.map(p => `<label class="check"><input type="checkbox" data-sku="${p.id}" checked> ${esc(p.nombre)}</label>`).join('') || '<span class="muted small">El cliente todavía no compró productos</span>'}</div>`, 'full')}
      ${field('Estado de la heladera', `<select class="input" id="vHel">${opt(['OK', 'Sucia', 'Con producto de competencia', 'Desenchufada', 'No tiene'])}</select>`)}
      ${field('Bultos repuestos', `<input class="input" type="number" id="vRep2" value="10">`)}
      ${field('', `<label class="check"><input type="checkbox" id="vPop" checked> Material promocional colocado (afiches, cenefas, precios)</label>`, 'full')}
      ${field('', `<label class="check"><input type="checkbox" id="vPre" checked> Precios correctos en góndola</label>`)}
      ${field('', `<label class="check"><input type="checkbox" id="vExh"> Exhibición adicional (punta de góndola)</label>`)}
      ${field('Fotos', `<div class="photo-ph">${icon('camera', 'ico-sm')} Desde la aplicación del celular se adjuntan las fotos de góndola y heladera</div>`, 'full')}
      ${field('Observaciones', `<textarea class="input" id="vObs" rows="2"></textarea>`, 'full')}
    </div>`;
    $('#vCli', m).onchange = e => { st.cid = e.target.value; render(m); };
  };
  openModal({
    title: 'Registrar visita al punto de venta', body: '',
    footer: `<button class="btn" data-close>Cancelar</button><button class="btn primary" id="vOk">Guardar visita</button>`,
    onMount: m => {
      render(m);
      $('#vOk', m).onclick = () => {
        const sur = $$('[data-sku]', m).map(x => x.dataset.sku);
        const v = { id: nextId('vis', 'VIS-', 5), fecha: today(), hora: nowTime(), clienteId: st.cid, repositorId: $('#vRep', m).value, surtido: sur, quiebres: $$('[data-sku]', m).filter(x => !x.checked).map(x => x.dataset.sku), share: Number($('#vShare', m).value) || 0, heladera: $('#vHel', m).value, pop: $('#vPop', m).checked, precioOk: $('#vPre', m).checked, exhibicionExtra: $('#vExh', m).checked, repuso: Number($('#vRep2', m).value) || 0, fotos: 2, obs: $('#vObs', m).value };
        DB.visitas.unshift(v); save(); closeModal();
        audit('Visita a punto de venta', `${cli(v.clienteId).razon} · ${v.quiebres.length} faltante(s)`);
        toast(v.quiebres.length ? `Visita guardada · se avisó al preventista de ${v.quiebres.length} faltante(s)` : 'Visita guardada', v.quiebres.length ? 'warn' : 'ok'); rerender();
      };
    }
  });
}

/* ================= REPORTES ================= */
const RE = { dias: 30 };
VIEWS.reportes = {
  title: 'Reportes e indicadores', nav: 'Reportes', sub: 'Ventas, rentabilidad, logística, envases y equipo comercial', icon: 'bars', group: 'Gestión',
  render(el) {
    const hoy = today(); const desde = addDays(hoy, -RE.dias + 1);
    const fs = DB.facturas.filter(f => f.fecha >= desde);
    const tot = ventasEntre(desde, hoy);
    const prev = ventasEntre(addDays(desde, -RE.dias), addDays(desde, -1));
    const cat = {}; fs.forEach(f => f.lineas.forEach(l => { const p = prod(l.prodId); const k = p.categoria; cat[k] = cat[k] || { neto: 0, costo: 0, bultos: 0 }; cat[k].neto += l.neto; cat[k].costo += l.cant * p.costo; cat[k].bultos += l.cant; }));
    const catRows = Object.entries(cat).map(([k, v]) => ({ k, ...v, margen: v.neto - v.costo })).sort((a, b) => b.neto - a.neto);
    const vend = empleadosRol('Preventista').map(e => {
      const cs = DB.clientes.filter(c => ruta(c.rutaId)?.empleadoId === e.id);
      const ps = DB.pedidos.filter(p => p.preventistaId === e.id && p.fecha >= desde && p.estado !== 'anulado');
      const nc = DB.noCompras.filter(n => n.preventistaId === e.id && n.fecha >= desde);
      const compr = new Set(ps.map(p => p.clienteId));
      return { e, clientes: cs.length, pedidos: ps.length, visitas: ps.length + nc.length, efect: ps.length / Math.max(1, ps.length + nc.length) * 100, posit: compr.size / Math.max(1, cs.length) * 100, neto: sum(ps, p => p.calc.neto), drop: ps.length ? sum(ps, p => p.calc.bultos) / ps.length : 0 };
    });
    const hs = DB.hojas.filter(h => h.fecha >= desde && h.estado !== 'armada');
    const ent = hs.flatMap(h => Object.values(h.entregas));
    const motivosRech = groupBy(ent.filter(e => e.estado === 'rechazado' || e.estado === 'parcial'), e => e.motivo || 'Sin motivo');
    const motNo = groupBy(DB.noCompras.filter(n => n.fecha >= desde), n => n.motivo);
    const clientesTop = Object.entries(groupBy(fs, f => f.clienteId)).map(([cid, x]) => ({ c: cli(cid), v: sum(x, f => f.neto) })).sort((a, b) => b.v - a.v).slice(0, 10);
    const canal = {}; fs.forEach(f => { const k = cli(f.clienteId).canal; canal[k] = (canal[k] || 0) + f.neto; });
    const serie = ventasPorDia(RE.dias).filter(d => dayName(d.fecha) !== 'Dom' || d.fecha === hoy);
    el.innerHTML = `
      <div class="toolbar"><div class="seg">${[7, 30, 60].map(d => `<button class="${RE.dias === d ? 'on' : ''}" data-d="${d}">Últimos ${d} días</button>`).join('')}</div><div class="spacer"></div><button class="btn" id="reCsv">${icon('download', 'ico-sm')} Exportar ventas por producto</button></div>
      <div class="grid g-5">
        ${kpi('Venta neta', moneyK(tot.neto), { ico: 'chart', tone: 'sky', foot: delta(tot.neto, prev.neto, ' vs. período anterior') })}
        ${kpi('Bultos vendidos', num(tot.bultos), { ico: 'box', tone: 'indigo', foot: delta(tot.bultos, prev.bultos) })}
        ${kpi('Margen bruto', pct(tot.neto ? tot.margen / tot.neto * 100 : 0), { ico: 'percent', tone: 'teal', foot: moneyK(tot.margen) })}
        ${kpi('Entregas a tiempo y completas', pct(ent.filter(e => e.estado === 'entregado').length / Math.max(1, ent.length) * 100), { ico: 'truck', tone: 'violet', foot: `${ent.length} entregas` })}
        ${kpi('Costo logístico por bulto', money(sum(hs, h => h.km) * 950 / Math.max(1, tot.bultos)), { ico: 'route', tone: 'warn', foot: `${num(sum(hs, h => h.km))} km a $950/km estimado` })}
      </div>
      ${card('Evolución de ventas y margen', lineChart([{ name: 'Venta neta', data: serie.map(d => d.neto), color: '#0ea5e9', area: true }, { name: 'Margen', data: serie.map(d => d.margen), color: '#6366f1' }], serie.map(d => fmtDateShort(d.fecha))), { cls: 'mt', right: `<div class="legend"><span><i style="background:#0ea5e9"></i>Venta neta</span><span><i style="background:#6366f1"></i>Margen bruto</span></div>` })}
      <div class="grid g-2 mt">
        ${card('Rentabilidad por categoría', table([{ h: 'Categoría', f: r => `<span class="strong">${r.k}</span>` }, { h: 'Bultos', cls: 'r', f: r => num(r.bultos) }, { h: 'Venta neta', cls: 'r', f: r => money(r.neto) }, { h: 'Margen', cls: 'r', f: r => money(r.margen) }, { h: '%', cls: 'r', f: r => `<span class="strong ${r.margen / r.neto < .2 ? 'down' : 'up'}">${pct(r.margen / r.neto * 100)}</span>` }], catRows), { flush: true })}
        ${card('Venta por canal', donut(Object.entries(canal).sort((a, b) => b[1] - a[1]).map(([l, v]) => ({ l, v })), { center: moneyK(tot.neto), centerSub: 'venta neta' }))}
      </div>
      ${card('Desempeño de preventistas', table([
        { h: 'Preventista', f: r => `<div class="flex">${avatar(r.e.nombre, r.e.color, 30)}<span class="strong">${esc(r.e.nombre)}</span></div>` },
        { h: 'Clientes', cls: 'r', f: r => r.clientes }, { h: 'Visitas', cls: 'r', f: r => r.visitas }, { h: 'Pedidos', cls: 'r', f: r => r.pedidos },
        { h: 'Efectividad', cls: 'r', f: r => `<span class="strong">${pct(r.efect)}</span>` },
        { h: 'Cobertura', cls: 'r', f: r => pct(r.posit) },
        { h: 'Pedido promedio', cls: 'r', f: r => num(r.drop) + ' bultos' },
        { h: 'Venta neta', cls: 'r', f: r => `<span class="strong">${money(r.neto)}</span>` }
      ], vend), { flush: true, cls: 'mt', sub: 'Efectividad = pedidos / visitas · Cobertura = clientes que compraron / clientes de la ruta' })}
      <div class="grid g-3 mt">
        ${card('Motivos de rechazo y parciales', Object.keys(motivosRech).length ? hbars(Object.entries(motivosRech).map(([l, v]) => ({ l, v: v.length, c: '#f59e0b' })).sort((a, b) => b.v - a.v), { fmt: v => v }) : emptyState('Sin rechazos'), {})}
        ${card('Motivos de no compra', hbars(Object.entries(motNo).map(([l, v]) => ({ l, v: v.length, c: '#8b5cf6' })).sort((a, b) => b.v - a.v), { fmt: v => v }))}
        ${card('Los 10 clientes que más compran', `<div class="list">${clientesTop.map((x, i) => `<div class="li" style="padding:8px 18px"><div class="grow"><div class="t1">${i + 1}. ${esc(x.c.razon)}</div></div><div class="strong small">${moneyK(x.v)}</div></div>`).join('')}</div>`, { flush: true })}
      </div>`;
    $$('[data-d]', el).forEach(b => b.onclick = () => { RE.dias = Number(b.dataset.d); rerender(); });
    $('#reCsv', el).onclick = () => {
      const m = {}; fs.forEach(f => f.lineas.forEach(l => { m[l.prodId] = m[l.prodId] || { b: 0, n: 0 }; m[l.prodId].b += l.cant; m[l.prodId].n += l.neto; }));
      downloadFile('ventas_por_producto.csv', toCSV(Object.entries(m), [{ h: 'Código', v: r => r[0] }, { h: 'Producto', v: r => prod(r[0]).nombre }, { h: 'Bultos', v: r => r[1].b }, { h: 'Venta neta', v: r => Math.round(r[1].n) }, { h: 'Margen', v: r => Math.round(r[1].n - r[1].b * prod(r[0]).costo) }]), 'text/csv');
    };
  }
};

/* ================= CONFIGURACIÓN ================= */
const CFG = { tab: 'negocio' };
const PROVINCIAS = ['Buenos Aires', 'Ciudad Autónoma de Buenos Aires', 'Catamarca', 'Chaco', 'Chubut', 'Córdoba', 'Corrientes', 'Entre Ríos', 'Formosa', 'Jujuy', 'La Pampa', 'La Rioja', 'Mendoza', 'Misiones', 'Neuquén', 'Río Negro', 'Salta', 'San Juan', 'San Luis', 'Santa Cruz', 'Santa Fe', 'Santiago del Estero', 'Tierra del Fuego', 'Tucumán'];
function logoHTML(size = 38) {
  const l = DB.config.empresa.logo;
  return l ? `<img src="${l}" alt="" style="width:${size}px;height:${size}px;object-fit:contain;border-radius:${Math.round(size / 3.5)}px;background:#fff">` : null;
}
function applyBranding() {
  const n = nombreNegocio();
  const bn = $('.brand-name'); if (bn) bn.textContent = n;
  const bs = $('#brandSub'); if (bs) bs.textContent = 'Gestión de distribución';
  const bl = $('.sidebar .brand-logo');
  if (bl) { const img = logoHTML(38); if (img) { bl.innerHTML = img; bl.style.background = 'transparent'; bl.style.boxShadow = 'none'; } else { bl.removeAttribute('style'); bl.innerHTML = `<svg viewBox="0 0 32 32"><path d="M11 5h10l-1.5 5v15.5A2.5 2.5 0 0 1 17 28h-2a2.5 2.5 0 0 1-2.5-2.5V10z" fill="currentColor"/><path d="M13 15h6" stroke="#0b1f33" stroke-width="2"/></svg>`; } }
}
VIEWS.config = {
  title: 'Configuración', sub: 'Datos del negocio, facturación, parámetros comerciales y del sistema', icon: 'settings', group: 'Gestión',
  render(el) {
    const e = DB.config.empresa; const imp = DB.config.impuestos; const C = DB.config;
    const tabs = [['negocio', 'Mi negocio'], ['fiscal', 'Datos fiscales e impuestos'], ['comercial', 'Comercial'], ['logistica', 'Depósito y envases'], ['sistema', 'Datos del sistema']];
    let body = '';
    if (CFG.tab === 'negocio') {
      body = `<div class="grid" style="grid-template-columns:260px minmax(0,1fr);gap:22px;align-items:start">
        <div class="col" style="align-items:center;text-align:center">
          <div id="cfLogoPrev" style="width:150px;height:150px;border-radius:24px;border:1px dashed var(--line-2);display:grid;place-items:center;background:var(--card-2);overflow:hidden">${e.logo ? `<img src="${e.logo}" style="max-width:100%;max-height:100%;object-fit:contain">` : `<div class="muted small">${icon('camera')}<div style="margin-top:6px">Sin logo</div></div>`}</div>
          <label class="btn sm">${icon('upload', 'ico-sm')} ${e.logo ? 'Cambiar logo' : 'Subir logo'}<input type="file" id="cfLogo" accept="image/*" style="display:none"></label>
          ${e.logo ? `<button class="btn sm ghost danger" id="cfLogoDel">Quitar logo</button>` : ''}
          <div class="small muted">PNG o JPG, idealmente cuadrado. Se muestra en el menú, la pantalla de ingreso y los comprobantes.</div>
        </div>
        <div class="form-grid" id="cfN">
          ${field('Nombre comercial (el que ven tus clientes y empleados)', `<input class="input" name="fantasia" value="${esc(e.fantasia || '')}" placeholder="Ej: Distribuidora del Norte">`, 'full')}
          ${field('Razón social', `<input class="input" name="nombre" value="${esc(e.nombre)}">`)}
          ${field('Teléfono', `<input class="input" name="telefono" value="${esc(e.telefono || '')}">`)}
          ${field('Domicilio', `<input class="input" name="domicilio" value="${esc(e.domicilio)}">`, 'full')}
          ${field('Localidad', `<input class="input" name="localidad" value="${esc(e.localidad || '')}">`)}
          ${field('Provincia', `<select class="input" name="provincia">${opt(PROVINCIAS, e.provincia || 'Buenos Aires')}</select>`)}
          ${field('Código postal', `<input class="input" name="codigoPostal" value="${esc(e.codigoPostal || '')}">`)}
          ${field('WhatsApp para pedidos', `<input class="input" name="whatsapp" value="${esc(e.whatsapp || '')}">`)}
          ${field('Correo electrónico', `<input class="input" type="email" name="email" value="${esc(e.email || '')}">`)}
          ${field('Sitio web', `<input class="input" name="web" value="${esc(e.web || '')}">`)}
          ${field('Horario de atención', `<input class="input" name="horario" value="${esc(e.horario || '')}">`, 'full')}
        </div>
      </div>`;
    } else if (CFG.tab === 'fiscal') {
      body = `<div class="grid g-2" style="align-items:start">
        <div><h4 style="margin:0 0 12px">Datos fiscales</h4><div class="form-grid" id="cfF">
          ${field('CUIT', `<input class="input" name="cuit" value="${esc(e.cuit)}" placeholder="30-12345678-9">`)}
          ${field('Condición frente al IVA', `<select class="input" name="condIva">${opt(['Responsable Inscripto', 'Monotributo', 'Exento'], e.condIva)}</select>`)}
          ${field('Ingresos Brutos', `<input class="input" name="iibb" value="${esc(e.iibb)}">`)}
          ${field('Inicio de actividades', `<input class="input" type="date" name="inicioAct" value="${e.inicioAct}">`)}
          ${field('Punto de venta (factura electrónica)', `<input class="input" type="number" name="puntoVenta" value="${e.puntoVenta}">`)}
          ${field('Moneda', `<div class="input" style="display:flex;align-items:center;background:var(--card-2)">Peso argentino (ARS)</div>`)}
        </div></div>
        <div><h4 style="margin:0 0 12px">Alícuotas</h4><div class="form-grid" id="cfI">
          ${field('IVA %', `<input class="input" type="number" name="iva" value="${imp.iva}">`)}
          ${field('Percepción IIBB %', `<input class="input" type="number" step="0.1" name="percepIIBB" value="${imp.percepIIBB}">`)}
          ${Object.entries(imp.internos).map(([k, v]) => field('Internos ' + k + ' %', `<input class="input" type="number" step="0.1" data-int="${esc(k)}" value="${v}">`)).join('')}
        </div><div class="note warn mt">${icon('alert')}<div>Valores de ejemplo. Las alícuotas de impuestos internos y los padrones de percepción cambian: validalos con tu contador.</div></div></div>
      </div>`;
    } else if (CFG.tab === 'comercial') {
      body = `<div class="grid g-2" style="align-items:start">
        <div><h4 style="margin:0 0 4px">Listas de precios</h4><div class="small muted" style="margin-bottom:12px">Porcentaje sobre la lista Minorista (negativo = descuento). Cada cliente tiene asignada una lista.</div>
          <div class="form-grid" id="cfL">${Object.entries(C.listas || LISTAS_DEF).map(([k, v]) => field(`Lista ${k} %`, `<input class="input" type="number" step="0.5" data-lista="${esc(k)}" value="${v}" ${k === 'Minorista' ? 'disabled' : ''}>`)).join('')}
          ${field('Nueva lista (nombre)', `<input class="input" id="cfLNew" placeholder="Ej: Gastronomía">`)}</div></div>
        <div><h4 style="margin:0 0 12px">Pedidos y compras</h4><div class="form-grid" id="cfP">
          ${field('Hora de corte de pedidos', `<input class="input" type="time" name="horaCorte" value="${C.horaCorte}">`)}
          ${field('Pedido mínimo ($, 0 = sin mínimo)', `<input class="input" type="number" name="pedidoMinimo" value="${C.pedidoMinimo || 0}">`)}
          ${field('Días de cobertura objetivo (compras)', `<input class="input" type="number" name="diasCoberturaObjetivo" value="${C.diasCoberturaObjetivo}">`)}
          ${field('Alerta de vencimiento (días antes)', `<input class="input" type="number" name="alertaVencDias" value="${C.alertaVencDias}">`)}
        </div></div>
      </div>`;
    } else if (CFG.tab === 'logistica') {
      body = `<div class="grid g-2" style="align-items:start">
        <div><h4 style="margin:0 0 12px">Depósito</h4><div class="form-grid" id="cfD">
          ${field('Nombre del depósito', `<input class="input" name="nombre" value="${esc(C.deposito.nombre)}">`, 'full')}
          ${field('Dirección del depósito', `<input class="input" name="direccion" value="${esc(C.deposito.direccion || e.domicilio)}">`, 'full')}
        </div><div class="small muted mt-s">Vehículos, choferes y rutas se administran en <b>Rutas y flota</b>. Heladeras y exhibidores en comodato, en <b>Depósito y stock → Comodatos</b>.</div></div>
        <div><h4 style="margin:0 0 4px">Envases retornables</h4><div class="small muted" style="margin-bottom:12px">Valor del depósito (garantía) que se cobra si el cliente no devuelve el envase.</div>
          <div class="form-grid" id="cfEnv">${DB.envases.map(x => field(x.nombre + ' ($)', `<input class="input" type="number" data-env="${x.id}" value="${x.deposito}">`)).join('')}</div></div>
      </div>`;
    } else {
      body = `<div class="col">
        <div class="note">${icon('info')}<div>Este prototipo guarda todo en el navegador de esta computadora. Hacé copias de seguridad con el botón de exportar si cargás información real.</div></div>
        <div class="flex wrap"><button class="btn" id="cfExp">${icon('download', 'ico-sm')} Exportar copia (JSON)</button><label class="btn">${icon('upload', 'ico-sm')} Importar copia<input type="file" id="cfImp" accept=".json" style="display:none"></label><button class="btn danger" id="cfReset">${icon('refresh', 'ico-sm')} Regenerar datos de demostración</button></div>
        <div class="small muted">${DB.clientes.length} clientes · ${DB.productos.length} productos · ${DB.pedidos.length} pedidos · ${DB.facturas.length} facturas · ${DB.hojas.length} hojas de ruta · ${DB.usuarios.length} usuarios</div>
      </div>`;
    }
    el.innerHTML = `<div class="card"><div class="pill-tabs">${tabs.map(([k, t]) => `<button class="${CFG.tab === k ? 'on' : ''}" data-tab="${k}">${t}</button>`).join('')}</div>
      <div class="card-b">${body}</div>
      ${CFG.tab !== 'sistema' ? `<div class="modal-f" style="border-radius:0 0 var(--radius) var(--radius)"><button class="btn primary" id="cfSave">${icon('check', 'ico-sm')} Guardar cambios</button></div>` : ''}</div>`;
    $$('[data-tab]', el).forEach(b => b.onclick = () => { CFG.tab = b.dataset.tab; rerender(); });
    const sv = $('#cfSave', el);
    if (sv) sv.onclick = () => {
      const antesCfg = clone({ e, imp, C: { ...C, empresa: undefined, impuestos: undefined }, env: DB.envases.map(x => ({ ...x })) });
      if (CFG.tab === 'negocio') { const d = formData($('#cfN', el)); if (!d.nombre.trim()) return toast('La razón social es obligatoria', 'bad'); Object.assign(e, d); }
      if (CFG.tab === 'fiscal') { Object.assign(e, formData($('#cfF', el))); const d = formData($('#cfI', el)); imp.iva = d.iva; imp.percepIIBB = d.percepIIBB; $$('[data-int]', el).forEach(i => imp.internos[i.dataset.int] = Number(i.value) || 0); }
      if (CFG.tab === 'comercial') {
        C.listas = C.listas || { ...LISTAS_DEF };
        $$('[data-lista]', el).forEach(i => { if (i.dataset.lista !== 'Minorista') C.listas[i.dataset.lista] = Number(i.value) || 0; });
        const nl = $('#cfLNew', el).value.trim(); if (nl && !(nl in C.listas)) C.listas[nl] = 0;
        Object.assign(C, formData($('#cfP', el)));
      }
      if (CFG.tab === 'logistica') { Object.assign(C.deposito, formData($('#cfD', el))); $$('[data-env]', el).forEach(i => envase(i.dataset.env).deposito = Number(i.value) || 0); }
      const cambios = [];
      const flat = (o, pre = '') => Object.entries(o || {}).reduce((m, [k, v]) => { if (k === 'logo') return m; if (v && typeof v === 'object' && !Array.isArray(v)) Object.assign(m, flat(v, pre + k + ' · ')); else m[pre + k] = v; return m; }, {});
      const A = flat({ Empresa: antesCfg.e, Impuestos: antesCfg.imp, Parámetros: antesCfg.C, Envases: Object.fromEntries(antesCfg.env.map(x => [x.nombre, x.deposito])) });
      const D = flat({ Empresa: e, Impuestos: imp, Parámetros: { ...C, empresa: undefined, impuestos: undefined }, Envases: Object.fromEntries(DB.envases.map(x => [x.nombre, x.deposito])) });
      Object.keys({ ...A, ...D }).forEach(k => { if (String(A[k] ?? '') !== String(D[k] ?? '')) cambios.push({ campo: k, antes: String(A[k] ?? ''), despues: String(D[k] ?? '') }); });
      save(); audit('Configuración modificada', tabs.find(t => t[0] === CFG.tab)[1], { cambios }); applyBranding(); toast('Cambios guardados'); rerender();
    };
    const lg = $('#cfLogo', el);
    if (lg) lg.onchange = ev => {
      const f = ev.target.files[0]; if (!f) return;
      const r = new FileReader();
      r.onload = () => { const img = new Image(); img.onload = () => { const s = Math.min(1, 256 / Math.max(img.width, img.height)); const cv = document.createElement('canvas'); cv.width = Math.round(img.width * s); cv.height = Math.round(img.height * s); cv.getContext('2d').drawImage(img, 0, 0, cv.width, cv.height); e.logo = cv.toDataURL('image/png'); save(); audit('Configuración modificada', 'Logo'); applyBranding(); toast('Logo actualizado'); rerender(); }; img.onerror = () => toast('No se pudo leer la imagen', 'bad'); img.src = r.result; };
      r.readAsDataURL(f);
    };
    const ld = $('#cfLogoDel', el); if (ld) ld.onclick = () => { e.logo = null; save(); applyBranding(); toast('Logo quitado', 'warn'); rerender(); };
    const ex = $('#cfExp', el); if (ex) ex.onclick = () => downloadFile(`distriflow_${today()}.json`, JSON.stringify(DB), 'application/json');
    const im = $('#cfImp', el); if (im) im.onchange = ev => { const f = ev.target.files[0]; if (!f) return; const r = new FileReader(); r.onload = () => { try { const d = JSON.parse(r.result); if (!d.productos || !d.clientes) throw 0; const uid = USER.id; DB = d; migrarDatos(); ensureUsuarios(); USER = DB.usuarios.find(u => u.id === uid) || USER; save(); applyBranding(); audit('Copia de datos importada', f.name, { nivel: 'critico' }); toast('Copia importada'); rerender(); } catch (err) { toast('El archivo no es una copia válida', 'bad'); } }; r.readAsText(f); };
    const rs = $('#cfReset', el); if (rs) rs.onclick = async () => { if (await confirmBox('Regenerar datos', 'Se borrará todo lo cargado (incluidos los usuarios creados y los datos del negocio) y se generará un historial de demostración nuevo con fecha de hoy.', 'Regenerar', 'danger')) { showLoader(); setTimeout(() => { const uid = USER.id; generateDemo(); ensureUsuarios(); USER = DB.usuarios.find(u => u.id === uid) || DB.usuarios[0]; audit('Datos de demostración regenerados', 'Se reemplazó toda la información', { nivel: 'critico' }); save(); hideLoader(); applyBranding(); toast('Datos de demostración regenerados'); go('tablero'); rerender(); }, 50); } };
  }
};
