/* ==========================================================
   Datos de ejemplo: marcas reales usadas como referencia;
   razones sociales, personas, precios y comercios inventados
   ========================================================== */

/* Mapa de San Salvador de Jujuy: convierte latitud/longitud al plano 1000×640 de los mapas
   (proyección Web Mercator, la misma de OpenStreetMap) */
const GEO = (() => {
  const TS = 256, Z = 15, WORLD = TS * Math.pow(2, Z);
  const lon2px = lon => (lon + 180) / 360 * WORLD;
  const lat2px = lat => { const s = Math.sin(lat * Math.PI / 180); return (0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * WORLD; };
  const centro = { lat: -24.1995, lon: -65.2965 };
  const anchoPx = 3790, esc = 1000 / anchoPx, altoPx = 640 / esc;
  const ox = lon2px(centro.lon) - anchoPx / 2, oy = lat2px(centro.lat) - altoPx / 2;
  const xy = (lat, lon) => ({ x: Math.round((lon2px(lon) - ox) * esc * 10) / 10, y: Math.round((lat2px(lat) - oy) * esc * 10) / 10 });
  // Barrios donde se ubican los comercios de prueba (centro aproximado, dispersión en metros, ruta de preventa, cantidad)
  const barrios = [
    { n: 'Centro', lat: -24.1856, lon: -65.2995, r: 520, ruta: 'RC', cant: 30 },
    { n: 'Cuyaya', lat: -24.1905, lon: -65.2855, r: 330, ruta: 'RC', cant: 10 },
    { n: 'Ciudad de Nieva', lat: -24.1725, lon: -65.3010, r: 420, ruta: 'RN', cant: 14 },
    { n: 'Los Perales', lat: -24.1665, lon: -65.2880, r: 380, ruta: 'RN', cant: 9 },
    { n: 'Mariano Moreno', lat: -24.1615, lon: -65.2990, r: 330, ruta: 'RN', cant: 8 },
    { n: 'Gorriti', lat: -24.1800, lon: -65.3150, r: 330, ruta: 'RN', cant: 9 },
    { n: 'Bajo La Viña', lat: -24.1965, lon: -65.3015, r: 330, ruta: 'RE', cant: 10 },
    { n: 'San Pedrito', lat: -24.2045, lon: -65.2930, r: 360, ruta: 'RE', cant: 9 },
    { n: 'Chijra', lat: -24.2000, lon: -65.2830, r: 300, ruta: 'RE', cant: 7 },
    { n: 'Coronel Arias', lat: -24.2030, lon: -65.3135, r: 330, ruta: 'RE', cant: 7 },
    { n: 'Campo Verde', lat: -24.2120, lon: -65.2960, r: 300, ruta: 'RE', cant: 7 },
    { n: 'Alto Comedero', lat: -24.2320, lon: -65.2665, r: 820, ruta: 'RS', cant: 40 }
  ];
  // Ríos (para el mapa sin conexión)
  const rios = {
    'Río Grande': [[-24.150, -65.338], [-24.163, -65.324], [-24.1745, -65.3125], [-24.1795, -65.3010], [-24.1815, -65.2885], [-24.1860, -65.2770], [-24.1950, -65.2630], [-24.2100, -65.2490], [-24.2250, -65.2350]],
    'Río Xibi Xibi': [[-24.1930, -65.3700], [-24.1905, -65.3400], [-24.1895, -65.3200], [-24.1890, -65.3050], [-24.1880, -65.2920], [-24.1860, -65.2780]]
  };
  return { TS, Z, ox, oy, esc, xy, lon2px, lat2px, barrios, rios, deposito: { lat: -24.2240, lon: -65.2735 } };
})();

const SEED = (() => {
  const config = {
    empresa: {
      nombre: 'Distribuidora del Norte S.A.',
      fantasia: 'Distribuidora del Norte',
      localidad: 'San Salvador de Jujuy', provincia: 'Jujuy', codigoPostal: '4600',
      telefono: '388 422-5500', whatsapp: '388 555-0100', email: 'ventas@distridelnorte.example', web: 'www.distridelnorte.example',
      horario: 'Lunes a viernes de 7 a 17 h · sábados de 7 a 13 h',
      logo: null,
      cuit: '30-71234567-8',
      domicilio: 'Av. Forestal 1450, Alto Comedero',
      iibb: 'A-1-56789-2',
      inicioAct: '2014-03-01',
      condIva: 'Responsable Inscripto',
      puntoVenta: 3
    },
    impuestos: {
      iva: 21,
      percepIIBB: 3,
      internos: { 'Cerveza': 14, 'Gaseosa': 8, 'Energizante': 8, 'Agua': 0, 'Agua saborizada': 4, 'Jugo': 0 }
    },
    moneda: { codigo: 'ARS', nombre: 'Peso argentino', simbolo: '$' },
    listas: { 'Minorista': 0, 'Mayorista': -6, 'Supermercado': -9 },
    pedidoMinimo: 0,
    horaCorte: '18:00',
    alertaVencDias: 30,
    diasCoberturaObjetivo: 10,
    deposito: Object.assign(GEO.xy(GEO.deposito.lat, GEO.deposito.lon), { nombre: 'Depósito central · Alto Comedero' })
  };

  const envases = [
    { id: 'BOT1L', nombre: 'Botella vidrio 1 L', deposito: 900 },
    { id: 'CAJ12', nombre: 'Cajón plástico x12', deposito: 6000 },
    { id: 'BAR30', nombre: 'Barril 30 L', deposito: 95000 },
    { id: 'BID20', nombre: 'Bidón 20 L', deposito: 8000 }
  ];

  // precio = precio de lista minorista por bulto (neto, sin impuestos)
  const P = (id, nombre, marca, categoria, pres, ub, precio, costo, prov, opts = {}) =>
    ({ id, codigo: id, ean: '779' + String(1000000000 + Math.abs(hash(id)) % 8999999999).slice(0, 10), nombre, marca, categoria, presentacion: pres,
       unidadesBulto: ub, precio, costo, proveedorId: prov, kgBulto: opts.kg || 10, stockMin: opts.min || 40,
       envase: opts.envase || null, vidaUtil: opts.vida || 180, activo: true, color: opts.color || null });

  const productos = [
    // Coca-Cola
    P('GA-COL225', 'Coca-Cola 2,25 L', 'Coca-Cola', 'Gaseosa', 'PET 2,25 L', 6, 17400, 12400, 'PR1', { kg: 14, min: 90, color: '#dc2626' }),
    P('GA-COL150', 'Coca-Cola 1,5 L', 'Coca-Cola', 'Gaseosa', 'PET 1,5 L', 6, 12600, 9000, 'PR1', { kg: 9.5, min: 60, color: '#dc2626' }),
    P('GA-COL500', 'Coca-Cola 500 ml', 'Coca-Cola', 'Gaseosa', 'PET 500 ml', 12, 14400, 10200, 'PR1', { kg: 6.5, min: 50, color: '#dc2626' }),
    P('GA-COLLAT', 'Coca-Cola lata 354 ml', 'Coca-Cola', 'Gaseosa', 'Lata 354 ml', 24, 28800, 20600, 'PR1', { kg: 9, min: 40, color: '#dc2626' }),
    P('GA-COLRET', 'Coca-Cola 1 L vidrio retornable', 'Coca-Cola', 'Gaseosa', 'Vidrio 1 L ret.', 12, 15600, 10700, 'PR1', { kg: 19, min: 60, envase: 'BOT1L', color: '#b91c1c' }),
    P('GA-ZER225', 'Coca-Cola Sin Azúcar 2,25 L', 'Coca-Cola', 'Gaseosa', 'PET 2,25 L', 6, 17400, 12400, 'PR1', { kg: 14, min: 40, color: '#111827' }),
    P('GA-LIM225', 'Sprite 2,25 L', 'Sprite', 'Gaseosa', 'PET 2,25 L', 6, 16200, 11500, 'PR1', { kg: 14, min: 50, color: '#16a34a' }),
    P('GA-NAR225', 'Fanta Naranja 2,25 L', 'Fanta', 'Gaseosa', 'PET 2,25 L', 6, 16200, 11500, 'PR1', { kg: 14, min: 50, color: '#ea580c' }),
    P('GA-POM150', 'Schweppes Pomelo 1,5 L', 'Schweppes', 'Gaseosa', 'PET 1,5 L', 6, 12000, 8500, 'PR1', { kg: 9.5, min: 30, color: '#db2777' }),
    P('GA-TON150', 'Schweppes Tónica 1,5 L', 'Schweppes', 'Gaseosa', 'PET 1,5 L', 6, 12300, 8700, 'PR1', { kg: 9.5, min: 20, color: '#64748b' }),
    // Línea Pepsi
    P('GP-PEP225', 'Pepsi 2,25 L', 'Pepsi', 'Gaseosa', 'PET 2,25 L', 6, 15000, 10600, 'PR2', { kg: 14, min: 50, color: '#1d4ed8' }),
    P('GP-PBK225', 'Pepsi Black 2,25 L', 'Pepsi', 'Gaseosa', 'PET 2,25 L', 6, 15000, 10600, 'PR2', { kg: 14, min: 25, color: '#0f172a' }),
    P('GP-PEPLAT', 'Pepsi lata 354 ml', 'Pepsi', 'Gaseosa', 'Lata 354 ml', 24, 25200, 17900, 'PR2', { kg: 9, min: 25, color: '#1d4ed8' }),
    P('GP-7UP225', '7Up 2,25 L', '7Up', 'Gaseosa', 'PET 2,25 L', 6, 14400, 10200, 'PR2', { kg: 14, min: 40, color: '#22c55e' }),
    P('GP-MIR225', 'Mirinda Naranja 2,25 L', 'Mirinda', 'Gaseosa', 'PET 2,25 L', 6, 14400, 10200, 'PR2', { kg: 14, min: 40, color: '#f97316' }),
    P('GP-PDT150', 'Paso de los Toros Pomelo 1,5 L', 'Paso de los Toros', 'Gaseosa', 'PET 1,5 L', 6, 11400, 8000, 'PR2', { kg: 9.5, min: 30, color: '#be185d' }),
    // Manaos
    P('GM-COL225', 'Manaos Cola 2,25 L', 'Manaos', 'Gaseosa', 'PET 2,25 L', 6, 9000, 6300, 'PR4', { kg: 14, min: 80, color: '#7f1d1d' }),
    P('GM-LIM225', 'Manaos Lima Limón 2,25 L', 'Manaos', 'Gaseosa', 'PET 2,25 L', 6, 9000, 6300, 'PR4', { kg: 14, min: 60, color: '#65a30d' }),
    P('GM-NAR225', 'Manaos Naranja 2,25 L', 'Manaos', 'Gaseosa', 'PET 2,25 L', 6, 9000, 6300, 'PR4', { kg: 14, min: 60, color: '#fb923c' }),
    P('GM-POM225', 'Manaos Pomelo 2,25 L', 'Manaos', 'Gaseosa', 'PET 2,25 L', 6, 9000, 6300, 'PR4', { kg: 14, min: 40, color: '#f472b6' }),
    P('GM-UVA225', 'Manaos Uva 2,25 L', 'Manaos', 'Gaseosa', 'PET 2,25 L', 6, 9000, 6300, 'PR4', { kg: 14, min: 40, color: '#7e22ce' }),
    // Cervezas Quilmes y Norte
    P('CE-RUBRET', 'Quilmes Clásica 1 L retornable', 'Quilmes', 'Cerveza', 'Vidrio 1 L ret.', 12, 31200, 22400, 'PR2', { kg: 20, min: 80, envase: 'BOT1L', vida: 150, color: '#1e40af' }),
    P('CE-RUB473', 'Quilmes Clásica lata 473 ml', 'Quilmes', 'Cerveza', 'Lata 473 ml', 24, 52800, 38200, 'PR2', { kg: 12, min: 60, vida: 270, color: '#1e40af' }),
    P('CE-NEG473', 'Quilmes Stout lata 473 ml', 'Quilmes', 'Cerveza', 'Lata 473 ml', 24, 57600, 41500, 'PR2', { kg: 12, min: 30, vida: 270, color: '#422006' }),
    P('CE-IPA473', 'Quilmes Red Lager lata 473 ml', 'Quilmes', 'Cerveza', 'Lata 473 ml', 24, 57600, 41500, 'PR2', { kg: 12, min: 25, vida: 240, color: '#9a3412' }),
    P('CE-POR340', 'Quilmes Clásica porrón 340 ml', 'Quilmes', 'Cerveza', 'Vidrio 340 ml', 24, 46800, 33700, 'PR2', { kg: 13, min: 30, vida: 240, color: '#1e40af' }),
    P('CE-BAR30', 'Quilmes Clásica barril 30 L', 'Quilmes', 'Cerveza', 'Barril 30 L', 1, 99000, 71000, 'PR2', { kg: 42, min: 8, envase: 'BAR30', vida: 60, color: '#1e40af' }),
    P('CN-RUBRET', 'Norte 1 L retornable', 'Norte', 'Cerveza', 'Vidrio 1 L ret.', 12, 28800, 20600, 'PR5', { kg: 20, min: 70, envase: 'BOT1L', vida: 150, color: '#b45309' }),
    P('CN-RUB473', 'Norte lata 473 ml', 'Norte', 'Cerveza', 'Lata 473 ml', 24, 48000, 34600, 'PR5', { kg: 12, min: 50, vida: 270, color: '#b45309' }),
    // Aguas
    P('AG-SG200', 'Villavicencio sin gas 2 L', 'Villavicencio', 'Agua', 'PET 2 L', 6, 8400, 5700, 'PR3', { kg: 12.5, min: 60, vida: 365, color: '#0ea5e9' }),
    P('AG-CG150', 'Villavicencio con gas 1,5 L', 'Villavicencio', 'Agua', 'PET 1,5 L', 6, 7800, 5300, 'PR3', { kg: 9.5, min: 40, vida: 365, color: '#0284c7' }),
    P('AG-SG500', 'Villavicencio sin gas 500 ml', 'Villavicencio', 'Agua', 'PET 500 ml', 12, 9000, 6100, 'PR3', { kg: 6.5, min: 40, vida: 365, color: '#38bdf8' }),
    P('AG-BID20', 'Agua de mesa Yungas bidón 20 L retornable', 'Yungas', 'Agua', 'Bidón 20 L ret.', 1, 6900, 4200, 'PR6', { kg: 21, min: 30, envase: 'BID20', vida: 120, color: '#0369a1' }),
    // Aguas saborizadas
    P('AS-POM150', 'Levité Pomelo 1,5 L', 'Levité', 'Agua saborizada', 'PET 1,5 L', 6, 10200, 7100, 'PR3', { kg: 9.5, min: 40, vida: 240, color: '#f472b6' }),
    P('AS-NAR150', 'Levité Naranja 1,5 L', 'Levité', 'Agua saborizada', 'PET 1,5 L', 6, 10200, 7100, 'PR3', { kg: 9.5, min: 40, vida: 240, color: '#fb923c' }),
    P('AS-MAN150', 'Levité Manzana 1,5 L', 'Levité', 'Agua saborizada', 'PET 1,5 L', 6, 10200, 7100, 'PR3', { kg: 9.5, min: 30, vida: 240, color: '#84cc16' }),
    P('AS-LIM500', 'Levité Pera 500 ml', 'Levité', 'Agua saborizada', 'PET 500 ml', 12, 11400, 7900, 'PR3', { kg: 6.5, min: 25, vida: 200, color: '#a3e635' }),
    P('AS-AQP150', 'Aquarius Pomelo 1,5 L', 'Aquarius', 'Agua saborizada', 'PET 1,5 L', 6, 10800, 7600, 'PR1', { kg: 9.5, min: 30, vida: 240, color: '#ec4899' }),
    P('AS-H2O150', 'H2Oh! Limoneto 1,5 L', 'H2Oh!', 'Agua saborizada', 'PET 1,5 L', 6, 10200, 7200, 'PR2', { kg: 9.5, min: 30, vida: 240, color: '#eab308' }),
    // Jugos
    P('JU-NAR1L', 'Cepita Naranja 1 L', 'Cepita', 'Jugo', 'Tetra 1 L', 12, 19200, 13400, 'PR1', { kg: 12.5, min: 30, vida: 300, color: '#f97316' }),
    P('JU-DUR1L', 'Cepita Durazno 1 L', 'Cepita', 'Jugo', 'Tetra 1 L', 12, 19200, 13400, 'PR1', { kg: 12.5, min: 25, vida: 300, color: '#fdba74' }),
    P('JU-MUL200', 'Cepita Multifruta 200 ml', 'Cepita', 'Jugo', 'Tetra 200 ml', 24, 15600, 10700, 'PR1', { kg: 5.2, min: 30, vida: 300, color: '#e879f9' }),
    // Energizantes
    P('EN-VOL473', 'Monster Energy lata 473 ml', 'Monster', 'Energizante', 'Lata 473 ml', 24, 62400, 44500, 'PR1', { kg: 12, min: 20, vida: 365, color: '#4d7c0f' })
  ];

  const proveedores = [
    { id: 'PR1', nombre: 'Embotelladora Coca-Cola NOA (ejemplo)', cuit: '30-60000001-1', contacto: 'Mariana Sosa', tel: '0387 455-1001', email: 'pedidos@cocacola-noa.example', leadTime: 2, condPago: 15, minimo: 'Camión completo (600 bultos)' },
    { id: 'PR2', nombre: 'Cervecería y Maltería Quilmes · Pepsi (ejemplo)', cuit: '30-60000002-2', contacto: 'Gustavo Peralta', tel: '0381 455-2002', email: 'ventas@quilmes-noa.example', leadTime: 3, condPago: 21, minimo: '300 bultos' },
    { id: 'PR3', nombre: 'Aguas Danone · Villavicencio y Levité (ejemplo)', cuit: '30-60000003-3', contacto: 'Laura Quiroga', tel: '0387 455-3003', email: 'comercial@danone-noa.example', leadTime: 4, condPago: 30, minimo: '200 bultos' },
    { id: 'PR4', nombre: 'Manaos · Refres Now (ejemplo)', cuit: '30-60000004-4', contacto: 'Hernán Vidal', tel: '0387 455-4004', email: 'pedidos@manaos-noa.example', leadTime: 3, condPago: 15, minimo: '300 bultos' },
    { id: 'PR5', nombre: 'Cerveza Norte · CCU (ejemplo)', cuit: '30-60000005-5', contacto: 'Carolina Paz', tel: '0387 455-5005', email: 'ventas@norte-ccu.example', leadTime: 3, condPago: 21, minimo: '200 bultos' },
    { id: 'PR6', nombre: 'Aguas de las Yungas S.R.L.', cuit: '30-60000006-6', contacto: 'Ezequiel Romero', tel: '388 455-6006', email: 'pedidos@aguasyungas.example', leadTime: 2, condPago: 15, minimo: '50 bidones' }
  ];

  const empleados = [
    { id: 'E1', nombre: 'Martín Gómez', rol: 'Preventista', tel: '388 512-3001', color: '#0ea5e9' },
    { id: 'E2', nombre: 'Lucía Fernández', rol: 'Preventista', tel: '388 512-3002', color: '#6366f1' },
    { id: 'E3', nombre: 'Diego Ramírez', rol: 'Preventista', tel: '388 512-3003', color: '#14b8a6' },
    { id: 'E4', nombre: 'Jorge Benítez', rol: 'Chofer', tel: '388 512-3004', color: '#0284c7' },
    { id: 'E5', nombre: 'Ramón Acosta', rol: 'Chofer', tel: '388 512-3005', color: '#7c3aed' },
    { id: 'E6', nombre: 'Pablo Sosa', rol: 'Chofer', tel: '388 512-3006', color: '#0d9488' },
    { id: 'E7', nombre: 'Kevin Molina', rol: 'Ayudante', tel: '388 512-3007' },
    { id: 'E8', nombre: 'Franco Ledesma', rol: 'Ayudante', tel: '388 512-3008' },
    { id: 'E9', nombre: 'Sofía Medina', rol: 'Repositor', tel: '388 512-3009', color: '#8b5cf6' },
    { id: 'E10', nombre: 'Nicolás Herrera', rol: 'Repositor', tel: '388 512-3010', color: '#06b6d4' },
    { id: 'E12', nombre: 'Camila Torres', rol: 'Repositor', tel: '388 512-3012', color: '#ec4899' },
    { id: 'E13', nombre: 'Matías Romero', rol: 'Repositor', tel: '388 512-3013', color: '#22c55e' },
    { id: 'E14', nombre: 'Julieta Acuña', rol: 'Repositor', tel: '388 512-3014', color: '#f97316' },
    { id: 'E15', nombre: 'Federico Paz', rol: 'Preventista', tel: '388 512-3015', color: '#3b82f6' },
    { id: 'E16', nombre: 'Walter Giménez', rol: 'Chofer', tel: '388 512-3016', color: '#2563eb' },
    { id: 'E17', nombre: 'Lautaro Vera', rol: 'Ayudante', tel: '388 512-3017' },
    { id: 'E11', nombre: 'Andrea Ruiz', rol: 'Supervisor', tel: '388 512-3011' }
  ];

  const vehiculos = [
    { id: 'V1', patente: 'AE 123 CD', modelo: 'Mercedes-Benz Accelo 815', capBultos: 420, capKg: 5500, choferId: 'E4', ayudanteId: 'E7', vtv: '2027-03-15', seguro: '2027-01-31', km: 184320, gpsId: 'GPS-1001' },
    { id: 'V2', patente: 'AF 456 EF', modelo: 'Ford Cargo 1723', capBultos: 620, capKg: 9000, choferId: 'E5', ayudanteId: 'E8', vtv: '2026-12-20', seguro: '2027-02-28', km: 241870, gpsId: 'GPS-1002' },
    { id: 'V3', patente: 'AG 789 GH', modelo: 'Iveco Daily 70C', capBultos: 360, capKg: 4500, choferId: 'E6', ayudanteId: null, vtv: '2027-06-10', seguro: '2027-04-30', km: 98210, gpsId: 'GPS-1003' },
    { id: 'V4', patente: 'AH 321 JK', modelo: 'Mercedes-Benz Atego 1726', capBultos: 560, capKg: 8000, choferId: 'E16', ayudanteId: 'E17', vtv: '2027-08-22', seguro: '2027-05-31', km: 132450, gpsId: 'GPS-1004' }
  ];

  const rutas = [
    { id: 'RN', nombre: 'Norte · Nieva y Los Perales', tipo: 'Preventa', empleadoId: 'E1', vehiculoId: 'V2', color: '#0ea5e9' },
    { id: 'RC', nombre: 'Centro · Cuyaya', tipo: 'Preventa', empleadoId: 'E2', vehiculoId: 'V1', color: '#6366f1' },
    { id: 'RE', nombre: 'Sur · Bajo La Viña y Chijra', tipo: 'Preventa', empleadoId: 'E15', vehiculoId: 'V4', color: '#3b82f6' },
    { id: 'RS', nombre: 'Alto Comedero', tipo: 'Preventa', empleadoId: 'E3', vehiculoId: 'V3', color: '#14b8a6' },
    { id: 'RP1', nombre: 'Reposición Zona 1', tipo: 'Reposición', empleadoId: 'E9', color: '#8b5cf6' },
    { id: 'RP2', nombre: 'Reposición Zona 2', tipo: 'Reposición', empleadoId: 'E10', color: '#06b6d4' },
    { id: 'RP3', nombre: 'Reposición Zona 3', tipo: 'Reposición', empleadoId: 'E12', color: '#ec4899' },
    { id: 'RP4', nombre: 'Reposición Zona 4', tipo: 'Reposición', empleadoId: 'E13', color: '#22c55e' },
    { id: 'RP5', nombre: 'Reposición Zona 5', tipo: 'Reposición', empleadoId: 'E14', color: '#f97316' }
  ];

  // 160 comercios: los primeros con nombre fijo y el resto combinando tipo + nombre
  const nombres = (() => {
    const base = [
      ['Kiosco El Sol', 'Kiosco'], ['Almacén Doña Rosa', 'Almacén'], ['Supermercado Los Andes', 'Supermercado'], ['Bar La Birra', 'Bar / Restaurante'],
      ['Maxikiosco 24 Horas', 'Kiosco'], ['Despensa Don Pedro', 'Almacén'], ['Autoservicio La Esquina', 'Autoservicio'], ['Parrilla El Fogón', 'Bar / Restaurante'],
      ['Estación Ruta 9', 'Estación de servicio'], ['Mayorista San Martín', 'Mayorista'], ['Pizzería Napoli', 'Bar / Restaurante'], ['Supermercado Del Centro', 'Supermercado'],
      ['Peña El Cardón', 'Bar / Restaurante'], ['Mayorista Xibi Xibi', 'Mayorista'], ['Supermercado Norteño', 'Supermercado'], ['Estación Alto Comedero', 'Estación de servicio']
    ];
    const tipos = [
      ['Kiosco', ['Kiosco', 'Maxikiosco', 'Drugstore', 'Kiosco'], 50], ['Almacén', ['Almacén', 'Despensa', 'Almacén'], 42], ['Autoservicio', ['Autoservicio', 'Minimercado'], 24],
      ['Bar / Restaurante', ['Bar', 'Parrilla', 'Pizzería', 'Café', 'Rotisería', 'Bodegón', 'Resto', 'Club'], 28], ['Supermercado', ['Supermercado'], 5],
      ['Mayorista', ['Mayorista'], 3], ['Estación de servicio', ['Estación', 'Parador'], 8]
    ];
    const n = ['Los Ceibos', 'Belgrano', 'Plaza', 'Humahuaca', 'Rivadavia', 'Estrella', 'La Familia', 'Central', 'Colegio', 'Nuevo Día', 'El Trébol', 'Sabores', 'Los Lapachos', 'La Ribera', 'Tilcara', 'San José', 'Purmamarca', 'Nieva', 'Las Flores', 'Don Carlos', 'Ahorro', 'Hospital', 'Santa Ana', 'El Progreso', 'Los Álamos', 'La Rueda', 'Don Juan', 'El Cardón', 'La Amistad', 'El Cruce', 'Mi Barrio', 'La Victoria', 'San Cayetano', 'Los Hermanos', 'La Placita', 'Don Luis', 'La Cumbre', 'El Molino', 'Las Acacias', 'Güemes', 'Moreno', 'Sarmiento', 'Alem', 'Urquiza', 'Italia', 'España', 'Colón', '9 de Julio', 'Brown', 'Lavalle', 'Pellegrini', 'La Perla', 'El Rápido', 'Tres Hermanos', 'Los Tilos', 'La Unión', 'San Expedito', 'Las Yungas', 'Las Palmeras', 'Don Bosco', 'Santa Rita', 'El Hornero', 'La Paz', 'Las Heras', 'Libertad', 'Patricios', 'Chijra', 'El Éxodo', 'El Puente', 'La Rotonda', 'Cuyaya', 'San Lorenzo', 'Los Robles', 'Mitre', 'El Paraíso', 'Don Ramón', 'La Esperanza', 'Yala', 'El Encuentro', 'Doña Marta', 'Los Primos', 'San Martín', 'El Mirador', 'La Estación', '23 de Agosto', 'Las Rosas', 'El Prado', 'Zapla', 'Don Tito', 'Pachamama'];
    const out = base.slice(); const used = new Set(base.map(b => b[0]));
    let k = 0;
    tipos.forEach(([canal, pref, cant]) => {
      const ya = out.filter(o => o[1] === canal).length;
      for (let i = ya; i < cant; i++) {
        let nom; do { nom = pref[(k * 3 + i * 2) % pref.length] + ' ' + n[(k * 37 + 11) % n.length]; k++; } while (used.has(nom));
        used.add(nom); out.push([nom, canal]);
      }
    });
    return out;
  })();
  const calles = {
    'Centro': ['Belgrano', 'Alvear', 'Lamadrid', 'Güemes', 'Necochea', 'Senador Pérez', 'Otero', 'San Martín', 'Sarmiento', 'Lavalle', 'Balcarce', 'Patricias Argentinas', 'Av. 19 de Abril', 'Av. Fascio'],
    'Cuyaya': ['Av. Párroco Marshke', 'Av. Santibáñez', 'Juan Galán', 'Av. Almirante Brown'],
    'Ciudad de Nieva': ['Av. Hipólito Yrigoyen', 'Av. Córdoba', 'Salta', 'Ecuador', 'Av. General Paz'],
    'Los Perales': ['Av. Bolivia', 'Av. Los Perales', 'Coronel Puch', 'Av. Arturo Illia'],
    'Mariano Moreno': ['Av. Bolivia', 'Av. Arturo Illia', 'Los Lapachos', 'Av. Libertad'],
    'Gorriti': ['Av. Italia', 'Av. España', 'Gorriti', 'Av. Bolivia'],
    'Bajo La Viña': ['Av. El Éxodo', 'Av. Santibáñez', 'Av. Juan Galán', 'Av. Dorrego'],
    'San Pedrito': ['Av. Forestal', 'Av. Independencia', 'Av. Santibáñez', 'Av. El Éxodo'],
    'Chijra': ['Av. Forestal', 'Av. Tte. Gral. Perón', 'Pasaje Chijra'],
    'Coronel Arias': ['Av. Martiarena', 'Av. Juan Galán', 'Av. El Éxodo'],
    'Campo Verde': ['Av. Forestal', 'Av. Independencia', 'Los Molles'],
    'Alto Comedero': ['Av. Forestal', 'Av. Snopek', 'Av. Libertad', 'Av. Fuerza Aérea', 'Av. Éxodo Jujeño', 'Ruta 66', 'Av. Néstor Kirchner']
  };
  const titulares = ['Gabriela', 'Roberto', 'Silvia', 'Hugo', 'Claudia', 'Oscar', 'Patricia', 'Daniel', 'Mónica', 'Raúl', 'Verónica', 'Sergio', 'Alicia', 'Marcelo'];
  const apellidos = ['López', 'Martínez', 'García', 'Pérez', 'Romero', 'Torres', 'Díaz', 'Álvarez', 'Ruiz', 'Castro', 'Ortiz', 'Silva', 'Rojas', 'Morales'];

  function hash(s) { let h = 0; for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0; return h; }

  return { config, envases, productos, proveedores, empleados, vehiculos, rutas, nombres, calles, titulares, apellidos };
})();
