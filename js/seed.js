/* ==========================================================
   Generador de datos de demostración con historial realista
   ========================================================== */
function generateDemo() {
  RNG = mulberry32(20261129);
  SAVE_OFF = true;
  const S = clone(SEED);
  const realToday = isoDate(new Date());
  const ahoraMin = new Date().getHours() * 60 + new Date().getMinutes();
  DB = {
    version: 3, config: S.config, envases: S.envases, productos: S.productos, proveedores: S.proveedores,
    empleados: S.empleados, vehiculos: S.vehiculos, rutas: S.rutas, clientes: [], promociones: [], pedidos: [],
    facturas: [], notas: [], recibos: [], hojas: [], ocs: [], movimientos: [], visitas: [], noCompras: [], caja: [],
    envaseStock: { BOT1L: 2160, CAJ12: 180, BAR30: 14, BID20: 70 },
    comodatos: [], seq: {}
  };
  DB.seq.facA = 1840; DB.seq.facB = 5210; DB.seq.rec = 2310;

  // ---- Clientes: ubicación en el mapa, ruta de preventa y zona de reposición ----
  const pares = [['Lun', 'Jue'], ['Mar', 'Vie'], ['Mié', 'Sáb']];
  const rutasPV = DB.rutas.filter(r => r.tipo === 'Preventa').map(r => r.id);
  // Cada comercio se ubica dentro de un barrio real de San Salvador de Jujuy
  const pos = [];
  const cupos = []; GEO.barrios.forEach(b => { for (let k = 0; k < b.cant; k++) cupos.push(b); });
  while (cupos.length < S.nombres.length) cupos.push(GEO.barrios[cupos.length % GEO.barrios.length]);
  const orden = cupos.map((b, i) => [b, rnd()]).sort((a, b) => a[1] - b[1]).map(a => a[0]);
  const mUnidad = 156543.03 * Math.cos(24.2 * Math.PI / 180) / Math.pow(2, GEO.Z) / GEO.esc; // metros por unidad del mapa
  S.nombres.forEach((nm, i) => {
    const b = orden[i]; const c0 = GEO.xy(b.lat, b.lon); const rr = b.r / mUnidad;
    let x, y, tries = 0;
    do { const a = rnd() * Math.PI * 2, d = Math.sqrt(rnd()) * rr; x = Math.round((c0.x + Math.cos(a) * d) * 10) / 10; y = Math.round((c0.y + Math.sin(a) * d * 0.9) * 10) / 10; tries++; }
    while (tries < 120 && pos.some(p => Math.hypot(p.x - x, p.y - y) < 9.5));
    pos.push({ x, y, barrio: b.n, ruta: b.ruta });
  });
  S.nombres.forEach(([razon, canal], i) => {
    const { x, y, barrio, ruta } = pos[i];
    const grande = ['Supermercado', 'Mayorista'].includes(canal);
    const ri = grande || canal === 'Bar / Restaurante' || canal === 'Estación de servicio' || rnd() < .25;
    const condPago = grande ? 30 : (canal === 'Bar / Restaurante' || canal === 'Autoservicio' || canal === 'Estación de servicio') ? pick([7, 15]) : (rnd() < .3 ? 7 : 0);
    const tit = S.titulares[i % S.titulares.length] + ' ' + S.apellidos[(i * 7) % S.apellidos.length];
    DB.clientes.push({
      id: 'C' + pad(i + 1, 4), razon, fantasia: razon, titular: tit,
      cuit: (ri ? '30-' : '20-') + rint(10000000, 39999999) + '-' + rint(0, 9),
      condIva: ri ? 'Responsable Inscripto' : 'Monotributo', padronIIBB: ri && rnd() < .7,
      canal, segmento: grande ? 'A' : (canal === 'Bar / Restaurante' || canal === 'Autoservicio' || canal === 'Estación de servicio') ? 'B' : 'C',
      lista: grande ? (canal === 'Mayorista' ? 'Mayorista' : 'Supermercado') : 'Minorista',
      rutaId: ruta, barrio, diasVisita: [], secuencia: 0, repositorId: null, diasReposicion: [],
      direccion: `${pick(S.calles[barrio] || S.calles['Centro'])} ${rint(100, 2900)} · B° ${barrio}`, localidad: 'San Salvador de Jujuy', tel: `388 4${rint(10, 99)}-${rint(1000, 9999)}`,
      horario: grande ? '07:00 a 12:00' : pick(['08:00 a 13:00', '09:00 a 13:00 y 17:00 a 20:00', '10:00 a 22:00', '07:30 a 12:30']),
      x, y, condPago, limite: grande ? 45000000 : condPago ? (canal === 'Bar / Restaurante' ? 7000000 : 4500000) : 0,
      estado: 'Activo', alta: addDays(realToday, -rint(120, 2400)), envases: {}, obs: ''
    });
  });
  // Rutas de preventa por barrio: Norte (Nieva, Los Perales, Mariano Moreno, Gorriti), Centro y Cuyaya, Sur (Bajo La Viña, San Pedrito, Chijra...) y Alto Comedero
  // Cada cliente se visita 2 veces por semana: los días se reparten para que cada preventista tenga ~13 visitas diarias
  rutasPV.forEach(r => ordenarRuta(DB.clientes.filter(c => c.rutaId === r).map(c => c.id)).forEach((id, i, arr) => { const c = cli(id); c.secuencia = i + 1; c.diasVisita = pares[Math.floor(i / Math.ceil(arr.length / 3))] || pares[2]; }));
  // Zonas de reposición: 5 sectores alrededor del depósito, misma cantidad de comercios cada uno
  const reps = DB.rutas.filter(r => r.tipo === 'Reposición');
  const dep0 = { x: sum(DB.clientes, c => c.x) / DB.clientes.length, y: sum(DB.clientes, c => c.y) / DB.clientes.length };
  const porAng = DB.clientes.slice().sort((a, b) => Math.atan2(a.y - dep0.y, a.x - dep0.x) - Math.atan2(b.y - dep0.y, b.x - dep0.x));
  const tam = Math.ceil(porAng.length / reps.length);
  porAng.forEach((c, i) => { const r = reps[Math.min(reps.length - 1, Math.floor(i / tam))]; c.repositorId = r.empleadoId; });
  // Frecuencia de reposición: A y B 3 veces por semana, C 2 veces; se eligen los días que equilibran la carga diaria
  const pat2 = [['Lun', 'Jue'], ['Mar', 'Vie'], ['Mié', 'Sáb']], pat3 = [['Lun', 'Mié', 'Vie'], ['Mar', 'Jue', 'Sáb']];
  reps.forEach(r => {
    const carga = { Lun: 0, Mar: 0, 'Mié': 0, Jue: 0, Vie: 0, 'Sáb': 0 };
    const cs = DB.clientes.filter(c => c.repositorId === r.empleadoId).sort((a, b) => a.segmento.localeCompare(b.segmento));
    cs.forEach(c => {
      const opts = c.segmento === 'C' ? pat2 : pat3;
      const best = opts.slice().sort((p1, p2) => Math.max(...p1.map(d => carga[d])) - Math.max(...p2.map(d => carga[d])) || sum(p1, d => carga[d]) - sum(p2, d => carga[d]))[0];
      best.forEach(d => carga[d]++); c.diasReposicion = best.slice();
    });
  });

  // comodatos (heladeras, choperas)
  DB.clientes.filter(c => ['Kiosco', 'Almacén', 'Autoservicio', 'Bar / Restaurante', 'Estación de servicio'].includes(c.canal)).forEach((c, i) => {
    if (i % 2 === 0) { const desde = addDays(realToday, -rint(60, 900)); const tipo = c.canal === 'Bar / Restaurante' && i % 4 === 0 ? 'Chopera' : c.canal === 'Autoservicio' && i % 3 === 0 ? 'Heladera horizontal' : 'Heladera vertical'; DB.comodatos.push({ id: 'ACT-' + pad(DB.comodatos.length + 1, 4), tipo, marca: tipo === 'Chopera' ? pick(['Quilmes', 'Norte']) : pick(['Coca-Cola', 'Coca-Cola', 'Quilmes', 'Pepsi', 'Manaos']), modelo: tipo === 'Chopera' ? 'Doble pico' : pick(['VC-400', 'VC-600', 'HZ-300']), serie: 'SN' + rint(100000, 999999), valor: tipo === 'Chopera' ? 1450000 : 2300000, clienteId: c.id, desde, contrato: 'CT-' + rint(1000, 9999), minimoMensual: c.canal === 'Bar / Restaurante' ? 40 : 20, estado: 'Instalada', historial: [{ fecha: desde, hora: '10:00', txt: `Instalado en ${c.razon}` }] }); }
  });
  [['Heladera vertical', 'Coca-Cola', 'VC-400'], ['Heladera vertical', 'Coca-Cola', 'VC-600'], ['Heladera vertical', 'Quilmes', 'VC-400'], ['Heladera horizontal', 'Norte', 'HZ-300'], ['Exhibidor', 'Levité', 'Góndola metálica'], ['Chopera', 'Quilmes', 'Doble pico'], ['Dispenser de agua', 'Yungas', 'Frío/calor']].forEach(([tipo, marca, modelo], k) => {
    DB.comodatos.push({ id: 'ACT-' + pad(DB.comodatos.length + 1, 4), tipo, marca, modelo, serie: 'SN' + rint(100000, 999999), valor: tipo === 'Exhibidor' ? 380000 : tipo === 'Chopera' ? 1450000 : tipo === 'Dispenser de agua' ? 260000 : 2300000, clienteId: null, desde: null, contrato: '', minimoMensual: 0, estado: k === 6 ? 'En service' : 'En depósito', historial: [{ fecha: addDays(realToday, -rint(10, 200)), hora: '09:00', txt: k === 6 ? 'Enviado a service · no enfría' : 'Alta en inventario' }] });
  });

  // ---- Stock inicial con lotes y vencimientos ----
  DB.productos.forEach((p, i) => {
    const base = p.stockMin * (2 + rnd() * 3);
    p.lotes = [];
    const n = rint(2, 3);
    for (let k = 0; k < n; k++) {
      const venc = addDays(realToday, Math.round(p.vidaUtil * (0.25 + k * 0.3 + rnd() * 0.2)));
      p.lotes.push({ lote: 'L' + addDays(venc, -p.vidaUtil).replace(/-/g, '').slice(2), venc, cant: Math.round(base / n) + rint(0, 20) });
    }
    if (i % 7 === 3) p.lotes.push({ lote: 'L' + addDays(realToday, -p.vidaUtil + 18).replace(/-/g, '').slice(2), venc: addDays(realToday, rint(8, 22)), cant: rint(10, 30) });
  });

  // ---- Promociones ----
  const d0 = addDays(realToday, -40), d1 = addDays(realToday, 25);
  DB.promociones = [
    { id: 'PRM1', nombre: 'Verano Coca-Cola 10+1', tipo: 'bonif', alcance: { tipo: 'productos', valores: ['GA-COL225'] }, cond: { cada: 10, bonif: 1 }, canales: [], zonas: [], desde: d0, hasta: d1, activo: true, presupuesto: 400, unidadPresupuesto: 'bultos', consumido: 0, financiaFabricante: 100, proveedorId: 'PR1', usos: 0 },
    { id: 'PRM2', nombre: 'Escala Quilmes en lata', tipo: 'escala', alcance: { tipo: 'productos', valores: ['CE-RUB473', 'CE-NEG473', 'CE-IPA473'] }, cond: { tramos: [{ desde: 5, pct: 4 }, { desde: 10, pct: 7 }, { desde: 20, pct: 10 }] }, canales: [], zonas: [], desde: d0, hasta: d1, activo: true, presupuesto: 9000000, unidadPresupuesto: 'pesos', consumido: 0, financiaFabricante: 70, proveedorId: 'PR2', usos: 0 },
    { id: 'PRM3', nombre: 'Lanzamiento Levité Manzana', tipo: 'pct', alcance: { tipo: 'productos', valores: ['AS-MAN150'] }, cond: { pct: 15, minimo: 2 }, canales: [], zonas: [], desde: addDays(realToday, -12), hasta: addDays(realToday, 9), activo: true, presupuesto: 1500000, unidadPresupuesto: 'pesos', consumido: 0, financiaFabricante: 100, proveedorId: 'PR4', usos: 0 },
    { id: 'PRM4', nombre: 'Combo Asado (Quilmes + Coca-Cola)', tipo: 'combo', alcance: { tipo: 'productos', valores: ['CE-RUBRET', 'GA-COLRET'] }, cond: { req: [{ prodId: 'CE-RUBRET', cant: 3 }, { prodId: 'GA-COLRET', cant: 2 }], pct: 6 }, canales: ['Almacén', 'Kiosco', 'Autoservicio'], zonas: [], desde: d0, hasta: d1, activo: true, presupuesto: 0, unidadPresupuesto: 'pesos', consumido: 0, financiaFabricante: 50, proveedorId: 'PR2', usos: 0 },
    { id: 'PRM5', nombre: 'Villavicencio 8% desde 6', tipo: 'pct', alcance: { tipo: 'marca', valores: ['Villavicencio'] }, cond: { pct: 8, minimo: 6 }, canales: [], zonas: [], desde: d0, hasta: d1, activo: true, presupuesto: 0, unidadPresupuesto: 'pesos', consumido: 0, financiaFabricante: 0, proveedorId: 'PR3', usos: 0 },
    { id: 'PRM6', nombre: 'Pago contado 2%', tipo: 'contado', alcance: { tipo: 'todos' }, cond: { pct: 2 }, canales: ['Kiosco', 'Almacén'], zonas: [], desde: d0, hasta: addDays(realToday, 60), activo: true, presupuesto: 0, unidadPresupuesto: 'pesos', consumido: 0, financiaFabricante: 0, proveedorId: null, usos: 0 },
    { id: 'PRM7', nombre: 'Cepita escala', tipo: 'escala', alcance: { tipo: 'marca', valores: ['Cepita'] }, cond: { tramos: [{ desde: 4, pct: 5 }, { desde: 8, pct: 9 }] }, canales: [], zonas: [], desde: addDays(realToday, -70), hasta: addDays(realToday, -20), activo: true, presupuesto: 0, unidadPresupuesto: 'pesos', consumido: 0, financiaFabricante: 60, proveedorId: 'PR1', usos: 0 },
    { id: 'PRM8', nombre: 'Manaos 6+1 en almacenes', tipo: 'bonif', alcance: { tipo: 'marca', valores: ['Manaos'] }, cond: { cada: 6, bonif: 1 }, canales: ['Almacén', 'Kiosco', 'Autoservicio'], zonas: [], desde: d0, hasta: d1, activo: true, presupuesto: 600, unidadPresupuesto: 'bultos', consumido: 0, financiaFabricante: 100, proveedorId: 'PR4', usos: 0 },
    { id: 'PRM9', nombre: 'Norte: escala retornable', tipo: 'escala', alcance: { tipo: 'productos', valores: ['CN-RUBRET'] }, cond: { tramos: [{ desde: 5, pct: 5 }, { desde: 10, pct: 8 }] }, canales: [], zonas: [], desde: d0, hasta: d1, activo: true, presupuesto: 0, unidadPresupuesto: 'pesos', consumido: 0, financiaFabricante: 70, proveedorId: 'PR5', usos: 0 }
  ];

  // ---- Generación de compras por canal ----
  const mix = {
    'Kiosco': ['GM-COL225', 'GP-PEPLAT', 'CN-RUB473', 'AS-AQP150', 'GA-COL500', 'GA-COLLAT', 'AG-SG500', 'AS-LIM500', 'EN-VOL473', 'CE-RUB473', 'JU-MUL200', 'GA-COL225', 'AS-POM150'],
    'Almacén': ['GM-COL225', 'GM-LIM225', 'GM-NAR225', 'GP-PEP225', 'GP-7UP225', 'CN-RUBRET', 'AS-H2O150', 'GA-COL225', 'GA-COLRET', 'CE-RUBRET', 'GA-LIM225', 'GA-NAR225', 'AG-SG200', 'AS-POM150', 'AS-NAR150', 'JU-NAR1L', 'CE-RUB473', 'AS-MAN150'],
    'Autoservicio': ['GM-COL225', 'GM-POM225', 'GP-PEP225', 'GP-MIR225', 'GP-PBK225', 'CN-RUB473', 'AS-AQP150', 'GA-COL225', 'GA-COL150', 'GA-ZER225', 'GA-LIM225', 'CE-RUB473', 'CE-NEG473', 'AG-SG200', 'AG-CG150', 'AS-POM150', 'AS-MAN150', 'JU-NAR1L', 'JU-DUR1L', 'CE-RUBRET', 'GA-COLRET'],
    'Supermercado': ['GM-COL225', 'GM-LIM225', 'GM-UVA225', 'GP-PEP225', 'GP-7UP225', 'GP-MIR225', 'GP-PDT150', 'CN-RUBRET', 'CN-RUB473', 'AS-AQP150', 'AS-H2O150', 'GA-COL225', 'GA-COL150', 'GA-ZER225', 'GA-LIM225', 'GA-NAR225', 'GA-POM150', 'GA-TON150', 'CE-RUB473', 'CE-NEG473', 'CE-IPA473', 'AG-SG200', 'AG-CG150', 'AS-POM150', 'AS-NAR150', 'AS-MAN150', 'JU-NAR1L', 'JU-DUR1L', 'JU-MUL200', 'EN-VOL473'],
    'Mayorista': ['GM-COL225', 'GM-NAR225', 'GP-PEP225', 'CN-RUBRET', 'GA-COL225', 'GA-COL150', 'GA-LIM225', 'GA-NAR225', 'CE-RUB473', 'CE-RUBRET', 'AG-SG200', 'AS-POM150', 'JU-NAR1L', 'GA-COLLAT'],
    'Bar / Restaurante': ['CN-RUBRET', 'GP-PDT150', 'CE-RUBRET', 'CE-POR340', 'CE-BAR30', 'CE-IPA473', 'GA-COL500', 'GA-COLRET', 'AG-SG500', 'AG-CG150', 'GA-TON150'],
    'Estación de servicio': ['GP-PEPLAT', 'CN-RUB473', 'AS-AQP150', 'GA-COL500', 'AG-SG500', 'EN-VOL473', 'AS-LIM500', 'GA-COLLAT', 'CE-RUB473', 'JU-MUL200']
  };
  const escala = { 'Kiosco': [1, 4], 'Almacén': [2, 6], 'Autoservicio': [3, 10], 'Supermercado': [6, 26], 'Mayorista': [10, 40], 'Bar / Restaurante': [2, 8], 'Estación de servicio': [2, 6] };
  function itemsPara(c) {
    const arr = mix[c.canal]; const n = rint(2, Math.min(arr.length, c.segmento === 'A' ? 9 : 5));
    const sel = arr.slice().sort(() => rnd() - .5).slice(0, n);
    const [a, b] = escala[c.canal];
    return sel.map(pid => ({ prodId: pid, cant: pid === 'CE-BAR30' ? rint(1, 3) : rint(a, b) }));
  }
  const motivosNo = ['Tiene stock', 'Cerrado', 'Sin dinero', 'Compró a la competencia', 'Encargado ausente'];
  const motivosRech = ['Cerrado', 'Sin dinero', 'No hizo el pedido', 'Producto dañado'];

  function tomarPedidos(fecha, prob = .78) {
    const dn = dayName(fecha);
    const out = [];
    DB.clientes.forEach(c => {
      if (!c.diasVisita.includes(dn)) return;
      CLOCK.time = `${pad(rint(8, 17))}:${pad(rint(0, 59))}`;
      if (rnd() < prob) out.push(crearPedido({ clienteId: c.id, items: itemsPara(c), origen: rnd() < .9 ? 'Preventa' : 'WhatsApp', fecha }));
      else registrarNoCompra(c.id, pick(motivosNo), ruta(c.rutaId).empleadoId, fecha);
    });
    return out;
  }
  function armarHojas(fechaEntrega, pedidos) {
    const hs = [];
    DB.rutas.filter(x => x.tipo === 'Preventa').map(x => x.id).forEach(r => {
      const peds = pedidos.filter(p => cli(p.clienteId).rutaId === r && p.estado === 'aprobado');
      if (!peds.length) return;
      const v = veh(ruta(r).vehiculoId);
      hs.push(crearHoja({ fecha: fechaEntrega, vehiculoId: v.id, choferId: v.choferId, ayudanteId: v.ayudanteId, pedidoIds: peds.map(p => p.id), rutaId: r }));
    });
    return hs;
  }
  function entregar(h, idx, total) {
    const id = h.pedidos[idx]; const pe = pedido(id); const c = cli(pe.clienteId); const f = factura(pe.facturaId);
    // hoy: las entregas se distribuyen entre las 8 y la hora actual (no puede haber eventos en el futuro)
    const finMin = CLOCK.date === realToday ? Math.max(8 * 60 + 30, Math.min(15 * 60, ahoraMin - 5)) : 14 * 60 + 30;
    const mEnt = 8 * 60 + Math.floor((idx + rnd() * .8) * (finMin - 8 * 60) / Math.max(1, total));
    CLOCK.time = `${pad(Math.floor(mEnt / 60))}:${pad(mEnt % 60)}`;
    const r = rnd();
    const resultado = r < .9 ? 'entregado' : r < .95 ? 'parcial' : 'rechazado';
    let entregado = null;
    if (resultado === 'parcial') { entregado = {}; pe.calc.lineas.forEach((l, i) => entregado[l.prodId] = i === 0 ? Math.max(0, l.cant - rint(1, Math.max(1, Math.floor(l.cant / 2)))) : l.cant); }
    const envRet = {};
    const ce = c.envases || {};
    ['BOT1L', 'CAJ12', 'BAR30', 'BID20'].forEach(k => { if ((ce[k] || 0) > 0 && rnd() < .85) envRet[k] = Math.round(ce[k] * (0.7 + rnd() * 0.3)); });
    let cobro = null;
    if (resultado !== 'rechazado') {
      // monto aproximado post NC
      const est = resultado === 'parcial' ? f.total * .7 : f.total;
      if (c.condPago === 0) cobro = { medio: rnd() < .72 ? 'Efectivo' : pick(['Transferencia', 'QR / Billetera']), importe: Math.round(est) };
      else if (rnd() < .2) cobro = { medio: pick(['Cheque', 'Transferencia']), importe: Math.round(est) };
    }
    registrarEntrega(h.id, id, { resultado, motivo: resultado === 'entregado' ? '' : pick(motivosRech), entregado, cobro: null, envasesRetirados: envRet });
    if (cobro) {
      const saldo = factura(pe.facturaId).saldo;
      if (saldo > 0) { const rr = registrarCobro(c.id, Math.min(saldo, cobro.importe), cobro.medio, { origen: 'Reparto', hojaId: h.id, empleadoId: h.choferId, facturaIds: [f.id] }); h.entregas[id].cobro = { medio: cobro.medio, importe: rr.importe, reciboId: rr.id }; }
    }
  }

  // ---- Historial: 24 días hábiles hacia atrás ----
  const start = addDays(realToday, -21);
  let pendientes = [];
  for (let d = start; d < realToday; d = addDays(d, 1)) {
    if (dayName(d) === 'Dom') continue;
    CLOCK.date = d;
    CLOCK.time = '06:00';
    DB.pedidos.filter(p => p.estado === 'bloqueado').forEach(p => { if (rnd() < .6) aprobarPedido(p.id, 'Liberado por crédito'); else anularPedido(p.id, 'Anulado por falta de pago'); });
    // entregar lo que se pidió el día hábil anterior
    if (pendientes.length) {
      CLOCK.time = '06:30';
      const hs = armarHojas(d, pendientes);
      CLOCK.time = '07:10';
      hs.forEach(h => despacharHoja(h.id));
      hs.forEach(h => { h.pedidos.forEach((_, i) => entregar(h, i, h.pedidos.length)); });
      CLOCK.time = '16:40';
      hs.forEach(h => { const e = esperadoRendicion(h); const falt = rnd() < .08 ? rint(2000, 15000) : 0; rendirHoja(h.id, { efectivo: Math.max(0, e.efectivo - falt), cheques: e.cheques, devuelto: e.devuelto, envases: e.envases }, falt ? 'Diferencia en efectivo' : ''); });
    }
    // tomar pedidos del día
    pendientes = tomarPedidos(d);
    // cobranzas de oficina a clientes con cuenta corriente
    CLOCK.time = '15:00';
    DB.clientes.filter(c => c.condPago > 0).forEach(c => {
      const vencidas = facturasCliente(c.id).filter(f => f.saldo > 0 && diffDays(d, f.vto) >= -2);
      if (vencidas.length && rnd() < .55) registrarCobro(c.id, Math.round(sum(vencidas, f => f.saldo) * (rnd() < .7 ? 1 : .5)), pick(['Transferencia', 'Cheque', 'E-cheq', 'Transferencia']), { origen: 'Oficina', detalle: 'Pago a cuenta corriente' });
    });
    // reposición: OC recibidas para mantener stock
    if (dayName(d) === 'Lun' || dayName(d) === 'Jue') {
      sugerenciaCompra().filter(s => s.sug > 0).forEach(s => { ingresarStock(s.p.id, s.sug + 30, addDays(d, s.p.vidaUtil), 'L' + d.replace(/-/g, '').slice(2), 'Compra', 'Compra'); });
    }
  }

  // ---- Lotes vencidos y próximos a vencer que quedaron en depósito ----
  DB.productos.forEach((p, i) => {
    if (i % 9 === 4) p.lotes.push({ lote: 'L' + addDays(realToday, -p.vidaUtil - 6).replace(/-/g, '').slice(2), venc: addDays(realToday, -rint(2, 9)), cant: rint(6, 18) });
    if (i % 8 === 2) p.lotes.push({ lote: 'L' + addDays(realToday, -p.vidaUtil + 20).replace(/-/g, '').slice(2), venc: addDays(realToday, rint(6, 20)), cant: rint(8, 25) });
  });

  // ---- Día de hoy ----
  CLOCK.date = realToday;
  CLOCK.time = '06:40';
  const hsHoy = armarHojas(realToday, pendientes);
  CLOCK.time = '07:15';
  hsHoy.forEach(h => despacharHoja(h.id));
  // avance: la primera finalizada, la segunda a mitad, la tercera arrancando
  hsHoy.forEach((h, i) => {
    const n = h.pedidos.length;
    const hechos = i === 0 ? n : i === 1 ? Math.ceil(n * .5) : Math.min(1, n);
    for (let k = 0; k < hechos; k++) entregar(h, k, n);
  });
  // pedidos de hoy para mañana (preventa en curso)
  CLOCK.time = null;
  const dHoy = dayName(realToday) === 'Dom' ? 'Lun' : dayName(realToday);
  DB.clientes.filter(c => c.diasVisita.includes(dHoy)).sort((a, b) => a.secuencia - b.secuencia).filter((c, i) => c.secuencia % 13 < 5).forEach((c, i) => {
    const mPed = 8 * 60 + Math.floor(i * Math.max(30, Math.min(17 * 60, ahoraMin - 5) - 8 * 60) / 30);
    CLOCK.time = `${pad(Math.floor(mPed / 60))}:${pad(mPed % 60)}`;
    crearPedido({ clienteId: c.id, items: itemsPara(c), origen: i === 4 ? 'WhatsApp' : 'Preventa' });
  });
  // un cliente moroso bloqueado
  const moroso = DB.clientes.find(c => c.canal === 'Autoservicio' && c.condPago > 0);
  if (moroso) {
    CLOCK.date = addDays(realToday, -40); CLOCK.time = '10:00';
    const pe = crearPedido({ clienteId: moroso.id, items: [{ prodId: 'GA-COL225', cant: 20 }, { prodId: 'CE-RUB473', cant: 12 }], fecha: CLOCK.date });
    pe.estado = 'aprobado';
    const f = facturarPedido(pe, null); pe.estado = 'entregado';
    CLOCK.date = realToday; CLOCK.time = '11:20';
    crearPedido({ clienteId: moroso.id, items: [{ prodId: 'GA-COL225', cant: 12 }, { prodId: 'AG-SG200', cant: 10 }] });
  }

  // ---- Órdenes de compra ----
  CLOCK.date = addDays(realToday, -6); CLOCK.time = '10:00';
  const oc1 = crearOC('PR3', [{ prodId: 'AG-SG200', cant: 240 }, { prodId: 'AG-CG150', cant: 120 }, { prodId: 'AG-BID20', cant: 80 }]);
  CLOCK.date = addDays(realToday, -2);
  recibirOC(oc1.id, oc1.items.map(i => ({ prodId: i.prodId, cant: i.prodId === 'AG-CG150' ? i.cant - 10 : i.cant, lote: 'L' + CLOCK.date.replace(/-/g, '').slice(2), venc: addDays(CLOCK.date, 360) })), 'R-0001-00045871');
  CLOCK.date = addDays(realToday, -1);
  crearOC('PR2', [{ prodId: 'CE-RUB473', cant: 200 }, { prodId: 'CE-RUBRET', cant: 160 }, { prodId: 'CE-IPA473', cant: 60 }]);
  CLOCK.date = realToday;

  // ---- Visitas de repositores: agenda diaria de 12 a 15 comercios por repositor ----
  const obsPosibles = ['', '', '', '', 'Encargado pide otra heladera', 'Faltan precios en góndola', 'Competencia con oferta 2x1', 'Punta de góndola armada', 'Depósito del local sin espacio', 'Pidió material promocional nuevo'];
  for (let d = addDays(realToday, -13); d <= realToday; d = addDays(d, 1)) {
    if (dayName(d) === 'Dom' && d !== realToday) continue;
    const dn = dayName(d) === 'Dom' ? 'Lun' : dayName(d);
    DB.rutas.filter(r => r.tipo === 'Reposición').forEach(r => {
      const agenda = agendaRepositor(r.empleadoId, dn);
      const hasta = d === realToday ? Math.round(agenda.length * .45) : agenda.length;
      agenda.slice(0, hasta).forEach((c, i) => {
        if (d !== realToday && rnd() < .03) return; // visita no realizada
        const sku = mix[c.canal].slice(0, 6);
        const min = 8 * 60 + i * 34 + rint(0, 12);
        DB.visitas.push({
          id: nextId('vis', 'VIS-', 5), fecha: d, hora: `${pad(Math.floor(min / 60))}:${pad(min % 60)}`, clienteId: c.id, repositorId: r.empleadoId,
          surtido: sku, quiebres: sku.filter(() => rnd() < .12), share: rint(28, 64), heladera: pick(['OK', 'OK', 'OK', 'OK', 'Sucia', 'Con producto de competencia']),
          pop: rnd() < .55, precioOk: rnd() < .82, exhibicionExtra: rnd() < .2, repuso: rint(2, 24), fotos: rint(1, 4), obs: pick(obsPosibles)
        });
      });
    });
  }
  DB.visitas.sort((a, b) => (b.fecha + b.hora).localeCompare(a.fecha + a.hora));

  CLOCK.date = null; CLOCK.time = null;
  SAVE_OFF = false;
  save();
}
