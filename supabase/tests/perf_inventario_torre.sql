begin;
select plan(16);

create temp table _torre_resultado (doc jsonb) on commit drop;
grant select, insert, update, delete on _torre_resultado to authenticated;

insert into auth.users (id, email) values
  ('cc33cc33-0000-0000-0000-000000000001', 'admin.torre.perf@prueba.local');

insert into public.perfiles (user_id, nombre, rol) values
  ('cc33cc33-0000-0000-0000-000000000001', 'Admin Torre Perf', 'admin');

-- Fixtures directos controlados: la RPC bajo prueba es de lectura; no hace
-- falta contabilizar estos documentos para verificar su agregación.
insert into public.contactos (id, tipo, nombre) values
  ('cc33cc33-1000-0000-0000-000000000001', 'cliente', 'Cliente Torre Perf'),
  ('cc33cc33-1000-0000-0000-000000000002', 'proveedor', 'Proveedor Torre Perf');

insert into public.productos (id, tipo, nombre, precio, costo, cantidad, inventariable, activo) values
  ('cc33cc33-2000-0000-0000-000000000001', 'producto', 'Producto Torre Perf 1', 100, 50, 20, true, true),
  ('cc33cc33-2000-0000-0000-000000000002', 'producto', 'Producto Torre Perf 2', 80, 40, 10, true, true);

insert into public.facturas (id, tipo_comprobante, ncf, contacto_id, fecha, vencimiento, estado) values
  ('cc33cc33-3000-0000-0000-000000000001', '02', 'B0299000001', 'cc33cc33-1000-0000-0000-000000000001', '2099-01-10', '2099-01-20', 'abierta'),
  ('cc33cc33-3000-0000-0000-000000000002', '02', 'B0299000002', 'cc33cc33-1000-0000-0000-000000000001', '2099-01-10', '2099-01-20', 'abierta'),
  ('cc33cc33-3000-0000-0000-000000000003', '02', 'B0299000003', 'cc33cc33-1000-0000-0000-000000000001', '2099-01-11', '2099-01-20', 'abierta'),
  ('cc33cc33-3000-0000-0000-000000000004', '02', 'B0299000004', 'cc33cc33-1000-0000-0000-000000000001', '2099-01-31', '2099-02-10', 'abierta'),
  ('cc33cc33-3000-0000-0000-000000000005', '02', 'B0299000005', 'cc33cc33-1000-0000-0000-000000000001', '2099-01-12', '2099-01-20', 'anulada'),
  ('cc33cc33-3000-0000-0000-000000000006', '02', 'B0299000006', 'cc33cc33-1000-0000-0000-000000000001', '2099-02-01', '2099-02-10', 'abierta');

insert into public.factura_lineas (
  factura_id, producto_id, cantidad, factor_base, subtotal, costo_unitario, orden
) values
  -- Dos líneas del mismo producto y día: deben llegar como una sola fila agregada.
  ('cc33cc33-3000-0000-0000-000000000001', 'cc33cc33-2000-0000-0000-000000000001', 1.50, 2, 300, 90, 1),
  ('cc33cc33-3000-0000-0000-000000000002', 'cc33cc33-2000-0000-0000-000000000001', 0.25, 4, 55, 100, 2),
  -- Otra fecha y otro producto quedan en buckets independientes.
  ('cc33cc33-3000-0000-0000-000000000003', 'cc33cc33-2000-0000-0000-000000000001', 2, 1, 200, 80, 3),
  ('cc33cc33-3000-0000-0000-000000000001', 'cc33cc33-2000-0000-0000-000000000002', 3, 1, 150, 40, 4),
  -- Corte inclusivo.
  ('cc33cc33-3000-0000-0000-000000000004', 'cc33cc33-2000-0000-0000-000000000001', 1, 1, 100, 50, 5),
  -- Inválidas para la Torre o fuera del universo leído antes.
  ('cc33cc33-3000-0000-0000-000000000001', null, 5, 1, 999, 999, 6),
  ('cc33cc33-3000-0000-0000-000000000001', 'cc33cc33-2000-0000-0000-000000000001', 0.01, 0.0001, 1, 100, 7),
  ('cc33cc33-3000-0000-0000-000000000001', 'cc33cc33-2000-0000-0000-000000000001', -1, 1, 999, 999, 8),
  ('cc33cc33-3000-0000-0000-000000000005', 'cc33cc33-2000-0000-0000-000000000001', 8, 1, 999, 999, 9),
  ('cc33cc33-3000-0000-0000-000000000006', 'cc33cc33-2000-0000-0000-000000000001', 9, 1, 999, 999, 10),
  -- Misma fecha/producto pero sin costo: conserva el respaldo ABC por subtotal.
  ('cc33cc33-3000-0000-0000-000000000001', 'cc33cc33-2000-0000-0000-000000000001', 1, 1, 120, 0, 11);

insert into public.facturas_proveedor (
  id, ncf, contacto_id, fecha, vencimiento, estado, creado_en
) values
  ('cc33cc33-4000-0000-0000-000000000001', 'B0199000001', 'cc33cc33-1000-0000-0000-000000000002', '2099-01-05', '2099-01-20', 'abierta', '2099-01-05 09:00:00+00'),
  ('cc33cc33-4000-0000-0000-000000000002', 'B0199000002', 'cc33cc33-1000-0000-0000-000000000002', '2099-01-08', '2099-01-20', 'abierta', '2099-01-08 10:00:00.123456+00'),
  ('cc33cc33-4000-0000-0000-000000000003', 'B0199000003', 'cc33cc33-1000-0000-0000-000000000002', '2099-01-08', '2099-01-20', 'abierta', '2099-01-08 10:00:00.123999+00'),
  ('cc33cc33-4000-0000-0000-000000000004', 'B0199000004', 'cc33cc33-1000-0000-0000-000000000002', '2099-01-08', '2099-01-20', 'abierta', '2099-01-08 10:00:00.124000+00'),
  ('cc33cc33-4000-0000-0000-000000000005', 'B0199000005', 'cc33cc33-1000-0000-0000-000000000002', '2099-01-09', '2099-01-20', 'abierta', '2099-01-09 10:00:00+00'),
  ('cc33cc33-4000-0000-0000-000000000006', 'B0199000006', 'cc33cc33-1000-0000-0000-000000000002', '2099-01-10', '2099-01-20', 'anulada', '2099-01-10 10:00:00+00'),
  ('cc33cc33-4000-0000-0000-000000000007', 'B0199000007', 'cc33cc33-1000-0000-0000-000000000002', '2099-02-01', '2099-02-10', 'abierta', '2099-02-01 10:00:00+00');

insert into public.facturas_proveedor_lineas (
  factura_proveedor_id, producto_id, cantidad, factor_base, costo, orden
) values
  -- Compra vieja: las dos plazas relevantes deben ganarle las recientes.
  ('cc33cc33-4000-0000-0000-000000000001', 'cc33cc33-2000-0000-0000-000000000001', 1, 1, 40, 100),
  -- A, B y C caen en el mismo día. A/B comparten milisegundo tras la conversión
  -- de Date.parse() del cliente; C es posterior. La Torre debe quedarse con C+A.
  ('cc33cc33-4000-0000-0000-000000000002', 'cc33cc33-2000-0000-0000-000000000001', 2, 3, 50, 103),
  ('cc33cc33-4000-0000-0000-000000000003', 'cc33cc33-2000-0000-0000-000000000001', 1, 1, 60, 102),
  ('cc33cc33-4000-0000-0000-000000000004', 'cc33cc33-2000-0000-0000-000000000001', 1, 1, 70, 101),
  -- Una compra independiente de otro producto sí conserva su propio cupo.
  ('cc33cc33-4000-0000-0000-000000000004', 'cc33cc33-2000-0000-0000-000000000002', 4, 1, 44, 202),
  -- Inválidas para la Torre o fuera del universo leído antes.
  ('cc33cc33-4000-0000-0000-000000000005', 'cc33cc33-2000-0000-0000-000000000001', 1, 1, 0, 203),
  ('cc33cc33-4000-0000-0000-000000000005', 'cc33cc33-2000-0000-0000-000000000001', -1, 1, 75, 204),
  ('cc33cc33-4000-0000-0000-000000000006', 'cc33cc33-2000-0000-0000-000000000001', 1, 1, 999, 205),
  ('cc33cc33-4000-0000-0000-000000000007', 'cc33cc33-2000-0000-0000-000000000001', 1, 1, 999, 206);

set local role authenticated;
set local request.jwt.claims = '{"sub":"cc33cc33-0000-0000-0000-000000000001","role":"authenticated"}';

insert into _torre_resultado (doc)
select public.inventario_torre_control_agregados('2099-01-01'::date, '2099-01-31'::date);

-- ---------------------------------------------------------------------------
-- Contrato de función y permisos
-- ---------------------------------------------------------------------------

select ok(
  exists (
    select 1
    from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public'
      and p.proname = 'inventario_torre_control_agregados'
      and oidvectortypes(p.proargtypes) = 'date, date'
      and p.prorettype = 'jsonb'::regtype
  ),
  'existe inventario_torre_control_agregados(date,date) y devuelve jsonb'
);

select is(
  (
    select p.provolatile::text
    from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public'
      and p.proname = 'inventario_torre_control_agregados'
      and oidvectortypes(p.proargtypes) = 'date, date'
  ),
  's',
  'la RPC es stable'
);

select is(
  (
    select p.prosecdef
    from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public'
      and p.proname = 'inventario_torre_control_agregados'
      and oidvectortypes(p.proargtypes) = 'date, date'
  ),
  false,
  'la RPC es security invoker y no bypassa RLS'
);

select is(
  (
    select coalesce(array_to_string(p.proconfig, ','), '')
    from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public'
      and p.proname = 'inventario_torre_control_agregados'
      and oidvectortypes(p.proargtypes) = 'date, date'
  ),
  'search_path=""',
  'la RPC fija search_path vacío'
);

select ok(
  has_function_privilege('authenticated', 'public.inventario_torre_control_agregados(date,date)', 'execute')
    and not has_function_privilege('anon', 'public.inventario_torre_control_agregados(date,date)', 'execute'),
  'la RPC queda ejecutable solo para authenticated'
);

-- ---------------------------------------------------------------------------
-- Ventas: agregación exacta por producto y día, con exclusiones heredadas
-- ---------------------------------------------------------------------------

select ok(
  exists (
    select 1
    from _torre_resultado r
    cross join lateral jsonb_to_recordset(r.doc -> 'ventas') as v(
      producto_id uuid,
      fecha date,
      cantidad_base_con_costo numeric,
      subtotal_centavos_con_costo bigint,
      costo_total_centavos_con_costo bigint,
      cantidad_base_sin_costo numeric,
      subtotal_centavos_sin_costo bigint
    )
    where v.producto_id = 'cc33cc33-2000-0000-0000-000000000001'
      and v.fecha = '2099-01-10'
      and v.cantidad_base_con_costo = 4
      and v.subtotal_centavos_con_costo = 35500
      and v.costo_total_centavos_con_costo = 16000
      and v.cantidad_base_sin_costo = 1
      and v.subtotal_centavos_sin_costo = 12000
  ),
  'varias líneas del mismo producto y día se agregan separando costo y respaldo por subtotal'
);

select is(
  (
    select count(*)::int
    from _torre_resultado r
    cross join lateral jsonb_to_recordset(r.doc -> 'ventas') as v(
      producto_id uuid,
      fecha date,
      cantidad_base_con_costo numeric,
      subtotal_centavos_con_costo bigint,
      costo_total_centavos_con_costo bigint,
      cantidad_base_sin_costo numeric,
      subtotal_centavos_sin_costo bigint
    )
  ),
  4,
  'las ventas válidas quedan en cuatro buckets producto/día'
);

select ok(
  exists (
    select 1
    from _torre_resultado r
    cross join lateral jsonb_to_recordset(r.doc -> 'ventas') as v(
      producto_id uuid,
      fecha date,
      cantidad_base_con_costo numeric,
      subtotal_centavos_con_costo bigint,
      costo_total_centavos_con_costo bigint,
      cantidad_base_sin_costo numeric,
      subtotal_centavos_sin_costo bigint
    )
    where v.producto_id = 'cc33cc33-2000-0000-0000-000000000001'
      and v.fecha = '2099-01-31'
      and v.cantidad_base_con_costo = 1
  ),
  'el filtro de fecha incluye exactamente el día de corte'
);

select ok(
  not exists (
    select 1
    from _torre_resultado r
    cross join lateral jsonb_to_recordset(r.doc -> 'ventas') as v(
      producto_id uuid,
      fecha date,
      cantidad_base_con_costo numeric,
      subtotal_centavos_con_costo bigint,
      costo_total_centavos_con_costo bigint,
      cantidad_base_sin_costo numeric,
      subtotal_centavos_sin_costo bigint
    )
    where v.subtotal_centavos_con_costo >= 99900
       or v.costo_total_centavos_con_costo >= 99900
       or v.subtotal_centavos_sin_costo >= 99900
       or v.fecha > '2099-01-31'
  ),
  'ventas excluye líneas sin producto, redondeo cero, negativas, anuladas y fuera de rango'
);

-- ---------------------------------------------------------------------------
-- Compras: máximo dos relevantes por producto y orden compatible con la Torre
-- ---------------------------------------------------------------------------

select is(
  (
    select count(*)::int
    from _torre_resultado r
    cross join lateral jsonb_to_recordset(r.doc -> 'compras') as c(
      producto_id uuid,
      fecha date,
      creado_en timestamptz,
      orden_linea bigint,
      cantidad numeric,
      factor_base numeric,
      costo_unitario_centavos bigint
    )
    where c.producto_id = 'cc33cc33-2000-0000-0000-000000000001'
  ),
  2,
  'compras devuelve como máximo las dos líneas relevantes más recientes por producto'
);

select ok(
  exists (
    select 1
    from _torre_resultado r
    cross join lateral jsonb_to_recordset(r.doc -> 'compras') as c(
      producto_id uuid,
      fecha date,
      creado_en timestamptz,
      orden_linea bigint,
      cantidad numeric,
      factor_base numeric,
      costo_unitario_centavos bigint
    )
    where c.producto_id = 'cc33cc33-2000-0000-0000-000000000001'
      and c.orden_linea = 101
      and c.costo_unitario_centavos = 7000
  ),
  'la compra más reciente real queda primera por fecha y milisegundo de creación'
);

select ok(
  exists (
    select 1
    from _torre_resultado r
    cross join lateral jsonb_to_recordset(r.doc -> 'compras') as c(
      producto_id uuid,
      fecha date,
      creado_en timestamptz,
      orden_linea bigint,
      cantidad numeric,
      factor_base numeric,
      costo_unitario_centavos bigint
    )
    where c.producto_id = 'cc33cc33-2000-0000-0000-000000000001'
      and c.orden_linea = 103
      and c.cantidad = 2
      and c.factor_base = 3
      and c.costo_unitario_centavos = 5000
  )
  and not exists (
    select 1
    from _torre_resultado r
    cross join lateral jsonb_to_recordset(r.doc -> 'compras') as c(
      producto_id uuid,
      fecha date,
      creado_en timestamptz,
      orden_linea bigint,
      cantidad numeric,
      factor_base numeric,
      costo_unitario_centavos bigint
    )
    where c.producto_id = 'cc33cc33-2000-0000-0000-000000000001'
      and c.orden_linea = 102
  ),
  'en el mismo milisegundo desempata orden_linea como la lectura TypeScript anterior'
);

select ok(
  not exists (
    select 1
    from _torre_resultado r
    cross join lateral jsonb_to_recordset(r.doc -> 'compras') as c(
      producto_id uuid,
      fecha date,
      creado_en timestamptz,
      orden_linea bigint,
      cantidad numeric,
      factor_base numeric,
      costo_unitario_centavos bigint
    )
    where c.orden_linea in (100, 203, 204, 205, 206)
  ),
  'compras excluye viejas no relevantes, costo cero, negativas, anuladas y fuera de rango'
);

select is(
  (
    select count(*)::int
    from _torre_resultado r
    cross join lateral jsonb_to_recordset(r.doc -> 'compras') as c(
      producto_id uuid,
      fecha date,
      creado_en timestamptz,
      orden_linea bigint,
      cantidad numeric,
      factor_base numeric,
      costo_unitario_centavos bigint
    )
    where c.producto_id = 'cc33cc33-2000-0000-0000-000000000002'
  ),
  1,
  'el cupo de dos compras recientes es independiente por producto'
);

-- ---------------------------------------------------------------------------
-- Rango vacío: contrato jsonb estable aunque no haya filas
-- ---------------------------------------------------------------------------

select is(
  public.inventario_torre_control_agregados('2099-02-02'::date, '2099-02-01'::date) -> 'ventas',
  '[]'::jsonb,
  'un rango vacío devuelve ventas como arreglo jsonb vacío'
);

select is(
  public.inventario_torre_control_agregados('2099-02-02'::date, '2099-02-01'::date) -> 'compras',
  '[]'::jsonb,
  'un rango vacío devuelve compras como arreglo jsonb vacío'
);

select * from finish();
rollback;
