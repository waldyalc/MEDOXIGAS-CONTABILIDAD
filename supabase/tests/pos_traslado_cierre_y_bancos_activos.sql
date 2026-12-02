begin;
select plan(31);

create temp table _ids (clave text primary key, id uuid) on commit drop;
grant select, insert, update, delete on _ids to authenticated;

create temp table _payloads (clave text primary key, payload jsonb) on commit drop;
grant select, insert, update, delete on _payloads to authenticated;

insert into auth.users (id, email) values
  ('11111111-1111-1111-1111-111111111111', 'admin.traslado@prueba.local');

insert into public.perfiles (user_id, nombre, rol) values
  ('11111111-1111-1111-1111-111111111111', 'Admin Traslado', 'admin');

set local role authenticated;
set local request.jwt.claims = '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated"}';

insert into _ids (clave, id)
select 'almacen', a.id from public.almacenes a where a.es_principal limit 1;

insert into _ids (clave, id)
select 'numeracion', n.id from public.numeraciones n
where n.tipo_comprobante = '02' and n.activa
order by n.id limit 1;

insert into _ids (clave, id)
select 'consumidor', public.crear_contacto(jsonb_build_object(
  'tipo', 'cliente', 'nombre', 'Consumidor traslado pgTAP'
));

insert into _ids (clave, id)
select 'caja', public.crear_cuenta(jsonb_build_object(
  'codigo', '1911', 'nombre', 'Caja POS traslado pgTAP', 'tipo', 'activo', 'naturaleza', 'debito',
  'es_caja_banco', true, 'acepta_movimientos', true
));

insert into _ids (clave, id)
select 'tesoreria', public.crear_cuenta(jsonb_build_object(
  'codigo', '1912', 'nombre', 'Fondo tesorería traslado pgTAP', 'tipo', 'activo', 'naturaleza', 'debito',
  'es_caja_banco', true, 'acepta_movimientos', true
));

insert into _ids (clave, id)
select 'caja2', public.crear_cuenta(jsonb_build_object(
  'codigo', '1913', 'nombre', 'Caja POS inactiva pgTAP', 'tipo', 'activo', 'naturaleza', 'debito',
  'es_caja_banco', true, 'acepta_movimientos', true
));

insert into _ids (clave, id)
select 'cierre2', public.crear_cuenta(jsonb_build_object(
  'codigo', '1914', 'nombre', 'Tesorería por inactivar pgTAP', 'tipo', 'activo', 'naturaleza', 'debito',
  'es_caja_banco', true, 'acepta_movimientos', true
));

insert into _ids (clave, id)
select 'inactiva', public.crear_cuenta(jsonb_build_object(
  'codigo', '1915', 'nombre', 'Caja histórica inactiva pgTAP', 'tipo', 'activo', 'naturaleza', 'debito',
  'es_caja_banco', true, 'acepta_movimientos', true
));

select public.actualizar_cuenta(jsonb_build_object(
  'id', (select id from _ids where clave = 'inactiva'),
  'activa', false
));

-- ---------------------------------------------------------------------------
-- Esquema y validación de la cuenta destino
-- ---------------------------------------------------------------------------

select ok(
  exists (
    select 1
    from information_schema.columns
    where table_schema = 'public'
      and table_name = 'pos_terminales'
      and column_name = 'cuenta_cierre_id'
  ),
  'pos_terminales tiene cuenta_cierre_id'
);

select ok(
  exists (
    select 1
    from information_schema.columns
    where table_schema = 'public'
      and table_name = 'pos_turnos'
      and column_name = 'asiento_traslado_id'
  ),
  'pos_turnos tiene asiento_traslado_id'
);

insert into _ids (clave, id)
select 'terminal', public.pos_crear_terminal(jsonb_build_object(
  'nombre', 'Caja traslado pgTAP',
  'almacen_id', (select id from _ids where clave = 'almacen'),
  'cuenta_efectivo_id', (select id from _ids where clave = 'caja'),
  'cuenta_cierre_id', (select id from _ids where clave = 'tesoreria'),
  'numeracion_defecto_id', (select id from _ids where clave = 'numeracion'),
  'contacto_defecto_id', (select id from _ids where clave = 'consumidor')
));

select is(
  (select cuenta_cierre_id from public.pos_terminales where id = (select id from _ids where clave = 'terminal')),
  (select id from _ids where clave = 'tesoreria'),
  'pos_crear_terminal guarda la cuenta destino de cierre'
);

select throws_ok(
  $q$select public.pos_crear_terminal(jsonb_build_object(
    'nombre', 'Caja destino repetido pgTAP',
    'almacen_id', (select id from _ids where clave = 'almacen'),
    'cuenta_efectivo_id', (select id from _ids where clave = 'caja2'),
    'cuenta_cierre_id', (select id from _ids where clave = 'caja2'),
    'numeracion_defecto_id', (select id from _ids where clave = 'numeracion'),
    'contacto_defecto_id', (select id from _ids where clave = 'consumidor')
  ))$q$,
  '22023',
  'la cuenta destino de cierre debe ser distinta a la cuenta de efectivo',
  'la cuenta destino no puede ser el mismo cajón de efectivo'
);

select throws_ok(
  $q$select public.pos_crear_terminal(jsonb_build_object(
    'nombre', 'Caja destino inactivo pgTAP',
    'almacen_id', (select id from _ids where clave = 'almacen'),
    'cuenta_efectivo_id', (select id from _ids where clave = 'caja2'),
    'cuenta_cierre_id', (select id from _ids where clave = 'inactiva'),
    'numeracion_defecto_id', (select id from _ids where clave = 'numeracion'),
    'contacto_defecto_id', (select id from _ids where clave = 'consumidor')
  ))$q$,
  '22023',
  'la cuenta de destino de cierre debe ser una cuenta de caja o banco activa',
  'la cuenta destino debe estar activa al configurar la terminal'
);

select public.pos_actualizar_terminal(
  (select id from _ids where clave = 'terminal'),
  jsonb_build_object('cuenta_cierre_id', null)
);

select is(
  (select cuenta_cierre_id from public.pos_terminales where id = (select id from _ids where clave = 'terminal')),
  null::uuid,
  'pos_actualizar_terminal permite limpiar la cuenta destino'
);

select public.pos_actualizar_terminal(
  (select id from _ids where clave = 'terminal'),
  jsonb_build_object('cuenta_cierre_id', (select id from _ids where clave = 'tesoreria'))
);

select is(
  (select cuenta_cierre_id from public.pos_terminales where id = (select id from _ids where clave = 'terminal')),
  (select id from _ids where clave = 'tesoreria'),
  'pos_actualizar_terminal guarda la cuenta destino'
);

-- ---------------------------------------------------------------------------
-- Cierre con diferencia y traslado automático
-- ---------------------------------------------------------------------------

insert into _ids (clave, id)
select 'turno', (public.pos_abrir_turno(jsonb_build_object(
  'terminal_id', (select id from _ids where clave = 'terminal'),
  'base_inicial', 100
))->'turno'->>'id')::uuid;

insert into _payloads (clave, payload)
select 'cierre', public.pos_cerrar_turno(jsonb_build_object(
  'turno_id', (select id from _ids where clave = 'turno'),
  'efectivo_real', 90,
  'registrar_diferencia', true
));

select is(
  (select estado from public.pos_turnos where id = (select id from _ids where clave = 'turno')),
  'cerrado',
  'pos_cerrar_turno cierra el turno con traslado configurado'
);

select ok(
  (select asiento_diferencia_id is not null from public.pos_turnos where id = (select id from _ids where clave = 'turno')),
  'el cierre con faltante también crea su asiento de diferencia'
);

select ok(
  (select asiento_traslado_id is not null from public.pos_turnos where id = (select id from _ids where clave = 'turno')),
  'el turno guarda el asiento del traslado automático'
);

select is(
  (select origen_tipo from public.asientos a
    join public.pos_turnos t on t.asiento_traslado_id = a.id
    where t.id = (select id from _ids where clave = 'turno')),
  'transferencia',
  'el asiento del traslado usa origen_tipo transferencia'
);

select is(
  (select total from public.asientos a
    join public.pos_turnos t on t.asiento_traslado_id = a.id
    where t.id = (select id from _ids where clave = 'turno')),
  90::numeric,
  'el traslado usa el efectivo real contado, no el esperado'
);

select ok(
  exists (
    select 1
    from public.asiento_lineas l
    join public.pos_turnos t on t.asiento_traslado_id = l.asiento_id
    where t.id = (select id from _ids where clave = 'turno')
      and l.cuenta_id = (select id from _ids where clave = 'tesoreria')
      and l.debito = 90
      and l.credito = 0
  ),
  'el traslado debita la cuenta destino de tesorería'
);

select ok(
  exists (
    select 1
    from public.asiento_lineas l
    join public.pos_turnos t on t.asiento_traslado_id = l.asiento_id
    where t.id = (select id from _ids where clave = 'turno')
      and l.cuenta_id = (select id from _ids where clave = 'caja')
      and l.debito = 0
      and l.credito = 90
  ),
  'el traslado acredita la cuenta de efectivo de la terminal'
);

select is(
  ((select payload from _payloads where clave = 'cierre')->'turno'->>'asiento_traslado_id')::uuid,
  (select asiento_traslado_id from public.pos_turnos where id = (select id from _ids where clave = 'turno')),
  'el JSON del cierre devuelve asiento_traslado_id dentro del turno'
);

select is(
  ((select payload from _payloads where clave = 'cierre')->'asiento_traslado'->>'id')::uuid,
  (select asiento_traslado_id from public.pos_turnos where id = (select id from _ids where clave = 'turno')),
  'el JSON del cierre devuelve el comprobante del traslado'
);

select is(
  (select payload from _payloads where clave = 'cierre')->'terminal'->>'cuenta_cierre_nombre',
  'Fondo tesorería traslado pgTAP',
  'el JSON del cierre devuelve el nombre de la cuenta destino'
);

insert into _payloads (clave, payload)
select 'resumen', public.pos_resumen_turno((select id from _ids where clave = 'turno'));

select is(
  ((select payload from _payloads where clave = 'resumen')->'asiento_traslado'->>'id')::uuid,
  (select asiento_traslado_id from public.pos_turnos where id = (select id from _ids where clave = 'turno')),
  'pos_resumen_turno devuelve el comprobante del traslado'
);

select is(
  ((select payload from _payloads where clave = 'resumen')->'turno'->>'asiento_traslado_id')::uuid,
  (select asiento_traslado_id from public.pos_turnos where id = (select id from _ids where clave = 'turno')),
  'pos_resumen_turno devuelve asiento_traslado_id dentro del turno'
);

select is(
  ((select payload from _payloads where clave = 'resumen')->'terminal'->>'cuenta_cierre_id')::uuid,
  (select id from _ids where clave = 'tesoreria'),
  'pos_resumen_turno devuelve la cuenta destino configurada'
);

-- ---------------------------------------------------------------------------
-- Sin efectivo contado no hay traslado
-- ---------------------------------------------------------------------------

insert into _ids (clave, id)
select 'turno_cero', (public.pos_abrir_turno(jsonb_build_object(
  'terminal_id', (select id from _ids where clave = 'terminal'),
  'base_inicial', 0
))->'turno'->>'id')::uuid;

insert into _payloads (clave, payload)
select 'cierre_cero', public.pos_cerrar_turno(jsonb_build_object(
  'turno_id', (select id from _ids where clave = 'turno_cero'),
  'efectivo_real', 0,
  'registrar_diferencia', false
));

select is(
  (select asiento_traslado_id from public.pos_turnos where id = (select id from _ids where clave = 'turno_cero')),
  null::uuid,
  'con efectivo real cero no se crea traslado'
);

select is(
  jsonb_typeof((select payload from _payloads where clave = 'cierre_cero')->'asiento_traslado'),
  'null',
  'el JSON del cierre sin traslado devuelve asiento_traslado null'
);

-- ---------------------------------------------------------------------------
-- La cuenta destino debe seguir activa y operable al cerrar
-- ---------------------------------------------------------------------------

insert into _ids (clave, id)
select 'terminal2', public.pos_crear_terminal(jsonb_build_object(
  'nombre', 'Caja cierre inactivo pgTAP',
  'almacen_id', (select id from _ids where clave = 'almacen'),
  'cuenta_efectivo_id', (select id from _ids where clave = 'caja2'),
  'cuenta_cierre_id', (select id from _ids where clave = 'cierre2'),
  'numeracion_defecto_id', (select id from _ids where clave = 'numeracion'),
  'contacto_defecto_id', (select id from _ids where clave = 'consumidor')
));

insert into _ids (clave, id)
select 'turno_inactivo', (public.pos_abrir_turno(jsonb_build_object(
  'terminal_id', (select id from _ids where clave = 'terminal2'),
  'base_inicial', 0
))->'turno'->>'id')::uuid;

select public.actualizar_cuenta(jsonb_build_object(
  'id', (select id from _ids where clave = 'cierre2'),
  'activa', false
));

select throws_ok(
  $q$select public.pos_cerrar_turno(jsonb_build_object(
    'turno_id', (select id from _ids where clave = 'turno_inactivo'),
    'efectivo_real', 50,
    'registrar_diferencia', true
  ))$q$,
  '22023',
  'la cuenta destino de cierre no está activa',
  'no se cierra el turno si la cuenta destino quedó inactiva'
);

select is(
  (select estado from public.pos_turnos where id = (select id from _ids where clave = 'turno_inactivo')),
  'abierto',
  'el error del traslado deja el turno abierto y sin cierre a medias'
);

select public.pos_actualizar_terminal(
  (select id from _ids where clave = 'terminal2'),
  jsonb_build_object('cuenta_cierre_id', null)
);

select public.pos_cerrar_turno(jsonb_build_object(
  'turno_id', (select id from _ids where clave = 'turno_inactivo'),
  'efectivo_real', 50,
  'registrar_diferencia', false
));

select is(
  (select estado from public.pos_turnos where id = (select id from _ids where clave = 'turno_inactivo')),
  'cerrado',
  'el turno sí cierra cuando se quita la cuenta destino inactiva'
);

select is(
  (select asiento_traslado_id from public.pos_turnos where id = (select id from _ids where clave = 'turno_inactivo')),
  null::uuid,
  'sin cuenta destino configurada no se crea traslado'
);

-- ---------------------------------------------------------------------------
-- Catálogo POS: alfabético case-insensitive, sin priorizar favoritos
-- ---------------------------------------------------------------------------

insert into _ids (clave, id)
select 'producto_zulu', public.crear_producto(jsonb_build_object(
  'tipo', 'producto', 'nombre', 'zzpgtap zulu', 'precio', 10, 'itbis_tasa', 0, 'favorito_pos', true
));

insert into _ids (clave, id)
select 'producto_alpha', public.crear_producto(jsonb_build_object(
  'tipo', 'producto', 'nombre', 'ZZPGTAP alpha', 'precio', 10, 'itbis_tasa', 0
));

insert into _ids (clave, id)
select 'producto_beta', public.crear_producto(jsonb_build_object(
  'tipo', 'producto', 'nombre', 'zzpgtap Beta', 'precio', 10, 'itbis_tasa', 0
));

select is(
  array[
    (select nombre from public.pos_catalogo_productos(null, null, 'zzpgtap', null, false, 1, 0)),
    (select nombre from public.pos_catalogo_productos(null, null, 'zzpgtap', null, false, 1, 1)),
    (select nombre from public.pos_catalogo_productos(null, null, 'zzpgtap', null, false, 1, 2))
  ],
  array['ZZPGTAP alpha', 'zzpgtap Beta', 'zzpgtap zulu']::text[],
  'el catálogo ordena por lower(nombre) aunque otro producto sea favorito'
);

-- ---------------------------------------------------------------------------
-- Bancos: las cuentas inactivas no ensucian la lectura operativa
-- ---------------------------------------------------------------------------

select ok(
  not exists (
    select 1
    from public.saldos_caja_banco('2099-01-31')
    where cuenta_id = (select id from _ids where clave = 'inactiva')
  ),
  'saldos_caja_banco excluye una cuenta de caja o banco inactiva'
);

select is(
  (select count(*)::int from public.saldos_caja_banco('2099-01-31')),
  (select count(*)::int from public.cuentas where es_caja_banco and activa),
  'saldos_caja_banco devuelve exactamente las cuentas activas de caja y banco'
);

select ok(
  has_function_privilege('authenticated', 'public.saldos_caja_banco(date)', 'execute')
    and not has_function_privilege('anon', 'public.saldos_caja_banco(date)', 'execute'),
  'saldos_caja_banco mantiene sus permisos solo para authenticated'
);

select ok(
  has_function_privilege('authenticated', 'public.pos_catalogo_productos(uuid, uuid, text, uuid, boolean, int, int)', 'execute')
    and not has_function_privilege('anon', 'public.pos_catalogo_productos(uuid, uuid, text, uuid, boolean, int, int)', 'execute'),
  'pos_catalogo_productos mantiene sus permisos solo para authenticated'
);

select * from finish();
rollback;
