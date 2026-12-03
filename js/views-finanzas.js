/* ==========================================================
   Vistas de finanzas: facturación, cobranzas, cuentas corrientes,
   caja y bancos
   ========================================================== */

/* ================= FACTURACIÓN ================= */
const FC = { tab: 'facturas', q: '', desde: null, tipo: '' };
VIEWS.facturacion = {
  title: 'Facturación', sub: 'Comprobantes electrónicos, notas de crédito e impuestos', icon: 'invoice', group: 'Finanzas',
  render(el) {
    if (!FC.desde) FC.desde = addDays(today(), -7);
    const hoy = today();
    const ini = hoy.slice(0, 8) + '01';
    const fm = DB.facturas.filter(f => f.fecha >= ini); const nm = DB.notas.filter(n => n.fecha >= ini);
    let rows = FC.tab === 'facturas' ? DB.facturas.filter(f => f.fecha >= FC.desde) : DB.notas.filter(n => n.fecha >= FC.desde);
    if (FC.tipo) rows = rows.filter(f => f.tipo === FC.tipo);
    if (FC.q) { const q = FC.q.toLowerCase(); rows = rows.filter(f => (f.numero + cli(f.clienteId).razon + cli(f.clienteId).cuit).toLowerCase().includes(q)); }
    rows = rows.slice().reverse();
    el.innerHTML = `
      <div class="grid g-5">
        ${kpi('Facturado en el mes', moneyK(sum(fm, f => f.total)), { ico: 'invoice', tone: 'sky', foot: `${fm.length} comprobantes` })}
        ${kpi('IVA débito fiscal', moneyK(sum(fm, f => f.iva) - sum(nm, n => n.iva)), { ico: 'bank', tone: 'indigo', foot: `Alícuota ${DB.config.impuestos.iva}%` })}
        ${kpi('Impuestos internos', moneyK(sum(fm, f => f.internos) - sum(nm, n => n.internos)), { ico: 'percent', tone: 'violet', foot: 'Cervezas, gaseosas, energizantes' })}
        ${kpi('Percepciones IIBB', moneyK(sum(fm, f => f.percep) - sum(nm, n => n.percep)), { ico: 'shield', tone: 'teal', foot: 'A declarar como agente' })}
        ${kpi('Notas de crédito', moneyK(sum(nm, n => n.total)), { ico: 'refresh', tone: 'warn', foot: `${nm.length} por rechazos y parciales` })}
      </div>
      <div class="card mt">
        <div class="pill-tabs"><button class="${FC.tab === 'facturas' ? 'on' : ''}" data-tab="facturas">Facturas</button><button class="${FC.tab === 'nc' ? 'on' : ''}" data-tab="nc">Notas de crédito</button><button class="${FC.tab === 'libro' ? 'on' : ''}" data-tab="libro">Libro IVA ventas</button></div>
        ${FC.tab === 'libro' ? libroIVA() : `
        <div class="card-h" style="flex-wrap:wrap">
          <div class="search-box"><span class="s-ico">${icon('search', 'ico-sm')}</span><input class="input sm" id="fcQ" placeholder="Número, cliente o CUIT" value="${esc(FC.q)}" style="width:250px"></div>
          <select class="input sm" id="fcTipo" style="width:auto"><option value="">A y B</option>${opt([['A', 'Tipo A'], ['B', 'Tipo B']], FC.tipo, x => x)}</select>
          <select class="input sm" id="fcDesde" style="width:auto">${opt([[hoy, 'Hoy'], [addDays(hoy, -7), 'Últimos 7 días'], [addDays(hoy, -30), 'Últimos 30 días'], ['2000-01-01', 'Todo']], FC.desde, x => x)}</select>
          <div class="right"><span class="small muted">${rows.length} comprobantes · ${money(sum(rows, f => f.total))}</span><button class="btn sm" id="fcCsv">${icon('download', 'ico-sm')} Exportar</button></div>
        </div>
        <div class="card-b flush">${FC.tab === 'facturas' ? table([
          { h: 'Comprobante', f: f => `<span class="badge plain b-indigo" style="margin-right:6px">${f.tipo}</span><span class="mono strong">${f.numero}</span><div class="small muted">${fmtDate(f.fecha)} · CAE ${f.cae}</div>` },
          { h: 'Cliente', f: f => `${esc(cli(f.clienteId).razon)}<div class="small muted">${cli(f.clienteId).cuit}</div>` },
          { h: 'Neto', cls: 'r', f: f => money(f.neto) },
          { h: 'IVA', cls: 'r', f: f => money(f.iva) },
          { h: 'Int. + Perc.', cls: 'r', f: f => money(f.internos + f.percep) },
          { h: 'Total', cls: 'r', f: f => `<span class="strong">${money(f.total)}</span>` },
          { h: 'Saldo', cls: 'r', f: f => f.saldo > 0.5 ? money(f.saldo) : '<span class="muted">—</span>' },
          { h: 'Vence', f: f => fmtDate(f.vto) },
          { h: 'Estado', f: f => estadoFacturaBadge(f) }
        ], rows, { onRow: f => verFactura(f.id), maxH: 620 }) : table([
          { h: 'Nota de crédito', f: n => `<span class="badge plain b-indigo" style="margin-right:6px">${n.tipo}</span><span class="mono strong">${n.numero}</span><div class="small muted">${fmtDate(n.fecha)}</div>` },
          { h: 'Cliente', f: n => esc(cli(n.clienteId).razon) },
          { h: 'Factura asociada', f: n => `<span class="mono">${factura(n.facturaId).numero}</span>` },
          { h: 'Motivo', f: n => esc(n.motivo) },
          { h: 'Total', cls: 'r', f: n => `<span class="strong">${money(n.total)}</span>` }
        ], rows, { maxH: 620 })}</div>`}
      </div>
      <div class="note mt">${icon('info')}<div>Los CAE son simulados. En producción la autorización se obtiene del web service de factura electrónica de ARCA (WSFE) con certificado digital, y se maneja una cola de contingencia si el servicio no responde.</div></div>`;
    $$('[data-tab]', el).forEach(b => b.onclick = () => { FC.tab = b.dataset.tab; rerender(); });
    const q = $('#fcQ', el); if (q) q.oninput = () => { FC.q = q.value; clearTimeout(q._t); q._t = setTimeout(() => { rerender(); const n = $('#fcQ'); n.focus(); n.setSelectionRange(n.value.length, n.value.length); }, 300); };
    const t = $('#fcTipo', el); if (t) t.onchange = () => { FC.tipo = t.value; rerender(); };
    const d = $('#fcDesde', el); if (d) d.onchange = () => { FC.desde = d.value; rerender(); };
    const c = $('#fcCsv', el); if (c) c.onclick = () => downloadFile('comprobantes.csv', toCSV(rows, [{ h: 'Tipo', v: f => f.tipo }, { h: 'Número', v: f => f.numero }, { h: 'Fecha', v: f => f.fecha }, { h: 'Cliente', v: f => cli(f.clienteId).razon }, { h: 'CUIT', v: f => cli(f.clienteId).cuit }, { h: 'Neto', v: f => f.neto }, { h: 'IVA', v: f => f.iva }, { h: 'Internos', v: f => f.internos }, { h: 'Percepción', v: f => f.percep }, { h: 'Total', v: f => f.total }]), 'text/csv');
  }
};
function libroIVA() {
  const hoy = today(); const ini = hoy.slice(0, 8) + '01';
  const dias = {};
  DB.facturas.filter(f => f.fecha >= ini).forEach(f => { const k = f.fecha; dias[k] = dias[k] || { fecha: k, a: 0, b: 0, neto: 0, iva: 0, int: 0, per: 0, total: 0 }; dias[k][f.tipo === 'A' ? 'a' : 'b']++; dias[k].neto += f.neto; dias[k].iva += f.iva; dias[k].int += f.internos; dias[k].per += f.percep; dias[k].total += f.total; });
  DB.notas.filter(n => n.fecha >= ini).forEach(n => { const k = n.fecha; dias[k] = dias[k] || { fecha: k, a: 0, b: 0, neto: 0, iva: 0, int: 0, per: 0, total: 0 }; dias[k].neto -= n.neto; dias[k].iva -= n.iva; dias[k].int -= n.internos; dias[k].per -= n.percep; dias[k].total -= n.total; });
  const rows = Object.values(dias).sort((a, b) => a.fecha.localeCompare(b.fecha));
  return `<div class="card-b flush">${table([{ h: 'Fecha', f: r => fmtDate(r.fecha) }, { h: 'Fact. A', cls: 'r', f: r => r.a }, { h: 'Fact. B', cls: 'r', f: r => r.b }, { h: 'Neto gravado', cls: 'r', f: r => money(r.neto) }, { h: 'IVA 21%', cls: 'r', f: r => money(r.iva) }, { h: 'Internos', cls: 'r', f: r => money(r.int) }, { h: 'Perc. IIBB', cls: 'r', f: r => money(r.per) }, { h: 'Total', cls: 'r', f: r => `<span class="strong">${money(r.total)}</span>` }], rows, { foot: [{ v: 'Total del mes' }, { v: sum(rows, r => r.a), cls: 'r' }, { v: sum(rows, r => r.b), cls: 'r' }, { v: money(sum(rows, r => r.neto)), cls: 'r' }, { v: money(sum(rows, r => r.iva)), cls: 'r' }, { v: money(sum(rows, r => r.int)), cls: 'r' }, { v: money(sum(rows, r => r.per)), cls: 'r' }, { v: money(sum(rows, r => r.total)), cls: 'r' }] })}</div>`;
}
function qrSvg(seed) {
  const r = mulberry32(Array.from(String(seed)).reduce((a, c) => a * 31 + c.charCodeAt(0) | 0, 7));
  let s = '<svg class="qr" viewBox="0 0 21 21"><rect width="21" height="21" fill="#fff"/>';
  for (let y = 0; y < 21; y++) for (let x = 0; x < 21; x++) {
    const finder = (x < 7 && y < 7) || (x > 13 && y < 7) || (x < 7 && y > 13);
    if (finder) { const fx = x > 13 ? x - 14 : x, fy = y > 13 ? y - 14 : y; if (fx === 0 || fx === 6 || fy === 0 || fy === 6 || (fx > 1 && fx < 5 && fy > 1 && fy < 5)) s += `<rect x="${x}" y="${y}" width="1" height="1" fill="#0b1f33"/>`; }
    else if (r() < .48) s += `<rect x="${x}" y="${y}" width="1" height="1" fill="#0b1f33"/>`;
  }
  return s + '</svg>';
}
function verFactura(id) {
  const f = factura(id); const c = cli(f.clienteId); const e = DB.config.empresa;
  const ncs = f.notas.map(nid => DB.notas.find(n => n.id === nid));
  const recs = DB.recibos.filter(r => r.imputaciones.some(i => i.facturaId === id));
  openModal({
    title: `Factura ${f.tipo} ${f.numero}`, size: 'wide',
    body: `<div class="invoice">
      <div class="inv-head">
        <div class="inv-cell"><div class="flex" style="gap:10px;align-items:flex-start">${logoHTML(44) || ''}<div><div style="font-size:17px;font-weight:700;color:var(--primary-2)">${esc(nombreNegocio())}</div><div class="small">${esc(e.nombre)}</div><div class="small muted">${esc(e.domicilio)}${e.localidad ? ', ' + esc(e.localidad) : ''}${e.provincia ? ' (' + esc(e.provincia) + ')' : ''}</div><div class="small muted">${e.telefono ? 'Tel. ' + esc(e.telefono) : ''}${e.email ? ' · ' + esc(e.email) : ''}</div><div class="small muted">IVA ${esc(e.condIva)}</div></div></div></div>
        <div class="inv-letter">${f.tipo}<small>COD. ${f.tipo === 'A' ? '01' : '06'}</small></div>
        <div class="inv-cell"><div class="strong">FACTURA Nº ${f.numero}</div><div class="small">Fecha: ${fmtDate(f.fecha)}</div><div class="small muted">CUIT ${e.cuit} · IIBB ${e.iibb}</div><div class="small muted">Inicio de actividades ${fmtDate(e.inicioAct)}</div></div>
      </div>
      <div class="grid g-2 mt" style="gap:10px">
        <div><div class="small muted">Cliente</div><div class="strong">${esc(c.razon)}</div><div class="small">${esc(c.direccion)}</div></div>
        <div><div class="small muted">CUIT / Condición</div><div class="strong">${c.cuit}</div><div class="small">${esc(c.condIva)} · ${c.condPago ? 'Cuenta corriente ' + c.condPago + ' días (vence ' + fmtDate(f.vto) + ')' : 'Contado'}</div></div>
      </div>
      <div class="mt">${table([
        { h: 'Código', f: l => `<span class="mono">${l.prodId}</span>` }, { h: 'Descripción', f: l => esc(prod(l.prodId).nombre) }, { h: 'Cant.', cls: 'r', f: l => l.cant },
        { h: 'P. unit.', cls: 'r', f: l => money2(l.precio) }, { h: 'Bonif.', cls: 'r', f: l => l.desc ? num(l.desc) + '%' : '' }, { h: 'Subtotal', cls: 'r', f: l => money2(l.neto) }
      ], f.lineas.concat((f.bonifs || []).map(b => ({ prodId: b.prodId, cant: b.cant, precio: precioLista(prod(b.prodId), c), desc: 100, neto: 0 }))))}</div>
      <div class="inv-foot">
        <div class="flex" style="gap:14px;align-items:flex-end">${qrSvg(f.cae)}<div class="small"><div><b>CAE:</b> <span class="mono">${f.cae}</span></div><div><b>Vto. CAE:</b> ${fmtDate(f.vtoCae)}</div><div class="muted">Comprobante autorizado (simulación)</div>${f.hojaId ? `<div class="muted">Hoja de ruta ${f.hojaId} · Pedido ${f.pedidoId}</div>` : ''}</div></div>
        <div class="totals" style="min-width:280px">
          <div class="row"><span class="muted">Neto gravado</span><span>${money2(f.neto)}</span></div>
          <div class="row"><span class="muted">Impuestos internos</span><span>${money2(f.internos)}</span></div>
          <div class="row"><span class="muted">IVA ${DB.config.impuestos.iva}%</span><span>${money2(f.iva)}</span></div>
          ${f.percep ? `<div class="row"><span class="muted">Percepción IIBB</span><span>${money2(f.percep)}</span></div>` : ''}
          <div class="row grand"><span>Total</span><span>${money2(f.total)}</span></div>
          <div class="small muted">Importes en pesos argentinos (ARS)</div>
          ${f.tipo === 'B' ? `<div class="small muted">Régimen de transparencia fiscal al consumidor: IVA contenido ${money2(f.iva)} · Otros impuestos nacionales indirectos ${money2(f.internos)}</div>` : ''}
        </div>
      </div>
      ${ncs.length || recs.length ? `<div class="divider"></div><div class="grid g-2">
        <div><div class="strong small" style="margin-bottom:6px">Notas de crédito</div>${ncs.length ? ncs.map(n => `<div class="info-row"><span>${n.numero} · ${esc(n.motivo)}</span><span class="strong">−${money(n.total)}</span></div>`).join('') : '<div class="small muted">—</div>'}</div>
        <div><div class="strong small" style="margin-bottom:6px">Cobros imputados</div>${recs.length ? recs.map(r => `<div class="info-row"><span>${fmtDate(r.fecha)} · Recibo ${r.numero} · ${r.medio}</span><span class="strong">${money(r.imputaciones.find(i => i.facturaId === id).importe)}</span></div>`).join('') : '<div class="small muted">—</div>'}</div>
      </div>` : ''}
      <div class="flex between mt"><span class="small muted">Saldo pendiente</span><span class="strong" style="font-size:16px">${money(f.saldo)}</span></div>
    </div>`,
    footer: `<button class="btn" onclick="window.print()">${icon('print', 'ico-sm')} Imprimir</button>${f.saldo > 0.5 && can('emitirNC') ? `<button class="btn" id="vfNc">${icon('refresh', 'ico-sm')} Nota de crédito</button>` : ''}${f.saldo > 0.5 && can('cobrar') ? `<button class="btn primary" id="vfCob">${icon('wallet', 'ico-sm')} Registrar cobro</button>` : ''}<button class="btn" data-close>Cerrar</button>`,
    onMount: m => {
      const cb = $('#vfCob', m); if (cb) cb.onclick = () => cobroModal(c.id, [f.id]);
      const nb = $('#vfNc', m); if (nb) nb.onclick = () => ncModal(f.id);
    }
  });
}
function ncModal(fid) {
  const f = factura(fid);
  openModal({
    title: `Nota de crédito sobre ${f.numero}`,
    body: `${field('Motivo', `<select class="input" id="ncMot">${opt(['Devolución de mercadería', 'Producto vencido', 'Diferencia de precio', 'Bonificación comercial', 'Error de facturación'])}</select>`)}
      <div class="mt">${table([{ h: 'Producto', f: l => esc(prod(l.prodId).nombre) }, { h: 'Facturado', cls: 'r', f: l => l.cant }, { h: 'A acreditar', cls: 'r', f: l => `<input class="input sm num" type="number" min="0" max="${l.cant}" value="0" data-nc="${l.prodId}" style="width:80px">` }], f.lineas)}</div>`,
    footer: `<button class="btn" data-close>Cancelar</button><button class="btn primary" id="ncOk">Emitir nota de crédito</button>`,
    onMount: m => $('#ncOk', m).onclick = () => {
      const ls = [];
      $$('[data-nc]', m).forEach(i => { const n = Number(i.value) || 0; if (n > 0) { const l = f.lineas.find(x => x.prodId === i.dataset.nc); const k = Math.min(n, l.cant) / l.cant; ls.push({ prodId: l.prodId, cant: Math.min(n, l.cant), precio: l.precio, desc: l.desc, neto: round2(l.neto * k), internos: round2(l.internos * k) }); } });
      if (!ls.length) return toast('Indicá al menos una cantidad', 'bad');
      const nc = emitirNC(f, ls, $('#ncMot', m).value); save();
      closeModal(); toast(`Nota de crédito ${nc.numero} emitida por ${money(nc.total)}`); rerender();
    }
  });
}

/* ================= COBRANZAS ================= */
const CB = { tab: 'ctas', q: '', filtro: 'deuda' };
VIEWS.cobranzas = {
  title: 'Cobranzas y cuentas corrientes', nav: 'Cobranzas', sub: 'Saldos, antigüedad de deuda, recibos, caja y cheques', icon: 'wallet', group: 'Finanzas',
  render(el) {
    const hoy = today();
    const saldo = sum(DB.facturas, f => f.saldo);
    const ag = { 'a vencer': 0, '0-7': 0, '8-15': 0, '16-30': 0, '+30': 0 };
    DB.clientes.forEach(c => Object.entries(aging(c.id)).forEach(([k, v]) => ag[k] += v));
    const cobr30 = sum(DB.recibos.filter(r => r.fecha > addDays(hoy, -30)), r => r.importe);
    const vtas30 = ventasEntre(addDays(hoy, -29), hoy).total;
    const dso = vtas30 ? saldo / (vtas30 / 30) : 0;
    const tabs = [['ctas', 'Cuentas corrientes'], ['recibos', 'Recibos'], ['caja', 'Caja y bancos'], ['cheques', 'Cartera de cheques']];
    let body = '';
    if (CB.tab === 'ctas') {
      let rows = DB.clientes.map(c => ({ c, s: saldoCliente(c.id), a: aging(c.id), mora: diasMoraMax(c.id) }));
      if (CB.filtro === 'deuda') rows = rows.filter(r => r.s > 0.5);
      if (CB.filtro === 'vencida') rows = rows.filter(r => r.mora > 0);
      if (CB.q) rows = rows.filter(r => r.c.razon.toLowerCase().includes(CB.q.toLowerCase()));
      rows.sort((a, b) => b.mora - a.mora || b.s - a.s);
      body = `<div class="card-h" style="flex-wrap:wrap"><div class="search-box"><span class="s-ico">${icon('search', 'ico-sm')}</span><input class="input sm" id="cbQ" placeholder="Buscar cliente" value="${esc(CB.q)}" style="width:240px"></div><div class="seg">${[['deuda', 'Con saldo'], ['vencida', 'Con deuda vencida'], ['todos', 'Todos']].map(([k, t]) => `<button class="${CB.filtro === k ? 'on' : ''}" data-f="${k}">${t}</button>`).join('')}</div><div class="right"><button class="btn sm" id="cbCsv">${icon('download', 'ico-sm')} Exportar</button></div></div>` +
        table([
          { h: 'Cliente', f: r => `<span class="strong">${esc(r.c.razon)}</span><div class="small muted">${r.c.condPago ? r.c.condPago + ' días' : 'Contado'} · límite ${r.c.limite ? moneyK(r.c.limite) : '—'}</div>` },
          { h: 'A vencer', cls: 'r', f: r => r.a['a vencer'] ? money(r.a['a vencer']) : '<span class="muted">—</span>' },
          { h: '0-7 d', cls: 'r', f: r => r.a['0-7'] ? money(r.a['0-7']) : '<span class="muted">—</span>' },
          { h: '8-15 d', cls: 'r', f: r => r.a['8-15'] ? `<span class="strong" style="color:#d97706">${money(r.a['8-15'])}</span>` : '<span class="muted">—</span>' },
          { h: '16-30 d', cls: 'r', f: r => r.a['16-30'] ? `<span class="strong down">${money(r.a['16-30'])}</span>` : '<span class="muted">—</span>' },
          { h: '+30 d', cls: 'r', f: r => r.a['+30'] ? `<span class="strong down">${money(r.a['+30'])}</span>` : '<span class="muted">—</span>' },
          { h: 'Saldo', cls: 'r', f: r => `<span class="strong">${money(r.s)}</span>` },
          { h: 'Uso del crédito', f: r => r.c.limite ? `<div style="width:110px">${progress(r.s, r.c.limite, r.s > r.c.limite ? 'bad' : r.s > r.c.limite * .8 ? 'warn' : '')}</div>` : '<span class="muted small">Contado</span>' },
          { h: '', cls: 'r', f: r => can('cobrar') ? `<button class="btn xs primary" data-cob="${r.c.id}">Cobrar</button>` : '' }
        ], rows, { onRow: r => fichaCliente(r.c.id), maxH: 560, foot: [{ v: 'Total' }, { v: money(sum(rows, r => r.a['a vencer'])), cls: 'r' }, { v: money(sum(rows, r => r.a['0-7'])), cls: 'r' }, { v: money(sum(rows, r => r.a['8-15'])), cls: 'r' }, { v: money(sum(rows, r => r.a['16-30'])), cls: 'r' }, { v: money(sum(rows, r => r.a['+30'])), cls: 'r' }, { v: money(sum(rows, r => r.s)), cls: 'r' }, {}, {}] });
    } else if (CB.tab === 'recibos') {
      const rs = DB.recibos.slice(-150).reverse();
      body = table([
        { h: 'Recibo', f: r => `<span class="mono strong">${r.numero}</span><div class="small muted">${fmtDate(r.fecha)} ${r.hora || ''}</div>` },
        { h: 'Cliente', f: r => esc(cli(r.clienteId).razon) },
        { h: 'Medio', f: r => badge(r.medio, r.medio === 'Efectivo' ? 'b-ok' : r.medio.includes('heq') ? 'b-indigo' : 'b-sky', true) },
        { h: 'Origen', f: r => `${r.origen}${r.empleadoId ? `<div class="small muted">${esc(emp(r.empleadoId)?.nombre)}</div>` : ''}` },
        { h: 'Imputado a', f: r => r.imputaciones.map(i => `<span class="mono small">${factura(i.facturaId)?.numero}</span>`).join('<br>') || '<span class="muted">A cuenta</span>' },
        { h: 'Importe', cls: 'r', f: r => `<span class="strong">${money(r.importe)}</span>` }
      ], rs, { maxH: 620 });
    } else if (CB.tab === 'caja') {
      const movs = DB.caja.slice(-60).reverse();
      const efectivo = sum(DB.caja.filter(m => m.medio === 'Efectivo'), m => m.ingreso - m.egreso);
      const transf = sum(DB.recibos.filter(r => ['Transferencia', 'QR / Billetera'].includes(r.medio)), r => r.importe);
      body = `<div class="card-b"><div class="grid g-3">${kpi('Caja central (efectivo)', moneyK(efectivo), { ico: 'cash', tone: 'teal', foot: 'Rendiciones y cobros de oficina' })}${kpi('Bancos (transferencias y QR)', moneyK(transf), { ico: 'bank', tone: 'sky', foot: 'Acreditaciones registradas en recibos' })}${kpi('Faltantes de choferes', money(sum(DB.caja, m => m.faltante || 0)), { ico: 'alert', tone: 'bad', foot: 'A descontar o justificar' })}</div>
        <div class="note mt">${icon('info')}<div>La apertura, el arqueo y el cierre diario se hacen en <b>Finanzas → Caja</b>.</div><button class="btn sm primary" style="margin-left:auto" onclick="go('caja')">Ir a la caja de hoy</button></div><div class="flex mt">${can('movimientosCaja') ? '' : '<!--'}<button class="btn sm" id="cjEg">${icon('minus', 'ico-sm')} Registrar egreso</button><button class="btn sm" id="cjDep">${icon('bank', 'ico-sm')} Depositar efectivo en banco</button>${can('movimientosCaja') ? '' : '-->'}</div></div>` +
        table([{ h: 'Fecha', f: m => fmtDate(m.fecha) }, { h: 'Concepto', f: m => esc(m.concepto) }, { h: 'Medio', f: m => badge(m.medio, m.medio === 'Faltante' ? 'b-bad' : 'b-gray', true) }, { h: 'Ingreso', cls: 'r', f: m => m.ingreso ? `<span class="up strong">${money(m.ingreso)}</span>` : '' }, { h: 'Egreso', cls: 'r', f: m => m.egreso ? `<span class="down strong">${money(m.egreso)}</span>` : m.faltante ? `<span class="down">${money(m.faltante)}</span>` : '' }], movs, { maxH: 480 });
    } else {
      const ch = DB.recibos.filter(r => r.medio === 'Cheque' || r.medio === 'E-cheq').slice(-60).reverse().map((r, i) => ({ r, nro: String(10000000 + (Math.abs(r.id.split('').reduce((a, c) => a * 31 + c.charCodeAt(0) | 0, 3)) % 89999999)), banco: ['Banco Nación', 'Banco Provincia', 'Banco Galicia', 'Banco Macro', 'Banco Santander'][i % 5], cobro: addDays(r.fecha, [7, 15, 30, 45][i % 4]) }));
      body = table([
        { h: 'Cheque', f: x => `<span class="mono strong">${x.nro}</span><div class="small muted">${x.r.medio} · ${x.banco}</div>` },
        { h: 'Librador (cliente)', f: x => esc(cli(x.r.clienteId).razon) },
        { h: 'Recibido', f: x => fmtDate(x.r.fecha) },
        { h: 'Fecha de cobro', f: x => fmtDate(x.cobro) },
        { h: 'Importe', cls: 'r', f: x => `<span class="strong">${money(x.r.importe)}</span>` },
        { h: 'Estado', f: x => x.cobro <= today() ? badge('Depositado', 'b-ok') : diffDays(x.cobro, today()) <= 7 ? badge('Depositar esta semana', 'b-warn') : badge('En cartera', 'b-sky') }
      ], ch, { maxH: 620, empty: 'Sin cheques en cartera' });
    }
    el.innerHTML = `
      <div class="grid g-4">
        ${kpi('Deuda total de clientes', moneyK(saldo), { ico: 'wallet', tone: 'sky', foot: `${DB.clientes.filter(c => saldoCliente(c.id) > 0.5).length} clientes con saldo` })}
        ${kpi('Deuda vencida', moneyK(saldo - ag['a vencer']), { ico: 'alert', tone: 'bad', foot: `${pct((saldo - ag['a vencer']) / Math.max(1, saldo) * 100)} del total` })}
        ${kpi('Cobrado últimos 30 días', moneyK(cobr30), { ico: 'coins', tone: 'teal', foot: `${DB.recibos.filter(r => r.fecha > addDays(hoy, -30)).length} recibos` })}
        ${kpi('Días promedio de cobro', num(dso) + ' días', { ico: 'clock', tone: 'indigo', foot: 'Deuda actual / venta diaria promedio' })}
      </div>
      <div class="grid g-21 mt">
        ${card('Antigüedad de la deuda', barChart(Object.entries(ag).map(([l, v]) => ({ l: l === 'a vencer' ? 'A vencer' : l + ' días', v })), { h: 200, highlightLast: false }), { sub: 'Saldo por tramo de vencimiento' })}
        ${card('Cobranzas por medio de pago (30 días)', donut(Object.entries(groupBy(DB.recibos.filter(r => r.fecha > addDays(hoy, -30)), r => r.medio)).map(([l, v]) => ({ l, v: sum(v, r => r.importe) })), { center: moneyK(cobr30), centerSub: 'cobrado' }))}
      </div>
      <div class="card mt"><div class="pill-tabs">${tabs.map(([k, t]) => `<button class="${CB.tab === k ? 'on' : ''}" data-tab="${k}">${t}</button>`).join('')}<div style="margin-left:auto;padding:7px 0">${can('cobrar') ? `<button class="btn sm primary" id="cbNew">${icon('plus', 'ico-sm')} Nuevo cobro</button>` : ''}</div></div><div class="card-b flush">${body}</div></div>`;
    $$('[data-tab]', el).forEach(b => b.onclick = () => { CB.tab = b.dataset.tab; rerender(); });
    $$('[data-f]', el).forEach(b => b.onclick = () => { CB.filtro = b.dataset.f; rerender(); });
    $$('[data-cob]', el).forEach(b => b.onclick = () => cobroModal(b.dataset.cob));
    if ($('#cbNew', el)) $('#cbNew', el).onclick = () => cobroModal(null);
    const q = $('#cbQ', el); if (q) q.oninput = () => { CB.q = q.value; clearTimeout(q._t); q._t = setTimeout(() => { rerender(); const n = $('#cbQ'); n.focus(); n.setSelectionRange(n.value.length, n.value.length); }, 300); };
    const cc = $('#cbCsv', el); if (cc) cc.onclick = () => downloadFile('cuentas_corrientes.csv', toCSV(DB.clientes.filter(c => saldoCliente(c.id) > 0.5), [{ h: 'Cliente', v: c => c.razon }, { h: 'CUIT', v: c => c.cuit }, { h: 'Saldo', v: c => Math.round(saldoCliente(c.id)) }, { h: 'Mora (días)', v: c => diasMoraMax(c.id) }]), 'text/csv');
    const eg = $('#cjEg', el); if (eg) eg.onclick = () => movCajaModal('egreso');
    const dp = $('#cjDep', el); if (dp) dp.onclick = () => movCajaModal('deposito');
  }
};
function movCajaModal(tipo) { movimientoCajaModal(tipo === 'deposito' ? 'deposito' : 'egreso'); }
function cobroModal(cid, facturaIds = null) {
  const st = { cid };
  const render = m => {
    const c = st.cid ? cli(st.cid) : null;
    const fs = c ? facturasCliente(c.id).filter(f => f.saldo > 0.5).sort((a, b) => a.fecha.localeCompare(b.fecha)) : [];
    const sel = facturaIds || fs.map(f => f.id);
    $('.modal-b', m).innerHTML = `<div class="form-grid">
      ${field('Cliente', `<select class="input" id="coCli"><option value="">Seleccionar…</option>${opt(DB.clientes.filter(x => saldoCliente(x.id) > 0.5 || x.id === st.cid).sort((a, b) => a.razon.localeCompare(b.razon)), st.cid, x => [x.id, `${x.razon} · ${money(saldoCliente(x.id))}`])}</select>`, 'full')}
      ${c ? `<div class="full">${table([{ h: '', f: f => `<input type="checkbox" data-fac="${f.id}" ${sel.includes(f.id) ? 'checked' : ''} style="width:16px;height:16px">` }, { h: 'Factura', f: f => `<span class="mono">${f.tipo} ${f.numero}</span>` }, { h: 'Fecha', f: f => fmtDate(f.fecha) }, { h: 'Vence', f: f => fmtDate(f.vto) + (f.vto < today() ? ' ' + badge('Vencida', 'b-bad') : '') }, { h: 'Saldo', cls: 'r', f: f => money2(f.saldo) }], fs, { empty: 'El cliente no tiene saldo pendiente' })}</div>
      ${field('Medio de pago', `<select class="input" id="coMed">${opt(['Efectivo', 'Transferencia', 'Cheque', 'E-cheq', 'QR / Billetera', 'Tarjeta'])}</select>`)}
      ${field('Importe recibido', `<input class="input num" type="number" id="coImp" value="${Math.round(sum(fs.filter(f => sel.includes(f.id)), f => f.saldo))}">`)}
      ${field('Retenciones sufridas (IIBB / IVA / Ganancias)', `<input class="input num" type="number" id="coRet" value="0">`)}
      ${field('Detalle (banco, número)', `<input class="input" id="coDet" placeholder="Opcional">`)}` : ''}
    </div>`;
    $('#coCli', m).onchange = e => { st.cid = e.target.value || null; facturaIds = null; render(m); };
    $$('[data-fac]', m).forEach(ch => ch.onchange = () => { const ids = $$('[data-fac]', m).filter(x => x.checked).map(x => x.dataset.fac); $('#coImp', m).value = Math.round(sum(fs.filter(f => ids.includes(f.id)), f => f.saldo)); });
  };
  openModal({
    title: 'Registrar cobro', body: '',
    footer: `<button class="btn" data-close>Cancelar</button><button class="btn primary" id="coOk">${icon('check', 'ico-sm')} Emitir recibo</button>`,
    onMount: m => {
      render(m);
      $('#coOk', m).onclick = () => {
        if (!st.cid) return toast('Elegí un cliente', 'bad');
        const imp = Number($('#coImp', m).value) || 0; if (imp <= 0) return toast('Ingresá un importe', 'bad');
        const ids = $$('[data-fac]', m).filter(x => x.checked).map(x => x.dataset.fac);
        let r; try { r = registrarCobro(st.cid, imp, $('#coMed', m).value, { origen: 'Oficina', facturaIds: ids, detalle: $('#coDet', m).value, retenciones: Number($('#coRet', m).value) || 0 }); } catch (e) { return toast(e.message, 'bad'); }
        closeModal(); toast(`Recibo ${r.numero} emitido por ${money(r.importe)}${r.aCuenta ? ` (${money(r.aCuenta)} a cuenta)` : ''}`); rerender();
      };
    }
  });
}
