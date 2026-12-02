begin;
select * from no_plan();

create temp table _sp_ids (clave text primary key, id uuid) on commit drop;
grant select, insert, update, delete on _sp_ids to authenticated;

create temp table _sp_nums (clave text primary key, valor numeric) on commit drop;
grant select, insert, update, delete on _sp_nums to authenticated;

insert into auth.users (id, email) values
  ('bb22bb22-0000-0000-0000-000000000001', 'admin.saldos.pre@prueba.local');

insert into public.perfiles (user_id, nombre, rol) values
  ('bb22bb22-0000-0000-0000-000000000001', 'Admin Saldos Pre', 'admin');

set local role authenticated;
set local request.jwt.claims = '{"sub":"bb22bb22-0000-0000-0000-000000000001","role":"authenticated"}';

-- ---------------------------------------------------------------------------
-- Esquema, RLS y backfill inicial (vacío pero íntegro al terminar migraciones)
-- ---------------------------------------------------------------------------

select has_table('public', 'cuenta_saldos', 'existe cuenta_saldos');
select has_table('public', 'cuenta_saldos_mensuales', 'existe cuenta_saldos_mensuales');

select ok(
  exists (
    select 1
    from pg_constraint c
    join pg_class t on t.oid = c.conrelid
    join pg_namespace n on n.oid = t.relnamespace
    where n.nspname = 'public'
      and t.relname = 'cuenta_saldos_mensuales'
      and c.contype = 'c'
      and pg_get_constraintdef(c.oid) like '%date_trunc%mes%'
  ),
  'cuenta_saldos_mensuales exige mes en día 1'
);

select ok(
  exists (
    select 1
    from pg_indexes
    where schemaname = 'public'
      and tablename = 'cuenta_saldos_mensuales'
      and indexname = 'cuenta_saldos_mensuales_mes_transferencia_cuenta_idx'
  ),
  'existe el índice mensual (mes, es_transferencia, cuenta_id)'
);

select ok(
  exists (
    select 1
    from pg_indexes
    where schemaname = 'public'
      and tablename = 'asiento_lineas'
      and indexname = 'asiento_lineas_cuenta_asiento_idx'
  ),
  'existe el índice asiento_lineas(cuenta_id, asiento_id)'
);

select ok(
  (select relrowsecurity from pg_class where oid = 'public.cuenta_saldos'::regclass)
  and (select relrowsecurity from pg_class where oid = 'public.cuenta_saldos_mensuales'::regclass),
  'ambas tablas derivadas tienen RLS activo'
);

select is(
  (select count(*)::int from public.verificar_integridad_saldos()),
  0,
  'backfill inicial queda íntegro al arrancar la suite'
);

-- ---------------------------------------------------------------------------
-- Factura + pago y anulación: el trigger incremental sigue el mayor real
-- ---------------------------------------------------------------------------

insert into _sp_ids (clave, id)
select 'banco1', public.crear_cuenta(jsonb_build_object(
  'codigo', '1921', 'nombre', 'Banco saldos pre pgTAP', 'tipo', 'activo', 'naturaleza', 'debito',
  'es_caja_banco', true, 'acepta_movimientos', true
));

insert into _sp_ids (clave, id)
select 'banco2', public.crear_cuenta(jsonb_build_object(
  'codigo', '1922', 'nombre', 'Banco destino saldos pre pgTAP', 'tipo', 'activo', 'naturaleza', 'debito',
  'es_caja_banco', true, 'acepta_movimientos', true
));

insert into _sp_ids (clave, id)
select 'banco_page', public.crear_cuenta(jsonb_build_object(
  'codigo', '1923', 'nombre', 'Banco paginación saldos pre pgTAP', 'tipo', 'activo', 'naturaleza', 'debito',
  'es_caja_banco', true, 'acepta_movimientos', true
));

insert into _sp_ids (clave, id)
select 'capital', c.id from public.cuentas c where c.codigo = '3101';

insert into _sp_ids (clave, id)
select 'gasto', c.id from public.cuentas c where c.codigo = '6101';

insert into _sp_ids (clave, id)
select 'cliente', public.crear_contacto('{"tipo":"cliente","nombre":"Cliente saldos pre pgTAP"}'::jsonb);

insert into _sp_ids (clave, id)
select 'servicio', public.crear_producto(
  '{"tipo":"servicio","nombre":"Servicio saldos pre pgTAP","precio":1000,"itbis_tasa":18}'::jsonb
);

insert into _sp_ids (clave, id)
select 'factura', public.crear_factura(jsonb_build_object(
  'tipo_comprobante', '02',
  'contacto_id', (select id from _sp_ids where clave = 'cliente'),
  'fecha', '2026-10-05',
  'vencimiento', '2026-10-20',
  'lineas', jsonb_build_array(jsonb_build_object(
    'producto_id', (select id from _sp_ids where clave = 'servicio'),
    'cantidad', 1,
    'precio', 1000
  ))
));

insert into _sp_ids (clave, id)
select 'pago', public.registrar_pago_recibido(jsonb_build_object(
  'factura_id', (select id from _sp_ids where clave = 'factura'),
  'fecha', '2026-10-10',
  'cuenta_id', (select id from _sp_ids where clave = 'banco1'),
  'metodo', 'transferencia',
  'monto', 1180
));

select is(
  (
    select row(debitos, creditos, movimientos)::text
    from public.cuenta_saldos
    where cuenta_id = (select id from _sp_ids where clave = 'banco1')
  ),
  row(1180.00::numeric, 0.00::numeric, 1::bigint)::text,
  'factura cobrada: el pago incrementa débitos globales del banco'
);

select is(
  (
    select row(debitos, creditos, movimientos)::text
    from public.cuenta_saldos_mensuales
    where cuenta_id = (select id from _sp_ids where clave = 'banco1')
      and mes = '2026-10-01'
      and not es_transferencia
  ),
  row(1180.00::numeric, 0.00::numeric, 1::bigint)::text,
  'factura cobrada: el pago entra al bucket mensual no transferencia'
);

insert into _sp_ids (clave, id)
select 'anulacion_pago', public.anular_documento(
  'pago_recibido', (select id from _sp_ids where clave = 'pago')
);

select is(
  (
    select row(debitos, creditos, movimientos)::text
    from public.cuenta_saldos
    where cuenta_id = (select id from _sp_ids where clave = 'banco1')
  ),
  row(1180.00::numeric, 1180.00::numeric, 2::bigint)::text,
  'anulación: el cobro reversado queda con neto cero pero conserva ambos lados'
);

select is(
  (select count(*)::int from public.verificar_integridad_saldos()),
  0,
  'integridad cero después de factura, pago y anulación'
);

-- ---------------------------------------------------------------------------
-- Asientos manuales, transferencia y serie mensual de ingresos/gastos
-- ---------------------------------------------------------------------------

insert into _sp_ids (clave, id)
select 'manual_ingreso', public.crear_asiento_manual(jsonb_build_object(
  'fecha', '2026-11-10',
  'descripcion', 'SP ingreso manual noviembre',
  'lineas', jsonb_build_array(
    jsonb_build_object('cuenta_id', (select id from _sp_ids where clave = 'banco1'), 'debito', 1000, 'credito', 0),
    jsonb_build_object('cuenta_id', (select id from _sp_ids where clave = 'capital'), 'debito', 0, 'credito', 1000)
  )
));

insert into _sp_ids (clave, id)
select 'manual_gasto', public.crear_asiento_manual(jsonb_build_object(
  'fecha', '2026-11-12',
  'descripcion', 'SP gasto manual noviembre',
  'lineas', jsonb_build_array(
    jsonb_build_object('cuenta_id', (select id from _sp_ids where clave = 'gasto'), 'debito', 200, 'credito', 0),
    jsonb_build_object('cuenta_id', (select id from _sp_ids where clave = 'banco1'), 'debito', 0, 'credito', 200)
  )
));

insert into _sp_ids (clave, id)
select 'manual_tarde', public.crear_asiento_manual(jsonb_build_object(
  'fecha', '2026-11-21',
  'descripcion', 'SP ingreso posterior al corte',
  'lineas', jsonb_build_array(
    jsonb_build_object('cuenta_id', (select id from _sp_ids where clave = 'banco1'), 'debito', 300, 'credito', 0),
    jsonb_build_object('cuenta_id', (select id from _sp_ids where clave = 'capital'), 'debito', 0, 'credito', 300)
  )
));

insert into _sp_ids (clave, id)
select 'transferencia', public.transferir_entre_cuentas(jsonb_build_object(
  'cuenta_origen_id', (select id from _sp_ids where clave = 'banco1'),
  'cuenta_destino_id', (select id from _sp_ids where clave = 'banco2'),
  'fecha', '2026-11-20',
  'monto', 500,
  'descripcion', 'SP transferencia interna'
));

select is(
  (
    select row(debitos, creditos, movimientos)::text
    from public.cuenta_saldos_mensuales
    where cuenta_id = (select id from _sp_ids where clave = 'banco1')
      and mes = '2026-11-01'
      and not es_transferencia
  ),
  row(1300.00::numeric, 200.00::numeric, 3::bigint)::text,
  'asiento manual: noviembre acumula débitos, créditos y movimientos no transferencia'
);

select is(
  (
    select row(debitos, creditos, movimientos)::text
    from public.cuenta_saldos_mensuales
    where cuenta_id = (select id from _sp_ids where clave = 'banco1')
      and mes = '2026-11-01'
      and es_transferencia
  ),
  row(0.00::numeric, 500.00::numeric, 1::bigint)::text,
  'transferencia: sale del banco origen en bucket mensual marcado como transferencia'
);

select is(
  (
    select row(debitos, creditos, movimientos)::text
    from public.cuenta_saldos_mensuales
    where cuenta_id = (select id from _sp_ids where clave = 'banco2')
      and mes = '2026-11-01'
      and es_transferencia
  ),
  row(500.00::numeric, 0.00::numeric, 1::bigint)::text,
  'transferencia: entra al banco destino en bucket mensual marcado como transferencia'
);

select is(
  (select array_agg(clave order by clave) from public.bancos_ingresos_gastos_mensual(3, '2026-11-30')),
  array['2026-09', '2026-10', '2026-11']::text[],
  'bancos_ingresos_gastos_mensual devuelve exactamente la ventana de tres meses'
);

select is(
  (
    select row(ingresos, gastos)::text
    from public.bancos_ingresos_gastos_mensual(3, '2026-11-30')
    where clave = '2026-09'
  ),
  row(0.00::numeric, 0.00::numeric)::text,
  'la serie mensual incluye meses sin movimientos con ceros'
);

select is(
  (
    select row(ingresos, gastos)::text
    from public.bancos_ingresos_gastos_mensual(3, '2026-11-30')
    where clave = '2026-10'
  ),
  row(1180.00::numeric, 0.00::numeric)::text,
  'octubre reporta el cobro; su anulación queda fechada en el mes actual de anulación'
);

select is(
  (
    select row(ingresos, gastos)::text
    from public.bancos_ingresos_gastos_mensual(
      3,
      (date_trunc('month', current_date)::date + interval '1 month - 1 day')::date
    )
    where clave = to_char(date_trunc('month', current_date)::date, 'YYYY-MM')
  ),
  row(0.00::numeric, 1180.00::numeric)::text,
  'la anulación del cobro aparece como gasto de caja en su fecha real de anulación'
);

select is(
  (
    select row(ingresos, gastos)::text
    from public.bancos_ingresos_gastos_mensual(3, '2026-11-30')
    where clave = '2026-11'
  ),
  row(1300.00::numeric, 200.00::numeric)::text,
  'la transferencia interna queda excluida de ingresos y gastos del mes completo'
);

select is(
  (
    select row(ingresos, gastos)::text
    from public.bancos_ingresos_gastos_mensual(3, '2026-11-15')
    where clave = '2026-11'
  ),
  row(1000.00::numeric, 200.00::numeric)::text,
  'el corte intrames descuenta exactamente los movimientos posteriores a p_hasta'
);

-- ---------------------------------------------------------------------------
-- Paginación y saldo corrido exacto de la ficha de banco
-- ---------------------------------------------------------------------------

insert into _sp_ids (clave, id)
select 'pag1', public.crear_asiento_manual(jsonb_build_object(
  'fecha', '2026-11-01', 'descripcion', 'PAG-1 apertura',
  'lineas', jsonb_build_array(
    jsonb_build_object('cuenta_id', (select id from _sp_ids where clave = 'banco_page'), 'debito', 1000, 'credito', 0),
    jsonb_build_object('cuenta_id', (select id from _sp_ids where clave = 'capital'), 'debito', 0, 'credito', 1000)
  )
));

insert into _sp_ids (clave, id)
select 'pag2', public.crear_asiento_manual(jsonb_build_object(
  'fecha', '2026-11-03', 'descripcion', 'PAG-2 salida',
  'lineas', jsonb_build_array(
    jsonb_build_object('cuenta_id', (select id from _sp_ids where clave = 'gasto'), 'debito', 200, 'credito', 0),
    jsonb_build_object('cuenta_id', (select id from _sp_ids where clave = 'banco_page'), 'debito', 0, 'credito', 200)
  )
));

insert into _sp_ids (clave, id)
select 'pag3', public.crear_asiento_manual(jsonb_build_object(
  'fecha', '2026-11-05', 'descripcion', 'PAG-3 entrada',
  'lineas', jsonb_build_array(
    jsonb_build_object('cuenta_id', (select id from _sp_ids where clave = 'banco_page'), 'debito', 300, 'credito', 0),
    jsonb_build_object('cuenta_id', (select id from _sp_ids where clave = 'capital'), 'debito', 0, 'credito', 300)
  )
));

insert into _sp_ids (clave, id)
select 'pag4', public.crear_asiento_manual(jsonb_build_object(
  'fecha', '2026-11-08', 'descripcion', 'PAG-4 salida',
  'lineas', jsonb_build_array(
    jsonb_build_object('cuenta_id', (select id from _sp_ids where clave = 'gasto'), 'debito', 100, 'credito', 0),
    jsonb_build_object('cuenta_id', (select id from _sp_ids where clave = 'banco_page'), 'debito', 0, 'credito', 100)
  )
));

insert into _sp_ids (clave, id)
select 'pag5', public.crear_asiento_manual(jsonb_build_object(
  'fecha', '2026-11-10', 'descripcion', 'PAG-5 entrada',
  'lineas', jsonb_build_array(
    jsonb_build_object('cuenta_id', (select id from _sp_ids where clave = 'banco_page'), 'debito', 50, 'credito', 0),
    jsonb_build_object('cuenta_id', (select id from _sp_ids where clave = 'capital'), 'debito', 0, 'credito', 50)
  )
));

select is(
  (select count(*)::int from public.bancos_movimientos_pagina(
    (select id from _sp_ids where clave = 'banco_page'), null, null, 2, 0
  )),
  2,
  'bancos_movimientos_pagina devuelve exactamente p_limit filas en página 1'
);

select is(
  (select asiento_descripcion from public.bancos_movimientos_pagina(
    (select id from _sp_ids where clave = 'banco_page'), null, null, 2, 0
  ) limit 1),
  'PAG-5 entrada',
  'página 1 ordena primero el movimiento más reciente'
);

select is(
  (select asiento_descripcion from public.bancos_movimientos_pagina(
    (select id from _sp_ids where clave = 'banco_page'), null, null, 2, 0
  ) offset 1 limit 1),
  'PAG-4 salida',
  'página 1 mantiene el orden determinístico descendente'
);

select is(
  (select saldo_posterior from public.bancos_movimientos_pagina(
    (select id from _sp_ids where clave = 'banco_page'), null, null, 2, 0
  ) limit 1),
  1050.00::numeric,
  'página 1: saldo posterior del movimiento más reciente es el saldo actual'
);

select is(
  (select saldo_posterior from public.bancos_movimientos_pagina(
    (select id from _sp_ids where clave = 'banco_page'), null, null, 2, 0
  ) offset 1 limit 1),
  1000.00::numeric,
  'página 1: la segunda fila descuenta el neto del movimiento más nuevo'
);

select is(
  (
    select row(total_filas, total_entradas, total_salidas, saldo_actual, saldo_corte, tiene_movimientos)::text
    from public.bancos_movimientos_pagina(
      (select id from _sp_ids where clave = 'banco_page'), null, null, 2, 0
    )
    limit 1
  ),
  row(5::bigint, 1350.00::numeric, 300.00::numeric, 1050.00::numeric, 1050.00::numeric, true)::text,
  'la página repite totales filtrados, saldo actual, saldo de corte y bandera de movimientos'
);

select is(
  (select asiento_descripcion from public.bancos_movimientos_pagina(
    (select id from _sp_ids where clave = 'banco_page'), null, null, 2, 2
  ) limit 1),
  'PAG-3 entrada',
  'página 2 arranca después del desplazamiento sin repetir filas'
);

select is(
  (select saldo_posterior from public.bancos_movimientos_pagina(
    (select id from _sp_ids where clave = 'banco_page'), null, null, 2, 2
  ) limit 1),
  1100.00::numeric,
  'página 2: el saldo descuenta el neto de las dos filas previas ya paginadas'
);

select is(
  (select saldo_posterior from public.bancos_movimientos_pagina(
    (select id from _sp_ids where clave = 'banco_page'), null, null, 2, 2
  ) offset 1 limit 1),
  800.00::numeric,
  'página 2: el saldo corrido sigue exacto en la segunda fila de la página'
);

select is(
  (
    select row(total_filas, saldo_corte, saldo_posterior)::text
    from public.bancos_movimientos_pagina(
      (select id from _sp_ids where clave = 'banco_page'), null, '2026-11-08', 2, 0
    )
    limit 1
  ),
  row(4::bigint, 1000.00::numeric, 1000.00::numeric)::text,
  'filtro hasta: corta movimientos posteriores y el saldo de corte sin tocar saldo_actual'
);

select is(
  (
    select row(total_filas, total_entradas, total_salidas, saldo_posterior)::text
    from public.bancos_movimientos_pagina(
      (select id from _sp_ids where clave = 'banco_page'), '2026-11-03', '2026-11-08', 2, 0
    )
    limit 1
  ),
  row(3::bigint, 300.00::numeric, 300.00::numeric, 1000.00::numeric)::text,
  'filtro desde/hasta: excluye filas viejas de totales pero arrastra su efecto al saldo corrido'
);

-- ---------------------------------------------------------------------------
-- Cortes históricos de las RPC existentes usando saldos pre-calculados
-- ---------------------------------------------------------------------------

select is(
  (select saldo from public.saldos_caja_banco('2026-11-03') where cuenta_id = (select id from _sp_ids where clave = 'banco_page')),
  800.00::numeric,
  'saldos_caja_banco reconstruye el corte histórico restando solo movimientos posteriores'
);

select is(
  (select saldo from public.catalogo_saldos('2026-11-03') where cuenta_codigo = '1923'),
  800.00::numeric,
  'catalogo_saldos aplica naturaleza débito al corte histórico'
);

select is(
  (select saldo from public.catalogo_saldos('2026-11-01') where cuenta_codigo = '1923'),
  1000.00::numeric,
  'catalogo_saldos preserva exactitud antes de movimientos posteriores'
);

select is(
  (select count(*)::int from public.verificar_integridad_saldos()),
  0,
  'integridad cero después de toda la carga controlada'
);

-- ---------------------------------------------------------------------------
-- UPDATE directo de líneas (recosteo) y DELETE directo de líneas
-- ---------------------------------------------------------------------------

reset role;

update public.asiento_lineas
set
  debito = case when debito > 0 then 1200.00 else 0 end,
  credito = case when credito > 0 then 1200.00 else 0 end
where asiento_id = (select id from _sp_ids where clave = 'manual_ingreso');

delete from public.asiento_lineas
where asiento_id = (select id from _sp_ids where clave = 'manual_tarde');

set local role authenticated;

select is(
  (
    select row(debitos, creditos, movimientos)::text
    from public.cuenta_saldos_mensuales
    where cuenta_id = (select id from _sp_ids where clave = 'banco1')
      and mes = '2026-11-01'
      and not es_transferencia
  ),
  row(1200.00::numeric, 200.00::numeric, 2::bigint)::text,
  'UPDATE/DELETE directo de asiento_lineas actualiza los buckets sin recalcular todo'
);

select is(
  (select count(*)::int from public.verificar_integridad_saldos()),
  0,
  'integridad cero después de recosteo y borrado directo de líneas'
);

-- ---------------------------------------------------------------------------
-- Cambio de fecha y origen_tipo del asiento: solo se mueven buckets mensuales
-- ---------------------------------------------------------------------------

insert into _sp_nums (clave, valor)
select 'banco1_debitos_global_antes', cs.debitos
from public.cuenta_saldos cs
where cs.cuenta_id = (select id from _sp_ids where clave = 'banco1');

insert into _sp_nums (clave, valor)
select 'banco1_creditos_global_antes', cs.creditos
from public.cuenta_saldos cs
where cs.cuenta_id = (select id from _sp_ids where clave = 'banco1');

reset role;

update public.asientos
set fecha = '2026-12-05', origen_tipo = 'transferencia'
where id = (select id from _sp_ids where clave = 'manual_ingreso');

set local role authenticated;

select is(
  (
    select row(debitos, creditos)::text
    from public.cuenta_saldos
    where cuenta_id = (select id from _sp_ids where clave = 'banco1')
  ),
  (
    select row(valor, (select valor from _sp_nums where clave = 'banco1_creditos_global_antes'))::text
    from _sp_nums where clave = 'banco1_debitos_global_antes'
  ),
  'cambiar fecha/origen del asiento no altera los saldos globales'
);

select is(
  (
    select row(debitos, creditos, movimientos)::text
    from public.cuenta_saldos_mensuales
    where cuenta_id = (select id from _sp_ids where clave = 'banco1')
      and mes = '2026-12-01'
      and es_transferencia
  ),
  row(1200.00::numeric, 0.00::numeric, 1::bigint)::text,
  'el asiento movido aparece en diciembre marcado como transferencia'
);

select is(
  (
    select row(debitos, creditos, movimientos)::text
    from public.cuenta_saldos_mensuales
    where cuenta_id = (select id from _sp_ids where clave = 'banco1')
      and mes = '2026-11-01'
      and not es_transferencia
  ),
  row(0.00::numeric, 200.00::numeric, 1::bigint)::text,
  'el asiento movido sale del bucket viejo de noviembre no transferencia'
);

reset role;

update public.asientos
set fecha = '2026-12-18'
where id = (select id from _sp_ids where clave = 'manual_ingreso');

set local role authenticated;

select is(
  (select count(*)::int from public.verificar_integridad_saldos()),
  0,
  'un cambio de fecha dentro del mismo mes cancela el movimiento y conserva integridad'
);

-- ---------------------------------------------------------------------------
-- DELETE en cascada del asiento: el BEFORE DELETE conserva fecha/origen y el
-- trigger de líneas no duplica la reversa cuando el padre ya no existe.
-- ---------------------------------------------------------------------------

reset role;

delete from public.asientos
where id = (select id from _sp_ids where clave = 'manual_gasto');

set local role authenticated;

select is(
  (
    select row(debitos, creditos, movimientos)::text
    from public.cuenta_saldos_mensuales
    where cuenta_id = (select id from _sp_ids where clave = 'banco1')
      and mes = '2026-11-01'
      and not es_transferencia
  ),
  row(0.00::numeric, 0.00::numeric, 0::bigint)::text,
  'borrado en cascada del asiento revierte exactamente una vez sus líneas'
);

select is(
  (select count(*)::int from public.verificar_integridad_saldos()),
  0,
  'integridad cero después del borrado en cascada del asiento'
);

-- ---------------------------------------------------------------------------
-- Backfill repetible: truncar solo derivadas y reconstruir desde el mayor
-- ---------------------------------------------------------------------------

reset role;

truncate public.cuenta_saldos, public.cuenta_saldos_mensuales;
select public._reconstruir_saldos_precalculados();

set local role authenticated;

select is(
  (select count(*)::int from public.verificar_integridad_saldos()),
  0,
  'backfill repetible reconstruye exactamente los saldos desde asiento_lineas'
);

select is(
  (
    select row(debitos, creditos, movimientos)::text
    from public.cuenta_saldos
    where cuenta_id = (select id from _sp_ids where clave = 'banco_page')
  ),
  row(1350.00::numeric, 300.00::numeric, 5::bigint)::text,
  'backfill repetible conserva débitos, créditos y contador del banco de paginación'
);

-- ---------------------------------------------------------------------------
-- Permisos y RLS: anon bloqueado, authenticated solo lectura
-- ---------------------------------------------------------------------------

select ok(
  has_table_privilege('authenticated', 'public.cuenta_saldos', 'SELECT')
  and has_table_privilege('authenticated', 'public.cuenta_saldos_mensuales', 'SELECT'),
  'authenticated puede leer ambas tablas derivadas'
);

select ok(
  not has_table_privilege('authenticated', 'public.cuenta_saldos', 'INSERT')
  and not has_table_privilege('authenticated', 'public.cuenta_saldos', 'UPDATE')
  and not has_table_privilege('authenticated', 'public.cuenta_saldos', 'DELETE')
  and not has_table_privilege('authenticated', 'public.cuenta_saldos_mensuales', 'INSERT')
  and not has_table_privilege('authenticated', 'public.cuenta_saldos_mensuales', 'UPDATE')
  and not has_table_privilege('authenticated', 'public.cuenta_saldos_mensuales', 'DELETE'),
  'authenticated no tiene escritura directa en las tablas derivadas'
);

select ok(
  not has_table_privilege('anon', 'public.cuenta_saldos', 'SELECT')
  and not has_table_privilege('anon', 'public.cuenta_saldos_mensuales', 'SELECT'),
  'anon no tiene ni SELECT por grants en las tablas derivadas'
);

select ok(
  has_function_privilege('authenticated', 'public.verificar_integridad_saldos()', 'execute')
  and not has_function_privilege('anon', 'public.verificar_integridad_saldos()', 'execute'),
  'verificar_integridad_saldos queda ejecutable solo para authenticated'
);

select ok(
  has_function_privilege('authenticated', 'public.bancos_ingresos_gastos_mensual(integer,date)', 'execute')
  and not has_function_privilege('anon', 'public.bancos_ingresos_gastos_mensual(integer,date)', 'execute'),
  'bancos_ingresos_gastos_mensual queda ejecutable solo para authenticated'
);

select ok(
  has_function_privilege('authenticated', 'public.bancos_movimientos_pagina(uuid,date,date,integer,integer)', 'execute')
  and not has_function_privilege('anon', 'public.bancos_movimientos_pagina(uuid,date,date,integer,integer)', 'execute'),
  'bancos_movimientos_pagina queda ejecutable solo para authenticated'
);

select ok(
  not has_function_privilege('authenticated', 'public._aplicar_deltas_saldos(jsonb)', 'execute')
  and not has_function_privilege('authenticated', 'public._reconstruir_saldos_precalculados()', 'execute'),
  'los helpers internos de escritura no quedan expuestos a authenticated'
);

select throws_ok(
  $q$insert into public.cuenta_saldos (cuenta_id, debitos, creditos, movimientos)
     values ('00000000-0000-0000-0000-000000000000', 1, 0, 1)$q$,
  '42501',
  null,
  'authenticated no puede insertar directamente en cuenta_saldos'
);

select throws_ok(
  $q$update public.cuenta_saldos set debitos = debitos + 1$q$,
  '42501',
  null,
  'authenticated no puede actualizar directamente cuenta_saldos'
);

select throws_ok(
  $q$delete from public.cuenta_saldos_mensuales$q$,
  '42501',
  null,
  'authenticated no puede borrar directamente cuenta_saldos_mensuales'
);

reset role;
set local role anon;
set local request.jwt.claims = '{"role":"anon"}';

select throws_ok(
  $q$select count(*) from public.cuenta_saldos$q$,
  '42501',
  null,
  'anon queda bloqueado al leer cuenta_saldos'
);

select throws_ok(
  $q$select count(*) from public.cuenta_saldos_mensuales$q$,
  '42501',
  null,
  'anon queda bloqueado al leer cuenta_saldos_mensuales'
);

reset role;
set local role authenticated;
set local request.jwt.claims = '{"sub":"bb22bb22-0000-0000-0000-000000000001","role":"authenticated"}';

select ok(
  (select count(*) from public.cuenta_saldos) >= 0,
  'authenticated con perfil sí lee cuenta_saldos por la política SELECT'
);

select * from finish();
rollback;
