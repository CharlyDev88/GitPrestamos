/* ==========================================================
   Núcleo: almacenamiento, utilidades y lógica de negocio
   ========================================================== */
const STORE_KEY = 'distriflow_v1';
const CLOCK = { date: null, time: null };   // permite "viajar en el tiempo" al generar el historial
let DB = null;

/* ---------- Utilidades ---------- */
function mulberry32(a) { return function () { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
let RNG = mulberry32(20261129);
const rnd = () => RNG();
const rint = (a, b) => a + Math.floor(rnd() * (b - a + 1));
const pick = arr => arr[Math.floor(rnd() * arr.length)];
const round2 = n => Math.round(n * 100) / 100;
const clone = o => JSON.parse(JSON.stringify(o));
const sum = (arr, f = x => x) => arr.reduce((a, x) => a + (Number(f(x)) || 0), 0);
const groupBy = (arr, f) => arr.reduce((m, x) => { const k = f(x); (m[k] = m[k] || []).push(x); return m; }, {});
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const pad = (n, l = 2) => String(n).padStart(l, '0');
function isoDate(d) { return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; }
function parseISO(s) { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); }
function today() { return CLOCK.date || isoDate(new Date()); }
function nowTime() { if (CLOCK.time) return CLOCK.time; const d = new Date(); return `${pad(d.getHours())}:${pad(d.getMinutes())}`; }
function addDays(s, n) { const d = parseISO(s); d.setDate(d.getDate() + n); return isoDate(d); }
function diffDays(a, b) { return Math.round((parseISO(a) - parseISO(b)) / 86400000); }
const DIAS = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'];
const DIAS_LARGO = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'];
function dayName(s) { return DIAS[parseISO(s).getDay()]; }
function nextWorkday(s) { let d = addDays(s, 1); if (dayName(d) === 'Dom') d = addDays(d, 1); return d; }
function fmtDate(s) { if (!s) return '—'; const [y, m, d] = s.split('-'); return `${d}/${m}/${y}`; }
function fmtDateShort(s) { if (!s) return '—'; const [, m, d] = s.split('-'); return `${d}/${m}`; }
const moneyFmt = new Intl.NumberFormat('es-AR', { style: 'currency', currency: 'ARS', maximumFractionDigits: 0 });
const money2Fmt = new Intl.NumberFormat('es-AR', { style: 'currency', currency: 'ARS', minimumFractionDigits: 2, maximumFractionDigits: 2 });
const numFmt = new Intl.NumberFormat('es-AR', { maximumFractionDigits: 1 });
const money = n => moneyFmt.format(Math.round(n || 0));
const money2 = n => money2Fmt.format(n || 0);
const num = n => numFmt.format(n || 0);
const pct = n => `${numFmt.format(n || 0)}%`;
// Importes en pesos argentinos (ARS): "$ 1.234.567" · abreviados "$ 1,2 M" (millones) y "$ 850 mil"
function moneyK(n) { const a = Math.abs(n || 0), s = n < 0 ? '−' : ''; if (a >= 1e6) return s + '$\u00a0' + numFmt.format(a / 1e6) + '\u00a0M'; if (a >= 1e3) return s + '$\u00a0' + numFmt.format(Math.round(a / 1e3)) + '\u00a0mil'; return money(n); }

/* ---------- Persistencia ---------- */
let SAVE_OFF = false;
function save() {
  if (SAVE_OFF) return;
  try { localStorage.setItem(STORE_KEY, JSON.stringify(DB)); }
  catch (e) { if (!save._warned && typeof toast === 'function') { save._warned = true; toast('No se pudieron guardar los cambios: el almacenamiento del navegador está lleno. Exportá una copia desde Configuración.', 'bad'); } }
}
function load() {
  try { const raw = localStorage.getItem(STORE_KEY); if (raw) { DB = JSON.parse(raw); return true; } } catch (e) { }
  return false;
}
function nextId(key, prefix, width = 5) { DB.seq[key] = (DB.seq[key] || 0) + 1; return prefix + pad(DB.seq[key], width); }

/* ---------- Accesos ---------- */
const byId = (arr, id) => arr.find(x => x.id === id);
const prod = id => byId(DB.productos, id);
const cli = id => byId(DB.clientes, id);
const emp = id => byId(DB.empleados, id);
const veh = id => byId(DB.vehiculos, id);
const ruta = id => byId(DB.rutas, id);
const prov = id => byId(DB.proveedores, id);
const envase = id => byId(DB.envases, id);
const promo = id => byId(DB.promociones, id);
const pedido = id => byId(DB.pedidos, id);
const factura = id => byId(DB.facturas, id);
const hoja = id => byId(DB.hojas, id);
const empleadosRol = rol => DB.empleados.filter(e => e.rol === rol);

/* ---------- Precios e impuestos ---------- */
// Listas de precios: % sobre la lista Minorista (se editan en Configuración)
const LISTAS_DEF = { 'Minorista': 0, 'Mayorista': -6, 'Supermercado': -9 };
const listasCfg = () => (typeof DB !== 'undefined' && DB && DB.config && DB.config.listas) || LISTAS_DEF;
const LISTAS = new Proxy({}, {
  get: (_, k) => listasCfg()[k],
  ownKeys: () => Reflect.ownKeys(listasCfg()),
  getOwnPropertyDescriptor: (_, k) => ({ enumerable: true, configurable: true, value: listasCfg()[k] })
});
// Datos propios del negocio
function nombreNegocio() { const e = DB?.config?.empresa || {}; return e.fantasia || e.nombre || 'Mi distribuidora'; }
function precioLista(p, c) { const adj = LISTAS[c?.lista || 'Minorista'] || 0; return Math.round(p.precio * (1 + adj / 100)); }
function internosPct(p) { return DB.config.impuestos.internos[p.categoria] || 0; }
function margenPct(p) { return p.precio ? (p.precio - p.costo) / p.precio * 100 : 0; }

/* ---------- Stock ---------- */
function stockTotal(p) { return sum(p.lotes || [], l => l.cant); }
// Los lotes vencidos no se pueden vender: quedan en stock físico hasta que se registra su baja
function lotesVencidos(p, fecha = today()) { return (p.lotes || []).filter(l => l.cant > 0 && l.venc < fecha); }
function stockVencido(p) { return sum(lotesVencidos(p), l => l.cant); }
function stockVendible(p) { return stockTotal(p) - stockVencido(p); }
function comprometido(pid) {
  let n = 0;
  DB.pedidos.forEach(pe => {
    if (['aprobado', 'bloqueado', 'en_carga'].includes(pe.estado)) {
      pe.calc.lineas.forEach(l => { if (l.prodId === pid) n += l.cant; });
      pe.calc.bonifs.forEach(b => { if (b.prodId === pid) n += b.cant; });
    }
  });
  return n;
}
function disponible(p) { return stockVendible(p) - comprometido(p.id); }
function proxVenc(p) { const ls = (p.lotes || []).filter(l => l.cant > 0 && l.venc >= today()).sort((a, b) => a.venc.localeCompare(b.venc)); return ls[0] || null; }
function movStock(tipo, prodId, cant, ref, obs = '') {
  DB.movimientos.push({ id: nextId('mov', 'M', 6), fecha: today(), hora: nowTime(), tipo, prodId, cant, ref, obs });
}
function descontarFEFO(pid, cant, ref, tipo = 'Salida') {
  const p = prod(pid); let rest = cant;
  p.lotes.sort((a, b) => a.venc.localeCompare(b.venc));
  const hoy = today();
  for (const l of p.lotes) { if (rest <= 0) break; if (l.venc < hoy) continue; const t = Math.min(l.cant, rest); l.cant -= t; rest -= t; }
  p.lotes = p.lotes.filter(l => l.cant > 0);
  movStock(tipo, pid, -cant, ref);
  return cant - rest;
}
function ingresarStock(pid, cant, venc, lote, ref, tipo = 'Ingreso') {
  const p = prod(pid);
  const ex = p.lotes.find(l => l.lote === lote && l.venc === venc);
  if (ex) ex.cant += cant; else p.lotes.push({ lote: lote || ('L' + today().replace(/-/g, '').slice(2)), venc: venc || addDays(today(), p.vidaUtil), cant });
  movStock(tipo, pid, cant, ref);
}
function devolverAStock(pid, cant, ref) {
  const p = prod(pid);
  const l = (p.lotes || []).filter(x => x.venc >= today()).sort((a, b) => a.venc.localeCompare(b.venc))[0];
  if (l) { l.cant += cant; movStock('Devolución', pid, cant, ref); }
  else ingresarStock(pid, cant, addDays(today(), Math.round(p.vidaUtil * .6)), 'DEV', ref, 'Devolución');
}
// Baja de stock por vencimiento de un lote puntual (destrucción, devolución al proveedor o donación)
const DESTINOS_BAJA = ['Destrucción', 'Devolución al proveedor', 'Donación'];
function bajaVencimiento(pid, lote, venc, cant, destino, motivo = 'Vencido', obs = '') {
  const p = prod(pid);
  const l = p.lotes.find(x => x.lote === lote && x.venc === venc);
  if (!l) return null;
  cant = Math.min(cant, l.cant);
  if (cant <= 0) return null;
  l.cant -= cant;
  p.lotes = p.lotes.filter(x => x.cant > 0);
  DB.bajas = DB.bajas || [];
  const b = { id: nextId('baja', 'BV-', 5), fecha: today(), hora: nowTime(), prodId: pid, lote, venc, cant, costoUnit: p.costo, perdida: round2(cant * p.costo), destino, motivo, obs,
    estadoReclamo: destino === 'Devolución al proveedor' ? 'Pendiente de nota de crédito' : null, proveedorId: p.proveedorId };
  DB.bajas.push(b);
  movStock('Baja por vencimiento', pid, -cant, b.id, `${motivo} · ${destino} · lote ${lote}`);
  save();
  return b;
}
function ajusteStock(pid, cant, motivo) {
  if (cant < 0) descontarFEFO(pid, -cant, 'Ajuste', 'Ajuste');
  else ingresarStock(pid, cant, null, 'AJ', 'Ajuste', 'Ajuste');
  DB.movimientos[DB.movimientos.length - 1].obs = motivo;
  save();
}

/* ---------- Motor de promociones ---------- */
function promoVigente(pr, c, fecha = today()) {
  if (!pr.activo) return false;
  if (pr.desde && fecha < pr.desde) return false;
  if (pr.hasta && fecha > pr.hasta) return false;
  if (pr.canales && pr.canales.length && c && !pr.canales.includes(c.canal)) return false;
  if (pr.zonas && pr.zonas.length && c && !pr.zonas.includes(c.rutaId)) return false;
  if (pr.presupuesto && pr.consumido >= pr.presupuesto) return false;
  return true;
}
function enAlcance(pr, p) {
  const a = pr.alcance || { tipo: 'todos' };
  if (a.tipo === 'todos') return true;
  if (a.tipo === 'productos') return a.valores.includes(p.id);
  if (a.tipo === 'categoria') return a.valores.includes(p.categoria);
  if (a.tipo === 'marca') return a.valores.includes(p.marca);
  return false;
}
function alcanceTexto(pr) {
  const a = pr.alcance || { tipo: 'todos' };
  if (a.tipo === 'todos') return 'Todos los productos';
  if (a.tipo === 'productos') return a.valores.map(v => prod(v)?.nombre || v).join(', ');
  return (a.tipo === 'categoria' ? 'Categoría: ' : 'Marca: ') + a.valores.join(', ');
}
function promoDescripcion(pr) {
  const c = pr.cond || {};
  switch (pr.tipo) {
    case 'bonif': return `Cada ${c.cada} bultos, ${c.bonif} sin cargo`;
    case 'escala': return (c.tramos || []).map(t => `${t.pct}% desde ${t.desde}`).join(' · ');
    case 'pct': return `${c.pct}% de descuento${c.minimo ? ` desde ${c.minimo} bultos` : ''}`;
    case 'combo': return (c.req || []).map(r => `${r.cant} × ${prod(r.prodId)?.nombre || r.prodId}`).join(' + ') + ` → ${c.pct}%`;
    case 'contado': return `${c.pct}% extra por pago contado`;
  }
  return '';
}
const PROMO_TIPOS = { bonif: 'Bonificación N+M', escala: 'Escala por volumen', pct: 'Descuento directo', combo: 'Combo', contado: 'Pago contado' };

function calcPedido(clienteId, items, opts = {}) {
  const c = cli(clienteId);
  const fecha = opts.fecha || today();
  const imp = DB.config.impuestos;
  const lineas = items.filter(i => i.cant > 0).map(i => {
    const p = prod(i.prodId);
    return { prodId: i.prodId, cant: i.cant, precio: precioLista(p, c), cands: [], acum: [], promos: [] };
  });
  const bonifs = [], hints = [], aplicadas = [];
  const promos = DB.promociones.filter(pr => promoVigente(pr, c, fecha));

  for (const pr of promos) {
    const ls = lineas.filter(l => enAlcance(pr, prod(l.prodId)));
    const qty = sum(ls, l => l.cant);
    const cnd = pr.cond || {};
    if (pr.tipo === 'bonif') {
      if (!ls.length) continue;
      let veces = Math.floor(qty / cnd.cada);
      if (pr.presupuesto) veces = Math.min(veces, Math.floor((pr.presupuesto - pr.consumido) / cnd.bonif));
      if (veces > 0) {
        const target = cnd.prodBonif || ls.slice().sort((a, b) => b.cant - a.cant)[0].prodId;
        const cant = veces * cnd.bonif;
        const valor = cant * precioLista(prod(target), c);
        bonifs.push({ prodId: target, cant, promoId: pr.id, valor });
        aplicadas.push({ id: pr.id, nombre: pr.nombre, detalle: `${cant} bulto(s) sin cargo`, monto: valor, bultos: cant });
        ls.forEach(l => l.promos.push(pr.id));
      }
      const resto = qty % cnd.cada;
      if (qty > 0 && resto > 0) hints.push({ promoId: pr.id, txt: `Sumá ${cnd.cada - resto} bulto(s) más de ${alcanceCorto(pr)} y te bonifican ${cnd.bonif} (${pr.nombre}).` });
    } else if (pr.tipo === 'escala') {
      if (!ls.length) continue;
      const tramos = (cnd.tramos || []).slice().sort((a, b) => a.desde - b.desde);
      const t = tramos.filter(t => qty >= t.desde).pop();
      if (t) ls.forEach(l => l.cands.push({ pct: t.pct, promoId: pr.id }));
      const next = tramos.find(x => x.desde > qty);
      if (next) hints.push({ promoId: pr.id, txt: `Con ${next.desde - qty} bulto(s) más de ${alcanceCorto(pr)} llegás al ${next.pct}% (${pr.nombre}).` });
    } else if (pr.tipo === 'pct') {
      if (!ls.length) continue;
      if (qty >= (cnd.minimo || 0)) ls.forEach(l => l.cands.push({ pct: cnd.pct, promoId: pr.id }));
      else hints.push({ promoId: pr.id, txt: `Desde ${cnd.minimo} bultos de ${alcanceCorto(pr)} obtenés ${cnd.pct}% (${pr.nombre}).` });
    } else if (pr.tipo === 'combo') {
      const req = cnd.req || [];
      const veces = Math.min(...req.map(r => { const l = lineas.find(x => x.prodId === r.prodId); return l ? Math.floor(l.cant / r.cant) : 0; }));
      if (veces >= 1) req.forEach(r => { const l = lineas.find(x => x.prodId === r.prodId); l.cands.push({ pct: cnd.pct, promoId: pr.id }); });
      else if (req.some(r => lineas.find(x => x.prodId === r.prodId))) hints.push({ promoId: pr.id, txt: `Completá el combo "${pr.nombre}" para obtener ${cnd.pct}% en esos productos.` });
    } else if (pr.tipo === 'contado') {
      if (opts.formaPago === 'Contado' && ls.length) ls.forEach(l => { l.acum.push({ pct: cnd.pct, promoId: pr.id }); });
    }
  }

  // Mejor descuento por línea (no acumulables) + acumulables (contado), tope 40%
  const porPromo = {};
  for (const l of lineas) {
    const best = l.cands.sort((a, b) => b.pct - a.pct)[0];
    const partes = (best ? [best] : []).concat(l.acum);
    const total = sum(partes, x => x.pct);
    const k = total > 40 ? 40 / total : 1;
    const p = prod(l.prodId);
    l.bruto = l.precio * l.cant;
    l.desc = round2(total * k);
    l.descMonto = round2(l.bruto * l.desc / 100);
    partes.forEach(x => { l.promos.push(x.promoId); porPromo[x.promoId] = (porPromo[x.promoId] || 0) + l.bruto * x.pct * k / 100; });
    l.neto = round2(l.bruto - l.descMonto);
    l.internos = round2(l.neto * internosPct(p) / 100);
    l.kg = p.kgBulto * l.cant;
    delete l.cands; delete l.acum;
  }
  Object.entries(porPromo).forEach(([pid, monto]) => { const pr = promo(pid); aplicadas.push({ id: pid, nombre: pr.nombre, detalle: promoDescripcion(pr), monto: round2(monto) }); });

  const bruto = sum(lineas, l => l.bruto);
  const descuentos = sum(lineas, l => l.descMonto);
  const neto = round2(bruto - descuentos);
  const internos = round2(sum(lineas, l => l.internos));
  const iva = round2(neto * imp.iva / 100);
  const percep = (c && c.condIva === 'Responsable Inscripto' && c.padronIIBB) ? round2(neto * imp.percepIIBB / 100) : 0;
  const total = round2(neto + internos + iva + percep);
  const bultos = sum(lineas, l => l.cant) + sum(bonifs, b => b.cant);
  const kg = sum(lineas, l => l.kg) + sum(bonifs, b => prod(b.prodId).kgBulto * b.cant);
  const bonifValor = sum(bonifs, b => b.valor);
  return { lineas, bonifs, hints, aplicadas, bruto, descuentos, bonifValor, neto, internos, iva, percep, total, bultos, kg };
}
function alcanceCorto(pr) {
  const a = pr.alcance || {};
  if (a.tipo === 'productos' && a.valores.length === 1) return prod(a.valores[0])?.nombre || '';
  if (a.tipo === 'categoria' || a.tipo === 'marca') return a.valores.join('/');
  return 'los productos de la promo';
}

/* ---------- Clientes: saldo, crédito y envases ---------- */
function facturasCliente(cid) { return DB.facturas.filter(f => f.clienteId === cid && f.estado !== 'Anulada'); }
function saldoCliente(cid) { return round2(sum(facturasCliente(cid), f => f.saldo)); }
function vencidoCliente(cid, fecha = today()) {
  return facturasCliente(cid).filter(f => f.saldo > 0.5 && f.vto < fecha);
}
function diasMoraMax(cid) { const v = vencidoCliente(cid); return v.length ? Math.max(...v.map(f => diffDays(today(), f.vto))) : 0; }
function evalCredito(c, totalNuevo) {
  if (c.estado === 'Bloqueado') return { ok: false, motivo: 'Cliente bloqueado administrativamente' };
  const mora = diasMoraMax(c.id);
  if (mora > 15) return { ok: false, motivo: `Deuda vencida hace ${mora} días` };
  if (c.condPago > 0) {
    const saldo = saldoCliente(c.id);
    if (saldo + totalNuevo > c.limite) return { ok: false, motivo: `Supera el límite de crédito (${money(c.limite)})` };
  }
  return { ok: true };
}
/* ---------- Comodatos (heladeras, exhibidores, choperas) ---------- */
const TIPOS_ACTIVO = ['Heladera vertical', 'Heladera horizontal', 'Freezer', 'Exhibidor', 'Chopera', 'Dispenser de agua'];
const ESTADOS_ACTIVO = { 'Instalada': 'b-ok', 'En depósito': 'b-sky', 'En service': 'b-warn', 'Dada de baja': 'b-gray' };
function histActivo(a, txt) { (a.historial = a.historial || []).push({ fecha: today(), hora: nowTime(), txt }); }
function altaActivo(d) {
  const a = { id: nextId('act', 'ACT-', 4), tipo: d.tipo, marca: d.marca, modelo: d.modelo || '', serie: d.serie, valor: Number(d.valor) || 0, clienteId: null, desde: null, contrato: '', minimoMensual: 0, estado: 'En depósito', historial: [] };
  histActivo(a, 'Alta en inventario'); DB.comodatos.push(a); save(); return a;
}
function asignarComodato(id, clienteId, { desde, contrato, minimoMensual, obs = '' }) {
  const a = DB.comodatos.find(x => x.id === id);
  const prev = a.clienteId;
  a.clienteId = clienteId; a.desde = desde || today(); a.contrato = contrato || ''; a.minimoMensual = Number(minimoMensual) || 0; a.estado = 'Instalada';
  histActivo(a, prev && prev !== clienteId ? `Trasladado de ${cli(prev)?.razon} a ${cli(clienteId).razon}` : `Instalado en ${cli(clienteId).razon}${contrato ? ' · contrato ' + contrato : ''}${obs ? ' · ' + obs : ''}`);
  save(); return a;
}
function retirarComodato(id, motivo, destino = 'En depósito') {
  const a = DB.comodatos.find(x => x.id === id);
  const c = a.clienteId ? cli(a.clienteId) : null;
  histActivo(a, `${destino === 'En service' ? 'Enviado a service' : destino === 'Dada de baja' ? 'Dado de baja' : 'Retirado'}${c ? ' de ' + c.razon : ''}${motivo ? ' · ' + motivo : ''}`);
  a.estado = destino; if (destino !== 'Instalada') { a.clienteId = null; }
  save(); return a;
}
function compraMensualCliente(cid) { return sum(DB.facturas.filter(f => f.clienteId === cid && f.fecha > addDays(today(), -30)), f => sum(f.lineas, l => l.cant)); }

function envasesCliente(c) { return c.envases || (c.envases = {}); }
function envasesDeLineas(calc, factor = 1) {
  // unidades de envase que salen con los productos retornables (botellas + cajones)
  const env = {};
  const add = (pid, cant) => {
    const p = prod(pid); if (!p.envase) return;
    if (p.envase === 'BOT1L') { env.BOT1L = (env.BOT1L || 0) + cant * p.unidadesBulto * factor; env.CAJ12 = (env.CAJ12 || 0) + cant * factor; }
    else env[p.envase] = (env[p.envase] || 0) + cant * factor;
  };
  calc.lineas.forEach(l => add(l.prodId, l.cant));
  calc.bonifs.forEach(b => add(b.prodId, b.cant));
  return env;
}

/* ---------- Pedidos ---------- */
function crearPedido({ clienteId, items, origen = 'Preventa', preventistaId, formaPago, obs = '', fecha }) {
  const c = cli(clienteId);
  fecha = fecha || today();
  formaPago = formaPago || (c.condPago > 0 ? 'Cuenta corriente' : 'Contado');
  const calc = calcPedido(clienteId, items, { formaPago, fecha });
  const cr = evalCredito(c, calc.total);
  const pe = {
    id: nextId('ped', 'PED-', 5), fecha, hora: nowTime(), fechaEntrega: nextWorkday(fecha), clienteId, origen,
    preventistaId: preventistaId || ruta(c.rutaId)?.empleadoId, formaPago, obs, calc,
    estado: cr.ok ? 'aprobado' : 'bloqueado', motivoBloqueo: cr.ok ? '' : cr.motivo, hojaId: null, facturaId: null, historial: []
  };
  delete pe.calc.hints;
  pe.historial.push({ fecha, hora: pe.hora, txt: `Pedido tomado (${origen})` });
  if (!cr.ok) pe.historial.push({ fecha, hora: pe.hora, txt: `Bloqueado: ${cr.motivo}` });
  // consumo de presupuesto de promociones
  calc.aplicadas.forEach(a => { const pr = promo(a.id); if (pr) { pr.consumido = round2((pr.consumido || 0) + (pr.unidadPresupuesto === 'bultos' ? (a.bultos || 0) : a.monto)); pr.usos = (pr.usos || 0) + 1; } });
  DB.pedidos.push(pe);
  c.ultimaVisita = fecha;
  save();
  return pe;
}
function aprobarPedido(id, txt = 'Liberado por administración') {
  const pe = pedido(id); pe.estado = 'aprobado'; pe.motivoBloqueo = '';
  pe.historial.push({ fecha: today(), hora: nowTime(), txt }); save();
}
function anularPedido(id, motivo = 'Anulado') {
  const pe = pedido(id); pe.estado = 'anulado';
  pe.historial.push({ fecha: today(), hora: nowTime(), txt: motivo }); save();
}
const ESTADOS_PEDIDO = {
  bloqueado: ['Bloqueado', 'b-bad'], aprobado: ['Aprobado', 'b-sky'], en_carga: ['En armado', 'b-indigo'],
  en_reparto: ['En reparto', 'b-teal'], entregado: ['Entregado', 'b-ok'], parcial: ['Entrega parcial', 'b-warn'],
  rechazado: ['Rechazado', 'b-bad'], anulado: ['Anulado', 'b-gray']
};
function registrarNoCompra(clienteId, motivo, preventistaId, fecha = today()) {
  DB.noCompras.push({ id: nextId('nc', 'NC', 5), fecha, hora: nowTime(), clienteId, motivo, preventistaId });
  const c = cli(clienteId); c.ultimaVisita = fecha; save();
}

/* ---------- Agenda de repositores ---------- */
function agendaRepositor(empId, dia) {
  const ids = DB.clientes.filter(c => c.repositorId === empId && (c.diasReposicion || []).includes(dia) && c.estado !== 'Inactivo').map(c => c.id);
  return ordenarRuta(ids).map(cli);
}

/* ---------- Hojas de ruta / armado de carga ---------- */
function ordenarRuta(clienteIds) {
  // vecino más cercano desde el depósito
  const dep = DB.config.deposito;
  let cur = { x: dep.x, y: dep.y }; const rest = clienteIds.slice(); const out = [];
  while (rest.length) {
    let bi = 0, bd = Infinity;
    rest.forEach((id, i) => { const c = cli(id); const d = Math.hypot(c.x - cur.x, c.y - cur.y); if (d < bd) { bd = d; bi = i; } });
    const id = rest.splice(bi, 1)[0]; out.push(id); cur = cli(id);
  }
  return out;
}
function distanciaRuta(clienteIds) {
  const dep = DB.config.deposito; let cur = dep, d = 0;
  clienteIds.forEach(id => { const c = cli(id); d += Math.hypot(c.x - cur.x, c.y - cur.y); cur = c; });
  d += Math.hypot(dep.x - cur.x, dep.y - cur.y);
  return d * 0.018; // unidades de mapa → km aproximados
}
function crearHoja({ fecha, vehiculoId, choferId, ayudanteId, pedidoIds, rutaId }) {
  const peds = pedidoIds.map(pedido);
  const orden = ordenarRuta([...new Set(peds.map(p => p.clienteId))]);
  const seq = [];
  orden.forEach(cid => peds.filter(p => p.clienteId === cid).forEach(p => seq.push(p.id)));
  const h = {
    id: nextId('hoja', 'HR-', 4), fecha: fecha || nextWorkday(today()), vehiculoId, choferId, ayudanteId, rutaId,
    pedidos: seq, estado: 'armada', entregas: {}, creada: today() + ' ' + nowTime(), km: round2(distanciaRuta(orden)), cot: null, salida: null, regreso: null, rendicion: null
  };
  seq.forEach(id => { const p = pedido(id); p.estado = 'en_carga'; p.hojaId = h.id; p.historial.push({ fecha: today(), hora: nowTime(), txt: `Asignado a ${h.id}` }); h.entregas[id] = { estado: 'pendiente' }; });
  DB.hojas.push(h); save();
  return h;
}
function consolidado(h) {
  const m = {};
  h.pedidos.forEach(id => {
    const pe = pedido(id);
    pe.calc.lineas.forEach(l => { m[l.prodId] = (m[l.prodId] || 0) + l.cant; });
    pe.calc.bonifs.forEach(b => { m[b.prodId] = (m[b.prodId] || 0) + b.cant; });
  });
  return Object.entries(m).map(([prodId, cant]) => ({ prodId, cant, kg: cant * prod(prodId).kgBulto })).sort((a, b) => prod(a.prodId).categoria.localeCompare(prod(b.prodId).categoria) || b.cant - a.cant);
}
function quitarDeHoja(hojaId, pedidoId) {
  const h = hoja(hojaId); if (h.estado !== 'armada') return;
  h.pedidos = h.pedidos.filter(x => x !== pedidoId); delete h.entregas[pedidoId];
  const p = pedido(pedidoId); p.estado = 'aprobado'; p.hojaId = null; save();
}
function facturarPedido(pe, h) {
  const c = cli(pe.clienteId);
  const tipo = c.condIva === 'Responsable Inscripto' ? 'A' : 'B';
  const pv = DB.config.empresa.puntoVenta;
  DB.seq['fac' + tipo] = (DB.seq['fac' + tipo] || 0) + 1;
  const f = {
    id: nextId('fac', 'F', 6), tipo, pv, numero: `${pad(pv, 4)}-${pad(DB.seq['fac' + tipo], 8)}`, fecha: today(),
    vto: addDays(today(), c.condPago || 0), clienteId: c.id, pedidoId: pe.id, hojaId: h ? h.id : null,
    lineas: clone(pe.calc.lineas), bonifs: clone(pe.calc.bonifs), neto: pe.calc.neto, internos: pe.calc.internos, iva: pe.calc.iva,
    percep: pe.calc.percep, total: pe.calc.total, saldo: pe.calc.total, estado: 'Pendiente',
    cae: String(7) + String(Math.floor(1e12 + rnd() * 8.9e12)).slice(0, 13), vtoCae: addDays(today(), 10), notas: []
  };
  DB.facturas.push(f); pe.facturaId = f.id;
  return f;
}
function despacharHoja(hojaId) {
  const h = hoja(hojaId);
  const carga = consolidado(h);
  h.pedidos.forEach(id => {
    const pe = pedido(id);
    if (!pe.facturaId) facturarPedido(pe, h);
    pe.estado = 'en_reparto';
    pe.historial.push({ fecha: today(), hora: nowTime(), txt: `Facturado y despachado en ${h.id}` });
  });
  carga.forEach(x => descontarFEFO(x.prodId, x.cant, h.id, 'Carga camión'));
  h.carga = carga;
  h.cot = String(Math.floor(1e11 + rnd() * 8.9e11));
  h.salida = nowTime(); h.estado = 'en_ruta';
  save();
}
function emitirNC(f, lineasNC, motivo) {
  const c = cli(f.clienteId);
  const imp = DB.config.impuestos;
  const neto = round2(sum(lineasNC, l => l.neto));
  const internos = round2(sum(lineasNC, l => l.internos));
  const iva = round2(neto * imp.iva / 100);
  const percep = f.percep ? round2(neto * imp.percepIIBB / 100) : 0;
  const total = round2(neto + internos + iva + percep);
  DB.seq['nc' + f.tipo] = (DB.seq['nc' + f.tipo] || 0) + 1;
  const nc = { id: nextId('ncr', 'NC', 6), tipo: f.tipo, numero: `${pad(f.pv, 4)}-${pad(DB.seq['nc' + f.tipo], 8)}`, fecha: today(), clienteId: c.id, facturaId: f.id, motivo, lineas: lineasNC, neto, internos, iva, percep, total, cae: String(7) + String(Math.floor(1e12 + rnd() * 8.9e12)).slice(0, 13) };
  DB.notas.push(nc);
  f.saldo = round2(Math.max(0, f.saldo - total));
  f.notas.push(nc.id);
  actualizarEstadoFactura(f);
  return nc;
}
function actualizarEstadoFactura(f) {
  if (f.saldo <= 0.5) { f.saldo = 0; f.estado = 'Pagada'; }
  else if (f.saldo < f.total - 0.5) f.estado = 'Parcial';
  else f.estado = 'Pendiente';
  if (f.notas.length && f.saldo === 0 && sum(f.notas.map(id => DB.notas.find(n => n.id === id)), n => n.total) >= f.total - 1) f.estado = 'Anulada NC';
}
function registrarEntrega(hojaId, pedidoId, { resultado, motivo = '', entregado = null, cobro = null, envasesRetirados = {}, obs = '' }) {
  const h = hoja(hojaId); const pe = pedido(pedidoId); const c = cli(pe.clienteId); const f = factura(pe.facturaId);
  const e = h.entregas[pedidoId];
  e.estado = resultado; e.motivo = motivo; e.hora = nowTime(); e.obs = obs; e.firma = resultado !== 'rechazado';
  e.envasesRetirados = envasesRetirados; e.devuelto = {};
  if (resultado === 'rechazado') {
    pe.calc.lineas.forEach(l => e.devuelto[l.prodId] = (e.devuelto[l.prodId] || 0) + l.cant);
    pe.calc.bonifs.forEach(b => e.devuelto[b.prodId] = (e.devuelto[b.prodId] || 0) + b.cant);
    emitirNC(f, clone(pe.calc.lineas), 'Rechazo: ' + motivo);
    pe.estado = 'rechazado';
  } else if (resultado === 'parcial') {
    const lineasNC = [];
    pe.calc.lineas.forEach(l => {
      const ent = Math.min(l.cant, Math.max(0, entregado?.[l.prodId] ?? l.cant));
      const dev = l.cant - ent;
      if (dev > 0) {
        e.devuelto[l.prodId] = (e.devuelto[l.prodId] || 0) + dev;
        const k = dev / l.cant;
        lineasNC.push({ prodId: l.prodId, cant: dev, precio: l.precio, desc: l.desc, neto: round2(l.neto * k), internos: round2(l.internos * k) });
      }
    });
    if (lineasNC.length) emitirNC(f, lineasNC, 'Entrega parcial: ' + motivo);
    pe.estado = lineasNC.length ? 'parcial' : 'entregado';
  } else {
    pe.estado = 'entregado';
  }
  // envases: entregados al cliente y retirados
  if (resultado !== 'rechazado') {
    const factor = {}; // fracción entregada por producto
    const envEnt = {};
    const add = (pid, cant) => { const p = prod(pid); if (!p.envase) return; if (p.envase === 'BOT1L') { envEnt.BOT1L = (envEnt.BOT1L || 0) + cant * p.unidadesBulto; envEnt.CAJ12 = (envEnt.CAJ12 || 0) + cant; } else envEnt[p.envase] = (envEnt[p.envase] || 0) + cant; };
    pe.calc.lineas.forEach(l => add(l.prodId, l.cant - (e.devuelto[l.prodId] || 0)));
    pe.calc.bonifs.forEach(b => add(b.prodId, b.cant));
    const ce = envasesCliente(c);
    Object.entries(envEnt).forEach(([k, v]) => ce[k] = (ce[k] || 0) + v);
    Object.entries(envasesRetirados).forEach(([k, v]) => ce[k] = (ce[k] || 0) - (Number(v) || 0));
    e.envasesEntregados = envEnt;
  }
  if (cobro && cobro.importe > 0) {
    const r = registrarCobro(c.id, cobro.importe, cobro.medio, { origen: 'Reparto', hojaId, empleadoId: h.choferId, facturaIds: [f.id], detalle: cobro.detalle || '' });
    e.cobro = { medio: cobro.medio, importe: cobro.importe, reciboId: r.id };
  }
  pe.historial.push({ fecha: today(), hora: e.hora, txt: `Entrega: ${resultado}${motivo ? ' (' + motivo + ')' : ''}` });
  if (h.pedidos.every(id => h.entregas[id].estado !== 'pendiente')) { h.estado = 'finalizada'; h.regreso = nowTime(); }
  save();
}
function esperadoRendicion(h) {
  const cobros = h.pedidos.map(id => h.entregas[id].cobro).filter(Boolean);
  const efectivo = sum(cobros.filter(x => x.medio === 'Efectivo'), x => x.importe);
  const cheques = sum(cobros.filter(x => x.medio === 'Cheque'), x => x.importe);
  const transferencias = sum(cobros.filter(x => x.medio === 'Transferencia' || x.medio === 'QR / Billetera'), x => x.importe);
  const devuelto = {};
  h.pedidos.forEach(id => Object.entries(h.entregas[id].devuelto || {}).forEach(([k, v]) => devuelto[k] = (devuelto[k] || 0) + v));
  const envases = {};
  h.pedidos.forEach(id => Object.entries(h.entregas[id].envasesRetirados || {}).forEach(([k, v]) => envases[k] = (envases[k] || 0) + (Number(v) || 0)));
  const ctaCte = sum(h.pedidos.filter(id => h.entregas[id].estado !== 'rechazado'), id => factura(pedido(id).facturaId).saldo);
  return { efectivo, cheques, transferencias, devuelto, envases, ctaCte };
}
/* Movimiento de caja con hora y usuario; abre la caja del día si nadie la abrió */
function pushCaja(m) {
  if (typeof autoAbrirCaja === 'function') autoAbrirCaja();
  const u = typeof USER !== 'undefined' && USER ? USER.usuario : 'sistema';
  DB.caja.push({ id: nextId('caja', 'CJ', 5), fecha: today(), hora: nowTime(), usuario: u, ...m });
}
function rendirHoja(hojaId, real, obs = '') {
  if ((real.efectivo || real.cheques) && typeof assertCajaAbierta === 'function') assertCajaAbierta();
  const h = hoja(hojaId); const esp = esperadoRendicion(h);
  Object.entries(real.devuelto || esp.devuelto).forEach(([pid, cant]) => { if (cant > 0) devolverAStock(pid, Number(cant), h.id); });
  Object.entries(real.envases || esp.envases).forEach(([k, v]) => { DB.envaseStock[k] = (DB.envaseStock[k] || 0) + (Number(v) || 0); });
  const dif = {
    efectivo: round2((real.efectivo ?? esp.efectivo) - esp.efectivo),
    cheques: round2((real.cheques ?? esp.cheques) - esp.cheques)
  };
  h.rendicion = { fecha: today(), hora: nowTime(), esperado: esp, real, dif, obs };
  h.estado = 'rendida';
  if (real.efectivo) { pushCaja({ concepto: `Rendición ${h.id} · ${emp(h.choferId)?.nombre}`, ingreso: real.efectivo, egreso: 0, medio: 'Efectivo' }); }
  if (real.cheques) { pushCaja({ concepto: `Cheques rendición ${h.id}`, ingreso: real.cheques, egreso: 0, medio: 'Cheque' }); }
  if (dif.efectivo < -0.5) pushCaja({ concepto: `Faltante a cargo de ${emp(h.choferId)?.nombre} (${h.id})`, ingreso: 0, egreso: 0, medio: 'Faltante', faltante: -dif.efectivo });
  save();
}
const ESTADOS_HOJA = { armada: ['Armada', 'b-indigo'], en_ruta: ['En ruta', 'b-teal'], finalizada: ['A rendir', 'b-warn'], rendida: ['Rendida', 'b-ok'] };

/* ---------- Cobranzas ---------- */
function registrarCobro(clienteId, importe, medio, { origen = 'Oficina', hojaId = null, empleadoId = null, facturaIds = null, detalle = '', retenciones = 0 } = {}) {
  if (origen === 'Oficina' && (medio === 'Efectivo' || medio === 'Cheque') && typeof assertCajaAbierta === 'function') assertCajaAbierta();
  let rest = round2(importe + retenciones);
  let fs = facturasCliente(clienteId).filter(f => f.saldo > 0.5);
  if (facturaIds) fs = fs.sort((a, b) => (facturaIds.includes(b.id) ? 1 : 0) - (facturaIds.includes(a.id) ? 1 : 0) || a.fecha.localeCompare(b.fecha));
  else fs = fs.sort((a, b) => a.fecha.localeCompare(b.fecha));
  const imput = [];
  for (const f of fs) { if (rest <= 0.5) break; const t = Math.min(f.saldo, rest); f.saldo = round2(f.saldo - t); rest = round2(rest - t); imput.push({ facturaId: f.id, importe: round2(t) }); actualizarEstadoFactura(f); }
  const r = { id: nextId('rec', 'R', 6), numero: `${pad(DB.config.empresa.puntoVenta, 4)}-${pad(DB.seq.rec, 8)}`, fecha: today(), hora: nowTime(), clienteId, importe: round2(importe), retenciones, medio, detalle, origen, hojaId, empleadoId, imputaciones: imput, aCuenta: rest > 0.5 ? rest : 0 };
  DB.recibos.push(r);
  if (origen === 'Oficina' && (medio === 'Efectivo' || medio === 'Cheque')) pushCaja({ concepto: `Cobro ${cli(clienteId).razon} · recibo ${r.numero}`, ingreso: importe, egreso: 0, medio });
  save();
  return r;
}
function movimientosCtaCte(cid) {
  const m = [];
  DB.facturas.filter(f => f.clienteId === cid).forEach(f => m.push({ fecha: f.fecha, tipo: `Factura ${f.tipo}`, num: f.numero, debe: f.total, haber: 0, ref: f.id }));
  DB.notas.filter(n => n.clienteId === cid).forEach(n => m.push({ fecha: n.fecha, tipo: `Nota de crédito ${n.tipo}`, num: n.numero, debe: 0, haber: n.total, ref: n.id }));
  DB.recibos.filter(r => r.clienteId === cid).forEach(r => m.push({ fecha: r.fecha, tipo: `Recibo (${r.medio})`, num: r.numero, debe: 0, haber: r.importe + (r.retenciones || 0), ref: r.id }));
  m.sort((a, b) => a.fecha.localeCompare(b.fecha));
  let s = 0; m.forEach(x => { s = round2(s + x.debe - x.haber); x.saldo = s; });
  return m;
}
function aging(cid) {
  const b = { '0-7': 0, '8-15': 0, '16-30': 0, '+30': 0, 'a vencer': 0 };
  facturasCliente(cid).filter(f => f.saldo > 0.5).forEach(f => {
    const d = diffDays(today(), f.vto);
    if (d < 0) b['a vencer'] += f.saldo; else if (d <= 7) b['0-7'] += f.saldo; else if (d <= 15) b['8-15'] += f.saldo; else if (d <= 30) b['16-30'] += f.saldo; else b['+30'] += f.saldo;
  });
  return b;
}

/* ---------- Compras ---------- */
function ventaDiaria(pid, dias = 14) {
  const desde = addDays(today(), -dias);
  let n = 0;
  DB.facturas.forEach(f => { if (f.fecha > desde) { f.lineas.forEach(l => { if (l.prodId === pid) n += l.cant; }); (f.bonifs || []).forEach(b => { if (b.prodId === pid) n += b.cant; }); } });
  return n / (dias * 6 / 7);
}
function enTransito(pid) { return sum(DB.ocs.filter(o => o.estado === 'Enviada'), o => sum(o.items.filter(i => i.prodId === pid), i => i.cant)); }
function sugerenciaCompra() {
  return DB.productos.filter(p => p.activo).map(p => {
    const vd = ventaDiaria(p.id);
    const st = disponible(p);
    const tr = enTransito(p.id);
    const lt = prov(p.proveedorId)?.leadTime || 3;
    const objetivo = Math.ceil(vd * (lt + DB.config.diasCoberturaObjetivo));
    const cobertura = vd > 0 ? st / vd : 99;
    const sug = Math.max(0, Math.max(objetivo, p.stockMin) - st - tr);
    return { p, vd, st, tr, cobertura, sug: Math.ceil(sug / 10) * 10, lt };
  });
}
function crearOC(proveedorId, items, obs = '') {
  const oc = { id: nextId('oc', 'OC-', 5), fecha: today(), proveedorId, items: items.map(i => ({ ...i, costo: i.costo ?? prod(i.prodId).costo })), estado: 'Enviada', obs, entregaEstimada: addDays(today(), prov(proveedorId).leadTime) };
  oc.total = round2(sum(oc.items, i => i.cant * i.costo));
  DB.ocs.push(oc); save(); return oc;
}
function recibirOC(ocId, recibidos, nroRemito = '') {
  const oc = DB.ocs.find(o => o.id === ocId);
  recibidos.forEach(r => {
    if (r.cant > 0) {
      const p = prod(r.prodId);
      ingresarStock(r.prodId, r.cant, r.venc || addDays(today(), p.vidaUtil), r.lote || ('L' + today().replace(/-/g, '').slice(2)), oc.id, 'Compra');
      // costo promedio ponderado
      const stockPrev = stockTotal(p) - r.cant; const costoOC = oc.items.find(i => i.prodId === r.prodId)?.costo || p.costo;
      p.costo = Math.round((p.costo * Math.max(0, stockPrev) + costoOC * r.cant) / Math.max(1, stockPrev + r.cant));
    }
  });
  oc.estado = 'Recibida'; oc.recepcion = { fecha: today(), remito: nroRemito, items: recibidos };
  oc.diferencias = oc.items.filter(i => (recibidos.find(r => r.prodId === i.prodId)?.cant || 0) !== i.cant).length;
  save();
}

/* ---------- Indicadores ---------- */
function ventasEntre(desde, hasta) {
  const fs = DB.facturas.filter(f => f.fecha >= desde && f.fecha <= hasta);
  const ncs = DB.notas.filter(n => n.fecha >= desde && n.fecha <= hasta);
  const neto = sum(fs, f => f.neto) - sum(ncs, n => n.neto);
  const total = sum(fs, f => f.total) - sum(ncs, n => n.total);
  const bultos = sum(fs, f => sum(f.lineas, l => l.cant)) - sum(ncs, n => sum(n.lineas, l => l.cant));
  const costo = sum(fs, f => sum(f.lineas, l => l.cant * prod(l.prodId).costo) + sum(f.bonifs || [], b => b.cant * prod(b.prodId).costo)) - sum(ncs, n => sum(n.lineas, l => l.cant * prod(l.prodId).costo));
  return { neto, total, bultos, costo, margen: neto - costo, facturas: fs.length };
}
function ventasPorDia(dias) {
  const out = [];
  for (let i = dias - 1; i >= 0; i--) { const d = addDays(today(), -i); const v = ventasEntre(d, d); out.push({ fecha: d, ...v }); }
  return out;
}
function alertas() {
  const a = [];
  DB.productos.forEach(p => {
    const d = disponible(p);
    if (d < p.stockMin) a.push({ tipo: 'stock', nivel: d <= 0 ? 'bad' : 'warn', txt: `${p.nombre}: disponible ${d} bultos (mínimo ${p.stockMin})`, ir: 'deposito' });
    const venc = stockVencido(p);
    if (venc > 0) a.push({ tipo: 'venc', nivel: 'bad', txt: `${p.nombre}: ${venc} bultos vencidos sin dar de baja`, ir: 'deposito' });
    const v = proxVenc(p);
    if (v && diffDays(v.venc, today()) <= DB.config.alertaVencDias) a.push({ tipo: 'venc', nivel: 'warn', txt: `${p.nombre}: lote ${v.lote} vence el ${fmtDate(v.venc)} (${v.cant} bultos)`, ir: 'deposito' });
  });
  DB.pedidos.filter(p => p.estado === 'bloqueado').forEach(p => a.push({ tipo: 'pedido', nivel: 'bad', txt: `${p.id} de ${cli(p.clienteId).razon} bloqueado: ${p.motivoBloqueo}`, ir: 'pedidos' }));
  DB.hojas.filter(h => h.estado === 'finalizada').forEach(h => a.push({ tipo: 'rendicion', nivel: 'warn', txt: `${h.id} (${emp(h.choferId)?.nombre}) finalizó y está pendiente de rendición`, ir: 'rendicion' }));
  if (DB.cajas) {
    DB.cajas.sesiones.filter(s => s.estado === 'abierta' && s.fecha < today()).forEach(s => a.push({ tipo: 'caja', nivel: 'bad', txt: `La caja del ${fmtDate(s.fecha)} quedó sin cerrar`, ir: 'caja' }));
    DB.cajas.sesiones.filter(s => s.cierre && !s.revisada && s.fecha >= addDays(today(), -7)).forEach(s => a.push({ tipo: 'caja', nivel: 'warn', txt: `Cierre de caja del ${fmtDate(s.fecha)} con ${s.cierre.diferencia < 0 ? 'faltante' : 'sobrante'} de ${money(Math.abs(s.cierre.diferencia))} sin revisar`, ir: 'caja' }));
  }
  DB.vehiculos.forEach(v => { if (diffDays(v.vtv, today()) < 30) a.push({ tipo: 'flota', nivel: 'warn', txt: `VTV de ${v.patente} vence el ${fmtDate(v.vtv)}`, ir: 'rutas' }); });
  DB.promociones.filter(p => p.activo && p.presupuesto && p.consumido / p.presupuesto > .85).forEach(p => a.push({ tipo: 'promo', nivel: 'warn', txt: `Promo "${p.nombre}" consumió ${Math.round(p.consumido / p.presupuesto * 100)}% del presupuesto`, ir: 'promociones' }));
  return a;
}
