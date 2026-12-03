/* ==========================================================
   Caja diaria: apertura, movimientos, arqueo, cierre, bloqueo,
   reapertura controlada e historial de cierres
   ========================================================== */
const DENOMINACIONES = [20000, 10000, 2000, 1000, 500, 200, 100];
const CATEGORIAS_CAJA = {
  ingreso: ['Venta de mostrador', 'Recupero de faltante de chofer', 'Aporte de fondos', 'Otros ingresos'],
  egreso: ['Combustible', 'Peajes y estacionamiento', 'Viáticos', 'Compras menores', 'Adelanto de sueldo', 'Pago a proveedor', 'Otros egresos'],
  deposito: ['Depósito bancario']
};
const MOTIVOS_DIF = ['Error al dar el vuelto', 'Faltante sin justificar', 'Sobrante sin justificar', 'Movimiento no registrado', 'Error de registración', 'Billete falso o dañado', 'Otro'];
const BANCOS = ['Banco Macro', 'Banco Nación', 'Banco Galicia', 'Banco Santander', 'Banco Credicoop'];

function ensureCaja() {
  if (!DB.cajas) DB.cajas = { config: { fondoFijo: 50000, tolerancia: 2000, exigirRendiciones: true }, sesiones: [], seq: 0 };
  if (!DB.cajas.sesiones.length) sembrarCierres();
}
const cajaCfg = () => DB.cajas.config;
const cajaDe = fecha => DB.cajas && DB.cajas.sesiones.find(s => s.fecha === fecha);
const cajaHoy = () => cajaDe(today());
const cajaBloqueada = () => { const s = cajaHoy(); return !!(s && s.estado === 'cerrada'); };
function ultimaCerrada(antesDe) { return DB.cajas.sesiones.filter(s => s.estado === 'cerrada' && s.fecha < antesDe).sort((a, b) => b.fecha.localeCompare(a.fecha))[0]; }
function fondoSugerido(fecha) { const u = ultimaCerrada(fecha); return u ? u.cierre.fondoSiguiente : cajaCfg().fondoFijo; }
function usuarioActual() { return USER ? { usuario: USER.usuario, nombre: USER.nombre } : { usuario: 'sistema', nombre: 'Sistema' }; }

// Corta la operación si la caja de hoy ya está cerrada
function assertCajaAbierta() {
  if (!DB.cajas || SAVE_OFF) return;
  const s = cajaHoy();
  if (s && s.estado === 'cerrada') throw new Error(`La caja de hoy ya está cerrada (${s.cierre.hora} h, ${s.cierre.nombre}). Para registrar movimientos en efectivo, un gerente o administrador tiene que reabrirla desde Finanzas → Caja.`);
}
// Si se registra efectivo y nadie abrió la caja, se abre sola con el fondo del último cierre (queda marcado)
function autoAbrirCaja() {
  if (!DB.cajas || SAVE_OFF || cajaHoy()) return;
  const u = usuarioActual(); const fondo = fondoSugerido(today());
  DB.cajas.sesiones.push({ id: 'CC-' + pad(++DB.cajas.seq, 5), fecha: today(), estado: 'abierta', apertura: { hora: nowTime(), ...u, fondo, contado: null, automatica: true }, cierre: null, reaperturas: [], revisada: false });
  if (typeof audit === 'function') audit('Apertura automática de caja', `Fondo ${money(fondo)} sin contar (se registró un movimiento con la caja sin abrir)`, { nivel: 'sensible', modulo: 'Finanzas' });
}

function movsCaja(fecha) { return DB.caja.filter(m => m.fecha === fecha); }
function esperadoCaja(fecha) {
  const s = cajaDe(fecha); const fondo = s ? s.apertura.fondo : fondoSugerido(fecha);
  const movs = movsCaja(fecha);
  const ef = movs.filter(m => m.medio === 'Efectivo');
  const ingresos = sum(ef, m => m.ingreso || 0), egresos = sum(ef, m => m.egreso || 0);
  const cheques = movs.filter(m => m.medio === 'Cheque' && m.ingreso);
  const recs = DB.recibos.filter(r => r.fecha === fecha);
  const banco = recs.filter(r => ['Transferencia', 'QR / Billetera', 'E-cheq'].includes(r.medio));
  return {
    fondo, ingresos: round2(ingresos), egresos: round2(egresos), efectivo: round2(fondo + ingresos - egresos),
    cheques: round2(sum(cheques, m => m.ingreso)), chequesItems: cheques, banco: round2(sum(banco, r => r.importe)), bancoCant: banco.length,
    faltantesChoferes: round2(sum(movs, m => m.faltante || 0)), movs: movs.length,
    cobrosPorMedio: Object.entries(groupBy(recs, r => r.medio + (r.origen === 'Reparto' ? ' (en ruta)' : ' (oficina)'))).map(([k, v]) => ({ k, n: v.length, v: round2(sum(v, r => r.importe)) })).sort((a, b) => b.v - a.v)
  };
}
function rendicionesPendientes(fecha) { return DB.hojas.filter(h => h.fecha <= fecha && (h.estado === 'en_ruta' || h.estado === 'finalizada')); }
function conteoGreedy(total) {
  const c = {}; let r = Math.round(total);
  DENOMINACIONES.forEach(d => { const n = Math.floor(r / d); c[d] = n; r -= n * d; });
  return { conteo: c, monedas: r };
}

function abrirCaja(contado, obs = '') {
  if (cajaHoy()) throw new Error('La caja de hoy ya fue abierta.');
  const u = usuarioActual(); const fondo = fondoSugerido(today());
  const s = { id: 'CC-' + pad(++DB.cajas.seq, 5), fecha: today(), estado: 'abierta', apertura: { hora: nowTime(), ...u, fondo: round2(contado), fondoEsperado: fondo, contado: round2(contado), automatica: false, obs }, cierre: null, reaperturas: [], revisada: false };
  DB.cajas.sesiones.push(s);
  const dif = round2(contado - fondo);
  audit('Apertura de caja', `${s.id} · fondo contado ${money(contado)}${Math.abs(dif) > 0.5 ? ` · difiere ${money(dif)} del fondo dejado en el último cierre` : ''}`, { nivel: Math.abs(dif) > cajaCfg().tolerancia ? 'critico' : 'info', modulo: 'Finanzas' });
  save(); return s;
}
function movimientoCaja(tipo, { categoria, detalle = '', comprobante = '', importe, banco = '' }) {
  assertCajaAbierta(); autoAbrirCaja();
  importe = round2(importe);
  if (tipo !== 'ingreso' && importe > esperadoCaja(today()).efectivo + 0.5) throw new Error(`No hay suficiente efectivo en caja: el saldo esperado es ${money(esperadoCaja(today()).efectivo)}.`);
  const concepto = tipo === 'deposito' ? `Depósito en ${banco}${comprobante ? ' · boleta ' + comprobante : ''}` : `${categoria}${detalle ? ' · ' + detalle : ''}`;
  pushCaja({ concepto, ingreso: tipo === 'ingreso' ? importe : 0, egreso: tipo === 'ingreso' ? 0 : importe, medio: 'Efectivo', tipo, categoria, comprobante });
  audit(tipo === 'ingreso' ? 'Ingreso de caja' : tipo === 'deposito' ? 'Depósito bancario' : 'Egreso de caja', `${concepto} · ${money(importe)}`, { nivel: tipo === 'egreso' && importe >= 100000 ? 'sensible' : 'info', modulo: 'Finanzas' });
  save();
}
function cerrarCaja({ conteo, monedas, chequesPresentes, motivo = '', obs = '', fondoSiguiente, forzado = false }) {
  const s = cajaHoy(); if (!s) throw new Error('La caja de hoy no está abierta.');
  if (s.estado === 'cerrada') throw new Error('La caja ya está cerrada.');
  const esp = esperadoCaja(today());
  const contado = round2(sum(DENOMINACIONES, d => d * (Number(conteo[d]) || 0)) + (Number(monedas) || 0));
  const dif = round2(contado - esp.efectivo);
  const chequesFalt = esp.chequesItems.filter(m => !chequesPresentes.includes(m.id));
  const pend = rendicionesPendientes(today());
  const u = usuarioActual();
  if (s.cierre) s.cierresAnteriores = (s.cierresAnteriores || []).concat([s.cierre]);
  s.cierre = { hora: nowTime(), ...u, conteo, monedas: Number(monedas) || 0, contado, esperado: { fondo: esp.fondo, ingresos: esp.ingresos, egresos: esp.egresos, efectivo: esp.efectivo, cheques: esp.cheques, banco: esp.banco, faltantesChoferes: esp.faltantesChoferes },
    diferencia: dif, motivo, obs, chequesPresentes, chequesFaltantes: chequesFalt.map(m => ({ id: m.id, concepto: m.concepto, importe: m.ingreso })), fondoSiguiente: round2(fondoSiguiente), aDepositar: round2(Math.max(0, contado - fondoSiguiente)),
    rendicionesPendientes: pend.map(h => h.id), forzado, movimientos: esp.movs };
  s.estado = 'cerrada'; s.revisada = Math.abs(dif) <= cajaCfg().tolerancia && !chequesFalt.length && !forzado;
  const grave = Math.abs(dif) > cajaCfg().tolerancia || chequesFalt.length || forzado;
  audit('Cierre de caja', `${s.id} · esperado ${money(esp.efectivo)} · contado ${money(contado)} · ${Math.abs(dif) < 0.5 ? 'sin diferencias' : (dif < 0 ? 'faltante ' : 'sobrante ') + money(Math.abs(dif))}${motivo ? ' · ' + motivo : ''}${chequesFalt.length ? ` · ${chequesFalt.length} cheque(s) no encontrados` : ''}${forzado ? ` · cerrada con ${pend.length} rendición(es) pendiente(s)` : ''}`,
    { nivel: grave ? 'critico' : 'sensible', modulo: 'Finanzas', cambios: [{ campo: 'Efectivo esperado', antes: '', despues: money(esp.efectivo) }, { campo: 'Efectivo contado', antes: '', despues: money(contado) }, { campo: 'Diferencia', antes: '', despues: money(dif) }] });
  save(); return s;
}
function reabrirCaja(motivo) {
  const s = cajaHoy(); if (!s || s.estado !== 'cerrada') throw new Error('La caja de hoy no está cerrada.');
  const u = usuarioActual();
  s.reaperturas.push({ hora: nowTime(), ...u, motivo });
  s.estado = 'abierta';
  audit('Reapertura de caja', `${s.id} · cerrada a las ${s.cierre.hora} por ${s.cierre.nombre} · motivo: ${motivo}`, { nivel: 'critico', modulo: 'Finanzas' });
  save(); return s;
}

// Historial de ejemplo: un cierre por cada día con movimientos
function sembrarCierres() {
  const adm = (DB.usuarios || []).find(u => u.rol === 'administrativo') || { usuario: 'administrativo', nombre: 'Administración' };
  const ger = (DB.usuarios || []).find(u => u.rol === 'gerente') || adm;
  const fechas = [...new Set(DB.caja.map(m => m.fecha))].filter(f => f < today()).sort().slice(-24);
  let fondo = DB.cajas.config.fondoFijo;
  fechas.forEach((f, i) => {
    const s = { id: 'CC-' + pad(++DB.cajas.seq, 5), fecha: f, estado: 'abierta', apertura: { hora: '07:3' + (i % 6), usuario: adm.usuario, nombre: adm.nombre, fondo, fondoEsperado: fondo, contado: fondo, automatica: false }, cierre: null, reaperturas: [], revisada: true };
    DB.cajas.sesiones.push(s);
    const esp = esperadoCaja(f);
    const dif = i % 6 === 2 ? -[800, 1500, 3200, 600][i % 4] : i % 9 === 4 ? [400, 2500][i % 2] : 0;
    const contado = round2(esp.efectivo + dif);
    const g = conteoGreedy(contado);
    const motivo = Math.abs(dif) > DB.cajas.config.tolerancia ? (dif < 0 ? 'Faltante sin justificar' : 'Sobrante sin justificar') : Math.abs(dif) > 0 ? 'Error al dar el vuelto' : '';
    s.cierre = { hora: `18:${pad(20 + (i * 7) % 35, 2)}`, usuario: adm.usuario, nombre: adm.nombre, conteo: g.conteo, monedas: g.monedas, contado, esperado: { fondo: esp.fondo, ingresos: esp.ingresos, egresos: esp.egresos, efectivo: esp.efectivo, cheques: esp.cheques, banco: esp.banco, faltantesChoferes: esp.faltantesChoferes },
      diferencia: dif, motivo, obs: motivo && dif < -2000 ? 'Se descuenta al responsable de caja si no aparece.' : '', chequesPresentes: esp.chequesItems.map(m => m.id), chequesFaltantes: [], fondoSiguiente: DB.cajas.config.fondoFijo,
      aDepositar: round2(Math.max(0, contado - DB.cajas.config.fondoFijo)), rendicionesPendientes: [], forzado: false, movimientos: esp.movs };
    s.estado = 'cerrada';
    s.revisada = Math.abs(dif) <= DB.cajas.config.tolerancia || i < fechas.length - 4;
    if (s.revisada && Math.abs(dif) > DB.cajas.config.tolerancia) s.revisadaPor = ger.nombre;
    fondo = DB.cajas.config.fondoFijo;
  });
  // Hoy: caja abierta a primera hora
  if (!cajaHoy()) DB.cajas.sesiones.push({ id: 'CC-' + pad(++DB.cajas.seq, 5), fecha: today(), estado: 'abierta', apertura: { hora: '07:30', usuario: adm.usuario, nombre: adm.nombre, fondo, fondoEsperado: fondo, contado: fondo, automatica: false }, cierre: null, reaperturas: [], revisada: false });
  save();
}

/* ================= VISTA ================= */
const CJ = { tab: 'hoy', mes: null };
VIEWS.caja = {
  title: 'Caja y cierre diario', nav: 'Caja', sub: 'Apertura, movimientos en efectivo, arqueo y cierre de caja', icon: 'cash', group: 'Finanzas',
  badge: () => { const s = cajaHoy(); const vieja = DB.cajas && DB.cajas.sesiones.some(x => x.estado === 'abierta' && x.fecha < today()); return vieja ? '!' : 0; },
  render(el) {
    ensureCaja();
    const tabs = [['hoy', 'Caja de hoy'], ['historial', 'Historial de cierres']].concat(can('configurarCaja') ? [['config', 'Configuración']] : []);
    let body = '';
    if (CJ.tab === 'hoy') body = cajaHoyHTML();
    else if (CJ.tab === 'historial') body = historialCajaHTML();
    else body = configCajaHTML();
    el.innerHTML = `${body.top || ''}<div class="card ${body.top ? 'mt' : ''}"><div class="pill-tabs">${tabs.map(([k, t]) => `<button class="${CJ.tab === k ? 'on' : ''}" data-tab="${k}">${t}</button>`).join('')}</div><div class="card-b flush">${body.main}</div></div>`;
    $$('[data-tab]', el).forEach(b => b.onclick = () => { CJ.tab = b.dataset.tab; rerender(); });
    bindCaja(el);
  }
};

function cajaHoyHTML() {
  const s = cajaHoy(); const esp = esperadoCaja(today()); const pend = rendicionesPendientes(today());
  const viejas = DB.cajas.sesiones.filter(x => x.estado === 'abierta' && x.fecha < today());
  const puede = can('cerrarCaja');
  let estado;
  if (!s) estado = `<div class="note warn">${icon('alert')}<div><b>La caja de hoy todavía no se abrió.</b> Contá el fondo que quedó en el último cierre (${money(fondoSugerido(today()))}) y abrila para empezar a registrar movimientos.</div>${puede ? `<button class="btn primary sm" id="cjAbrir" style="margin-left:auto">${icon('check', 'ico-sm')} Abrir caja</button>` : ''}</div>`;
  else if (s.estado === 'abierta') estado = `<div class="note ok">${icon('checkCircle')}<div><b>Caja abierta</b> desde las ${s.apertura.hora} h · ${esc(s.apertura.nombre)} · fondo inicial ${money(s.apertura.fondo)}${s.apertura.automatica ? ' · <span class="down">apertura automática, el fondo no fue contado</span>' : ''}${s.reaperturas.length ? ` · <span class="down">reabierta a las ${s.reaperturas[s.reaperturas.length - 1].hora} por ${esc(s.reaperturas[s.reaperturas.length - 1].nombre)}</span>` : ''}</div></div>`;
  else estado = `<div class="note">${icon('shield')}<div><b>Caja cerrada</b> a las ${s.cierre.hora} h por ${esc(s.cierre.nombre)} · ${difTxt(s.cierre.diferencia)} · no se pueden registrar más movimientos en efectivo con fecha de hoy.</div></div>`;
  const acciones = s && s.estado === 'abierta' && puede ? `<div class="flex" style="gap:8px;flex-wrap:wrap">
      <button class="btn sm" data-mov="ingreso">${icon('plus', 'ico-sm')} Ingreso</button>
      <button class="btn sm" data-mov="egreso">${icon('minus', 'ico-sm')} Egreso</button>
      <button class="btn sm" data-mov="deposito">${icon('bank', 'ico-sm')} Depósito en banco</button>
      <button class="btn primary sm" id="cjCerrar">${icon('coins', 'ico-sm')} Arqueo y cierre de caja</button></div>`
    : s && s.estado === 'cerrada' ? `<div class="flex" style="gap:8px"><button class="btn sm" id="cjVer">${icon('print', 'ico-sm')} Ver comprobante de cierre</button>${can('reabrirCaja') ? `<button class="btn sm" id="cjReabrir">${icon('refresh', 'ico-sm')} Reabrir caja</button>` : ''}</div>` : '';
  const chk = [
    [!pend.length, pend.length ? `${pend.length} hoja(s) de ruta sin rendir: ${pend.map(h => h.id + ' (' + (emp(h.choferId)?.nombre || '') + ')').join(', ')}` : 'Todas las hojas de ruta del día están rendidas', pend.length && cajaCfg().exigirRendiciones ? 'bad' : 'warn', 'rendicion'],
    [true, esp.chequesItems.length ? `${esp.chequesItems.length} ingreso(s) de cheques por ${money(esp.cheques)}: verificalos físicamente en el arqueo` : 'No ingresaron cheques hoy', 'warn'],
    [!esp.faltantesChoferes, esp.faltantesChoferes ? `Faltantes de choferes registrados hoy: ${money(esp.faltantesChoferes)} (no forman parte del efectivo esperado)` : 'Sin faltantes de choferes hoy', 'warn'],
    [!viejas.length, viejas.length ? `Hay cajas de días anteriores sin cerrar: ${viejas.map(x => fmtDate(x.fecha)).join(', ')}` : 'No quedan cajas de días anteriores abiertas', 'bad']
  ];
  const movs = movsCaja(today()).slice().reverse();
  return {
    top: `<div class="grid g-4">
      ${kpi('Fondo inicial', money(esp.fondo), { ico: 'wallet', tone: 'sky', foot: s ? `Contado a las ${s.apertura.hora} h` : 'Sugerido: lo que quedó en el último cierre' })}
      ${kpi('Ingresos en efectivo', money(esp.ingresos), { ico: 'plus', tone: 'ok', foot: `${movsCaja(today()).filter(m => m.medio === 'Efectivo' && m.ingreso).length} movimientos · rendiciones y cobros de oficina` })}
      ${kpi('Egresos y depósitos', money(esp.egresos), { ico: 'minus', tone: 'bad', foot: `${movsCaja(today()).filter(m => m.medio === 'Efectivo' && m.egreso).length} movimientos` })}
      ${kpi('Efectivo esperado en caja', money(esp.efectivo), { ico: 'cash', tone: 'teal', foot: 'Fondo + ingresos − egresos' })}
    </div>
    <div class="grid g-3 mt">
      ${kpi('Cheques en caja', money(esp.cheques), { ico: 'receipt', tone: 'indigo', foot: `${esp.chequesItems.length} ingreso(s) del día` })}
      ${kpi('Transferencias, QR y e-cheq', money(esp.banco), { ico: 'bank', tone: 'sky', foot: `${esp.bancoCant} cobros · se acreditan en el banco, no en la caja` })}
      ${kpi('Rendiciones pendientes', String(pend.length), { ico: 'truck', tone: pend.length ? 'warn' : 'ok', foot: pend.length ? 'Conviene rendir antes de cerrar' : 'Todo rendido' })}
    </div>`,
    main: `<div class="card-b" style="display:flex;flex-direction:column;gap:12px">${estado}${acciones}</div>
      <div class="grid g-21" style="padding:0 16px 16px;gap:16px">
        <div>${card('Movimientos de caja de hoy', table([
          { h: 'Hora', f: m => `<span class="mono">${m.hora || '—'}</span>` },
          { h: 'Concepto', f: m => `${esc(m.concepto)}${m.comprobante && m.tipo !== 'deposito' ? `<div class="small muted">Comprobante ${esc(m.comprobante)}</div>` : ''}` },
          { h: 'Medio', f: m => badge(m.medio, m.medio === 'Faltante' ? 'b-bad' : m.medio === 'Cheque' ? 'b-indigo' : 'b-gray', true) },
          { h: 'Usuario', f: m => `<span class="small">${esc(m.usuario || 'sistema')}</span>` },
          { h: 'Ingreso', cls: 'r', f: m => m.ingreso ? `<span class="up strong">${money(m.ingreso)}</span>` : '' },
          { h: 'Egreso', cls: 'r', f: m => m.egreso ? `<span class="down strong">${money(m.egreso)}</span>` : m.faltante ? `<span class="down small">${money(m.faltante)} a cargo</span>` : '' }
        ], movs, { maxH: 420, empty: 'Todavía no hay movimientos hoy' }), { flush: true })}</div>
        <div>${card('Antes de cerrar', `<div style="display:flex;flex-direction:column;gap:10px">${chk.map(([ok, t, lvl, ir]) => `<div class="flex" style="gap:10px;align-items:flex-start"><span class="${ok ? 'up' : lvl === 'bad' ? 'down' : ''}" style="flex:none;margin-top:1px">${icon(ok ? 'checkCircle' : 'alert', 'ico-sm')}</span><div class="small" style="line-height:1.45">${esc(t)}${ir && !ok ? ` <a href="#/${ir}" class="link">Ir</a>` : ''}</div></div>`).join('')}</div>`)}
        ${card('Cobros de hoy por medio de pago', esp.cobrosPorMedio.length ? esp.cobrosPorMedio.map(x => `<div class="flex" style="justify-content:space-between;padding:5px 0;border-bottom:1px dashed var(--line)"><span class="small">${esc(x.k)} <span class="muted">· ${x.n}</span></span><span class="strong small">${money(x.v)}</span></div>`).join('') : '<div class="muted small">Sin cobros registrados hoy</div>', { cls: 'mt' })}</div>
      </div>`
  };
}
function difTxt(d) { return Math.abs(d) < 0.5 ? 'sin diferencias' : `${d < 0 ? 'faltante' : 'sobrante'} de ${money(Math.abs(d))}`; }
function difBadge(d) { return Math.abs(d) < 0.5 ? badge('Sin diferencia', 'b-ok') : Math.abs(d) <= cajaCfg().tolerancia ? badge((d < 0 ? 'Faltante ' : 'Sobrante ') + money(Math.abs(d)), 'b-warn') : badge((d < 0 ? 'Faltante ' : 'Sobrante ') + money(Math.abs(d)), 'b-bad'); }

function historialCajaHTML() {
  const meses = [...new Set(DB.cajas.sesiones.map(s => s.fecha.slice(0, 7)))].sort().reverse();
  if (!CJ.mes || !meses.includes(CJ.mes)) CJ.mes = meses[0];
  const ss = DB.cajas.sesiones.filter(s => s.fecha.startsWith(CJ.mes)).sort((a, b) => b.fecha.localeCompare(a.fecha));
  const cer = ss.filter(s => s.cierre);
  const falt = sum(cer.filter(s => s.cierre.diferencia < 0), s => -s.cierre.diferencia), sobr = sum(cer.filter(s => s.cierre.diferencia > 0), s => s.cierre.diferencia);
  const sinRev = cer.filter(s => !s.revisada).length;
  return {
    top: `<div class="grid g-4">
      ${kpi('Cierres del mes', String(cer.length), { ico: 'calendar', tone: 'sky', foot: `${ss.filter(s => s.estado === 'abierta').length} caja(s) abiertas` })}
      ${kpi('Faltantes acumulados', money(falt), { ico: 'alert', tone: 'bad', foot: `${cer.filter(s => s.cierre.diferencia < -0.5).length} cierres con faltante` })}
      ${kpi('Sobrantes acumulados', money(sobr), { ico: 'plus', tone: 'ok', foot: `${cer.filter(s => s.cierre.diferencia > 0.5).length} cierres con sobrante` })}
      ${kpi('Diferencias sin revisar', String(sinRev), { ico: 'eye', tone: sinRev ? 'warn' : 'ok', foot: `Superan la tolerancia de ${money(cajaCfg().tolerancia)}` })}
    </div>`,
    main: `<div class="card-h"><select class="input sm" id="cjMes" style="width:200px">${opt(meses, CJ.mes, m => [m, ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'][Number(m.slice(5)) - 1] + ' ' + m.slice(0, 4)])}</select><div class="right"><button class="btn sm" id="cjCsv">${icon('download', 'ico-sm')} Exportar</button></div></div>` + table([
      { h: 'Fecha', f: s => `<span class="strong">${fmtDate(s.fecha)}</span><div class="small muted mono">${s.id}</div>` },
      { h: 'Apertura', f: s => `${s.apertura.hora} h<div class="small muted">${esc(s.apertura.nombre)}${s.apertura.automatica ? ' · automática' : ''}</div>` },
      { h: 'Cierre', f: s => s.cierre ? `${s.cierre.hora} h<div class="small muted">${esc(s.cierre.nombre)}</div>` : '<span class="muted">—</span>' },
      { h: 'Esperado', cls: 'r', f: s => s.cierre ? money(s.cierre.esperado.efectivo) : money(esperadoCaja(s.fecha).efectivo) },
      { h: 'Contado', cls: 'r', f: s => s.cierre ? `<span class="strong">${money(s.cierre.contado)}</span>` : '<span class="muted">—</span>' },
      { h: 'Diferencia', f: s => s.cierre ? difBadge(s.cierre.diferencia) : '' },
      { h: 'A depositar', cls: 'r', f: s => s.cierre ? money(s.cierre.aDepositar) : '' },
      { h: 'Estado', f: s => s.estado === 'abierta' ? badge(s.fecha < today() ? 'Sin cerrar' : s.reaperturas.length ? 'Reabierta' : 'Abierta', s.fecha < today() ? 'b-bad' : s.reaperturas.length ? 'b-warn' : 'b-sky') : s.reaperturas.length ? badge('Cerrada · reabierta ' + s.reaperturas.length + ' vez', 'b-warn') : badge('Cerrada', 'b-ok') },
      { h: 'Revisión', f: s => !s.cierre ? '' : s.revisada ? `<span class="small muted">${s.revisadaPor ? 'Revisada por ' + esc(s.revisadaPor) : 'OK'}</span>` : badge('Revisar', 'b-warn') }
    ], ss, { onRow: s => s.cierre ? comprobanteCierre(s) : null, maxH: 560, empty: 'Sin cajas en este mes' })
  };
}
function configCajaHTML() {
  const c = cajaCfg();
  return { main: `<div class="card-b"><div class="form-grid" style="max-width:720px">
    ${field('Fondo fijo de caja (cambio que queda para el día siguiente)', `<input class="input num" type="number" id="cfFondo" value="${c.fondoFijo}">`)}
    ${field('Tolerancia de diferencia en el arqueo', `<input class="input num" type="number" id="cfTol" value="${c.tolerancia}">`)}
    <label class="full flex" style="gap:10px;align-items:center"><input type="checkbox" id="cfRend" ${c.exigirRendiciones ? 'checked' : ''} style="width:16px;height:16px"> Exigir que todas las hojas de ruta estén rendidas para cerrar la caja (gerente y administrador pueden cerrar igual dejando constancia)</label>
    <div class="full note">${icon('info')}<div>Las diferencias que superan la tolerancia exigen un motivo, quedan marcadas como críticas en Auditoría y aparecen en "Diferencias sin revisar" hasta que un gerente las revisa.</div></div>
    <div class="full"><button class="btn primary" id="cfOk">${icon('check', 'ico-sm')} Guardar configuración</button></div></div></div>` };
}

function bindCaja(el) {
  const a = $('#cjAbrir', el); if (a) a.onclick = () => abrirCajaModal();
  $$('[data-mov]', el).forEach(b => b.onclick = () => movimientoCajaModal(b.dataset.mov));
  const c = $('#cjCerrar', el); if (c) c.onclick = () => cierreCajaModal();
  const v = $('#cjVer', el); if (v) v.onclick = () => comprobanteCierre(cajaHoy());
  const r = $('#cjReabrir', el); if (r) r.onclick = () => reabrirCajaModal();
  const m = $('#cjMes', el); if (m) m.onchange = () => { CJ.mes = m.value; rerender(); };
  const csv = $('#cjCsv', el); if (csv) csv.onclick = () => downloadFile(`cierres_caja_${CJ.mes}.csv`, toCSV(DB.cajas.sesiones.filter(s => s.fecha.startsWith(CJ.mes) && s.cierre), [
    { h: 'Fecha', v: s => s.fecha }, { h: 'Sesión', v: s => s.id }, { h: 'Apertura', v: s => s.apertura.hora + ' ' + s.apertura.nombre }, { h: 'Cierre', v: s => s.cierre.hora + ' ' + s.cierre.nombre },
    { h: 'Fondo inicial', v: s => s.cierre.esperado.fondo }, { h: 'Ingresos', v: s => s.cierre.esperado.ingresos }, { h: 'Egresos', v: s => s.cierre.esperado.egresos }, { h: 'Esperado', v: s => s.cierre.esperado.efectivo },
    { h: 'Contado', v: s => s.cierre.contado }, { h: 'Diferencia', v: s => s.cierre.diferencia }, { h: 'Motivo', v: s => s.cierre.motivo }, { h: 'A depositar', v: s => s.cierre.aDepositar }, { h: 'Fondo siguiente', v: s => s.cierre.fondoSiguiente }]), 'text/csv');
  const ok = $('#cfOk', el); if (ok) ok.onclick = () => {
    const c = cajaCfg(); const nuevo = { fondoFijo: Number($('#cfFondo', el).value) || 0, tolerancia: Number($('#cfTol', el).value) || 0, exigirRendiciones: $('#cfRend', el).checked };
    const cambios = [['fondoFijo', 'Fondo fijo', money], ['tolerancia', 'Tolerancia', money], ['exigirRendiciones', 'Exigir rendiciones', v => v ? 'Sí' : 'No']].filter(([k]) => c[k] !== nuevo[k]).map(([k, n, f]) => ({ campo: n, antes: f(c[k]), despues: f(nuevo[k]) }));
    Object.assign(c, nuevo); audit('Configuración de caja', cambios.map(x => x.campo).join(', ') || 'Sin cambios', { nivel: 'sensible', modulo: 'Finanzas', cambios }); save(); toast('Configuración de caja guardada'); rerender();
  };
}

function abrirCajaModal() {
  const f = fondoSugerido(today());
  openModal({
    title: 'Apertura de caja', size: 'narrow',
    body: `<p class="small muted" style="margin-top:0">Contá el efectivo que quedó como fondo en el último cierre. Si no coincide, la diferencia queda registrada en Auditoría.</p><div class="form-grid">
      ${field('Fondo dejado en el último cierre', `<input class="input num" value="${money(f)}" disabled>`, 'full')}
      ${field('Fondo contado ahora', `<input class="input num" type="number" id="abF" value="${f}">`, 'full')}
      ${field('Observaciones', `<input class="input" id="abO" placeholder="Opcional">`, 'full')}</div>`,
    footer: `<button class="btn" data-close>Cancelar</button><button class="btn primary" id="abOk">${icon('check', 'ico-sm')} Abrir caja</button>`,
    onMount: m => $('#abOk', m).onclick = () => { try { abrirCaja(Number($('#abF', m).value) || 0, $('#abO', m).value); closeModal(); toast('Caja abierta'); rerender(); } catch (e) { toast(e.message, 'bad'); } }
  });
}
function movimientoCajaModal(tipo) {
  if (cajaBloqueada()) return toast('La caja de hoy está cerrada. Un gerente o administrador tiene que reabrirla.', 'bad');
  const disp = esperadoCaja(today()).efectivo;
  const tit = { ingreso: 'Ingreso de efectivo', egreso: 'Egreso de efectivo', deposito: 'Depósito de efectivo en banco' }[tipo];
  openModal({
    title: tit, size: 'narrow',
    body: `<div class="form-grid">
      ${tipo === 'deposito' ? field('Banco', `<select class="input" id="mvB">${opt(BANCOS, BANCOS[0])}</select>`, 'full') : field('Categoría', `<select class="input" id="mvC">${opt(CATEGORIAS_CAJA[tipo], CATEGORIAS_CAJA[tipo][0])}</select>`, 'full')}
      ${tipo !== 'deposito' ? field('Detalle', `<input class="input" id="mvD" placeholder="${tipo === 'egreso' ? 'Ej: carga de gasoil AE 123 CD' : 'Ej: venta en mostrador'}">`, 'full') : ''}
      ${field(tipo === 'deposito' ? 'Número de boleta' : 'Comprobante (ticket o factura)', `<input class="input" id="mvN" placeholder="${tipo === 'egreso' ? 'Obligatorio para egresos' : 'Opcional'}">`)}
      ${field('Importe', `<input class="input num" type="number" id="mvI" value="0">`)}
      ${tipo !== 'ingreso' ? `<div class="full small muted">Efectivo disponible en caja: <b>${money(disp)}</b></div>` : ''}</div>`,
    footer: `<button class="btn" data-close>Cancelar</button><button class="btn primary" id="mvOk">Registrar</button>`,
    onMount: m => $('#mvOk', m).onclick = () => {
      const imp = Number($('#mvI', m).value) || 0; if (imp <= 0) return toast('Ingresá un importe', 'bad');
      const comp = $('#mvN', m).value.trim();
      if (tipo === 'egreso' && !comp) return toast('Los egresos necesitan un número de comprobante', 'bad');
      try { movimientoCaja(tipo, { categoria: tipo === 'deposito' ? 'Depósito bancario' : $('#mvC', m).value, detalle: $('#mvD', m) ? $('#mvD', m).value.trim() : '', comprobante: comp, importe: imp, banco: $('#mvB', m) ? $('#mvB', m).value : '' }); closeModal(); toast('Movimiento registrado'); rerender(); }
      catch (e) { toast(e.message, 'bad'); }
    }
  });
}
function cierreCajaModal() {
  const s = cajaHoy(); if (!s) return toast('Primero abrí la caja', 'bad');
  const esp = esperadoCaja(today()); const pend = rendicionesPendientes(today()); const cfg = cajaCfg();
  const bloqueaRend = pend.length && cfg.exigirRendiciones;
  const puedeForzar = can('reabrirCaja');
  openModal({
    title: `Arqueo y cierre de caja · ${fmtDate(today())}`, size: 'wide',
    body: `<div class="grid g-2" style="gap:18px;align-items:start">
      <div>
        <div class="strong" style="margin-bottom:8px">1. Contá el efectivo</div>
        ${table([
          { h: 'Billete', f: d => `<span class="strong">${money(d)}</span>` },
          { h: 'Cantidad', cls: 'r', f: d => `<input class="input sm num" type="number" min="0" data-den="${d}" value="0" style="width:90px">` },
          { h: 'Subtotal', cls: 'r', f: d => `<span data-sub="${d}">${money(0)}</span>` }
        ], DENOMINACIONES)}
        <div class="form-grid mt">${field('Monedas y billetes chicos (importe total)', `<input class="input num" type="number" id="ccMon" value="0">`, 'full')}</div>
        ${esp.chequesItems.length ? `<div class="strong" style="margin:14px 0 8px">2. Verificá los cheques</div>${esp.chequesItems.map(m => `<label class="flex" style="gap:10px;padding:6px 0;border-bottom:1px dashed var(--line)"><input type="checkbox" data-chq="${m.id}" checked style="width:16px;height:16px"><span class="small" style="flex:1">${esc(m.concepto)}</span><span class="strong small">${money(m.ingreso)}</span></label>`).join('')}` : ''}
      </div>
      <div>
        <div class="strong" style="margin-bottom:8px">${esp.chequesItems.length ? '3' : '2'}. Resultado del arqueo</div>
        <div class="card" style="padding:14px 16px">
          ${[['Fondo inicial', esp.fondo], ['+ Ingresos en efectivo', esp.ingresos], ['− Egresos y depósitos', -esp.egresos]].map(([l, v]) => `<div class="flex" style="justify-content:space-between;padding:4px 0"><span class="small muted">${l}</span><span class="small">${money(v)}</span></div>`).join('')}
          <div class="flex" style="justify-content:space-between;padding:8px 0;border-top:1px solid var(--line);margin-top:4px"><span class="strong">Efectivo esperado</span><span class="strong">${money(esp.efectivo)}</span></div>
          <div class="flex" style="justify-content:space-between;padding:4px 0"><span class="strong">Efectivo contado</span><span class="strong" id="ccCont">${money(0)}</span></div>
          <div id="ccDif" style="margin-top:8px"></div>
        </div>
        <div id="ccMot" class="form-grid mt" style="display:none">
          ${field('Motivo de la diferencia', `<select class="input" id="ccMotSel"><option value="">Elegí un motivo…</option>${opt(MOTIVOS_DIF, '')}</select>`, 'full')}
          ${field('Explicación', `<input class="input" id="ccObs" placeholder="Qué pasó y quién es responsable">`, 'full')}
        </div>
        <div class="form-grid mt">
          ${field('Fondo que queda para mañana', `<input class="input num" type="number" id="ccFondo" value="${cfg.fondoFijo}">`)}
          ${field('A depositar en el banco', `<input class="input num" id="ccDep" value="${money(0)}" disabled>`)}
        </div>
        ${pend.length ? `<div class="note ${bloqueaRend ? 'bad' : 'warn'} mt">${icon('alert')}<div>${pend.length} hoja(s) de ruta sin rendir (${pend.map(h => h.id).join(', ')}). El efectivo que traen los choferes no está en esta caja.${bloqueaRend ? (puedeForzar ? `<label class="flex" style="gap:8px;margin-top:8px"><input type="checkbox" id="ccForzar" style="width:16px;height:16px"> Cerrar igual (queda registrado como cierre forzado)</label>` : '<br><b>Rendí las hojas antes de cerrar o pedí a un gerente que cierre.</b>') : ''}</div></div>` : ''}
      </div></div>`,
    footer: `<button class="btn" data-close>Cancelar</button><button class="btn primary" id="ccOk">${icon('shield', 'ico-sm')} Cerrar caja</button>`,
    onMount: m => {
      const leer = () => { const conteo = {}; $$('[data-den]', m).forEach(i => conteo[i.dataset.den] = Math.max(0, Number(i.value) || 0)); return conteo; };
      const upd = () => {
        const conteo = leer(); const mon = Number($('#ccMon', m).value) || 0;
        DENOMINACIONES.forEach(d => $(`[data-sub="${d}"]`, m).textContent = money(d * conteo[d]));
        const cont = round2(sum(DENOMINACIONES, d => d * conteo[d]) + mon); const dif = round2(cont - esp.efectivo);
        $('#ccCont', m).textContent = money(cont);
        const falt = $$('[data-chq]', m).filter(x => !x.checked).length;
        $('#ccDif', m).innerHTML = `${difBadge(dif)}${falt ? ' ' + badge(falt + ' cheque(s) sin verificar', 'b-bad') : ''}`;
        $('#ccMot', m).style.display = Math.abs(dif) > 0.5 || falt ? '' : 'none';
        if (!m._fondoTocado) $('#ccFondo', m).value = Math.min(cfg.fondoFijo, Math.floor(cont / 100) * 100);
        const fondo = Number($('#ccFondo', m).value) || 0;
        $('#ccDep', m).value = money(Math.max(0, cont - fondo));
        return { conteo, mon, cont, dif, falt, fondo };
      };
      $('#ccFondo', m).addEventListener('input', () => m._fondoTocado = true);
      $$('input', m).forEach(i => i.addEventListener('input', upd)); $$('[data-chq]', m).forEach(i => i.addEventListener('change', upd)); upd();
      $('#ccOk', m).onclick = async () => {
        const r = upd();
        if (r.cont <= 0) return toast('Cargá el conteo del efectivo', 'bad');
        if (r.fondo > r.cont) return toast('El fondo para mañana no puede ser mayor que lo contado', 'bad');
        const motivo = $('#ccMotSel', m).value, obs = $('#ccObs', m).value.trim();
        if ((Math.abs(r.dif) > cfg.tolerancia || r.falt) && (!motivo || !obs)) return toast(`La diferencia supera la tolerancia de ${money(cfg.tolerancia)}: indicá el motivo y una explicación`, 'bad');
        if (Math.abs(r.dif) > 0.5 && !motivo) return toast('Indicá el motivo de la diferencia', 'bad');
        const forzar = $('#ccForzar', m);
        if (bloqueaRend && !(forzar && forzar.checked)) return toast('Hay rendiciones pendientes: rendilas antes de cerrar', 'bad');
        const chequesPresentes = $$('[data-chq]', m).filter(x => x.checked).map(x => x.dataset.chq);
        closeModal();
        const okc = await confirmBox('Confirmar cierre de caja', `Efectivo contado ${money(r.cont)} · ${difTxt(r.dif)}.<br>Al cerrar, no se pueden registrar más movimientos en efectivo con fecha de hoy salvo que un gerente reabra la caja.`, 'Cerrar caja');
        if (!okc) return;
        const sc = cerrarCaja({ conteo: r.conteo, monedas: r.mon, chequesPresentes, motivo, obs, fondoSiguiente: r.fondo, forzado: !!(forzar && forzar.checked) });
        toast('Caja cerrada'); rerender(); comprobanteCierre(sc);
      };
    }
  });
}
function reabrirCajaModal() {
  openModal({
    title: 'Reabrir caja', size: 'narrow',
    body: `<div class="note warn">${icon('alert')}<div>La reapertura queda registrada como acción crítica en Auditoría. Después vas a tener que hacer un nuevo arqueo y cierre.</div></div><div class="form-grid mt">${field('Motivo', `<input class="input" id="raM" placeholder="Ej: rendición tardía del camión AE 123 CD">`, 'full')}</div>`,
    footer: `<button class="btn" data-close>Cancelar</button><button class="btn primary" id="raOk">${icon('refresh', 'ico-sm')} Reabrir</button>`,
    onMount: m => $('#raOk', m).onclick = () => { const mo = $('#raM', m).value.trim(); if (mo.length < 5) return toast('Explicá el motivo de la reapertura', 'bad'); try { reabrirCaja(mo); closeModal(); toast('Caja reabierta'); rerender(); } catch (e) { toast(e.message, 'bad'); } }
  });
}
function comprobanteCierre(s) {
  const c = s.cierre; const e = DB.config.empresa;
  const fila = (l, v, b = false) => `<tr><td style="padding:5px 0;${b ? 'font-weight:700' : 'color:var(--text-2)'}">${l}</td><td style="padding:5px 0;text-align:right;${b ? 'font-weight:700' : ''}">${v}</td></tr>`;
  openModal({
    title: `Cierre de caja ${s.id} · ${fmtDate(s.fecha)}`, size: 'wide',
    body: `<div style="display:flex;justify-content:space-between;gap:20px;flex-wrap:wrap;margin-bottom:14px">
        <div><div style="font-weight:700;font-size:17px">${esc(e.nombre)}</div><div class="small muted">CUIT ${esc(e.cuit)} · ${esc(e.domicilio || '')} · ${esc(e.localidad || '')}</div></div>
        <div style="text-align:right"><div class="strong">Comprobante de cierre de caja</div><div class="small muted">${s.id} · ${fmtDate(s.fecha)}</div>${difBadge(c.diferencia)}</div></div>
      <div class="grid g-2" style="gap:18px;align-items:start">
        <div><table style="width:100%;border-collapse:collapse;font-size:13px">
          ${fila('Apertura', `${s.apertura.hora} h · ${esc(s.apertura.nombre)}${s.apertura.automatica ? ' (automática)' : ''}`)}
          ${fila('Cierre', `${c.hora} h · ${esc(c.nombre)}${c.forzado ? ' · <b class="down">forzado</b>' : ''}`)}
          ${s.reaperturas.map(r => fila('Reapertura', `${r.hora} h · ${esc(r.nombre)} · ${esc(r.motivo)}`)).join('')}
          ${fila('Fondo inicial', money(c.esperado.fondo))}${fila('Ingresos en efectivo', money(c.esperado.ingresos))}${fila('Egresos y depósitos', '− ' + money(c.esperado.egresos))}
          ${fila('Efectivo esperado', money(c.esperado.efectivo), true)}${fila('Efectivo contado', money(c.contado), true)}
          ${fila('Diferencia', `<span class="${c.diferencia < -0.5 ? 'down' : c.diferencia > 0.5 ? 'up' : ''}">${money(c.diferencia)}</span>`, true)}
          ${c.motivo ? fila('Motivo', esc(c.motivo) + (c.obs ? ' · ' + esc(c.obs) : '')) : ''}
          ${fila('Cheques en caja', money(c.esperado.cheques))}${c.chequesFaltantes.length ? fila('Cheques no encontrados', `<span class="down">${c.chequesFaltantes.length} · ${money(sum(c.chequesFaltantes, x => x.importe))}</span>`) : ''}
          ${fila('Transferencias, QR y e-cheq (banco)', money(c.esperado.banco))}
          ${c.esperado.faltantesChoferes ? fila('Faltantes de choferes del día', money(c.esperado.faltantesChoferes)) : ''}
          ${fila('Fondo para el día siguiente', money(c.fondoSiguiente))}${fila('A depositar en el banco', money(c.aDepositar), true)}
          ${c.rendicionesPendientes.length ? fila('Rendiciones pendientes al cerrar', c.rendicionesPendientes.join(', ')) : ''}
        </table></div>
        <div>${table([{ h: 'Billete', f: d => money(d) }, { h: 'Cantidad', cls: 'r', f: d => num(c.conteo[d] || 0) }, { h: 'Subtotal', cls: 'r', f: d => money(d * (c.conteo[d] || 0)) }], DENOMINACIONES.filter(d => c.conteo[d]), { foot: [{ v: 'Monedas y billetes chicos' }, {}, { v: money(c.monedas), cls: 'r' }], empty: 'Sin billetes' })}
          <div style="display:flex;gap:30px;margin-top:46px"><div style="flex:1;border-top:1px solid var(--text-3);padding-top:6px;text-align:center" class="small muted">Firma responsable de caja</div><div style="flex:1;border-top:1px solid var(--text-3);padding-top:6px;text-align:center" class="small muted">Firma de control (gerencia)</div></div></div>
      </div>`,
    footer: `<button class="btn" onclick="window.print()">${icon('print', 'ico-sm')} Imprimir</button>${!s.revisada && can('reabrirCaja') ? `<button class="btn" id="crRev">${icon('check', 'ico-sm')} Marcar como revisada</button>` : ''}<button class="btn primary" data-close>Cerrar</button>`,
    onMount: m => { const b = $('#crRev', m); if (b) b.onclick = () => { s.revisada = true; s.revisadaPor = USER.nombre; audit('Revisión de cierre de caja', `${s.id} · ${fmtDate(s.fecha)} · ${difTxt(c.diferencia)}`, { nivel: 'sensible', modulo: 'Finanzas' }); save(); closeModal(); toast('Cierre marcado como revisado'); rerender(); }; }
  });
}
