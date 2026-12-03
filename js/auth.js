/* ==========================================================
   Usuarios, perfiles, permisos, sesión y auditoría
   ========================================================== */
const ROLES = {
  administrador: {
    nombre: 'Administrador', color: '#0ea5e9', icon: 'shield',
    desc: 'Acceso total, configuración del sistema y gestión de usuarios.',
    vistas: '*', inicio: 'tablero'
  },
  gerente: {
    nombre: 'Gerente', color: '#6366f1', icon: 'chart',
    desc: 'Ve toda la operación, aprueba créditos, precios y promociones. No administra usuarios.',
    vistas: ['tablero', 'preventa', 'pedidos', 'clientes', 'productos', 'promociones', 'trade', 'armado', 'reparto', 'rendicion', 'deposito', 'rutas', 'compras', 'facturacion', 'cobranzas', 'caja', 'reportes', 'usuarios', 'auditoria', 'gps'], inicio: 'tablero'
  },
  administrativo: {
    nombre: 'Administrativo', color: '#14b8a6', icon: 'invoice',
    desc: 'Facturación, notas de crédito, cobranzas, cuentas corrientes, caja y liberación de pedidos.',
    vistas: ['tablero', 'pedidos', 'clientes', 'productos', 'facturacion', 'cobranzas', 'caja', 'rendicion', 'reportes'], inicio: 'cobranzas'
  },
  supervisor: {
    nombre: 'Supervisor de ventas', color: '#8b5cf6', icon: 'target',
    desc: 'Controla preventistas y repositores, rutas, promociones y seguimiento de la flota.',
    vistas: ['tablero', 'preventa', 'pedidos', 'clientes', 'productos', 'promociones', 'trade', 'reparto', 'gps', 'rutas', 'reportes'], inicio: 'tablero'
  },
  preventista: {
    nombre: 'Preventista', color: '#0284c7', icon: 'clipboard',
    desc: 'Toma pedidos de su ruta, consulta sus clientes y el estado de sus pedidos.',
    vistas: ['preventa', 'pedidos', 'clientes'], inicio: 'preventa', propio: true
  },
  chofer: {
    nombre: 'Chofer', color: '#0d9488', icon: 'truck',
    desc: 'Ve su hoja de ruta del día y registra entregas, rechazos, cobros y envases.',
    vistas: ['reparto'], inicio: 'reparto', propio: true
  },
  deposito: {
    nombre: 'Jefe de depósito', color: '#f59e0b', icon: 'warehouse',
    desc: 'Arma la carga, despacha camiones, controla stock, envases, recepción de compras y rendiciones.',
    vistas: ['tablero', 'armado', 'reparto', 'gps', 'rendicion', 'deposito', 'rutas', 'compras'], inicio: 'armado'
  },
  compras: {
    nombre: 'Compras', color: '#64748b', icon: 'shopping',
    desc: 'Reposición, órdenes de compra, proveedores, costos y precios.',
    vistas: ['compras', 'deposito', 'productos', 'reportes'], inicio: 'compras'
  },
  repositor: {
    nombre: 'Repositor', color: '#06b6d4', icon: 'camera',
    desc: 'Registra sus visitas a puntos de venta: reposición, góndola, heladeras y material promocional.',
    vistas: ['trade', 'clientes'], inicio: 'trade', propio: true
  }
};

/* Acciones con permiso: qué perfiles pueden hacerlas */
const PERMISOS = {
  tomarPedido: ['administrador', 'gerente', 'supervisor', 'preventista'],
  liberarPedido: ['administrador', 'gerente', 'administrativo'],
  anularPedido: ['administrador', 'gerente', 'administrativo'],
  editarClientes: ['administrador', 'gerente', 'administrativo', 'supervisor'],
  editarPrecios: ['administrador', 'gerente', 'compras'],
  gestionarPromos: ['administrador', 'gerente', 'supervisor'],
  armarCarga: ['administrador', 'gerente', 'deposito'],
  registrarEntrega: ['administrador', 'gerente', 'chofer', 'deposito'],
  rendir: ['administrador', 'gerente', 'administrativo', 'deposito'],
  ajustarStock: ['administrador', 'gerente', 'deposito'],
  bajaVencimiento: ['administrador', 'gerente', 'deposito'],
  gestionarComodatos: ['administrador', 'gerente', 'deposito', 'supervisor'],
  verGPS: ['administrador', 'gerente', 'supervisor', 'deposito'],
  gestionarGPS: ['administrador', 'gerente'],
  comprar: ['administrador', 'gerente', 'compras', 'deposito'],
  emitirNC: ['administrador', 'gerente', 'administrativo'],
  cobrar: ['administrador', 'gerente', 'administrativo'],
  movimientosCaja: ['administrador', 'gerente', 'administrativo'],
  cerrarCaja: ['administrador', 'gerente', 'administrativo'],
  reabrirCaja: ['administrador', 'gerente'],
  configurarCaja: ['administrador', 'gerente'],
  registrarVisita: ['administrador', 'gerente', 'supervisor', 'repositor'],
  editarRutas: ['administrador', 'gerente', 'supervisor'],
  configurar: ['administrador'],
  gestionarUsuarios: ['administrador'],
  verAuditoria: ['administrador', 'gerente']
};
const PERMISOS_NOMBRE = {
  tomarPedido: 'Tomar pedidos', liberarPedido: 'Liberar pedidos bloqueados por crédito', anularPedido: 'Anular pedidos',
  editarClientes: 'Alta y edición de clientes', editarPrecios: 'Editar productos y precios', gestionarPromos: 'Crear y editar promociones',
  armarCarga: 'Armar carga, facturar y despachar', registrarEntrega: 'Registrar entregas y cobros en ruta', rendir: 'Cerrar rendiciones de choferes',
  ajustarStock: 'Ajustes de stock', bajaVencimiento: 'Baja de stock por vencimiento', gestionarComodatos: 'Asignar, trasladar y retirar comodatos', verGPS: 'Ver ubicaciones y recorridos GPS', gestionarGPS: 'Administrar dispositivos y reglas de GPS', comprar: 'Órdenes de compra y recepción', emitirNC: 'Emitir notas de crédito', cobrar: 'Registrar cobros y recibos',
  movimientosCaja: 'Movimientos de caja', cerrarCaja: 'Abrir caja, arqueo y cierre diario', reabrirCaja: 'Reabrir una caja cerrada, cerrar con rendiciones pendientes y revisar diferencias', configurarCaja: 'Configurar fondo fijo y tolerancia de caja', registrarVisita: 'Registrar visitas a punto de venta', editarRutas: 'Modificar rutas y secuencias',
  configurar: 'Configuración del negocio y del sistema', gestionarUsuarios: 'Gestionar usuarios', verAuditoria: 'Ver registro de actividad'
};

const SESSION_KEY = 'distriflow_session';
let USER = null;

function hashPass(p) { let h = 5381; const s = 'df$' + p + '#2026'; for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0; return (h >>> 0).toString(16); }

function usuariosDemo() {
  const U = (usuario, nombre, rol, empleadoId = null) => ({ id: 'U-' + usuario, usuario, nombre, rol, empleadoId, pass: hashPass('1234'), activo: true, email: usuario + '@distridelsur.example', alta: today(), ultimoAcceso: null });
  return [
    U('admin', 'Laura Domínguez', 'administrador'),
    U('gerente', 'Roberto Sánchez', 'gerente'),
    U('administrativo', 'Valeria Ortiz', 'administrativo'),
    U('supervisor', 'Andrea Ruiz', 'supervisor', 'E11'),
    U('mgomez', 'Martín Gómez', 'preventista', 'E1'),
    U('lfernandez', 'Lucía Fernández', 'preventista', 'E2'),
    U('dramirez', 'Diego Ramírez', 'preventista', 'E3'),
    U('jbenitez', 'Jorge Benítez', 'chofer', 'E4'),
    U('racosta', 'Ramón Acosta', 'chofer', 'E5'),
    U('psosa', 'Pablo Sosa', 'chofer', 'E6'),
    U('deposito', 'Hernán Ibarra', 'deposito'),
    U('compras', 'Gisela Funes', 'compras'),
    U('fpaz', 'Federico Paz', 'preventista', 'E15'),
    U('wgimenez', 'Walter Giménez', 'chofer', 'E16'),
    U('smedina', 'Sofía Medina', 'repositor', 'E9'),
    U('nherrera', 'Nicolás Herrera', 'repositor', 'E10'),
    U('ctorres', 'Camila Torres', 'repositor', 'E12'),
    U('mromero', 'Matías Romero', 'repositor', 'E13'),
    U('jacuna', 'Julieta Acuña', 'repositor', 'E14')
  ];
}
// Completa campos nuevos en datos guardados con versiones anteriores (no borra nada)
function migrarDatos() {
  const C = DB.config, E = C.empresa, D = SEED.config;
  Object.keys(D.empresa).forEach(k => { if (E[k] === undefined) E[k] = D.empresa[k]; });
  if (!C.listas) C.listas = { ...D.listas };
  if (C.pedidoMinimo === undefined) C.pedidoMinimo = 0;
  if (!C.deposito.direccion) C.deposito.direccion = E.domicilio;
  (DB.comodatos || []).forEach(a => {
    if (!a.historial) a.historial = a.desde ? [{ fecha: a.desde, hora: '10:00', txt: a.clienteId ? `Instalado en ${cli(a.clienteId)?.razon || ''}` : 'Alta en inventario' }] : [];
    if (a.valor === undefined) a.valor = a.tipo === 'Chopera' ? 1450000 : 2300000;
    if (a.modelo === undefined) a.modelo = '';
    if (a.contrato === undefined) a.contrato = '';
  });
}
function ensureUsuarios() {
  if (!DB.usuarios || !DB.usuarios.length) DB.usuarios = usuariosDemo();
  if (!DB.auditoria) DB.auditoria = [];
  sembrarAuditoria();
}

/* ---------- Consultas de permisos ---------- */
function can(perm) { return !!USER && (PERMISOS[perm] || []).includes(USER.rol); }
function vistasPermitidas() { if (!USER) return []; const v = ROLES[USER.rol].vistas; return v === '*' ? Object.keys(VIEWS) : v.filter(k => VIEWS[k]); }
function puedeVer(view) { return vistasPermitidas().includes(view); }
function esPropio() { return !!USER && !!ROLES[USER.rol].propio; }
function miEmpleado() { return USER?.empleadoId || null; }
function miRuta() { return DB.rutas.find(r => r.tipo === 'Preventa' && r.empleadoId === miEmpleado())?.id || null; }
function misClientes() {
  if (!esPropio()) return DB.clientes;
  if (USER.rol === 'preventista') return DB.clientes.filter(c => c.rutaId === miRuta());
  if (USER.rol === 'repositor') return DB.clientes.filter(c => c.repositorId === miEmpleado());
  return DB.clientes;
}

/* ---------- Auditoría: ver js/auditoria.js ---------- */
// Registro automático de las acciones de negocio principales
(function wrapForAudit() {
  const wrap = (name, accion, fmt) => {
    const orig = window[name];
    window[name] = function (...args) { const r = orig.apply(this, args); try { audit(accion, fmt(r, ...args)); } catch (e) { } return r; };
  };
  wrap('crearPedido', 'Pedido tomado', r => `${r.id} · ${cli(r.clienteId).razon} · ${money(r.calc.total)}${r.estado === 'bloqueado' ? ' (bloqueado)' : ''}`);
  wrap('aprobarPedido', 'Pedido liberado', (r, id) => `${id} · ${cli(pedido(id).clienteId).razon} · ${money(pedido(id).calc.total)}`);
  wrap('anularPedido', 'Pedido anulado', (r, id, mot) => `${id} · ${cli(pedido(id).clienteId).razon} · ${mot || ''}`);
  wrap('crearHoja', 'Hoja de ruta creada', r => `${r.id} · ${r.pedidos.length} pedidos`);
  wrap('despacharHoja', 'Camión despachado', (r, id) => `${id} · facturado y COT emitido`);
  wrap('registrarEntrega', 'Entrega registrada', (r, h, p, o) => `${p} · ${o.resultado}`);
  wrap('rendirHoja', 'Rendición cerrada', (r, id) => { const h = hoja(id); return `${id} · ${emp(h.choferId)?.nombre}${h.rendicion.dif.efectivo < -0.5 ? ' · faltante ' + money(-h.rendicion.dif.efectivo) : ''}`; });
  wrap('registrarCobro', 'Cobro registrado', r => `${r.numero} · ${cli(r.clienteId).razon} · ${money(r.importe)} ${r.medio}`);
  wrap('emitirNC', 'Nota de crédito emitida', r => `${r.numero} · ${money(r.total)}`);
  wrap('ajusteStock', 'Ajuste de stock', (r, pid, cant, mot) => `${prod(pid).nombre} · ${cant} · ${mot}`);
  wrap('crearOC', 'Orden de compra emitida', r => `${r.id} · ${prov(r.proveedorId).nombre}`);
  wrap('recibirOC', 'Mercadería recibida', (r, id) => id);
})();

/* ---------- Sesión ---------- */
function restaurarSesion() {
  let id = null;
  try { id = sessionStorage.getItem(SESSION_KEY) || localStorage.getItem(SESSION_KEY); } catch (e) { }
  const u = id && DB.usuarios.find(x => x.id === id && x.activo);
  if (u) { USER = u; return true; }
  return false;
}
function iniciarSesion(usuario, pass, recordar) {
  const nom = String(usuario).trim().toLowerCase();
  const u = DB.usuarios.find(x => x.usuario.toLowerCase() === nom);
  const fallos = DB.auditoria.filter(a => a.accion === 'Intento de ingreso fallido' && a.usuario === nom && Date.now() - (a.ts || 0) < 15 * 60000).length;
  if (fallos >= 5) { audit('Bloqueo temporal de ingreso', '5 intentos fallidos en 15 minutos', { usuario: nom, nombre: u?.nombre, rol: u?.rol, nivel: 'critico' }); return { ok: false, msg: 'Demasiados intentos fallidos. El usuario quedó bloqueado por 15 minutos.' }; }
  if (!u || u.pass !== hashPass(pass)) { audit('Intento de ingreso fallido', u ? 'Contraseña incorrecta' : 'Usuario inexistente', { usuario: nom || '(vacío)', nombre: u?.nombre, rol: u?.rol, nivel: fallos >= 2 || !u ? 'critico' : 'sensible' }); return { ok: false, msg: `Usuario o contraseña incorrectos${fallos >= 2 ? ` · quedan ${4 - fallos} intento(s) antes del bloqueo` : ''}` }; }
  if (!u.activo) { audit('Intento de ingreso fallido', 'Usuario desactivado', { usuario: u.usuario, nombre: u.nombre, rol: u.rol, nivel: 'critico' }); return { ok: false, msg: 'El usuario está desactivado. Consultá con el administrador.' }; }
  USER = u; u.ultimoAcceso = today() + ' ' + nowTime();
  try { sessionStorage.setItem(SESSION_KEY, u.id); if (recordar) localStorage.setItem(SESSION_KEY, u.id); else localStorage.removeItem(SESSION_KEY); } catch (e) { }
  audit('Ingreso al sistema');
  save();
  return { ok: true };
}
function cerrarSesion() {
  audit('Salida del sistema');
  USER = null;
  try { sessionStorage.removeItem(SESSION_KEY); localStorage.removeItem(SESSION_KEY); } catch (e) { }
  location.hash = '';
  location.reload();
}

/* ---------- Pantalla de ingreso ---------- */
function mostrarLogin(onOk) {
  document.body.classList.add('logged-out');
  let el = document.getElementById('login');
  if (!el) { el = document.createElement('div'); el.id = 'login'; document.body.appendChild(el); }
  const demo = DB.usuarios.filter(u => u.activo);
  const porRol = Object.keys(ROLES).map(r => ({ r, us: demo.filter(u => u.rol === r) })).filter(x => x.us.length);
  el.innerHTML = `
    <div class="login-bg"></div>
    <div class="login-wrap">
      <div class="login-card">
        <div class="flex" style="gap:12px;margin-bottom:22px">${logoHTML(46) || `<div class="brand-logo"><svg viewBox="0 0 32 32" style="width:24px;height:24px"><path d="M11 5h10l-1.5 5v15.5A2.5 2.5 0 0 1 17 28h-2a2.5 2.5 0 0 1-2.5-2.5V10z" fill="currentColor"/></svg></div>`}<div><div style="font-weight:700;font-size:20px;letter-spacing:-.025em">${esc(nombreNegocio())}</div><div class="small muted">Gestión de distribución · DistriFlow</div></div></div>
        <h2 style="margin:0 0 4px;font-size:22px;letter-spacing:-.4px">Ingresá a tu cuenta</h2>
        <p class="muted" style="margin:0 0 20px;font-size:13.5px">Gestión de distribución de bebidas</p>
        <form id="loginForm" autocomplete="off" class="col" style="gap:14px">
          ${field('Usuario', `<input class="input" id="lgU" placeholder="Ej: admin" style="height:42px" autofocus>`)}
          ${field('Contraseña', `<div style="position:relative"><input class="input" id="lgP" type="password" placeholder="••••" style="height:42px;padding-right:42px"><button type="button" class="btn ghost xs" id="lgEye" style="position:absolute;right:6px;top:8px" aria-label="Mostrar contraseña">${icon('eye', 'ico-sm')}</button></div>`)}
          <label class="check"><input type="checkbox" id="lgR"> Mantener la sesión iniciada en esta computadora</label>
          <div id="lgErr"></div>
          <button class="btn primary" style="height:44px;justify-content:center;font-size:14.5px">${icon('arrowRight', 'ico-sm')} Ingresar</button>
        </form>
        <div class="small muted" style="margin-top:18px;line-height:1.5">${icon('info', 'ico-sm').replace('class="ico-sm"', 'class="ico-sm" style="display:inline;vertical-align:-3px"')} Prototipo de demostración: todos los usuarios de prueba tienen la contraseña <b>1234</b>.</div>
      </div>
      <div class="login-side">
        <div style="font-weight:700;font-size:15px;color:#e6f3ff">Usuarios de prueba</div>
        <div class="small" style="color:#8fb3d6;margin:3px 0 14px">Tocá uno para completar los datos. Cada perfil ve solo sus pantallas y acciones.</div>
        <div class="login-users">${porRol.map(({ r, us }) => `<div class="lu-role"><div class="lu-head"><span class="lu-ico" style="background:${ROLES[r].color}">${icon(ROLES[r].icon, 'ico-sm')}</span><div><div class="lu-rname">${ROLES[r].nombre}</div><div class="lu-rdesc">${esc(ROLES[r].desc)}</div></div></div><div class="lu-chips">${us.map(u => `<button type="button" class="lu-chip" data-u="${esc(u.usuario)}">${esc(u.usuario)}<span>${esc(u.nombre.split(' ')[0])}</span></button>`).join('')}</div></div>`).join('')}</div>
      </div>
    </div>`;
  el.style.display = 'block';
  const u = $('#lgU', el), p = $('#lgP', el);
  $$('[data-u]', el).forEach(b => b.onclick = () => { u.value = b.dataset.u; p.value = '1234'; $$('.lu-chip', el).forEach(x => x.classList.remove('on')); b.classList.add('on'); p.focus(); });
  $('#lgEye', el).onclick = () => p.type = p.type === 'password' ? 'text' : 'password';
  $('#loginForm', el).onsubmit = e => {
    e.preventDefault();
    const r = iniciarSesion(u.value, p.value, $('#lgR', el).checked);
    if (!r.ok) { $('#lgErr', el).innerHTML = `<div class="note bad">${icon('alert')}<div>${r.msg}</div></div>`; return; }
    el.style.display = 'none'; document.body.classList.remove('logged-out');
    onOk();
  };
}

/* ---------- Perfil en la barra lateral ---------- */
function renderUserChip() {
  const r = ROLES[USER.rol];
  const ini = USER.nombre.split(' ').map(x => x[0]).slice(0, 2).join('');
  $('.sidebar-foot').innerHTML = `<div class="user-chip">
    <div class="avatar" id="meBtn" title="Mi cuenta" style="cursor:pointer;background:linear-gradient(135deg, ${r.color}, ${r.color}bb)">${ini}</div>
    <div style="min-width:0;flex:1;cursor:pointer" id="meBtn2" title="Mi cuenta"><div class="user-name" style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(USER.nombre)}</div><div class="user-role">${r.nombre} · ${esc(USER.usuario)}</div></div>
    <button class="icon-btn" id="logoutBtn" title="Cerrar sesión" style="background:transparent;border-color:rgba(255,255,255,.12);color:#9fb6cf;width:34px;height:34px">${icon('logout', 'ico-sm')}</button>
  </div>`;
  $('#meBtn').onclick = $('#meBtn2').onclick = () => miCuenta();
  $('#logoutBtn').onclick = async () => { if (await confirmBox('Cerrar sesión', `¿Salir de la cuenta de ${esc(USER.nombre)}?`, 'Cerrar sesión')) cerrarSesion(); };
}
function pedidosVisibles() {
  if (USER?.rol === 'preventista') { const r = miRuta(); return DB.pedidos.filter(p => p.preventistaId === miEmpleado() || cli(p.clienteId).rutaId === r); }
  return DB.pedidos;
}
function hojasVisibles(hs) { return USER?.rol === 'chofer' ? hs.filter(h => h.choferId === miEmpleado()) : hs; }
function bannerPropio(txt) { return `<div class="role-banner"><span class="lu-ico" style="background:${ROLES[USER.rol].color}">${icon(ROLES[USER.rol].icon, 'ico-sm')}</span><div><b style="color:var(--text)">${esc(USER.nombre)}</b> · ${ROLES[USER.rol].nombre}. ${txt}</div></div>`; }
