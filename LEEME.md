# DistriFlow · Prototipo de sistema de gestión para distribuidora de bebidas

## Cómo abrirlo

1. Abrí la carpeta `sistema`.
2. Hacé doble clic en `index.html`. Se abre en tu navegador (Chrome o Edge recomendados).
3. La primera vez tarda unos segundos: genera un mes de operación de ejemplo (clientes, pedidos, facturas, repartos, cobranzas).

No necesita instalar nada ni conexión a internet. Lo que cargues queda guardado en ese navegador de esa computadora.

## Datos de ejemplo

- 160 clientes en 4 rutas de preventa (40 clientes cada una, visitados 2 veces por semana: unos 13 por día por preventista) y 4 camiones.
- 5 repositores con zona fija de 32 comercios: los de segmento A y B se visitan 3 veces por semana y los C, 2 veces, así cada agenda diaria tiene entre 12 y 15 comercios.
- Todos los importes están en pesos argentinos (ARS), con formato $ 1.234.567,89. Los precios son de ejemplo y se actualizan en Productos y precios (hay actualización masiva por porcentaje).
- Si ya habías usado una versión anterior, los datos de ejemplo se regeneran automáticamente con el nuevo modelo.

## Ingreso y usuarios de prueba

Al abrir el sistema aparece la pantalla de ingreso. Todos los usuarios de prueba tienen la contraseña **1234** (en la pantalla de ingreso se pueden tocar para completar los datos).

| Usuario | Perfil | Qué ve |
| --- | --- | --- |
| admin | Administrador | Todo, más configuración y gestión de usuarios |
| gerente | Gerente | Toda la operación; aprueba créditos, precios y promociones |
| administrativo | Administrativo | Facturación, cobranzas, cuentas corrientes, caja, rendiciones, liberación de pedidos |
| supervisor | Supervisor de ventas | Preventa, pedidos, clientes, promociones, repositores, flota, rutas, reportes |
| mgomez, lfernandez, fpaz, dramirez | Preventista | Solo su ruta (Norte, Centro, Sur, Alto Comedero), sus clientes y sus pedidos |
| jbenitez, racosta, psosa, wgimenez | Chofer | Solo sus hojas de ruta: entregas, rechazos, cobros y envases |
| deposito | Jefe de depósito | Armado de carga, despacho, stock, envases, compras y rendiciones |
| compras | Compras | Reposición, órdenes de compra, proveedores, costos y precios |
| smedina, nherrera, ctorres, mromero, jacuna | Repositor | Su agenda del día (12 a 15 comercios), sus visitas y los comercios de su zona |

En **Usuarios y permisos** (perfil Administrador) se crean y editan usuarios, se ve la matriz de acciones permitidas por perfil y el registro de actividad (ingresos, pedidos, cobros, despachos, cambios de precios, etc.). Tocando el nombre en la barra lateral se cambia la contraseña propia.

## Módulos

| Área | Pantalla | Qué hace |
| --- | --- | --- |
| General | Tablero | Indicadores del día, ciclo pedido→cobro, ventas, flota en vivo, alertas |
| Comercial | Preventa | Hoja de ruta del preventista, catálogo, pedido sugerido, promociones automáticas, control de crédito, "no compra" |
| Comercial | Pedidos | Seguimiento por estado, liberación de bloqueados, detalle e historial |
| Comercial | Clientes | Alta/edición, ficha con cuenta corriente, envases, comodatos, mapa |
| Comercial | Productos y precios | Catálogo, listas de precios, márgenes, actualización masiva por porcentaje o monto en pesos, con vista previa y redondeo |
| Comercial | Promociones | Motor de reglas (N+M, escalas, %, combos, contado), presupuesto, liquidación al fabricante |
| Comercial | Repositores | Agenda diaria con mapa (12 a 15 comercios por repositor), productividad del equipo, faltantes y participación en góndola, heladeras, material promocional |
| Logística | Armado de carga | Asignación de camión con control de capacidad, recorrido optimizado, lista de carga (sale primero lo que vence antes), facturación y COT |
| Logística | Reparto y GPS | Mapa de flota, simulación GPS, app del chofer (entregas, parciales, rechazos, cobros, envases) |
| Logística | Seguimiento GPS | Mapa en vivo de camiones, preventistas y repositores; recorrido del día (real contra planificado, paradas, km, tiempos); alertas (velocidad, detenciones, visitas fuera de orden o de agenda, geocercas, sin señal, batería); alta y asignación de dispositivos; umbrales, horario de seguimiento y permisos |
| Logística | Rendición | Esperado vs. rendido de efectivo, cheques, mercadería y envases |
| Logística | Depósito y stock | Stock por estado, lotes y vencimientos, baja de stock por vencimiento (destrucción, devolución al proveedor o donación), movimientos, envases, ajustes y comodatos: alta de heladeras/exhibidores, asignación a clientes, traslado, retiro, service e historial |
| Logística | Rutas y flota | Planificación de zonas, secuencia de visita, vehículos, personal |
| Abastecimiento | Compras | Reposición sugerida, órdenes de compra, recepción con lotes |
| Finanzas | Facturación | Facturas A/B, notas de crédito, libro IVA ventas |
| Finanzas | Cobranzas | Cuentas corrientes con antigüedad, recibos, caja y bancos, cheques |
| Finanzas | Caja | Apertura con conteo del fondo, ingresos/egresos/depósitos en efectivo (egresos con comprobante), arqueo por billete, verificación de cheques, diferencia con motivo obligatorio si supera la tolerancia, fondo para el día siguiente e importe a depositar, bloqueo de movimientos en efectivo con la caja cerrada, reapertura solo por gerente o administrador (queda en Auditoría), comprobante imprimible con firmas, historial mensual y revisión de diferencias |
| Gestión | Reportes | Ventas, margen por categoría, canales, desempeño de preventistas, rechazos |
| Gestión | Auditoría | Registro de cada ingreso y operación: usuario, fecha y hora, dispositivo, valores antes y después; filtros, eventos para revisar, actividad por usuario, trazabilidad de un pedido u hoja de ruta, exportación |
| Gestión | Usuarios y permisos | Cuentas, perfiles y matriz de permisos |
| Gestión | Configuración | Mi negocio (nombre comercial, razón social, logo, dirección, contacto, horario), datos fiscales e impuestos, listas de precios y pedido mínimo, depósito y valor de envases, copia de seguridad |

## Celular y tablet

El sistema se adapta al tamaño de la pantalla:
- En tablet y celular el menú lateral se abre con el botón ☰ y la búsqueda con la lupa.
- En celular las tablas se muestran como tarjetas, los indicadores en dos columnas y las ventanas ocupan toda la pantalla.
- En Preventa, al elegir un cliente se oculta la lista de la ruta y aparece una barra inferior "Ver pedido" con el total, para confirmar sin recorrer todo el catálogo.

Para probarlo desde el celular, copiá la carpeta `sistema` al teléfono o publicala en un hosting y abrí `index.html`.

## Circuito para probar

Preventa (tomar un pedido) → Armado de carga (crear hoja y "Facturar y despachar") → Reparto y GPS (registrar entregas) → Rendición (cerrar) → Cobranzas.

## Limitaciones del prototipo

- Los datos y los usuarios viven en el navegador (localStorage). El login organiza perfiles y permisos, pero no es seguridad real: para varios usuarios en distintas computadoras hace falta un servidor, una base de datos y contraseñas cifradas.
- CAE, COT y GPS son simulados. En producción se integran el web service de ARCA, los servicios de rentas provinciales y un proveedor de rastreo.
- Las alícuotas de impuestos son de ejemplo y se editan en Configuración: validalas con tu contador.
- Datos de ejemplo de **Distribuidora del Norte** (San Salvador de Jujuy). Las marcas son reales y se usan solo como referencia (Coca-Cola, Sprite, Fanta, Schweppes, Cepita, Aquarius, Monster, Pepsi, 7Up, Mirinda, Paso de los Toros, H2Oh!, Manaos, Quilmes, Norte, Villavicencio, Levité). Precios, razones sociales de proveedores, clientes y personas son inventados.
- Los mapas muestran las calles reales de San Salvador de Jujuy (OpenStreetMap, vía CARTO) cuando la computadora tiene internet. Sin conexión se ve un mapa dibujado con los ríos Grande y Xibi Xibi y los barrios. Los comercios de prueba están ubicados al azar dentro de barrios reales (Centro, Cuyaya, Ciudad de Nieva, Los Perales, Mariano Moreno, Gorriti, Bajo La Viña, San Pedrito, Chijra, Coronel Arias, Campo Verde y Alto Comedero), así que algún punto puede caer fuera de una calle.
- Al abrir esta versión por primera vez, los datos de prueba anteriores se reemplazan automáticamente por los nuevos.

## Estructura de archivos

- `index.html`: estructura de la aplicación
- `css/styles.css`: diseño (tema frío claro y oscuro)
- `fonts/`: tipografía Inter incluida (licencia SIL Open Font License), para que se vea igual en cualquier computadora sin internet
- `js/data.js`, `js/seed.js`: catálogos y generador de datos de ejemplo
- `js/core.js`: lógica de negocio (promociones, impuestos, stock, facturación, cobranzas, rendición)
- `js/ui.js`: componentes visuales, gráficos y mapa
- `js/auth.js`: usuarios, perfiles, permisos, sesión y registro de actividad
- `js/views-*.js`: pantallas por área
- `js/app.js`: navegación, búsqueda y alertas
