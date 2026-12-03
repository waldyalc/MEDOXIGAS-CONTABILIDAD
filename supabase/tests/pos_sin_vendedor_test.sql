begin;
select plan(6);

create temp table _ids (clave text primary key, id uuid) on commit drop;
grant select, insert, update, delete on _ids to authenticated;

insert into auth.users (id, email) values
  ('11111111-1111-1111-1111-111111111111', 'admin@prueba.local');

insert into public.perfiles (user_id, nombre, rol) values
  ('11111111-1111-1111-1111-111111111111', 'Admin', 'admin');

set local role authenticated;
set local request.jwt.claims = '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated"}';

insert into _ids (clave, id)
select 'almacen', a.id from public.almacenes a where a.es_principal limit 1;

insert into _ids (clave, id)
select 'numeracion', n.id from public.numeraciones n
where n.tipo_comprobante = '02' and n.activa
order by n.id limit 1;

insert into _ids (clave, id)
select 'caja', public.crear_cuenta(jsonb_build_object(
  'codigo', '1911', 'nombre', 'Caja POS sin vendedor pgTAP', 'tipo', 'activo', 'naturaleza', 'debito',
  'es_caja_banco', true, 'acepta_movimientos', true
));

insert into _ids (clave, id)
select 'banco', public.crear_cuenta(jsonb_build_object(
  'codigo', '1912', 'nombre', 'Banco POS sin vendedor pgTAP', 'tipo', 'activo', 'naturaleza', 'debito',
  'es_caja_banco', true, 'acepta_movimientos', true
));

insert into _ids (clave, id)
select 'tarjeta', public.crear_cuenta(jsonb_build_object(
  'codigo', '1913', 'nombre', 'Tarjeta POS sin vendedor pgTAP', 'tipo', 'activo', 'naturaleza', 'debito',
  'es_caja_banco', true, 'acepta_movimientos', true
));

insert into _ids (clave, id)
select 'consumidor', public.crear_contacto(jsonb_build_object(
  'tipo', 'cliente', 'nombre', 'Consumidor POS sin vendedor pgTAP'
));

insert into _ids (clave, id)
select 'cliente', public.crear_contacto(jsonb_build_object(
  'tipo', 'cliente', 'nombre', 'Cliente POS sin vendedor pgTAP'
));

insert into _ids (clave, id)
select 'producto', public.crear_producto(jsonb_build_object(
  'tipo', 'servicio',
  'nombre', 'Servicio POS sin vendedor pgTAP',
  'precio', 100,
  'itbis_tasa', 0
));

insert into _ids (clave, id)
select 'vendedor', public.crear_vendedor(jsonb_build_object(
  'nombre', 'Vendedor POS sin vendedor pgTAP'
));

insert into _ids (clave, id)
select 'terminal', public.pos_crear_terminal(jsonb_build_object(
  'nombre', 'Caja POS sin vendedor pgTAP',
  'almacen_id', (select id from _ids where clave = 'almacen'),
  'cuenta_efectivo_id', (select id from _ids where clave = 'caja'),
  'cuenta_tarjeta_debito_id', (select id from _ids where clave = 'tarjeta'),
  'cuenta_transferencia_id', (select id from _ids where clave = 'banco'),
  'numeracion_defecto_id', (select id from _ids where clave = 'numeracion'),
  'contacto_defecto_id', (select id from _ids where clave = 'consumidor')
));

insert into _ids (clave, id)
select 'turno', (public.pos_abrir_turno(jsonb_build_object(
  'terminal_id', (select id from _ids where clave = 'terminal'),
  'base_inicial', 0
))->'turno'->>'id')::uuid;

-- Cotización vieja o creada fuera del POS: sí puede tener vendedor.
insert into _ids (clave, id)
select 'cotizacion_pos', public.crear_cotizacion(jsonb_build_object(
  'contacto_id', (select id from _ids where clave = 'cliente'),
  'vendedor_id', (select id from _ids where clave = 'vendedor'),
  'fecha', current_date,
  'vencimiento', current_date,
  'lineas', jsonb_build_array(jsonb_build_object(
    'producto_id', (select id from _ids where clave = 'producto'),
    'cantidad', 1,
    'precio', 100,
    'descuento_pct', 0,
    'itbis_tasa', 0
  ))
));

insert into _ids (clave, id)
select 'factura_pos_cotizacion', (public.pos_completar_venta(jsonb_build_object(
  'terminal_id', (select id from _ids where clave = 'terminal'),
  'cotizacion_id', (select id from _ids where clave = 'cotizacion_pos'),
  'pagos', jsonb_build_array(jsonb_build_object('metodo', 'efectivo', 'monto', 100))
))->'factura'->>'id')::uuid;

select ok(
  (select f.vendedor_id is null from public.facturas f
    where f.id = (select id from _ids where clave = 'factura_pos_cotizacion')),
  'una cotización con vendedor cobrada en POS produce factura sin vendedor'
);

select is(
  (select c.vendedor_id from public.cotizaciones c
    where c.id = (select id from _ids where clave = 'cotizacion_pos')),
  (select id from _ids where clave = 'vendedor'),
  'la cotización original conserva su vendedor'
);

select is(
  (select c.estado from public.cotizaciones c
    where c.id = (select id from _ids where clave = 'cotizacion_pos')),
  'convertida',
  'la cotización usada por el POS queda convertida'
);

-- Payload directo/offline legacy: vendedor_id truthy se ignora en servidor.
insert into _ids (clave, id)
select 'factura_pos_payload', (public.pos_completar_venta(jsonb_build_object(
  'terminal_id', (select id from _ids where clave = 'terminal'),
  'vendedor_id', (select id from _ids where clave = 'vendedor'),
  'venta_simple', jsonb_build_object('descripcion', 'Venta legacy pgTAP', 'monto', 100, 'itbis_tasa', 0),
  'pagos', jsonb_build_array(jsonb_build_object('metodo', 'efectivo', 'monto', 100))
))->'factura'->>'id')::uuid;

select ok(
  (select f.vendedor_id is null from public.facturas f
    where f.id = (select id from _ids where clave = 'factura_pos_payload')),
  'un payload POS con vendedor_id truthy produce factura sin vendedor'
);

-- La conversión fuera del POS conserva el vendedor.
insert into _ids (clave, id)
select 'cotizacion_fuera', public.crear_cotizacion(jsonb_build_object(
  'contacto_id', (select id from _ids where clave = 'cliente'),
  'vendedor_id', (select id from _ids where clave = 'vendedor'),
  'fecha', current_date,
  'vencimiento', current_date,
  'lineas', jsonb_build_array(jsonb_build_object(
    'producto_id', (select id from _ids where clave = 'producto'),
    'cantidad', 1,
    'precio', 100,
    'descuento_pct', 0,
    'itbis_tasa', 0
  ))
));

select is(
  (select c.vendedor_id from public.cotizaciones c
    where c.id = (select id from _ids where clave = 'cotizacion_fuera')),
  (select id from _ids where clave = 'vendedor'),
  'la cotización fuera del POS conserva su vendedor antes de convertir'
);

insert into _ids (clave, id)
select 'factura_fuera_pos', public.convertir_a_factura(jsonb_build_object(
  'tipo', 'cotizacion',
  'id', (select id from _ids where clave = 'cotizacion_fuera'),
  'tipo_comprobante', '02'
));

select is(
  (select f.vendedor_id from public.facturas f
    where f.id = (select id from _ids where clave = 'factura_fuera_pos')),
  (select id from _ids where clave = 'vendedor'),
  'convertir_a_factura fuera del POS sigue conservando el vendedor'
);

select * from finish();
rollback;
