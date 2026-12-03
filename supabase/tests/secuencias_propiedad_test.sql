-- Candado de numeración interna: toda secuencia usada como default nextval
-- debe quedar vinculada a su columna (owned by). Sin esa dependencia,
-- pg_get_serial_sequence no la detecta y el clonado producción -> pruebas no
-- puede sincronizarla; la consecuencia real fue duplicate key en facturas.numero.
begin;
select plan(2);

select is(
  (
    select count(*)::int
    from pg_attribute a
    join pg_class c on c.oid = a.attrelid
    join pg_namespace n on n.oid = c.relnamespace
    join pg_attrdef d on d.adrelid = a.attrelid and d.adnum = a.attnum
    where n.nspname = 'public'
      and c.relkind = 'r'
      and a.attnum > 0
      and not a.attisdropped
      and pg_get_expr(d.adbin, d.adrelid) like 'nextval(%'
  ),
  26,
  'las 26 columnas numeradas del ERP usan nextval'
);

select is(
  (
    select count(*)::int
    from pg_attribute a
    join pg_class c on c.oid = a.attrelid
    join pg_namespace n on n.oid = c.relnamespace
    join pg_attrdef d on d.adrelid = a.attrelid and d.adnum = a.attnum
    where n.nspname = 'public'
      and c.relkind = 'r'
      and a.attnum > 0
      and not a.attisdropped
      and pg_get_expr(d.adbin, d.adrelid) like 'nextval(%'
      and pg_get_serial_sequence(format('%I.%I', n.nspname, c.relname), a.attname) is null
  ),
  0,
  'toda secuencia nextval queda vinculada a su columna para pg_get_serial_sequence'
);

select * from finish();
