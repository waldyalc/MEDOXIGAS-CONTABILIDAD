begin;
select plan(24);

create temp table _widgets_ids (clave text primary key, id uuid) on commit drop;
create temp table _widgets_resultados (
  widgets jsonb,
  top jsonb,
  widgets_vacio jsonb,
  top_vacio jsonb
) on commit drop;
grant select, insert, update, delete on _widgets_ids to authenticated;
grant select, insert, update, delete on _widgets_resultados to authenticated;

insert into auth.users (id, email) values
  ('ee22ee22-0000-0000-0000-000000000001', 'admin.widgets@prueba.local');

insert into public.perfiles (user_id, nombre, rol) values
  ('ee22ee22-0000-0000-0000-000000000001', 'Admin Widgets', 'admin');

set local role authenticated;
set local request.jwt.claims = '{"sub":"ee22ee22-0000-0000-0000-000000000001","role":"authenticated"}';

-- ---------------------------------------------------------------------------
-- Existencia, atributos de seguridad y grants de ambas RPC
-- ---------------------------------------------------------------------------

select ok(
  to_regprocedure('public.dashboard_widgets_flujo_gastos(date,date)') is not null,
  'dashboard_widgets_flujo_gastos existe con la firma date,date'
);

select ok(
  to_regprocedure('public.dashboard_top_ventas(date,date)') is not null,
  'dashboard_top_ventas existe con la firma date,date'
);

select ok(
  (
    select p.provolatile = 's'
    from pg_proc p
    where p.oid = 'public.dashboard_widgets_flujo_gastos(date,date)'::regprocedure
  ),
  'dashboard_widgets_flujo_gastos es stable'
);

select ok(
  (
    select p.provolatile = 's'
    from pg_proc p
    where p.oid = 'public.dashboard_top_ventas(date,date)'::regprocedure
  ),
  'dashboard_top_ventas es stable'
);

select ok(
  (
    select not p.prosecdef
    from pg_proc p
    where p.oid = 'public.dashboard_widgets_flujo_gastos(date,date)'::regprocedure
  ),
  'dashboard_widgets_flujo_gastos es security invoker'
);

select ok(
  (
    select not p.prosecdef
    from pg_proc p
    where p.oid = 'public.dashboard_top_ventas(date,date)'::regprocedure
  ),
  'dashboard_top_ventas es security invoker'
);

select ok(
  coalesce((
    select 'search_path=' = any(p.proconfig) or 'search_path=""' = any(p.proconfig)
    from pg_proc p
    where p.oid = 'public.dashboard_widgets_flujo_gastos(date,date)'::regprocedure
  ), false),
  'dashboard_widgets_flujo_gastos fija search_path vacío'
);

select ok(
  coalesce((
    select 'search_path=' = any(p.proconfig) or 'search_path=""' = any(p.proconfig)
    from pg_proc p
    where p.oid = 'public.dashboard_top_ventas(date,date)'::regprocedure
  ), false),
  'dashboard_top_ventas fija search_path vacío'
);

select ok(
  has_function_privilege('authenticated', 'public.dashboard_widgets_flujo_gastos(date,date)', 'execute')
    and not has_function_privilege('anon', 'public.dashboard_widgets_flujo_gastos(date,date)', 'execute')
    and not has_function_privilege('public', 'public.dashboard_widgets_flujo_gastos(date,date)', 'execute'),
  'dashboard_widgets_flujo_gastos queda ejecutable solo para authenticated'
);

select ok(
  has_function_privilege('authenticated', 'public.dashboard_top_ventas(date,date)', 'execute')
    and not has_function_privilege('anon', 'public.dashboard_top_ventas(date,date)', 'execute')
    and not has_function_privilege('public', 'public.dashboard_top_ventas(date,date)', 'execute'),
  'dashboard_top_ventas queda ejecutable solo para authenticated'
);

-- ---------------------------------------------------------------------------
-- Flujo y gastos: período 2099-01-01..2099-01-31. El período anterior exacto
-- es 2098-12-01..2098-12-31. Los montos esperados abajo ya están en centavos.
-- ---------------------------------------------------------------------------

-- Período actual: ingreso de caja por 1,000.00.
select public.crear_asiento_manual(jsonb_build_object(
  'fecha', '2099-01-10',
  'descripcion', 'Widgets ingreso de caja enero',
  'lineas', jsonb_build_array(
    jsonb_build_object(
      'cuenta_id', (select id from public.cuentas where codigo = '1101'),
      'debito', 1000,
      'credito', 0
    ),
    jsonb_build_object(
      'cuenta_id', (select id from public.cuentas where codigo = '4101'),
      'debito', 0,
      'credito', 1000
    )
  )
));

-- Período actual: seis gastos en un asiento; sale 700.00 del banco.
select public.crear_asiento_manual(jsonb_build_object(
  'fecha', '2099-01-20',
  'descripcion', 'Widgets gastos de enero',
  'lineas', jsonb_build_array(
    jsonb_build_object('cuenta_id', (select id from public.cuentas where codigo = '6101'), 'debito', 300, 'credito', 0),
    jsonb_build_object('cuenta_id', (select id from public.cuentas where codigo = '6103'), 'debito', 200, 'credito', 0),
    jsonb_build_object('cuenta_id', (select id from public.cuentas where codigo = '6105'), 'debito', 40, 'credito', 0),
    jsonb_build_object('cuenta_id', (select id from public.cuentas where codigo = '6106'), 'debito', 80, 'credito', 0),
    jsonb_build_object('cuenta_id', (select id from public.cuentas where codigo = '6107'), 'debito', 60, 'credito', 0),
    jsonb_build_object('cuenta_id', (select id from public.cuentas where codigo = '6108'), 'debito', 20, 'credito', 0),
    jsonb_build_object('cuenta_id', (select id from public.cuentas where codigo = '1102'), 'debito', 0, 'credito', 700)
  )
));

-- Reverso parcial: 6101 queda en 250.00 netos y caja recibe 50.00.
select public.crear_asiento_manual(jsonb_build_object(
  'fecha', '2099-01-21',
  'descripcion', 'Widgets reverso parcial de gasto',
  'lineas', jsonb_build_array(
    jsonb_build_object('cuenta_id', (select id from public.cuentas where codigo = '1101'), 'debito', 50, 'credito', 0),
    jsonb_build_object('cuenta_id', (select id from public.cuentas where codigo = '6101'), 'debito', 0, 'credito', 50)
  )
));

-- Reverso sin gasto previo: 6104 queda negativo y no debe entrar al top.
select public.crear_asiento_manual(jsonb_build_object(
  'fecha', '2099-01-22',
  'descripcion', 'Widgets reverso de gasto sin base',
  'lineas', jsonb_build_array(
    jsonb_build_object('cuenta_id', (select id from public.cuentas where codigo = '1101'), 'debito', 80, 'credito', 0),
    jsonb_build_object('cuenta_id', (select id from public.cuentas where codigo = '6104'), 'debito', 0, 'credito', 80)
  )
));

-- Las transferencias internas no son entradas ni salidas del flujo.
select public.transferir_entre_cuentas(jsonb_build_object(
  'fecha', '2099-01-23',
  'cuenta_origen_id', (select id from public.cuentas where codigo = '1101'),
  'cuenta_destino_id', (select id from public.cuentas where codigo = '1102'),
  'monto', 999,
  'descripcion', 'Widgets transferencia excluida'
));

-- Período anterior: ingreso 500.00 y egreso 100.00 para la variación.
select public.crear_asiento_manual(jsonb_build_object(
  'fecha', '2098-12-15',
  'descripcion', 'Widgets ingreso período anterior',
  'lineas', jsonb_build_array(
    jsonb_build_object('cuenta_id', (select id from public.cuentas where codigo = '1101'), 'debito', 500, 'credito', 0),
    jsonb_build_object('cuenta_id', (select id from public.cuentas where codigo = '4101'), 'debito', 0, 'credito', 500)
  )
));

select public.crear_asiento_manual(jsonb_build_object(
  'fecha', '2098-12-16',
  'descripcion', 'Widgets gasto período anterior',
  'lineas', jsonb_build_array(
    jsonb_build_object('cuenta_id', (select id from public.cuentas where codigo = '6103'), 'debito', 100, 'credito', 0),
    jsonb_build_object('cuenta_id', (select id from public.cuentas where codigo = '1102'), 'debito', 0, 'credito', 100)
  )
));

-- Fuera de la ventana completa: no debe aparecer ni en actual ni en anterior.
select public.crear_asiento_manual(jsonb_build_object(
  'fecha', '2098-11-30',
  'descripcion', 'Widgets movimiento antes del período anterior',
  'lineas', jsonb_build_array(
    jsonb_build_object('cuenta_id', (select id from public.cuentas where codigo = '1101'), 'debito', 9999, 'credito', 0),
    jsonb_build_object('cuenta_id', (select id from public.cuentas where codigo = '4101'), 'debito', 0, 'credito', 9999)
  )
));

select public.crear_asiento_manual(jsonb_build_object(
  'fecha', '2099-02-01',
  'descripcion', 'Widgets movimiento después del período',
  'lineas', jsonb_build_array(
    jsonb_build_object('cuenta_id', (select id from public.cuentas where codigo = '1101'), 'debito', 8888, 'credito', 0),
    jsonb_build_object('cuenta_id', (select id from public.cuentas where codigo = '4101'), 'debito', 0, 'credito', 8888)
  )
));

-- ---------------------------------------------------------------------------
-- Top de ventas: seis clientes y siete claves de producto; ambos cortan en 5.
-- ---------------------------------------------------------------------------

insert into _widgets_ids (clave, id)
select v.clave, public.crear_contacto(jsonb_build_object('tipo', 'cliente', 'nombre', v.nombre))
from (values
  ('cliente_1', 'Widgets Cliente Uno'),
  ('cliente_2', 'Widgets Cliente Dos'),
  ('cliente_3', 'Widgets Cliente Tres'),
  ('cliente_4', 'Widgets Cliente Cuatro'),
  ('cliente_5', 'Widgets Cliente Cinco'),
  ('cliente_6', 'Widgets Cliente Seis')
) as v(clave, nombre);

insert into _widgets_ids (clave, id)
select v.clave, public.crear_producto(jsonb_build_object(
  'tipo', 'servicio',
  'nombre', v.nombre,
  'referencia', v.referencia,
  'precio', v.precio,
  'itbis_tasa', 18
))
from (values
  ('producto_a', 'Widgets Producto Alfa', 'WID-A', 1000),
  ('producto_b', 'Widgets Producto Beta', 'WID-B', 900),
  ('producto_g', 'Widgets Producto Gamma', 'WID-G', 800),
  ('producto_d', 'Widgets Producto Delta', 'WID-D', 700),
  ('producto_e', 'Widgets Producto Épsilon', 'WID-E', 600),
  ('producto_z', 'Widgets Producto Zeta', 'WID-Z', 500)
) as v(clave, nombre, referencia, precio);

insert into _widgets_ids (clave, id)
select 'factura_1', public.crear_factura(jsonb_build_object(
  'tipo_comprobante', '02',
  'contacto_id', (select id from _widgets_ids where clave = 'cliente_1'),
  'fecha', '2099-01-05',
  'vencimiento', '2099-01-15',
  'lineas', jsonb_build_array(
    jsonb_build_object('producto_id', (select id from _widgets_ids where clave = 'producto_a'), 'cantidad', 1, 'precio', 1000),
    jsonb_build_object('producto_id', (select id from _widgets_ids where clave = 'producto_b'), 'cantidad', 1, 'precio', 900)
  )
));

insert into _widgets_ids (clave, id)
select 'factura_2', public.crear_factura(jsonb_build_object(
  'tipo_comprobante', '02',
  'contacto_id', (select id from _widgets_ids where clave = 'cliente_2'),
  'fecha', '2099-01-06',
  'vencimiento', '2099-01-16',
  'lineas', jsonb_build_array(
    jsonb_build_object('producto_id', (select id from _widgets_ids where clave = 'producto_g'), 'cantidad', 1, 'precio', 800)
  )
));

insert into _widgets_ids (clave, id)
select 'factura_3', public.crear_factura(jsonb_build_object(
  'tipo_comprobante', '02',
  'contacto_id', (select id from _widgets_ids where clave = 'cliente_3'),
  'fecha', '2099-01-07',
  'vencimiento', '2099-01-17',
  'lineas', jsonb_build_array(
    jsonb_build_object('producto_id', (select id from _widgets_ids where clave = 'producto_d'), 'cantidad', 1, 'precio', 700)
  )
));

insert into _widgets_ids (clave, id)
select 'factura_4', public.crear_factura(jsonb_build_object(
  'tipo_comprobante', '02',
  'contacto_id', (select id from _widgets_ids where clave = 'cliente_4'),
  'fecha', '2099-01-08',
  'vencimiento', '2099-01-18',
  'lineas', jsonb_build_array(
    jsonb_build_object('producto_id', (select id from _widgets_ids where clave = 'producto_e'), 'cantidad', 1, 'precio', 600)
  )
));

insert into _widgets_ids (clave, id)
select 'factura_5', public.crear_factura(jsonb_build_object(
  'tipo_comprobante', '02',
  'contacto_id', (select id from _widgets_ids where clave = 'cliente_5'),
  'fecha', '2099-01-09',
  'vencimiento', '2099-01-19',
  'lineas', jsonb_build_array(
    jsonb_build_object('producto_id', (select id from _widgets_ids where clave = 'producto_z'), 'cantidad', 1, 'precio', 500),
    jsonb_build_object('descripcion', 'Servicio sin producto', 'cantidad', 1, 'precio', 1500)
  )
));

insert into _widgets_ids (clave, id)
select 'factura_6', public.crear_factura(jsonb_build_object(
  'tipo_comprobante', '02',
  'contacto_id', (select id from _widgets_ids where clave = 'cliente_6'),
  'fecha', '2099-01-10',
  'vencimiento', '2099-01-20',
  'lineas', jsonb_build_array(
    jsonb_build_object('producto_id', (select id from _widgets_ids where clave = 'producto_a'), 'cantidad', 1, 'precio', 1000)
  )
));

-- Una segunda venta al mismo cliente y producto: documentos e items se acumulan.
insert into _widgets_ids (clave, id)
select 'factura_7', public.crear_factura(jsonb_build_object(
  'tipo_comprobante', '02',
  'contacto_id', (select id from _widgets_ids where clave = 'cliente_1'),
  'fecha', '2099-01-12',
  'vencimiento', '2099-01-22',
  'lineas', jsonb_build_array(
    jsonb_build_object('producto_id', (select id from _widgets_ids where clave = 'producto_b'), 'cantidad', 1, 'precio', 900)
  )
));

-- Una anulada grande y una fuera del período: ninguna cambia los tops.
insert into _widgets_ids (clave, id)
select 'factura_anulada', public.crear_factura(jsonb_build_object(
  'tipo_comprobante', '02',
  'contacto_id', (select id from _widgets_ids where clave = 'cliente_4'),
  'fecha', '2099-01-11',
  'vencimiento', '2099-01-21',
  'lineas', jsonb_build_array(
    jsonb_build_object('producto_id', (select id from _widgets_ids where clave = 'producto_a'), 'cantidad', 5, 'precio', 1000)
  )
));

select public.anular_documento('factura', (select id from _widgets_ids where clave = 'factura_anulada'));

insert into _widgets_ids (clave, id)
select 'factura_fuera', public.crear_factura(jsonb_build_object(
  'tipo_comprobante', '02',
  'contacto_id', (select id from _widgets_ids where clave = 'cliente_1'),
  'fecha', '2099-02-01',
  'vencimiento', '2099-02-10',
  'lineas', jsonb_build_array(
    jsonb_build_object('producto_id', (select id from _widgets_ids where clave = 'producto_b'), 'cantidad', 10, 'precio', 900)
  )
));

insert into _widgets_resultados (widgets, top, widgets_vacio, top_vacio)
values (
  public.dashboard_widgets_flujo_gastos('2099-01-01', '2099-01-31'),
  public.dashboard_top_ventas('2099-01-01', '2099-01-31'),
  public.dashboard_widgets_flujo_gastos('2100-01-01', '2100-01-31'),
  public.dashboard_top_ventas('2100-01-01', '2100-01-31')
);

-- ---------------------------------------------------------------------------
-- Contrato y cálculo de flujo/gastos
-- ---------------------------------------------------------------------------

select is(
  jsonb_typeof((select widgets from _widgets_resultados)),
  'object',
  'dashboard_widgets_flujo_gastos devuelve un objeto JSON'
);

select is(
  (select widgets->'flujo'->'puntos' from _widgets_resultados),
  '[
    {"fecha":"2099-01-10","ingresos":100000,"egresos":0},
    {"fecha":"2099-01-20","ingresos":0,"egresos":70000},
    {"fecha":"2099-01-21","ingresos":5000,"egresos":0},
    {"fecha":"2099-01-22","ingresos":8000,"egresos":0}
  ]'::jsonb,
  'el flujo agrupa débitos y créditos de caja/banco por día en centavos'
);

select is(
  (select (widgets->'flujo'->>'totalIngresos')::numeric from _widgets_resultados),
  113000::numeric,
  'el flujo suma 1,130.00 de ingresos del período'
);

select is(
  (select (widgets->'flujo'->>'totalEgresos')::numeric from _widgets_resultados),
  70000::numeric,
  'el flujo suma 700.00 de egresos del período'
);

select is(
  (select (widgets->'flujo'->>'variacionIngresos')::numeric from _widgets_resultados),
  126::numeric,
  'la variación de ingresos compara contra el período inmediato anterior'
);

select is(
  (select (widgets->'flujo'->>'variacionEgresos')::numeric from _widgets_resultados),
  600::numeric,
  'la variación de egresos compara contra el período inmediato anterior'
);

select is(
  (select widgets->'gastos'->'items' from _widgets_resultados),
  '[
    {"nombre":"Gastos generales","valor":25000,"participacion":39.68},
    {"nombre":"Combustible y transporte","valor":20000,"participacion":31.75},
    {"nombre":"Agua","valor":8000,"participacion":12.7},
    {"nombre":"Papelería y útiles de oficina","valor":6000,"participacion":9.52},
    {"nombre":"Combustibles y lubricantes","valor":4000,"participacion":6.35}
  ]'::jsonb,
  'gastos devuelve el top 5 neto en centavos y deja fuera negativos y el sexto'
);

select is(
  (select (widgets->'gastos'->>'total')::numeric from _widgets_resultados),
  63000::numeric,
  'el total de gastos suma solo los cinco ítems mostrados'
);

select ok(
  not exists (
    select 1
    from _widgets_resultados r
    cross join jsonb_array_elements(r.widgets->'flujo'->'puntos') punto
    where punto->>'fecha' = '2099-01-23'
  ),
  'la transferencia interna no crea punto de flujo'
);

-- ---------------------------------------------------------------------------
-- Contrato y cálculo del top de ventas
-- ---------------------------------------------------------------------------

select is(
  jsonb_typeof((select top from _widgets_resultados)),
  'object',
  'dashboard_top_ventas devuelve un objeto JSON'
);

select is(
  (select top->'productos' from _widgets_resultados),
  '[
    {"nombre":"Widgets Producto Alfa","referencia":"WID-A","items":2,"total":236000},
    {"nombre":"Widgets Producto Beta","referencia":"WID-B","items":2,"total":212400},
    {"nombre":"Servicio sin producto","referencia":null,"items":1,"total":177000},
    {"nombre":"Widgets Producto Gamma","referencia":"WID-G","items":1,"total":94400},
    {"nombre":"Widgets Producto Delta","referencia":"WID-D","items":1,"total":82600}
  ]'::jsonb,
  'productos agrega por producto o descripción, incluye impuestos y corta en 5'
);

select is(
  (select top->'clientes' from _widgets_resultados),
  '[
    {"nombre":"Widgets Cliente Uno","documentos":2,"total":330400},
    {"nombre":"Widgets Cliente Cinco","documentos":1,"total":236000},
    {"nombre":"Widgets Cliente Seis","documentos":1,"total":118000},
    {"nombre":"Widgets Cliente Dos","documentos":1,"total":94400},
    {"nombre":"Widgets Cliente Tres","documentos":1,"total":82600}
  ]'::jsonb,
  'clientes agrega documentos y totales con impuestos, excluye anuladas y corta en 5'
);

select is(
  (select widgets_vacio from _widgets_resultados),
  '{
    "flujo":{
      "puntos":[],
      "totalIngresos":0,
      "totalEgresos":0,
      "variacionIngresos":null,
      "variacionEgresos":null
    },
    "gastos":{"items":[],"total":0}
  }'::jsonb,
  'sin movimientos widgets conserva la estructura vacía y variaciones null'
);

select is(
  (select top_vacio from _widgets_resultados),
  '{"productos":[],"clientes":[]}'::jsonb,
  'sin facturas top conserva las listas vacías'
);

select * from finish();
rollback;
