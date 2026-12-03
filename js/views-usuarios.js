/* ==========================================================
   Usuarios, perfiles y registro de actividad
   ========================================================== */
const US = { tab: 'usuarios', fu: '' };
VIEWS.usuarios = {
  title: 'Usuarios y permisos', sub: 'Cuentas de acceso, perfiles y registro de actividad', icon: 'shield', group: 'Gestión',
  render(el) {
    const tabs = [['usuarios', 'Usuarios'], ['perfiles', 'Perfiles y permisos']];
    if (US.tab === 'actividad') US.tab = 'usuarios';
    const admin = can('gestionarUsuarios');
    let body = '';
    if (US.tab === 'usuarios') {
      body = table([
        { h: 'Usuario', f: u => `<div class="flex">${avatar(u.nombre, ROLES[u.rol].color, 32)}<div><span class="strong">${esc(u.nombre)}</span><div class="small muted mono">${esc(u.usuario)}</div></div></div>` },
        { h: 'Perfil', f: u => `<span class="badge plain" style="background:${ROLES[u.rol].color}22;color:${ROLES[u.rol].color}">${ROLES[u.rol].nombre}</span>` },
        { h: 'Vinculado a', f: u => u.empleadoId ? `${esc(emp(u.empleadoId)?.nombre || '')}<div class="small muted">${esc(emp(u.empleadoId)?.rol || '')}${u.rol === 'preventista' && DB.rutas.find(r => r.empleadoId === u.empleadoId) ? ' · Ruta ' + DB.rutas.find(r => r.empleadoId === u.empleadoId).nombre : ''}</div>` : '<span class="muted">—</span>' },
        { h: 'Correo', f: u => `<span class="small">${esc(u.email || '')}</span>` },
        { h: 'Último acceso', f: u => u.ultimoAcceso ? `<span class="small">${fmtDate(u.ultimoAcceso.slice(0, 10))} ${u.ultimoAcceso.slice(11)}</span>` : '<span class="muted small">Nunca</span>' },
        { h: 'Estado', f: u => badge(u.activo ? 'Activo' : 'Desactivado', u.activo ? 'b-ok' : 'b-gray') + (u.id === USER.id ? ' ' + badge('Vos', 'b-sky', true) : '') },
        { h: '', cls: 'r', f: u => admin ? `<button class="btn xs" data-ed="${u.id}">${icon('edit', 'ico-sm')} Editar</button>` : '' }
      ], DB.usuarios.slice().sort((a, b) => Object.keys(ROLES).indexOf(a.rol) - Object.keys(ROLES).indexOf(b.rol)));
    } else if (US.tab === 'perfiles') {
      const roles = Object.keys(ROLES);
      body = `<div class="card-b"><div class="grid g-3">${roles.map(r => { const R = ROLES[r]; const vs = R.vistas === '*' ? Object.keys(VIEWS) : R.vistas; return `<div class="card" style="box-shadow:none"><div class="card-h"><span class="lu-ico" style="background:${R.color}">${icon(R.icon, 'ico-sm')}</span><div><h3>${R.nombre}</h3><div class="sub">${DB.usuarios.filter(u => u.rol === r).length} usuario(s)${R.propio ? ' · ve solo sus datos' : ''}</div></div></div><div class="card-b"><div class="small" style="color:var(--text-2);line-height:1.45">${esc(R.desc)}</div><div class="flex wrap mt-s" style="gap:5px">${vs.filter(v => VIEWS[v]).map(v => `<span class="badge plain b-gray">${VIEWS[v].title}</span>`).join('')}</div></div></div>`; }).join('')}</div></div>
        <div class="divider" style="margin:0"></div>
        <div class="card-h"><h3>Matriz de acciones por perfil</h3></div>
        ${table([{ h: 'Acción', f: k => `<span class="strong">${PERMISOS_NOMBRE[k]}</span>` }, ...roles.map(r => ({ h: ROLES[r].nombre.replace(' de ventas', '').replace('Jefe de ', ''), cls: 'c', f: k => PERMISOS[k].includes(r) ? `<span class="perm-yes">${icon('checkCircle', 'ico-sm').replace('class="ico-sm"', 'class="ico-sm" style="margin:auto"')}</span>` : `<span class="perm-no">—</span>` }))], Object.keys(PERMISOS))}`;
    } else {
      let rows = DB.auditoria.slice().reverse();
      if (US.fu) rows = rows.filter(a => a.usuario === US.fu);
      body = `<div class="card-h"><select class="input sm" id="usF" style="width:auto"><option value="">Todos los usuarios</option>${opt(DB.usuarios, US.fu, u => [u.usuario, `${u.nombre} (${u.usuario})`])}</select><div class="right"><span class="small muted">${rows.length} registros</span><button class="btn sm" id="usCsv">${icon('download', 'ico-sm')} Exportar</button></div></div>` +
        table([{ h: 'Fecha y hora', f: a => `${fmtDate(a.fecha)} <span class="muted small">${a.hora}</span>` }, { h: 'Usuario', f: a => `${esc(a.nombre)}<div class="small muted mono">${esc(a.usuario)}</div>` }, { h: 'Perfil', f: a => `<span class="small">${ROLES[a.rol]?.nombre || a.rol}</span>` }, { h: 'Acción', f: a => `<span class="strong">${esc(a.accion)}</span>` }, { h: 'Detalle', f: a => `<span class="small">${esc(a.detalle)}</span>` }], rows.slice(0, 400), { maxH: 600, empty: 'Todavía no hay actividad registrada. Cada ingreso y operación importante queda anotada acá.' });
    }
    el.innerHTML = `
      <div class="grid g-4">
        ${kpi('Usuarios activos', DB.usuarios.filter(u => u.activo).length, { ico: 'users', tone: 'sky', foot: `${DB.usuarios.length} cuentas en total` })}
        ${kpi('Perfiles', Object.keys(ROLES).length, { ico: 'shield', tone: 'indigo', foot: 'Cada uno con sus pantallas y acciones' })}
        ${kpi('Ingresos hoy', DB.auditoria.filter(a => a.fecha === today() && a.accion === 'Ingreso al sistema').length, { ico: 'logout', tone: 'teal', foot: new Set(DB.auditoria.filter(a => a.fecha === today()).map(a => a.usuario)).size + ' usuarios distintos' })}
        ${kpi('Acciones registradas hoy', DB.auditoria.filter(a => a.fecha === today()).length, { ico: 'clipboard', tone: 'violet', foot: 'Pedidos, cobros, despachos, cambios' })}
      </div>
      <div class="card mt"><div class="pill-tabs">${tabs.map(([k, t]) => `<button class="${US.tab === k ? 'on' : ''}" data-tab="${k}">${t}</button>`).join('')}<div style="margin-left:auto;padding:7px 0">${admin && US.tab === 'usuarios' ? `<button class="btn sm primary" id="usNew">${icon('plus', 'ico-sm')} Nuevo usuario</button>` : ''}</div></div><div class="card-b flush">${body}</div></div>
      ${can('verAuditoria') ? `<div class="note mt">${icon('audit')}<div style="flex:1">El registro completo de ingresos y operaciones está en <b>Auditoría</b>.</div><button class="btn sm" data-go="auditoria" style="flex:none">Ir a Auditoría</button></div>` : ''}
      ${!admin ? `<div class="note mt">${icon('info')}<div>Solo el perfil Administrador puede crear, editar o desactivar usuarios.</div></div>` : `<div class="note mt">${icon('alert')}<div>Prototipo: las contraseñas se guardan con un resumen simple en este navegador. En producción el ingreso se valida en un servidor con contraseñas cifradas y, idealmente, doble factor.</div></div>`}`;
    $$('[data-tab]', el).forEach(b => b.onclick = () => { US.tab = b.dataset.tab; rerender(); });
    $$('[data-go]', el).forEach(b => b.onclick = () => go(b.dataset.go));
    $$('[data-ed]', el).forEach(b => b.onclick = () => editarUsuario(b.dataset.ed));
    if ($('#usNew', el)) $('#usNew', el).onclick = () => editarUsuario(null);
    const f = $('#usF', el); if (f) f.onchange = () => { US.fu = f.value; rerender(); };
    const c = $('#usCsv', el); if (c) c.onclick = () => downloadFile('registro_actividad.csv', toCSV(DB.auditoria.slice().reverse(), [{ h: 'Fecha', v: a => a.fecha }, { h: 'Hora', v: a => a.hora }, { h: 'Usuario', v: a => a.usuario }, { h: 'Perfil', v: a => ROLES[a.rol]?.nombre }, { h: 'Acción', v: a => a.accion }, { h: 'Detalle', v: a => a.detalle }]), 'text/csv');
  }
};
const ROL_EMPLEADO = { preventista: 'Preventista', chofer: 'Chofer', repositor: 'Repositor', supervisor: 'Supervisor' };
function editarUsuario(id) {
  const u = id ? clone(DB.usuarios.find(x => x.id === id)) : { usuario: '', nombre: '', email: '', rol: 'administrativo', empleadoId: null, activo: true };
  const render = m => {
    const necesitaEmp = ['preventista', 'chofer', 'repositor'].includes(u.rol);
    const emps = DB.empleados.filter(e => e.rol === ROL_EMPLEADO[u.rol]);
    $('.modal-b', m).innerHTML = `<div class="form-grid">
      ${field('Nombre y apellido', `<input class="input" id="uNom" value="${esc(u.nombre)}">`)}
      ${field('Usuario', `<input class="input" id="uUsr" value="${esc(u.usuario)}" ${id ? 'disabled' : ''} placeholder="sin espacios">`)}
      ${field('Correo electrónico', `<input class="input" id="uMail" value="${esc(u.email || '')}">`)}
      ${field('Perfil', `<select class="input" id="uRol">${opt(Object.entries(ROLES), u.rol, ([k, r]) => [k, r.nombre])}</select>`)}
      <div class="full small muted" style="margin-top:-4px">${esc(ROLES[u.rol].desc)}</div>
      ${ROL_EMPLEADO[u.rol] ? field(necesitaEmp ? 'Vincular con el empleado (obligatorio: define qué ruta, camión o zona ve)' : 'Vincular con el empleado (opcional)', `<select class="input" id="uEmp"><option value="">—</option>${opt(emps, u.empleadoId, e => [e.id, e.nombre])}</select>`, 'full') : ''}
      ${field(id ? 'Nueva contraseña (vacío = no cambiar)' : 'Contraseña inicial', `<input class="input" id="uPass" type="text" value="${id ? '' : '1234'}">`)}
      ${field('Estado', `<label class="check" style="height:36px"><input type="checkbox" id="uAct" ${u.activo ? 'checked' : ''} ${id === USER.id ? 'disabled' : ''}> Usuario activo</label>`)}
    </div>`;
    const sync = () => { u.nombre = $('#uNom', m).value; if (!id) u.usuario = $('#uUsr', m).value; u.email = $('#uMail', m).value; u.empleadoId = $('#uEmp', m)?.value || null; u.activo = $('#uAct', m).checked; };
    $('#uRol', m).onchange = e => { sync(); u.rol = e.target.value; u.empleadoId = null; render(m); };
    m._sync = sync;
  };
  openModal({
    title: id ? 'Editar usuario' : 'Nuevo usuario', body: '',
    footer: `<button class="btn" data-close>Cancelar</button><button class="btn primary" id="uOk">Guardar</button>`,
    onMount: m => {
      render(m);
      $('#uOk', m).onclick = () => {
        m._sync();
        const pass = $('#uPass', m).value;
        if (!u.nombre.trim()) return toast('Completá el nombre', 'bad');
        if (!id) {
          u.usuario = u.usuario.trim().toLowerCase();
          if (!/^[a-z0-9._-]{3,}$/.test(u.usuario)) return toast('Usuario: mínimo 3 caracteres, sin espacios', 'bad');
          if (DB.usuarios.some(x => x.usuario === u.usuario)) return toast('Ese usuario ya existe', 'bad');
          if (pass.length < 4) return toast('La contraseña debe tener al menos 4 caracteres', 'bad');
        }
        if (['preventista', 'chofer', 'repositor'].includes(u.rol) && !u.empleadoId) return toast('Vinculá el usuario con un empleado', 'bad');
        const admins = DB.usuarios.filter(x => x.rol === 'administrador' && x.activo && x.id !== id).length;
        if (id && (u.rol !== 'administrador' || !u.activo) && DB.usuarios.find(x => x.id === id).rol === 'administrador' && admins === 0) return toast('Tiene que quedar al menos un administrador activo', 'bad');
        if (id) {
          const o = DB.usuarios.find(x => x.id === id);
          const antes = clone(o);
          Object.assign(o, { nombre: u.nombre, email: u.email, rol: u.rol, empleadoId: u.empleadoId, activo: id === USER.id ? true : u.activo });
          if (pass) o.pass = hashPass(pass);
          const cambios = diffCampos(antes, o, { nombre: 'Nombre', email: 'Correo', rol: 'Perfil', empleadoId: 'Empleado vinculado', activo: 'Activo' }, { rol: r => ROLES[r]?.nombre, empleadoId: e => emp(e)?.nombre || '—', activo: fmtSiNo });
          if (pass) cambios.push({ campo: 'Contraseña', antes: '••••', despues: 'nueva' });
          audit(antes.rol !== o.rol ? 'Usuario modificado · cambio de perfil' : !o.activo && antes.activo ? 'Usuario desactivado' : 'Usuario modificado', o.usuario, { cambios });
        } else {
          DB.usuarios.push({ id: 'U-' + u.usuario, usuario: u.usuario, nombre: u.nombre, email: u.email, rol: u.rol, empleadoId: u.empleadoId, pass: hashPass(pass), activo: u.activo, alta: today(), ultimoAcceso: null });
          audit('Usuario creado', `${u.usuario} · ${ROLES[u.rol].nombre}`);
        }
        save(); closeModal(); toast('Usuario guardado'); renderUserChip(); rerender();
      };
    }
  });
}
function miCuenta() {
  openModal({
    title: 'Mi cuenta', size: 'narrow',
    body: `<div class="flex" style="margin-bottom:14px">${avatar(USER.nombre, ROLES[USER.rol].color, 44)}<div><div class="strong">${esc(USER.nombre)}</div><div class="small muted">${ROLES[USER.rol].nombre} · ${esc(USER.usuario)}</div></div></div>
      <div class="form-grid">${field('Contraseña actual', `<input class="input" type="password" id="mcA">`, 'full')}${field('Nueva contraseña', `<input class="input" type="password" id="mcN">`)}${field('Repetir', `<input class="input" type="password" id="mcR">`)}</div>`,
    footer: `<button class="btn" data-close>Cancelar</button><button class="btn primary" id="mcOk">Cambiar contraseña</button>`,
    onMount: m => $('#mcOk', m).onclick = () => {
      if (hashPass($('#mcA', m).value) !== USER.pass) return toast('La contraseña actual no es correcta', 'bad');
      const n = $('#mcN', m).value; if (n.length < 4) return toast('Mínimo 4 caracteres', 'bad');
      if (n !== $('#mcR', m).value) return toast('Las contraseñas no coinciden', 'bad');
      USER.pass = hashPass(n); save(); audit('Cambio de contraseña'); closeModal(); toast('Contraseña actualizada');
    }
  });
}
