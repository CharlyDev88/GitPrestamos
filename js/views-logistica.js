/* ==========================================================
   Vistas de logística: depósito, armado de carga, reparto/GPS,
   rendición y rutas/flota
   ========================================================== */

/* ================= DEPÓSITO ================= */
const DP = { tab: 'stock', q: '', cEstado: '' };
VIEWS.deposito = {
  title: 'Depósito y stock', sub: 'Stock por estado, lotes por vencimiento, envases y comodatos', icon: 'warehouse', group: 'Logística',
  render(el) {
    const stockVal = sum(DB.productos, p => stockTotal(p) * p.costo);
    const bajo = DB.productos.filter(p => disponible(p) < p.stockMin);
    const lotesProx = DB.productos.flatMap(p => (p.lotes || []).map(l => ({ p, ...l }))).filter(l => diffDays(l.venc, today()) <= DB.config.alertaVencDias).sort((a, b) => a.venc.localeCompare(b.venc));
    const envCli = {}; DB.clientes.forEach(c => Object.entries(c.envases || {}).forEach(([k, v]) => envCli[k] = (envCli[k] || 0) + Math.max(0, v)));
    const envValor = sum(DB.envases, e => (envCli[e.id] || 0) * e.deposito);
    const vencidos = DB.productos.flatMap(p => lotesVencidos(p).map(l => ({ p, ...l }))).sort((a, b) => a.venc.localeCompare(b.venc));
    const bajas30 = (DB.bajas || []).filter(b => b.fecha > addDays(today(), -30));
    const tabs = [['stock', 'Stock'], ['lotes', `Lotes y vencimientos${vencidos.length ? ` <span class="badge b-bad plain" style="margin-left:4px">${vencidos.length}</span>` : ''}`], ['bajas', 'Bajas por vencimiento'], ['mov', 'Movimientos'], ['envases', 'Envases retornables'], ['comodatos', 'Comodatos']];
    let body = '';
    if (DP.tab === 'stock') {
      let rows = DB.productos.slice();
      if (DP.q) rows = rows.filter(p => p.nombre.toLowerCase().includes(DP.q.toLowerCase()));
      body = table([
        { h: 'Producto', f: p => `<div class="flex">${prodDot(p, 30)}<div><span class="strong">${esc(p.nombre)}</span><div class="small muted mono">${p.codigo}</div></div></div>` },
        { h: 'Físico', cls: 'r', f: p => stockTotal(p) },
        { h: 'Vencido', cls: 'r', f: p => { const v = stockVencido(p); return v ? `<span class="strong down">${v}</span>` : '<span class="muted">—</span>'; } },
        { h: 'Comprometido', cls: 'r', f: p => comprometido(p.id) || '—' },
        { h: 'Disponible', cls: 'r', f: p => `<span class="strong ${disponible(p) < p.stockMin ? 'down' : ''}">${disponible(p)}</span>` },
        { h: 'En tránsito', cls: 'r', f: p => enTransito(p.id) || '—' },
        { h: 'Cobertura', cls: 'r', f: p => { const vd = ventaDiaria(p.id); return vd ? num(disponible(p) / vd) + ' días' : '—'; } },
        { h: 'Nivel', f: p => `<div style="width:120px">${progress(disponible(p), p.stockMin * 3, disponible(p) < p.stockMin ? 'bad' : disponible(p) < p.stockMin * 1.5 ? 'warn' : 'ok')}</div>` },
        { h: 'Próx. venc.', f: p => { const v = proxVenc(p); return v ? `${fmtDate(v.venc)}${diffDays(v.venc, today()) <= DB.config.alertaVencDias ? ' ' + badge('!', 'b-warn', true) : ''}` : '—'; } },
        { h: 'Valorizado', cls: 'r', f: p => money(stockTotal(p) * p.costo) },
        { h: '', cls: 'r', f: p => can('ajustarStock') ? `<button class="btn xs" data-aj="${p.id}" title="Ajustar stock">${icon('adjust', 'ico-sm')} Ajustar</button>` : '' }
      ], rows, { maxH: 620, foot: [{ v: 'Total' }, { v: num(sum(rows, stockTotal)), cls: 'r' }, { v: num(sum(rows, stockVencido)) || '', cls: 'r' }, {}, { v: num(sum(rows, disponible)), cls: 'r' }, {}, {}, {}, {}, { v: money(sum(rows, p => stockTotal(p) * p.costo)), cls: 'r' }, {}] });
    } else if (DP.tab === 'lotes') {
      const all = DB.productos.flatMap(p => (p.lotes || []).map(l => ({ p, ...l }))).sort((a, b) => a.venc.localeCompare(b.venc));
      body = table([
        { h: 'Vencimiento', f: l => { const d = diffDays(l.venc, today()); return `<span class="strong">${fmtDate(l.venc)}</span><div class="small ${d <= 15 ? 'down' : d <= DB.config.alertaVencDias ? '' : 'muted'}">${d < 0 ? 'Vencido' : 'en ' + d + ' días'}</div>`; } },
        { h: 'Producto', f: l => esc(l.p.nombre) },
        { h: 'Lote', f: l => `<span class="mono">${l.lote}</span>` },
        { h: 'Bultos', cls: 'r', f: l => l.cant },
        { h: 'Valorizado', cls: 'r', f: l => money(l.cant * l.p.costo) },
        { h: 'Acción sugerida', f: l => { const d = diffDays(l.venc, today()); return d < 0 ? badge('Vencido: no se vende', 'b-bad') : d <= 15 ? badge('Promo urgente o devolución', 'b-warn') : d <= DB.config.alertaVencDias ? badge('Priorizar su salida', 'b-sky') : '<span class="muted small">—</span>'; } },
        { h: '', cls: 'r', f: l => can('bajaVencimiento') && diffDays(l.venc, today()) <= 15 ? `<button class="btn xs ${diffDays(l.venc, today()) < 0 ? 'danger' : ''}" data-baja="${l.p.id}|${l.lote}|${l.venc}">${icon('archiveX', 'ico-sm')} Dar de baja</button>` : '' }
      ], all, { maxH: 640 });
      if (vencidos.length) body = `<div class="card-b" style="border-bottom:1px solid var(--line)"><div class="note bad">${icon('alert')}<div style="flex:1"><b>${vencidos.length} lote(s) vencidos</b> con ${num(sum(vencidos, l => l.cant))} bultos (${money(sum(vencidos, l => l.cant * l.p.costo))} a costo). No se cargan en los camiones: hay que registrar su baja.</div>${can('bajaVencimiento') ? `<button class="btn sm danger" id="bajaTodos" style="flex:none">${icon('archiveX', 'ico-sm')} Dar de baja todos los vencidos</button>` : ''}</div></div>` + body;
    } else if (DP.tab === 'bajas') {
      const bs = (DB.bajas || []).slice().reverse();
      const porDest = groupBy(bajas30, b => b.destino);
      body = `<div class="card-b"><div class="grid g-4">
        ${kpi('Pérdida por vencimientos (30 días)', money(sum(bajas30, b => b.perdida)), { ico: 'archiveX', tone: 'bad', foot: `${num(sum(bajas30, b => b.cant))} bultos dados de baja` })}
        ${DESTINOS_BAJA.map((d, i) => kpi(d, num(sum(porDest[d] || [], b => b.cant)) + ' bultos', { ico: ['trash', 'factory', 'gift'][i], tone: ['bad', 'indigo', 'teal'][i], foot: money(sum(porDest[d] || [], b => b.perdida)) + ' a costo' })).join('')}
      </div></div>` + table([
        { h: 'Baja', f: b => `<span class="strong mono">${b.id}</span><div class="small muted">${fmtDate(b.fecha)} ${b.hora}</div>` },
        { h: 'Producto', f: b => `${esc(prod(b.prodId)?.nombre || b.prodId)}<div class="small muted">Lote <span class="mono">${b.lote}</span> · venció ${fmtDate(b.venc)}</div>` },
        { h: 'Bultos', cls: 'r', f: b => `<span class="strong">${b.cant}</span>` },
        { h: 'Pérdida a costo', cls: 'r', f: b => `<span class="down strong">${money(b.perdida)}</span>` },
        { h: 'Destino', f: b => badge(b.destino, b.destino === 'Destrucción' ? 'b-bad' : b.destino === 'Donación' ? 'b-teal' : 'b-indigo', true) },
        { h: 'Reclamo al proveedor', f: b => b.estadoReclamo ? `${badge(b.estadoReclamo, b.estadoReclamo.startsWith('Pendiente') ? 'b-warn' : 'b-ok')}<div class="small muted">${esc(prov(b.proveedorId)?.nombre || '')}</div>` : '<span class="muted">—</span>' },
        { h: 'Motivo / obs.', f: b => `<span class="small">${esc(b.motivo)}${b.obs ? ' · ' + esc(b.obs) : ''}</span>` },
        { h: '', cls: 'r', f: b => b.estadoReclamo && b.estadoReclamo.startsWith('Pendiente') && can('comprar') ? `<button class="btn xs" data-nccp="${b.id}">${icon('check', 'ico-sm')} NC recibida</button>` : '' }
      ], bs, { maxH: 560, empty: 'Todavía no se registraron bajas por vencimiento' });
    } else if (DP.tab === 'mov') {
      const ms = DB.movimientos.slice(-250).reverse();
      body = table([
        { h: 'Fecha', f: m => `${fmtDate(m.fecha)} <span class="muted small">${m.hora}</span>` },
        { h: 'Tipo', f: m => badge(m.tipo, m.cant > 0 ? 'b-ok' : m.tipo === 'Ajuste' ? 'b-warn' : 'b-sky', true) },
        { h: 'Producto', f: m => esc(prod(m.prodId)?.nombre || m.prodId) },
        { h: 'Cantidad', cls: 'r', f: m => `<span class="strong ${m.cant < 0 ? 'down' : 'up'}">${m.cant > 0 ? '+' : ''}${m.cant}</span>` },
        { h: 'Referencia', f: m => `<span class="mono">${esc(m.ref || '')}</span>` },
        { h: 'Observación', f: m => esc(m.obs || '') }
      ], ms, { maxH: 640 });
    } else if (DP.tab === 'envases') {
      const deudores = DB.clientes.map(c => ({ c, v: sum(DB.envases, e => Math.max(0, (c.envases || {})[e.id] || 0) * e.deposito) })).filter(x => x.v > 0).sort((a, b) => b.v - a.v).slice(0, 15);
      body = `<div class="card-b"><div class="grid g-4">${DB.envases.map(e => `<div class="card kpi"><div class="kpi-top"><div class="kpi-label">${e.nombre}</div><div class="kpi-ico tone-teal">${icon('recycle')}</div></div><div class="kpi-value">${num(DB.envaseStock[e.id] || 0)}</div><div class="kpi-foot">vacíos en depósito · ${num(envCli[e.id] || 0)} en clientes</div><div class="kpi-foot">Depósito por unidad ${money(e.deposito)}</div></div>`).join('')}</div>
        <div class="flex mt">${can('ajustarStock') ? '' : '<!--'}<button class="btn sm" id="envDev">${icon('upload', 'ico-sm')} Enviar vacíos al proveedor</button><span class="small muted">Registra la devolución de envases vacíos a la embotelladora o cervecería.</span>${can('ajustarStock') ? '' : '-->'}</div></div>
        <div class="divider" style="margin:0"></div>
        <div class="card-h"><h3>Clientes con más envases en su poder</h3><div class="right sub">Valor de depósito</div></div>
        ${table([{ h: 'Cliente', f: x => esc(x.c.razon) }, ...DB.envases.map(e => ({ h: e.nombre, cls: 'r', f: x => num(Math.max(0, (x.c.envases || {})[e.id] || 0)) })), { h: 'Valor', cls: 'r', f: x => `<span class="strong">${money(x.v)}</span>` }], deudores)}`;
    } else {
      const cs = DB.comodatos.filter(x => !DP.cEstado || x.estado === DP.cEstado);
      const cnt = e => DB.comodatos.filter(x => x.estado === e).length;
      const sinCumplir = DB.comodatos.filter(x => x.estado === 'Instalada' && compraMensualCliente(x.clienteId) < x.minimoMensual).length;
      body = `<div class="card-b" style="border-bottom:1px solid var(--line)">
        <div class="grid g-4">
          ${kpi('Instalados en clientes', cnt('Instalada'), { ico: 'fridge', tone: 'teal', foot: moneyK(sum(DB.comodatos.filter(x => x.estado === 'Instalada'), x => x.valor || 0)) + ' en activos' })}
          ${kpi('Disponibles en depósito', cnt('En depósito'), { ico: 'warehouse', tone: 'sky', foot: 'Listos para asignar' })}
          ${kpi('En service técnico', cnt('En service'), { ico: 'settings', tone: 'warn', foot: 'Reparación o mantenimiento' })}
          ${kpi('No cumplen la compra mínima', sinCumplir, { ico: 'alert', tone: sinCumplir ? 'bad' : 'ok', foot: 'Evaluar retiro o traslado' })}
        </div>
        <div class="flex wrap mt"><div class="seg">${[['', 'Todos'], ['Instalada', 'Instalados'], ['En depósito', 'En depósito'], ['En service', 'En service'], ['Dada de baja', 'Dados de baja']].map(([k, t]) => `<button class="${(DP.cEstado || '') === k ? 'on' : ''}" data-cest="${k}">${t}</button>`).join('')}</div><div style="flex:1"></div>
        ${can('gestionarComodatos') ? `<button class="btn sm" id="actAlta">${icon('plus', 'ico-sm')} Alta de activo</button><button class="btn sm primary" id="actAsig">${icon('fridge', 'ico-sm')} Asignar comodato a un cliente</button>` : ''}</div>
      </div>` + table([
        { h: 'Activo', f: x => `<span class="strong">${x.tipo} ${esc(x.marca)}</span><div class="small muted"><span class="mono">${x.id}</span> · ${esc(x.modelo || '')} · serie ${esc(x.serie)}</div>` },
        { h: 'Cliente', f: x => x.clienteId ? `${esc(cli(x.clienteId).razon)}<div class="small muted">${esc(cli(x.clienteId).direccion)}${x.contrato ? ' · contrato ' + esc(x.contrato) : ''}</div>` : '<span class="muted">—</span>' },
        { h: 'Desde', f: x => x.desde && x.estado === 'Instalada' ? fmtDate(x.desde) : '—' },
        { h: 'Compra mínima', cls: 'r', f: x => x.estado === 'Instalada' ? x.minimoMensual + ' b/mes' : '—' },
        { h: 'Compra 30 días', cls: 'r', f: x => { if (x.estado !== 'Instalada') return '—'; const b = compraMensualCliente(x.clienteId); return `<span class="strong ${b < x.minimoMensual ? 'down' : 'up'}">${b} b</span>`; } },
        { h: 'Estado', f: x => badge(x.estado, ESTADOS_ACTIVO[x.estado] || 'b-gray') + (x.estado === 'Instalada' && compraMensualCliente(x.clienteId) < x.minimoMensual ? ' ' + badge('Evaluar retiro', 'b-warn', true) : '') },
        { h: '', cls: 'r', f: x => `<div class="flex" style="justify-content:flex-end;gap:6px">${can('gestionarComodatos') ? (x.estado === 'Instalada' ? `<button class="btn xs" data-act-tras="${x.id}">Trasladar</button><button class="btn xs danger" data-act-ret="${x.id}">Retirar</button>` : x.estado === 'En depósito' ? `<button class="btn xs primary" data-act-asig="${x.id}">Asignar</button>` : x.estado === 'En service' ? `<button class="btn xs" data-act-vuelve="${x.id}">Volvió de service</button>` : '') : ''}<button class="btn xs ghost" data-act-hist="${x.id}" title="Historial">${icon('clock', 'ico-sm')}</button></div>` }
      ], cs, { maxH: 600, empty: 'No hay activos con este estado' });
    }
    el.innerHTML = `
      <div class="grid g-4">
        ${kpi('Stock valorizado a costo', moneyK(stockVal), { ico: 'warehouse', tone: 'sky', foot: num(sum(DB.productos, stockTotal)) + ' bultos en depósito' })}
        ${kpi('Productos bajo mínimo', bajo.length, { ico: 'alert', tone: bajo.length ? 'warn' : 'ok', foot: bajo.slice(0, 2).map(p => p.nombre).join(', ') || 'Sin faltantes' })}
        ${vencidos.length ? kpi('Stock vencido sin dar de baja', num(sum(vencidos, l => l.cant)) + ' bultos', { ico: 'archiveX', tone: 'bad', foot: `${vencidos.length} lote(s) · ${money(sum(vencidos, l => l.cant * l.p.costo))} a costo` }) : kpi('Lotes próximos a vencer', lotesProx.filter(l => l.venc >= today()).length, { ico: 'clock', tone: lotesProx.length ? 'warn' : 'ok', foot: `${num(sum(lotesProx.filter(l => l.venc >= today()), l => l.cant))} bultos en ${DB.config.alertaVencDias} días · pérdida 30 días ${moneyK(sum(bajas30, b => b.perdida))}` })}
        ${kpi('Envases en clientes', moneyK(envValor), { ico: 'recycle', tone: 'teal', foot: `${num(envCli.BOT1L || 0)} botellas · ${num(envCli.CAJ12 || 0)} cajones` })}
      </div>
      <div class="card mt">
        <div class="pill-tabs">${tabs.map(([k, t]) => `<button class="${DP.tab === k ? 'on' : ''}" data-tab="${k}">${t}</button>`).join('')}</div>
        ${DP.tab === 'stock' ? `<div class="card-h"><div class="search-box"><span class="s-ico">${icon('search', 'ico-sm')}</span><input class="input sm" id="dpQ" placeholder="Buscar producto" value="${esc(DP.q)}" style="width:240px"></div><div class="right"><button class="btn sm" id="dpInv">${icon('clipboard', 'ico-sm')} Planilla de inventario</button></div></div>` : ''}
        <div class="card-b flush">${body}</div>
      </div>`;
    $$('[data-tab]', el).forEach(b => b.onclick = () => { DP.tab = b.dataset.tab; rerender(); });
    const q = $('#dpQ', el); if (q) q.oninput = () => { DP.q = q.value; clearTimeout(q._t); q._t = setTimeout(() => { rerender(); const n = $('#dpQ'); n.focus(); n.setSelectionRange(n.value.length, n.value.length); }, 300); };
    $$('[data-aj]', el).forEach(b => b.onclick = () => ajusteModal(b.dataset.aj));
    $$('[data-cest]', el).forEach(b => b.onclick = () => { DP.cEstado = b.dataset.cest; rerender(); });
    if ($('#actAlta', el)) $('#actAlta', el).onclick = () => altaActivoModal();
    if ($('#actAsig', el)) $('#actAsig', el).onclick = () => asignarComodatoModal({});
    $$('[data-act-asig]', el).forEach(b => b.onclick = () => asignarComodatoModal({ activoId: b.dataset.actAsig }));
    $$('[data-act-tras]', el).forEach(b => b.onclick = () => asignarComodatoModal({ activoId: b.dataset.actTras, traslado: true }));
    $$('[data-act-ret]', el).forEach(b => b.onclick = () => retirarComodatoModal(b.dataset.actRet));
    $$('[data-act-vuelve]', el).forEach(b => b.onclick = () => { const a = DB.comodatos.find(x => x.id === b.dataset.actVuelve); a.estado = 'En depósito'; histActivo(a, 'Volvió de service: disponible'); save(); audit('Comodato', `${a.id} volvió de service`); toast('Activo disponible en depósito'); rerender(); });
    $$('[data-act-hist]', el).forEach(b => b.onclick = () => historialActivo(b.dataset.actHist));
    $$('[data-baja]', el).forEach(b => b.onclick = () => { const [pid, lote, venc] = b.dataset.baja.split('|'); bajaModal([{ p: prod(pid), lote, venc, cant: prod(pid).lotes.find(x => x.lote === lote && x.venc === venc).cant }]); });
    const bt = $('#bajaTodos', el); if (bt) bt.onclick = () => bajaModal(vencidos);
    $$('[data-nccp]', el).forEach(b => b.onclick = () => { const x = DB.bajas.find(y => y.id === b.dataset.nccp); x.estadoReclamo = 'Nota de crédito recibida'; save(); audit('NC de proveedor por vencidos', `${x.id} · ${money(x.perdida)}`); toast('Reclamo cerrado: nota de crédito del proveedor recibida'); rerender(); });
    const inv = $('#dpInv', el); if (inv) inv.onclick = () => downloadFile('planilla_inventario.csv', toCSV(DB.productos, [{ h: 'Código', v: p => p.codigo }, { h: 'Producto', v: p => p.nombre }, { h: 'Stock sistema', v: p => stockTotal(p) }, { h: 'Conteo', v: () => '' }, { h: 'Diferencia', v: () => '' }]), 'text/csv');
    const ed = $('#envDev', el); if (ed) ed.onclick = () => openModal({
      title: 'Devolver envases vacíos al proveedor', size: 'narrow',
      body: `<div class="form-grid">${DB.envases.map(e => field(`${e.nombre} (hay ${DB.envaseStock[e.id] || 0})`, `<input class="input" type="number" min="0" max="${DB.envaseStock[e.id] || 0}" data-env="${e.id}" value="0">`)).join('')}</div>`,
      footer: `<button class="btn" data-close>Cancelar</button><button class="btn primary" id="edOk">Registrar envío</button>`,
      onMount: m => $('#edOk', m).onclick = () => { $$('[data-env]', m).forEach(i => { const v = Math.min(Number(i.value) || 0, DB.envaseStock[i.dataset.env] || 0); DB.envaseStock[i.dataset.env] -= v; }); save(); closeModal(); toast('Envío de vacíos registrado'); rerender(); }
    });
  }
};
/* ---------- Comodatos: alta, asignación, traslado y retiro ---------- */
function altaActivoModal() {
  openModal({
    title: 'Alta de activo para comodato', size: 'narrow',
    body: `<div class="form-grid" id="aaF">
      ${field('Tipo', `<select class="input" name="tipo">${opt(TIPOS_ACTIVO)}</select>`)}
      ${field('Marca', `<input class="input" name="marca" value="Coca-Cola">`)}
      ${field('Modelo', `<input class="input" name="modelo" placeholder="Ej: VC-400">`)}
      ${field('Número de serie', `<input class="input" name="serie" placeholder="SN000000">`)}
      ${field('Valor del activo ($)', `<input class="input" type="number" name="valor" value="2300000">`, 'full')}
    </div><div class="small muted mt-s">Queda "En depósito", disponible para asignar a un cliente.</div>`,
    footer: `<button class="btn" data-close>Cancelar</button><button class="btn primary" id="aaOk">Dar de alta</button>`,
    onMount: m => $('#aaOk', m).onclick = () => { const d = formData($('#aaF', m)); if (!d.serie.trim()) return toast('Cargá el número de serie', 'bad'); const a = altaActivo(d); audit('Comodato', `Alta ${a.id} ${a.tipo} ${a.marca}`); closeModal(); toast(`${a.id} dado de alta en depósito`); DP.tab = 'comodatos'; rerender(); }
  });
}
function asignarComodatoModal({ activoId = null, clienteId = null, traslado = false }) {
  const disp = DB.comodatos.filter(x => x.estado === 'En depósito' || x.id === activoId);
  if (!disp.length) return toast('No hay activos disponibles en depósito. Dá de alta uno nuevo o retirá uno de otro cliente.', 'warn');
  const a0 = activoId ? DB.comodatos.find(x => x.id === activoId) : disp[0];
  const clientes = DB.clientes.filter(c => c.estado === 'Activo' && (!traslado || c.id !== a0.clienteId)).sort((a, b) => a.razon.localeCompare(b.razon));
  openModal({
    title: traslado ? `Trasladar ${a0.id} a otro cliente` : 'Asignar comodato a un cliente',
    body: `<div class="form-grid">
      ${field('Activo', `<select class="input" id="acA" ${activoId ? 'disabled' : ''}>${opt(disp, a0.id, x => [x.id, `${x.id} · ${x.tipo} ${x.marca} ${x.modelo || ''} · serie ${x.serie}`])}</select>`, 'full')}
      ${traslado ? `<div class="full note warn">${icon('route')}<div>Hoy está en <b>${esc(cli(a0.clienteId).razon)}</b>. Se registra el traslado en el historial del activo.</div></div>` : ''}
      ${field('Cliente', `<select class="input" id="acC">${opt(clientes, clienteId || '', c => [c.id, `${c.razon} · ${c.canal} · Ruta ${ruta(c.rutaId)?.nombre || ''}`])}</select>`, 'full')}
      ${field('Fecha de instalación', `<input class="input" type="date" id="acD" value="${today()}">`)}
      ${field('Nº de contrato de comodato', `<input class="input" id="acK" placeholder="CT-0000">`)}
      ${field('Compra mínima mensual (bultos)', `<input class="input" type="number" id="acM" value="20">`)}
      ${field('Observaciones', `<input class="input" id="acO" placeholder="Ej: solo productos Coca-Cola">`)}
    </div><div class="note mt">${icon('info')}<div>El cliente se compromete a exhibir solo productos de la marca y a comprar el mínimo mensual. El cumplimiento se controla en Depósito y stock → Comodatos y en las visitas de los repositores.</div></div>`,
    footer: `<button class="btn" data-close>Cancelar</button><button class="btn primary" id="acOk">${icon('check', 'ico-sm')} ${traslado ? 'Confirmar traslado' : 'Asignar'}</button>`,
    onMount: m => {
      const sync = () => { const c = cli($('#acC', m).value); if (c) $('#acM', m).value = c.canal === 'Bar / Restaurante' ? 40 : ['Supermercado', 'Mayorista'].includes(c.canal) ? 60 : 20; };
      $('#acC', m).onchange = sync; if (!clienteId) sync();
      $('#acOk', m).onclick = () => {
        const id = $('#acA', m).value, cid = $('#acC', m).value;
        if (!cid) return toast('Elegí el cliente', 'bad');
        const a = asignarComodato(id, cid, { desde: $('#acD', m).value, contrato: $('#acK', m).value, minimoMensual: $('#acM', m).value, obs: $('#acO', m).value });
        audit('Comodato', `${a.id} ${traslado ? 'trasladado' : 'asignado'} a ${cli(cid).razon}`);
        closeModal(); toast(`${a.tipo} ${a.id} ${traslado ? 'trasladada' : 'asignada'} a ${cli(cid).razon}`); rerender();
      };
    }
  });
}
function retirarComodatoModal(id) {
  const a = DB.comodatos.find(x => x.id === id);
  openModal({
    title: `Retirar ${a.id} · ${esc(cli(a.clienteId)?.razon || '')}`, size: 'narrow',
    body: `<div class="form-grid">${field('Motivo', `<select class="input" id="rtM">${opt(['No cumple la compra mínima', 'Exhibe productos de la competencia', 'Cierre del comercio', 'Pedido del cliente', 'Falla técnica'])}</select>`, 'full')}
      ${field('Destino del activo', `<select class="input" id="rtD">${opt([['En depósito', 'Vuelve al depósito (disponible)'], ['En service', 'Va a service técnico'], ['Dada de baja', 'Baja definitiva']], 'En depósito', x => x)}</select>`, 'full')}</div>`,
    footer: `<button class="btn" data-close>Cancelar</button><button class="btn danger" id="rtOk">Confirmar retiro</button>`,
    onMount: m => $('#rtOk', m).onclick = () => { const c = cli(a.clienteId); retirarComodato(id, $('#rtM', m).value, $('#rtD', m).value); audit('Comodato', `${id} retirado de ${c?.razon} · ${$('#rtM', m).value}`); closeModal(); toast('Retiro registrado', 'warn'); rerender(); }
  });
}
function historialActivo(id) {
  const a = DB.comodatos.find(x => x.id === id);
  openModal({ title: `${a.id} · ${a.tipo} ${esc(a.marca)}`, size: 'narrow', body: `<div class="small muted" style="margin-bottom:12px">${esc(a.modelo || '')} · serie ${esc(a.serie)}${a.valor ? ' · valor ' + money(a.valor) : ''}</div><div class="timeline">${(a.historial || []).slice().reverse().map(h => `<div class="tl-item ${/Retirado|baja|service/i.test(h.txt) ? 'bad' : /Instalado|Trasladado/.test(h.txt) ? 'ok' : ''}"><div class="small strong">${esc(h.txt)}</div><div class="small muted">${fmtDate(h.fecha)} ${h.hora || ''}</div></div>`).join('') || '<div class="muted small">Sin movimientos</div>'}</div>`, footer: `<button class="btn" data-close>Cerrar</button>` });
}
function bajaModal(lotes) {
  const multi = lotes.length > 1;
  const tot = () => sum(lotes, l => l.cant * l.p.costo);
  openModal({
    title: multi ? `Baja por vencimiento · ${lotes.length} lotes` : 'Baja por vencimiento · ' + esc(lotes[0].p.nombre), size: multi ? 'wide' : '',
    body: `${table([
      { h: 'Producto', f: l => `<span class="strong">${esc(l.p.nombre)}</span><div class="small muted mono">${l.p.codigo}</div>` },
      { h: 'Lote', f: l => `<span class="mono">${l.lote}</span>` },
      { h: 'Vencimiento', f: l => { const d = diffDays(l.venc, today()); return `${fmtDate(l.venc)}<div class="small ${d < 0 ? 'down' : ''}">${d < 0 ? 'vencido hace ' + -d + ' días' : 'vence en ' + d + ' días'}</div>`; } },
      { h: 'Bultos a dar de baja', cls: 'r', f: l => `<input class="input sm num" type="number" min="1" max="${l.cant}" value="${l.cant}" data-bc="${l.p.id}|${l.lote}|${l.venc}" style="width:90px">` },
      { h: 'Pérdida a costo', cls: 'r', f: l => `<span class="down" data-bp="${l.p.id}|${l.lote}|${l.venc}">${money(l.cant * l.p.costo)}</span>` }
    ], lotes)}
    <div class="form-grid mt">
      ${field('Motivo', `<select class="input" id="bjM">${opt(lotes.every(l => l.venc < today()) ? ['Vencido', 'Vencido · envase dañado'] : ['Próximo a vencer · sin posibilidad de venta', 'Vencido', 'Falla de calidad detectada'])}</select>`)}
      ${field('Destino de la mercadería', `<select class="input" id="bjD">${opt(DESTINOS_BAJA)}</select>`)}
      ${field('Observaciones', `<input class="input" id="bjO" placeholder="Ej: acta de destrucción Nº 0012, retiro por el proveedor el 05/12">`, 'full')}
    </div>
    <div class="flex between mt"><span class="muted">Pérdida total a costo</span><span class="strong down" id="bjTot" style="font-size:17px">${money(tot())}</span></div>
    <div class="note mt" id="bjNote">${icon('info')}<div>Se descuenta del stock físico, queda en el registro de movimientos y en el historial de bajas. Con <b>Devolución al proveedor</b> queda pendiente el reclamo de la nota de crédito.</div></div>`,
    footer: `<button class="btn" data-close>Cancelar</button><button class="btn danger" id="bjOk">${icon('archiveX', 'ico-sm')} Confirmar baja</button>`,
    onMount: m => {
      const upd = () => { let t = 0; $$('[data-bc]', m).forEach(i => { const l = lotes.find(x => `${x.p.id}|${x.lote}|${x.venc}` === i.dataset.bc); const n = Math.max(0, Math.min(l.cant, Number(i.value) || 0)); t += n * l.p.costo; $(`[data-bp="${i.dataset.bc}"]`, m).textContent = money(n * l.p.costo); }); $('#bjTot', m).textContent = money(t); };
      $$('[data-bc]', m).forEach(i => i.oninput = upd);
      $('#bjOk', m).onclick = () => {
        const destino = $('#bjD', m).value, motivo = $('#bjM', m).value, obs = $('#bjO', m).value;
        let n = 0, perd = 0;
        $$('[data-bc]', m).forEach(i => { const [pid, lote, venc] = i.dataset.bc.split('|'); const b = bajaVencimiento(pid, lote, venc, Number(i.value) || 0, destino, motivo, obs); if (b) { n += b.cant; perd += b.perdida; audit('Baja por vencimiento', `${prod(pid).nombre} · lote ${lote} · ${b.cant} bultos · ${destino}`); } });
        closeModal(); if (n) toast(`Baja registrada: ${n} bultos · pérdida ${money(perd)} · ${destino}`, 'warn'); DP.tab = 'bajas'; rerender();
      };
    }
  });
}
function ajusteModal(pid) {
  const p = prod(pid);
  openModal({
    title: 'Ajuste de stock · ' + esc(p.nombre), size: 'narrow',
    body: `<div class="form-grid">${field('Stock actual', `<div class="input" style="display:flex;align-items:center;background:var(--card-2)">${stockTotal(p)} bultos</div>`)}
      ${field('Cantidad (+ ingreso / − egreso)', `<input class="input" type="number" id="ajC" value="-1">`)}
      ${field('Motivo', `<select class="input" id="ajM">${opt(['Rotura', 'Vencido', 'Merma', 'Diferencia de inventario', 'Consumo interno', 'Muestras', 'Robo'])}</select>`, 'full')}</div>
      <div class="note warn mt">${icon('alert')}<div>Los ajustes quedan auditados con fecha, hora y motivo.</div></div>`,
    footer: `<button class="btn" data-close>Cancelar</button><button class="btn primary" id="ajOk">Registrar ajuste</button>`,
    onMount: m => $('#ajOk', m).onclick = () => { const c = Number($('#ajC', m).value) || 0; if (!c) return; ajusteStock(pid, c, $('#ajM', m).value); closeModal(); toast('Ajuste registrado'); rerender(); }
  });
}

/* ================= ARMADO DE CARGA ================= */
const AR = { sel: {}, vehiculo: {} };
VIEWS.armado = {
  title: 'Armado de carga', sub: 'Hojas de ruta, lista de carga consolidada y facturación del reparto', icon: 'box', group: 'Logística',
  badge: () => DB.pedidos.filter(p => p.estado === 'aprobado').length || '',
  render(el) {
    const aprob = DB.pedidos.filter(p => p.estado === 'aprobado');
    const porRuta = groupBy(aprob, p => cli(p.clienteId).rutaId);
    const armadas = DB.hojas.filter(h => h.estado === 'armada');
    const zonas = DB.rutas.filter(r => r.tipo === 'Preventa');
    el.innerHTML = `
      <div class="steps card" style="padding:14px 18px">
        <div class="step done"><span class="n">${icon('check', 'ico-sm')}</span>Pedidos aprobados</div><div class="step-sep"></div>
        <div class="step cur"><span class="n">2</span>Asignar camión y armar hoja</div><div class="step-sep"></div>
        <div class="step"><span class="n">3</span>Lista de carga</div><div class="step-sep"></div>
        <div class="step"><span class="n">4</span>Facturar y despachar</div>
      </div>
      <div class="grid g-2 mt" style="align-items:start">
        <div class="col" style="gap:18px">
          ${zonas.map(r => {
            const ps = (porRuta[r.id] || []).sort((a, b) => cli(a.clienteId).secuencia - cli(b.clienteId).secuencia);
            if (AR.sel[r.id] === undefined) AR.sel[r.id] = Object.fromEntries(ps.map(p => [p.id, true]));
            const vid = AR.vehiculo[r.id] || r.vehiculoId; const v = veh(vid);
            const selP = ps.filter(p => AR.sel[r.id][p.id] !== false);
            const b = sum(selP, p => p.calc.bultos), kg = sum(selP, p => p.calc.kg);
            return card(`Zona ${r.nombre}`, ps.length ? `
              <div class="list">${ps.map(p => `<label class="li click" style="cursor:pointer"><input type="checkbox" data-r="${r.id}" data-p="${p.id}" ${AR.sel[r.id][p.id] !== false ? 'checked' : ''} style="accent-color:var(--primary);width:16px;height:16px"><div class="grow"><div class="t1">${esc(cli(p.clienteId).razon)}</div><div class="t2">${p.id} · ${p.calc.bultos} bultos · ${num(p.calc.kg)} kg · entrega ${fmtDate(p.fechaEntrega)}</div></div><div class="strong small">${money(p.calc.total)}</div></label>`).join('')}</div>
              <div class="card-b" style="border-top:1px solid var(--line)">
                <div class="form-grid">
                  ${field('Vehículo', `<select class="input sm" data-veh="${r.id}">${opt(DB.vehiculos, vid, x => [x.id, `${x.patente} · ${x.modelo} (${x.capBultos} b)`])}</select>`)}
                  ${field('Chofer', `<select class="input sm" data-cho="${r.id}">${opt(empleadosRol('Chofer'), v.choferId, x => [x.id, x.nombre])}</select>`)}
                </div>
                <div class="mt-s small flex between"><span class="muted">Ocupación por bultos</span><span class="strong">${b} / ${v.capBultos}</span></div>
                <div class="mt-s">${progress(b, v.capBultos, b > v.capBultos ? 'bad' : b > v.capBultos * .85 ? 'warn' : '')}</div>
                <div class="mt-s small flex between"><span class="muted">Ocupación por peso</span><span class="strong">${num(kg)} / ${num(v.capKg)} kg</span></div>
                <div class="mt-s">${progress(kg, v.capKg, kg > v.capKg ? 'bad' : kg > v.capKg * .85 ? 'warn' : '')}</div>
                ${b > v.capBultos || kg > v.capKg ? `<div class="note bad mt-s">${icon('alert')}<div>Supera la capacidad del vehículo. Quitá pedidos o elegí otro camión.</div></div>` : ''}
                <button class="btn primary w-100 mt" style="justify-content:center" data-crear="${r.id}" ${!selP.length || b > v.capBultos || kg > v.capKg ? 'disabled' : ''}>${icon('route', 'ico-sm')} Crear hoja de ruta (${selP.length} pedidos)</button>
              </div>` : emptyState('Sin pedidos aprobados para esta zona', 'checkCircle'), { flush: true, sub: `${ps.length} pedidos aprobados · ${num(sum(ps, p => p.calc.bultos))} bultos`, right: `<span class="badge plain" style="background:${r.color}22;color:${r.color}">Ruta ${r.nombre}</span>` });
          }).join('')}
        </div>
        <div class="col" style="gap:18px">
          ${card('Hojas de ruta armadas', armadas.length ? armadas.map(h => {
            const cg = consolidado(h); const v = veh(h.vehiculoId);
            const tot = sum(h.pedidos, id => pedido(id).calc.total);
            return `<div style="border-bottom:1px solid var(--line)"><div class="li"><div class="dot-ico tone-indigo">${icon('truck')}</div><div class="grow"><div class="t1">${h.id} · Zona ${ruta(h.rutaId)?.nombre || '—'} · ${fmtDate(h.fecha)}</div><div class="t2">${v.patente} · ${esc(emp(h.choferId)?.nombre)} · ${h.pedidos.length} clientes · ${num(sum(cg, x => x.cant))} bultos · ${num(h.km)} km estimados</div></div><div class="strong">${moneyK(tot)}</div></div>
              <div class="card-b" style="padding-top:0"><div class="flex wrap">
                <button class="btn sm" data-pick="${h.id}">${icon('clipboard', 'ico-sm')} Lista de carga</button>
                <button class="btn sm" data-ver="${h.id}">${icon('eye', 'ico-sm')} Recorrido</button>
                <button class="btn sm teal" data-desp="${h.id}">${icon('invoice', 'ico-sm')} Facturar y despachar</button>
                <button class="btn sm danger" data-anul="${h.id}">${icon('trash', 'ico-sm')}</button>
              </div></div></div>`;
          }).join('') : emptyState('No hay hojas armadas. Seleccioná pedidos y creá una hoja de ruta.', 'route'), { flush: true, sub: 'Listas para cargar y despachar' })}
          ${card('Despachadas hoy', (() => { const hs = DB.hojas.filter(h => h.fecha === today() && h.estado !== 'armada'); return hs.length ? `<div class="list">${hs.map(h => `<div class="li"><div class="dot-ico tone-teal">${icon('truck')}</div><div class="grow"><div class="t1">${h.id} · ${veh(h.vehiculoId).patente}</div><div class="t2">Salida ${h.salida || '—'} · COT ${h.cot || '—'} · ${h.pedidos.length} entregas</div></div>${estadoHojaBadge(h.estado)}</div>`).join('')}</div>` : emptyState('Sin despachos hoy', 'truck'); })(), { flush: true })}
        </div>
      </div>`;
    $$('[data-r]', el).forEach(c => c.onchange = () => { AR.sel[c.dataset.r][c.dataset.p] = c.checked; rerender(); });
    $$('[data-veh]', el).forEach(s => s.onchange = () => { AR.vehiculo[s.dataset.veh] = s.value; rerender(); });
    $$('[data-crear]', el).forEach(b => b.onclick = () => {
      const r = b.dataset.crear; const vid = AR.vehiculo[r] || ruta(r).vehiculoId;
      const ids = (porRuta[r] || []).filter(p => AR.sel[r][p.id] !== false).map(p => p.id);
      const cho = $(`[data-cho="${r}"]`, el).value;
      const h = crearHoja({ fecha: nextWorkday(today()), vehiculoId: vid, choferId: cho, ayudanteId: veh(vid).ayudanteId, pedidoIds: ids, rutaId: r });
      delete AR.sel[r];
      toast(`${h.id} creada con ${ids.length} pedidos. Recorrido optimizado: ${num(h.km)} km.`); rerender();
    });
    $$('[data-pick]', el).forEach(b => b.onclick = () => pickingModal(b.dataset.pick));
    $$('[data-ver]', el).forEach(b => b.onclick = () => recorridoModal(b.dataset.ver));
    $$('[data-desp]', el).forEach(b => b.onclick = async () => {
      const h = hoja(b.dataset.desp);
      const falt = consolidado(h).filter(x => stockVendible(prod(x.prodId)) < x.cant);
      if (falt.length) return toast('Stock insuficiente: ' + falt.map(x => prod(x.prodId).nombre).join(', '), 'bad');
      if (await confirmBox('Facturar y despachar', `Se emitirán ${h.pedidos.length} facturas electrónicas (CAE), el COT de traslado y se descontará el stock del depósito. ¿Continuar?`, 'Facturar y despachar', 'teal')) {
        despacharHoja(h.id); toast(`${h.id} despachada · ${h.pedidos.length} facturas emitidas · COT ${h.cot}`); rerender();
      }
    });
    $$('[data-anul]', el).forEach(b => b.onclick = async () => {
      if (await confirmBox('Desarmar hoja', 'Los pedidos vuelven a "Aprobado" para reasignarse.', 'Desarmar', 'danger')) {
        const h = hoja(b.dataset.anul); h.pedidos.slice().forEach(id => quitarDeHoja(h.id, id)); DB.hojas = DB.hojas.filter(x => x.id !== h.id); save(); toast('Hoja desarmada', 'warn'); rerender();
      }
    });
  }
};
function pickingModal(id) {
  const h = hoja(id); const cg = consolidado(h); const v = veh(h.vehiculoId);
  const env = {}; h.pedidos.forEach(pid => Object.entries(envasesDeLineas(pedido(pid).calc)).forEach(([k, n]) => env[k] = (env[k] || 0) + n));
  openModal({
    title: `Lista de carga ${h.id}`, size: 'wide',
    body: `<div class="flex between wrap" style="margin-bottom:12px"><div><div class="strong">${v.patente} · ${esc(v.modelo)}</div><div class="small muted">Chofer ${esc(emp(h.choferId)?.nombre)}${h.ayudanteId ? ' · Ayudante ' + esc(emp(h.ayudanteId)?.nombre) : ''} · Entrega ${fmtDate(h.fecha)}</div></div><div class="small muted">Cargar en orden inverso al recorrido: lo último que se entrega va al fondo.</div></div>
      <div class="grid g-21">
        <div>${table([{ h: '✓', f: () => '<input type="checkbox" style="width:16px;height:16px">' }, { h: 'Producto', f: x => `<span class="strong">${esc(prod(x.prodId).nombre)}</span><div class="small muted mono">${x.prodId}</div>` }, { h: 'Categoría', f: x => prod(x.prodId).categoria }, { h: 'Lote a cargar (vence primero)', f: x => { const l = proxVenc(prod(x.prodId)); return l ? `<span class="mono">${l.lote}</span> <span class="small muted">vto ${fmtDate(l.venc)}</span>` : '—'; } }, { h: 'Bultos', cls: 'r', f: x => `<span class="strong">${x.cant}</span>` }, { h: 'Kg', cls: 'r', f: x => num(x.kg) }], cg, { foot: [{}, { v: 'Total' }, {}, {}, { v: sum(cg, x => x.cant), cls: 'r' }, { v: num(sum(cg, x => x.kg)), cls: 'r' }] })}</div>
        <div class="col">
          <div class="card"><div class="card-h"><h3>Orden de entrega</h3></div><div class="card-b flush"><div class="list">${h.pedidos.map((pid, i) => `<div class="li"><div class="dot-ico tone-sky" style="width:28px;height:28px;font-weight:700">${i + 1}</div><div class="grow"><div class="t1">${esc(cli(pedido(pid).clienteId).razon)}</div><div class="t2">${pedido(pid).calc.bultos} bultos · ${pid}</div></div></div>`).join('')}</div></div></div>
          ${Object.keys(env).length ? `<div class="card"><div class="card-h"><h3>Envases que salen con producto</h3></div><div class="card-b">${Object.entries(env).map(([k, n]) => `<div class="info-row"><span>${envase(k).nombre}</span><span class="strong">${n}</span></div>`).join('')}</div></div>` : ''}
        </div>
      </div>`,
    footer: `<button class="btn" onclick="window.print()">${icon('print', 'ico-sm')} Imprimir</button><button class="btn" data-close>Cerrar</button>`
  });
}
function recorridoModal(id) {
  const h = hoja(id); const col = ruta(h.rutaId)?.color || '#0ea5e9';
  const pts = [DB.config.deposito, ...h.pedidos.map(pid => cli(pedido(pid).clienteId)), DB.config.deposito];
  let s = `<svg class="map-svg" viewBox="${vbCiudad()}">${cityMapBase(vbCiudad())}<polyline points="${pts.map(p => p.x + ',' + p.y).join(' ')}" fill="none" stroke="${col}" stroke-width="5" stroke-linejoin="round" opacity=".85"/>`;
  h.pedidos.forEach((pid, i) => { const c = cli(pedido(pid).clienteId); s += `<g transform="translate(${c.x},${c.y})"><circle r="13" fill="${col}" stroke="#fff" stroke-width="3"/><text y="4.5" text-anchor="middle" style="fill:#fff;font-size:12px;font-weight:700">${i + 1}</text></g>`; });
  s += depotPin() + '</svg>';
  openModal({ title: `Recorrido optimizado ${h.id} · ${num(h.km)} km`, size: 'wide', body: `<div class="map-wrap" style="border-radius:12px">${s}</div><p class="small muted">Orden calculado por cercanía desde el depósito (vecino más próximo). En producción se reemplaza por un motor de ruteo con tránsito y ventanas horarias.</p>`, footer: `<button class="btn" data-close>Cerrar</button>` });
}

/* ================= REPARTO Y GPS ================= */
const RP = { hoja: null, playing: false, timer: null };
VIEWS.reparto = {
  title: 'Reparto y GPS', sub: 'Seguimiento en vivo de la flota y app del chofer', icon: 'navigation', group: 'Logística',
  badge: () => hojasVisibles(DB.hojas).filter(h => h.estado === 'en_ruta').length || '',
  render(el) {
    const hs = hojasVisibles(DB.hojas.filter(h => h.fecha === today() || h.estado === 'en_ruta' || h.estado === 'finalizada'));
    if (!RP.hoja || !hs.find(h => h.id === RP.hoja)) RP.hoja = (hs.find(h => h.estado === 'en_ruta') || hs[0])?.id;
    const h = RP.hoja ? hoja(RP.hoja) : null;
    el.innerHTML = `${USER.rol === 'chofer' ? bannerPropio('Ves solo tus hojas de ruta. Registrá cada entrega al llegar al cliente.') : ''}
      <div class="toolbar">
        <div class="seg">${hs.map(x => `<button class="${x.id === RP.hoja ? 'on' : ''}" data-h="${x.id}">${x.id} · ${veh(x.vehiculoId).patente}</button>`).join('') || '<button>Sin hojas en ruta</button>'}</div>
        <div class="spacer"></div>
        ${puedeVer('gps') ? `<button class="btn" data-go="gps">${icon('satellite', 'ico-sm')} Seguimiento GPS completo</button>` : ''}
        <button class="btn" id="rpPlay">${icon(RP.playing ? 'pause' : 'play', 'ico-sm')} ${RP.playing ? 'Pausar simulación' : 'Simular movimiento GPS'}</button>
      </div>
      <div class="grid" style="grid-template-columns:minmax(0,1fr) 380px;align-items:start">
        <div class="col" style="gap:18px">
          <div class="card"><div class="card-h"><div><h3>Mapa de la flota</h3><div class="sub">Posiciones GPS de camiones · geocercas de clientes</div></div><div class="right"><span class="badge b-ok">${hs.filter(x => x.estado === 'en_ruta').length} en ruta</span></div></div><div class="map-wrap" id="rpMap">${fleetMap(hs)}</div></div>
          <div class="grid g-3">
            ${hs.map(x => { const done = x.pedidos.filter(id => x.entregas[id].estado !== 'pendiente').length; const cobr = sum(x.pedidos.map(id => x.entregas[id].cobro).filter(Boolean), c => c.importe); return `<div class="card kpi" style="cursor:pointer;${x.id === RP.hoja ? 'border-color:var(--primary)' : ''}" data-h="${x.id}"><div class="kpi-top"><div class="kpi-label">${x.id} · ${esc(emp(x.choferId)?.nombre)}</div>${estadoHojaBadge(x.estado)}</div><div class="kpi-value" style="font-size:20px">${done}/${x.pedidos.length} entregas</div><div class="mt-s">${progress(done, x.pedidos.length, done === x.pedidos.length ? 'ok' : '')}</div><div class="kpi-foot">${veh(x.vehiculoId).patente} · cobrado ${money(cobr)} · ${num(x.km)} km plan.</div></div>`; }).join('')}
          </div>
          ${card('Eventos GPS y alertas', gpsEventos(hs), { flush: true, sub: 'Registro de geocercas, detenciones y desvíos' })}
        </div>
        <div>${h ? appChofer(h) : `<div class="card">${emptyState('No hay hojas de ruta en curso', 'truck')}</div>`}</div>
      </div>`;
    $$('[data-h]', el).forEach(b => b.onclick = () => { RP.hoja = b.dataset.h; rerender(); });
    $$('[data-go]', el).forEach(b => b.onclick = () => go(b.dataset.go));
    $('#rpPlay', el).onclick = () => { RP.playing = !RP.playing; if (RP.playing) startSim(); else stopSim(); rerender(); };
    $$('[data-ent]', el).forEach(b => b.onclick = () => entregaModal(h.id, b.dataset.ent));
    $$('.pin', el).forEach(p => p.onclick = () => fichaCliente(p.dataset.cli));
  }
};
function startSim() {
  stopSim();
  RP.timer = setInterval(() => {
    if (CURRENT.view !== 'reparto') return stopSim();
    DB.hojas.filter(h => h.estado === 'en_ruta').forEach(h => { h._t = Math.min(0.95, (h._t ?? 0.1) + 0.06); });
    const m = $('#rpMap'); if (m) m.innerHTML = fleetMap(DB.hojas.filter(h => h.fecha === today() || h.estado === 'en_ruta' || h.estado === 'finalizada'));
  }, 900);
}
function stopSim() { clearInterval(RP.timer); RP.timer = null; RP.playing = false; }
function fleetMap(hs) {
  let s = `<svg class="map-svg" viewBox="${vbCiudad()}">${cityMapBase(vbCiudad())}`;
  hs.forEach(h => {
    const col = ruta(h.rutaId)?.color || '#0ea5e9';
    const pts = [DB.config.deposito, ...h.pedidos.map(id => cli(pedido(id).clienteId))];
    const done = h.pedidos.filter(id => h.entregas[id].estado !== 'pendiente').length;
    s += `<polyline points="${pts.map(p => p.x + ',' + p.y).join(' ')}" fill="none" stroke="${col}" stroke-width="${h.id === RP.hoja ? 5 : 3}" stroke-dasharray="${h.id === RP.hoja ? '0' : '3 8'}" stroke-linecap="round" opacity="${h.id === RP.hoja ? .9 : .5}"/>`;
    if (done > 0) s += `<polyline points="${pts.slice(0, done + 1).map(p => p.x + ',' + p.y).join(' ')}" fill="none" stroke="#10b981" stroke-width="${h.id === RP.hoja ? 5 : 3}" stroke-linecap="round" opacity=".9"/>`;
    h.pedidos.forEach((id, i) => {
      const e = h.entregas[id]; const c = cli(pedido(id).clienteId);
      const color = e.estado === 'pendiente' ? '#94a3b8' : e.estado === 'rechazado' ? '#ef4444' : e.estado === 'parcial' ? '#f59e0b' : '#10b981';
      s += `<circle cx="${c.x}" cy="${c.y}" r="22" fill="${color}" opacity=".08" stroke="${color}" stroke-opacity=".3" stroke-dasharray="3 3"/>`;
      s += clientPin(c, color, { size: h.id === RP.hoja ? 9 : 7, label: h.id === RP.hoja ? String(i + 1) + '. ' + c.razon.split(' ').slice(0, 2).join(' ') : false, title: `${c.razon} · ${e.estado}` });
    });
  });
  s += depotPin();
  hs.filter(h => h.estado === 'en_ruta').forEach(h => { const p = truckPosition(h); s += truckPin(p.x, p.y, ruta(h.rutaId)?.color || '#0ea5e9', veh(h.vehiculoId).patente); });
  return s + `</svg><div class="map-legend"><span><i style="background:#10b981"></i>Entregado</span><span><i style="background:#f59e0b"></i>Parcial</span><span><i style="background:#ef4444"></i>Rechazado</span><span><i style="background:#94a3b8"></i>Pendiente</span></div>`;
}
function gpsEventos(hs) {
  const ev = [];
  hs.forEach(h => {
    if (h.salida) ev.push({ hora: h.salida, txt: `${veh(h.vehiculoId).patente} salió del depósito (geocerca)`, tipo: 'info', h: h.id });
    h.pedidos.forEach(id => { const e = h.entregas[id]; if (e.estado !== 'pendiente') { const c = cli(pedido(id).clienteId); ev.push({ hora: e.hora, txt: `${veh(h.vehiculoId).patente} en ${c.razon}: ${e.estado}${e.motivo ? ' (' + e.motivo + ')' : ''}${e.cobro ? ' · cobró ' + money(e.cobro.importe) + ' ' + e.cobro.medio.toLowerCase() : ''}`, tipo: e.estado === 'entregado' ? 'ok' : 'bad', h: h.id }); } });
    if (h.regreso) ev.push({ hora: h.regreso, txt: `${veh(h.vehiculoId).patente} finalizó el recorrido y regresa al depósito`, tipo: 'info', h: h.id });
  });
  const enr = hs.filter(h => h.estado === 'en_ruta');
  if (enr[0]) ev.push({ hora: '10:42', txt: `${veh(enr[0].vehiculoId).patente}: detención de 18 min fuera de cliente`, tipo: 'warn', h: enr[0].id });
  if (enr[1]) ev.push({ hora: '11:05', txt: `${veh(enr[1].vehiculoId).patente}: velocidad 68 km/h en zona urbana`, tipo: 'warn', h: enr[1].id });
  ev.sort((a, b) => b.hora.localeCompare(a.hora));
  if (!ev.length) return emptyState('Sin eventos', 'signal');
  return `<div class="list" style="max-height:300px;overflow:auto">${ev.map(e => `<div class="li"><div class="dot-ico tone-${e.tipo === 'ok' ? 'ok' : e.tipo === 'bad' ? 'bad' : e.tipo === 'warn' ? 'warn' : 'sky'}" style="width:30px;height:30px">${icon(e.tipo === 'ok' ? 'checkCircle' : e.tipo === 'bad' ? 'xCircle' : e.tipo === 'warn' ? 'alert' : 'pin', 'ico-sm')}</div><div class="grow"><div class="t1" style="white-space:normal;font-weight:500">${esc(e.txt)}</div></div><div class="small muted mono">${e.hora}</div></div>`).join('')}</div>`;
}
function appChofer(h) {
  const v = veh(h.vehiculoId);
  const cobr = h.pedidos.map(id => h.entregas[id].cobro).filter(Boolean);
  return `<div class="card" style="border-radius:26px;border:8px solid #0b1f33;overflow:hidden;box-shadow:var(--shadow-lg)">
    <div style="background:linear-gradient(135deg,#0b1f33,#0c3a5c);color:#e6f3ff;padding:16px 18px">
      <div class="flex between"><div class="small" style="color:#8fb3d6">App del chofer · ${h.id}</div>${icon('signal', 'ico-sm')}</div>
      <div style="font-size:17px;font-weight:700;margin-top:6px">${esc(emp(h.choferId)?.nombre)}</div>
      <div class="small" style="color:#a9c7e4">${v.patente} · COT ${h.cot || '—'} · salida ${h.salida || '—'}</div>
      <div class="flex" style="gap:18px;margin-top:12px"><div><div style="font-size:18px;font-weight:700">${h.pedidos.filter(id => h.entregas[id].estado !== 'pendiente').length}/${h.pedidos.length}</div><div class="small" style="color:#8fb3d6">entregas</div></div><div><div style="font-size:18px;font-weight:700">${moneyK(sum(cobr.filter(c => c.medio === 'Efectivo'), c => c.importe))}</div><div class="small" style="color:#8fb3d6">efectivo</div></div><div><div style="font-size:18px;font-weight:700">${moneyK(sum(cobr.filter(c => c.medio !== 'Efectivo'), c => c.importe))}</div><div class="small" style="color:#8fb3d6">otros medios</div></div></div>
    </div>
    <div class="list" style="max-height:calc(100vh - 360px);overflow:auto">
      ${h.pedidos.map((id, i) => {
        const p = pedido(id); const c = cli(p.clienteId); const e = h.entregas[id]; const f = factura(p.facturaId);
        const st = e.estado === 'pendiente' ? '' : e.estado === 'entregado' ? badge('Entregado ' + (e.hora || ''), 'b-ok') : e.estado === 'parcial' ? badge('Parcial', 'b-warn') : badge('Rechazado', 'b-bad');
        return `<div class="li"><div class="dot-ico ${e.estado === 'pendiente' ? 'tone-sky' : e.estado === 'entregado' ? 'tone-ok' : 'tone-warn'}" style="width:30px;height:30px;font-weight:700">${i + 1}</div><div class="grow"><div class="t1">${esc(c.razon)}</div><div class="t2">${esc(c.direccion)} · ${p.calc.bultos} b · ${f ? (c.condPago ? 'Cta. cte.' : 'Cobrar ' + money(f.saldo)) : ''}</div><div class="mt-s">${st || (h.estado === 'en_ruta' && can('registrarEntrega') ? `<button class="btn xs primary" data-ent="${id}">${icon('check', 'ico-sm')} Registrar entrega</button>` : '')}</div></div></div>`;
      }).join('')}
    </div></div>`;
}
function entregaModal(hojaId, pedidoId) {
  const h = hoja(hojaId); const p = pedido(pedidoId); const c = cli(p.clienteId); const f = factura(p.facturaId);
  const env = c.envases || {};
  const st = { res: 'entregado' };
  const render = m => {
    $('.modal-b', m).innerHTML = `
      <div class="flex between" style="margin-bottom:12px"><div><div class="strong">${esc(c.razon)}</div><div class="small muted">${esc(c.direccion)} · Factura ${f.tipo} ${f.numero} · ${money(f.total)}</div></div>${c.condPago ? badge('Cuenta corriente ' + c.condPago + ' d', 'b-indigo') : badge('Contado', 'b-warn')}</div>
      <div class="seg" style="margin-bottom:14px">${[['entregado', 'Entrega total'], ['parcial', 'Entrega parcial'], ['rechazado', 'Rechazo']].map(([k, t]) => `<button class="${st.res === k ? 'on' : ''}" data-res="${k}">${t}</button>`).join('')}</div>
      ${st.res !== 'entregado' ? field('Motivo', `<select class="input" id="emM">${opt(st.res === 'rechazado' ? ['Cerrado', 'Sin dinero', 'No hizo el pedido', 'Producto dañado', 'Fuera de horario'] : ['Falta de stock en camión', 'Producto dañado', 'Cliente redujo el pedido', 'Sin espacio'])}</select>`) : ''}
      ${st.res === 'parcial' ? `<div class="mt">${table([{ h: 'Producto', f: l => esc(prod(l.prodId).nombre) }, { h: 'Pedido', cls: 'r', f: l => l.cant }, { h: 'Entregado', cls: 'r', f: l => `<input class="input sm num" type="number" min="0" max="${l.cant}" value="${l.cant}" data-ent="${l.prodId}" style="width:80px">` }], p.calc.lineas)}</div>` : ''}
      ${st.res !== 'rechazado' ? `<div class="form-grid mt">
        ${field('Cobro: medio', `<select class="input" id="emMed">${opt(['Sin cobro (cuenta corriente)', 'Efectivo', 'Transferencia', 'Cheque', 'QR / Billetera'], c.condPago ? 'Sin cobro (cuenta corriente)' : 'Efectivo')}</select>`)}
        ${field('Importe cobrado', `<input class="input num" type="number" id="emImp" value="${c.condPago ? 0 : Math.round(f.saldo)}">`)}
        ${field('Datos (banco, Nº cheque / operación)', `<input class="input" id="emDet" placeholder="Opcional">`, 'full')}
      </div>
      <div class="divider"></div><div class="strong small" style="margin-bottom:8px">${icon('recycle', 'ico-sm')} Envases vacíos retirados</div>
      <div class="form-grid c3">${DB.envases.filter(e => (env[e.id] || 0) > 0 || e.id === 'BOT1L' || e.id === 'CAJ12').map(e => field(`${e.nombre} (tiene ${env[e.id] || 0})`, `<input class="input num" type="number" min="0" data-env="${e.id}" value="${Math.max(0, env[e.id] || 0)}">`)).join('')}</div>
      <label class="check mt"><input type="checkbox" id="emFirma" checked> Firma digital del cliente y foto de entrega registradas</label>` : `<div class="note bad mt">${icon('info')}<div>Se emitirá una nota de crédito electrónica por el total y la mercadería vuelve al depósito en la rendición.</div></div>`}`;
    $$('[data-res]', m).forEach(b => b.onclick = () => { st.res = b.dataset.res; render(m); });
  };
  openModal({
    title: 'Registrar entrega · ' + p.id, body: '',
    footer: `<button class="btn" data-close>Cancelar</button><button class="btn primary" id="emOk">${icon('check', 'ico-sm')} Confirmar</button>`,
    onMount: m => {
      render(m);
      $('#emOk', m).onclick = () => {
        const motivo = $('#emM', m)?.value || '';
        let entregado = null;
        if (st.res === 'parcial') { entregado = {}; $$('[data-ent]', m).forEach(i => entregado[i.dataset.ent] = Number(i.value) || 0); }
        const envR = {}; $$('[data-env]', m).forEach(i => { const v = Number(i.value) || 0; if (v) envR[i.dataset.env] = v; });
        registrarEntrega(hojaId, pedidoId, { resultado: st.res, motivo, entregado, envasesRetirados: envR });
        const medio = $('#emMed', m)?.value; const imp = Number($('#emImp', m)?.value) || 0;
        if (st.res !== 'rechazado' && medio && !medio.startsWith('Sin') && imp > 0) {
          const saldo = factura(p.facturaId).saldo;
          const r = registrarCobro(c.id, Math.min(imp, saldo || imp), medio, { origen: 'Reparto', hojaId, empleadoId: h.choferId, facturaIds: [p.facturaId], detalle: $('#emDet', m).value });
          h.entregas[pedidoId].cobro = { medio, importe: r.importe, reciboId: r.id }; save();
        }
        h._t = 0.1;
        closeModal(); toast(st.res === 'entregado' ? 'Entrega registrada' : st.res === 'parcial' ? 'Entrega parcial registrada con nota de crédito' : 'Rechazo registrado con nota de crédito', st.res === 'entregado' ? 'ok' : 'warn');
        if (hoja(hojaId).estado === 'finalizada') toast(`${hojaId} completó todas las entregas. Pasa a rendición.`, 'ok');
        rerender();
      };
    }
  });
}

/* ================= RENDICIÓN ================= */
const RD = { hoja: null };
VIEWS.rendicion = {
  title: 'Rendición de choferes', nav: 'Rendición', sub: 'Cierre diario de dinero, mercadería y envases por camión', icon: 'coins', group: 'Logística',
  badge: () => DB.hojas.filter(h => h.estado === 'finalizada').length || '',
  render(el) {
    const pend = DB.hojas.filter(h => h.estado === 'finalizada' || h.estado === 'en_ruta');
    const rend = DB.hojas.filter(h => h.estado === 'rendida').slice(-20).reverse();
    if (!RD.hoja || !pend.find(h => h.id === RD.hoja)) RD.hoja = pend.find(h => h.estado === 'finalizada')?.id || null;
    const h = RD.hoja ? hoja(RD.hoja) : null;
    let form = '';
    if (h) {
      const esp = esperadoRendicion(h);
      const devRows = Object.entries(esp.devuelto);
      form = `<div class="card"><div class="card-h"><div class="dot-ico tone-warn">${icon('coins')}</div><div><h3>Rendición ${h.id}</h3><div class="sub">${esc(emp(h.choferId)?.nombre)} · ${veh(h.vehiculoId).patente} · regreso ${h.regreso || '—'}</div></div></div>
        <div class="card-b">
          <div class="grid g-2">
            <div>
              <h4 style="margin:0 0 10px">Dinero</h4>
              ${table([{ h: 'Concepto', f: r => r.l }, { h: 'Esperado', cls: 'r', f: r => money(r.e) }, { h: 'Rendido', cls: 'r', f: r => r.k ? `<input class="input sm num" type="number" data-real="${r.k}" value="${Math.round(r.e)}" style="width:120px">` : '<span class="muted small">acreditado en banco</span>' }, { h: 'Diferencia', cls: 'r', f: r => r.k ? `<span class="strong" data-dif="${r.k}">$ 0</span>` : '—' }], [{ l: 'Efectivo', e: esp.efectivo, k: 'efectivo' }, { l: 'Cheques', e: esp.cheques, k: 'cheques' }, { l: 'Transferencias / QR', e: esp.transferencias }, { l: 'Dejado en cuenta corriente', e: esp.ctaCte }])}
            </div>
            <div>
              <h4 style="margin:0 0 10px">Envases vacíos recibidos</h4>
              ${table([{ h: 'Envase', f: r => envase(r[0]).nombre }, { h: 'Según app', cls: 'r', f: r => r[1] }, { h: 'Contados', cls: 'r', f: r => `<input class="input sm num" type="number" data-envr="${r[0]}" value="${r[1]}" style="width:90px">` }], Object.entries(esp.envases), { empty: 'No se retiraron envases' })}
            </div>
          </div>
          <h4 style="margin:18px 0 10px">Mercadería que vuelve al depósito (rechazos y parciales)</h4>
          ${table([{ h: 'Producto', f: r => esc(prod(r[0]).nombre) }, { h: 'Según app', cls: 'r', f: r => r[1] }, { h: 'Recontado', cls: 'r', f: r => `<input class="input sm num" type="number" data-dev="${r[0]}" value="${r[1]}" style="width:90px">` }], devRows, { empty: 'Sin devoluciones: todo se entregó' })}
          ${field('Observaciones', `<input class="input" id="rdObs" placeholder="Ej: faltante justificado por cambio mal dado">`, 'mt')}
          <div id="rdNote" class="mt"></div>
          <div class="flex mt" style="justify-content:flex-end"><button class="btn primary" id="rdOk" ${h.estado !== 'finalizada' || !can('rendir') ? 'disabled' : ''}>${icon('check', 'ico-sm')} Cerrar rendición</button></div>
          ${h.estado !== 'finalizada' ? `<div class="note warn mt-s">${icon('alert')}<div>El camión todavía está en ruta: se podrá rendir cuando finalice todas las entregas.</div></div>` : ''}
        </div></div>`;
    }
    el.innerHTML = `
      <div class="grid g-4">
        ${kpi('Pendientes de rendir', DB.hojas.filter(x => x.estado === 'finalizada').length, { ico: 'coins', tone: 'warn', foot: 'Camiones que ya volvieron' })}
        ${kpi('En ruta', DB.hojas.filter(x => x.estado === 'en_ruta').length, { ico: 'truck', tone: 'teal', foot: 'Se rinden al regresar' })}
        ${kpi('Efectivo rendido 7 días', moneyK(sum(DB.hojas.filter(x => x.rendicion && x.rendicion.fecha > addDays(today(), -7)), x => x.rendicion.real.efectivo || 0)), { ico: 'cash', tone: 'sky', foot: 'Ingresado a caja central' })}
        ${kpi('Faltantes 30 días', money(sum(DB.hojas.filter(x => x.rendicion && x.rendicion.fecha > addDays(today(), -30)), x => Math.min(0, x.rendicion.dif.efectivo)) * -1), { ico: 'alert', tone: 'bad', foot: DB.hojas.filter(x => x.rendicion && x.rendicion.dif.efectivo < -0.5).length + ' rendiciones con diferencia' })}
      </div>
      <div class="grid mt" style="grid-template-columns:320px minmax(0,1fr);align-items:start">
        ${card('Hojas a rendir', pend.length ? `<div class="list">${pend.map(x => `<div class="li click ${x.id === RD.hoja ? 'sel' : ''}" data-h="${x.id}"><div class="dot-ico tone-${x.estado === 'finalizada' ? 'warn' : 'teal'}">${icon('truck')}</div><div class="grow"><div class="t1">${x.id} · ${veh(x.vehiculoId).patente}</div><div class="t2">${esc(emp(x.choferId)?.nombre)} · ${fmtDate(x.fecha)}</div></div>${estadoHojaBadge(x.estado)}</div>`).join('')}</div>` : emptyState('Nada pendiente', 'checkCircle'), { flush: true })}
        <div>${form || `<div class="card">${emptyState('Seleccioná una hoja finalizada para rendir', 'coins')}</div>`}</div>
      </div>
      ${card('Rendiciones cerradas', table([
        { h: 'Hoja', f: x => `<span class="strong">${x.id}</span><div class="small muted">${fmtDate(x.fecha)}</div>` },
        { h: 'Chofer', f: x => esc(emp(x.choferId)?.nombre) },
        { h: 'Entregas', f: x => { const e = Object.values(x.entregas); return `${e.filter(y => y.estado === 'entregado').length} ok · ${e.filter(y => y.estado === 'parcial').length} parc. · ${e.filter(y => y.estado === 'rechazado').length} rech.`; } },
        { h: 'Efectivo', cls: 'r', f: x => money(x.rendicion.real.efectivo || 0) },
        { h: 'Cheques', cls: 'r', f: x => money(x.rendicion.real.cheques || 0) },
        { h: 'Diferencia', cls: 'r', f: x => { const d = x.rendicion.dif.efectivo; return `<span class="strong ${d < -0.5 ? 'down' : d > 0.5 ? 'up' : ''}">${money(d)}</span>`; } },
        { h: 'Obs.', f: x => esc(x.rendicion.obs || '') }
      ], rend), { flush: true, cls: 'mt' })}`;
    $$('[data-h]', el).forEach(b => b.onclick = () => { RD.hoja = b.dataset.h; rerender(); });
    if (h) {
      const esp = esperadoRendicion(h);
      const upd = () => {
        let dTot = 0;
        $$('[data-real]', el).forEach(i => { const k = i.dataset.real; const d = (Number(i.value) || 0) - esp[k]; dTot += d; const s = $(`[data-dif="${k}"]`, el); s.textContent = money(d); s.className = 'strong ' + (d < -0.5 ? 'down' : d > 0.5 ? 'up' : ''); });
        $('#rdNote', el).innerHTML = Math.abs(dTot) > 0.5 ? `<div class="note ${dTot < 0 ? 'bad' : 'warn'}">${icon('alert')}<div>${dTot < 0 ? 'Faltante' : 'Sobrante'} de <b>${money(Math.abs(dTot))}</b>. ${dTot < 0 ? 'Se registrará a cargo del chofer.' : 'Se registrará como sobrante en caja.'}</div></div>` : `<div class="note ok">${icon('checkCircle')}<div>La rendición cuadra con lo registrado en la app.</div></div>`;
      };
      $$('[data-real]', el).forEach(i => i.oninput = upd); upd();
      const ok = $('#rdOk', el);
      if (ok) ok.onclick = () => {
        const real = { efectivo: Number($('[data-real="efectivo"]', el).value) || 0, cheques: Number($('[data-real="cheques"]', el).value) || 0, devuelto: {}, envases: {} };
        $$('[data-dev]', el).forEach(i => real.devuelto[i.dataset.dev] = Number(i.value) || 0);
        $$('[data-envr]', el).forEach(i => real.envases[i.dataset.envr] = Number(i.value) || 0);
        try { rendirHoja(h.id, real, $('#rdObs', el).value); } catch (e) { return toast(e.message, 'bad'); }
        toast(`Rendición ${h.id} cerrada. Stock y envases reingresados al depósito.`); RD.hoja = null; rerender();
      };
    }
  }
};

/* ================= RUTAS Y FLOTA ================= */
const RT = { tab: 'plan', ruta: 'RN', dia: 'Todos' };
VIEWS.rutas = {
  title: 'Rutas y flota', sub: 'Planificación de zonas, secuencia de visita, vehículos y personal', icon: 'route', group: 'Logística',
  render(el) {
    const tabs = [['plan', 'Planificación de rutas'], ['flota', 'Flota'], ['personal', 'Personal']];
    let body = '';
    if (RT.tab === 'plan') {
      const r = ruta(RT.ruta);
      let cs = DB.clientes.filter(c => c.rutaId === RT.ruta);
      if (RT.dia !== 'Todos') cs = cs.filter(c => c.diasVisita.includes(RT.dia));
      cs.sort((a, b) => a.secuencia - b.secuencia);
      const km = distanciaRuta(cs.map(c => c.id));
      let s = `<svg class="map-svg" viewBox="${vbCiudad()}">${cityMapBase(vbCiudad())}`;
      DB.clientes.filter(c => c.rutaId !== RT.ruta).forEach(c => s += clientPin(c, '#94a3b8', { size: 5 }));
      s += `<polyline points="${[DB.config.deposito, ...cs, DB.config.deposito].map(p => p.x + ',' + p.y).join(' ')}" fill="none" stroke="${r.color}" stroke-width="4" stroke-linejoin="round" opacity=".8"/>`;
      cs.forEach((c, i) => s += `<g class="pin" data-cli="${c.id}" transform="translate(${c.x},${c.y})"><circle r="11" fill="${r.color}" stroke="#fff" stroke-width="2.5"/><text y="4" text-anchor="middle" style="fill:#fff;font-size:10.5px;font-weight:700">${i + 1}</text><title>${esc(c.razon)}</title></g>`);
      s += depotPin() + '</svg>';
      body = `<div class="card-h" style="flex-wrap:wrap"><div class="seg">${DB.rutas.filter(x => x.tipo === 'Preventa').map(x => `<button class="${x.id === RT.ruta ? 'on' : ''}" data-ruta="${x.id}">Ruta ${x.nombre}</button>`).join('')}</div><div class="seg">${['Todos', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'].map(d => `<button class="${d === RT.dia ? 'on' : ''}" data-dia="${d}">${d}</button>`).join('')}</div><div class="right">${can('editarRutas') ? '' : '<!--'}<button class="btn sm teal" id="rtOpt">${icon('sparkles', 'ico-sm')} Optimizar secuencia</button>${can('editarRutas') ? '' : '-->'}</div></div>
        <div class="grid" style="grid-template-columns:minmax(0,1fr) 340px;gap:0">
          <div class="map-wrap" style="border-radius:0">${s}</div>
          <div style="border-left:1px solid var(--line)">
            <div class="card-b"><div class="grid g-2" style="gap:10px"><div><div class="small muted">Clientes</div><div class="strong" style="font-size:18px">${cs.length}</div></div><div><div class="small muted">Recorrido estimado</div><div class="strong" style="font-size:18px">${num(km)} km</div></div><div><div class="small muted">Preventista</div><div class="strong">${esc(emp(r.empleadoId).nombre)}</div></div><div><div class="small muted">Camión habitual</div><div class="strong">${veh(r.vehiculoId).patente}</div></div></div></div>
            <div class="list" style="max-height:440px;overflow:auto;border-top:1px solid var(--line)">${cs.map((c, i) => `<div class="li"><div class="dot-ico" style="width:26px;height:26px;background:${r.color}22;color:${r.color};font-weight:700;font-size:12px">${i + 1}</div><div class="grow"><div class="t1">${esc(c.razon)}</div><div class="t2">${c.diasVisita.join('/')} · ${esc(c.horario)}</div></div><select class="input sm" data-mover="${c.id}" style="width:auto" ${can('editarRutas') ? '' : 'disabled'}>${opt(DB.rutas.filter(x => x.tipo === 'Preventa'), c.rutaId, x => [x.id, x.nombre])}</select></div>`).join('')}</div>
          </div>
        </div>`;
    } else if (RT.tab === 'flota') {
      body = table([
        { h: 'Vehículo', f: v => `<div class="flex"><div class="dot-ico tone-sky">${icon('truck')}</div><div><span class="strong">${v.patente}</span><div class="small muted">${esc(v.modelo)}</div></div></div>` },
        { h: 'Capacidad', f: v => `${v.capBultos} bultos<div class="small muted">${num(v.capKg)} kg</div>` },
        { h: 'Chofer / ayudante', f: v => `${esc(emp(v.choferId)?.nombre || '—')}<div class="small muted">${esc(emp(v.ayudanteId)?.nombre || 'Sin ayudante')}</div>` },
        { h: 'Kilometraje', cls: 'r', f: v => num(v.km) + ' km' },
        { h: 'Próx. service', cls: 'r', f: v => { const prox = Math.ceil(v.km / 15000) * 15000; return `${num(prox)} km<div class="small ${prox - v.km < 2000 ? 'down' : 'muted'}">faltan ${num(prox - v.km)}</div>`; } },
        { h: 'VTV', f: v => `${fmtDate(v.vtv)}${diffDays(v.vtv, today()) < 30 ? ' ' + badge('Vence pronto', 'b-warn') : ''}` },
        { h: 'Seguro', f: v => fmtDate(v.seguro) },
        { h: 'GPS', f: v => `<span class="mono">${v.gpsId}</span> ${badge('En línea', 'b-ok')}${puedeVer('gps') ? `<div><a href="#/gps" class="small">Ver en Seguimiento GPS</a></div>` : ''}` },
        { h: 'Uso 30 días', cls: 'r', f: v => { const hs = DB.hojas.filter(h => h.vehiculoId === v.id && h.fecha > addDays(today(), -30)); return `${hs.length} viajes<div class="small muted">${num(sum(hs, h => h.km))} km</div>`; } }
      ], DB.vehiculos);
    } else {
      body = table([
        { h: 'Nombre', f: e => `<div class="flex">${avatar(e.nombre, e.color || '#64748b', 32)}<span class="strong">${esc(e.nombre)}</span></div>` },
        { h: 'Rol', f: e => badge(e.rol, e.rol === 'Preventista' ? 'b-sky' : e.rol === 'Chofer' ? 'b-teal' : e.rol === 'Repositor' ? 'b-indigo' : 'b-gray', true) },
        { h: 'Teléfono', f: e => esc(e.tel) },
        { h: 'Asignación', f: e => { const r = DB.rutas.find(x => x.empleadoId === e.id); const v = DB.vehiculos.find(x => x.choferId === e.id || x.ayudanteId === e.id); return r ? 'Ruta ' + r.nombre : v ? v.patente : '—'; } },
        { h: 'Actividad 30 días', f: e => {
          if (e.rol === 'Preventista') { const ps = DB.pedidos.filter(p => p.preventistaId === e.id && p.fecha > addDays(today(), -30)); return `${ps.length} pedidos · ${moneyK(sum(ps, p => p.calc.neto))}`; }
          if (e.rol === 'Chofer') { const hs = DB.hojas.filter(h => h.choferId === e.id && h.fecha > addDays(today(), -30)); return `${hs.length} hojas · ${sum(hs, h => h.pedidos.length)} entregas`; }
          if (e.rol === 'Repositor') return `${DB.visitas.filter(v => v.repositorId === e.id).length} visitas`;
          return '—';
        } }
      ], DB.empleados);
    }
    el.innerHTML = `<div class="card"><div class="pill-tabs">${tabs.map(([k, t]) => `<button class="${RT.tab === k ? 'on' : ''}" data-tab="${k}">${t}</button>`).join('')}</div><div class="card-b flush">${body}</div></div>
      ${RT.tab === 'plan' ? `<div class="grid g-4 mt">${DB.rutas.filter(x => x.tipo === 'Preventa').map(r => { const cs = DB.clientes.filter(c => c.rutaId === r.id); return card(`Ruta ${r.nombre}`, `${['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'].map(d => { const n = cs.filter(c => c.diasVisita.includes(d)).length; return `<div class="hbar-row" style="grid-template-columns:40px 1fr 30px"><div class="lbl">${d}</div><div class="bar lg"><i style="width:${n / 16 * 100}%;background:${r.color}"></i></div><div class="small strong" style="text-align:right">${n}</div></div>`; }).join('')}`, { sub: `${cs.length} clientes · visitas por día`, right: `<span class="badge plain" style="background:${r.color}22;color:${r.color}">${esc(emp(r.empleadoId).nombre)}</span>` }); }).join('')}</div>` : ''}`;
    $$('[data-tab]', el).forEach(b => b.onclick = () => { RT.tab = b.dataset.tab; rerender(); });
    $$('[data-ruta]', el).forEach(b => b.onclick = () => { RT.ruta = b.dataset.ruta; rerender(); });
    $$('[data-dia]', el).forEach(b => b.onclick = () => { RT.dia = b.dataset.dia; rerender(); });
    $$('[data-mover]', el).forEach(s => s.onchange = () => { const c = cli(s.dataset.mover); c.rutaId = s.value; c.secuencia = 999; ordenarRuta(DB.clientes.filter(x => x.rutaId === s.value).map(x => x.id)).forEach((id, i) => cli(id).secuencia = i + 1); save(); toast(`${c.razon} pasó a la ruta ${ruta(s.value).nombre}`); rerender(); });
    $$('.pin', el).forEach(p => p.onclick = () => fichaCliente(p.dataset.cli));
    const o = $('#rtOpt', el); if (o) o.onclick = () => {
      const ids = DB.clientes.filter(c => c.rutaId === RT.ruta).map(c => c.id);
      const antes = distanciaRuta(ids.slice().sort((a, b) => cli(a).secuencia - cli(b).secuencia));
      ordenarRuta(ids).forEach((id, i) => cli(id).secuencia = i + 1);
      const despues = distanciaRuta(ids.slice().sort((a, b) => cli(a).secuencia - cli(b).secuencia));
      save(); toast(`Secuencia optimizada: ${num(antes)} → ${num(despues)} km`); rerender();
    };
  }
};
