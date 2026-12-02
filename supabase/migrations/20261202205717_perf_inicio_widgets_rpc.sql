-- ---------------------------------------------------------------------------
-- Widgets secundarios del Inicio en SQL
--
-- Migración aditiva y reintentable. Lleva al servidor los mismos cálculos que
-- la aplicación hacía por lotes HTTP:
-- · Flujo de caja/banco por día, excluyendo transferencias internas y
--   comparando contra el período inmediato anterior del mismo largo.
-- · Distribución de gastos: top 5 por movimiento neto débito - crédito.
-- · Top 5 de productos y clientes por ventas no anuladas con impuestos.
--
-- Los importes se convierten a centavos al leer cada línea, igual que hacía
-- `centavos()` en TypeScript, y el JSON conserva los nombres camelCase que
-- consume la UI.
-- ---------------------------------------------------------------------------

create or replace function public.dashboard_widgets_flujo_gastos(p_desde date, p_hasta date)
returns jsonb
language sql
stable
security invoker
set search_path = ''
as $$
  with parametros as (
    select
      coalesce(p_desde, current_date) as desde,
      coalesce(p_hasta, current_date) as hasta,
      (coalesce(p_desde, current_date) - 1)::date as hasta_anterior,
      (
        coalesce(p_desde, current_date)
        - ((coalesce(p_hasta, current_date) - coalesce(p_desde, current_date)) + 1)
      )::date as desde_anterior
  ),
  movimientos as (
    select
      a.fecha,
      l.cuenta_id,
      c.nombre as nombre_cuenta,
      c.tipo,
      c.es_caja_banco,
      round(l.debito * 100)::numeric(20,0) as debito_centavos,
      round(l.credito * 100)::numeric(20,0) as credito_centavos
    from public.asientos a
    join public.asiento_lineas l on l.asiento_id = a.id
    join public.cuentas c on c.id = l.cuenta_id
    cross join parametros p
    where a.fecha between p.desde_anterior and p.hasta
      and a.origen_tipo <> 'transferencia'
      and (c.es_caja_banco or c.tipo = 'gasto')
  ),
  flujo_diario as (
    select
      m.fecha,
      sum(m.debito_centavos) as ingresos,
      sum(m.credito_centavos) as egresos
    from movimientos m
    cross join parametros p
    where m.es_caja_banco
      and m.fecha > p.hasta_anterior
    group by m.fecha
  ),
  flujo_anterior as (
    select
      coalesce(sum(m.debito_centavos), 0)::numeric as ingresos,
      coalesce(sum(m.credito_centavos), 0)::numeric as egresos
    from movimientos m
    cross join parametros p
    where m.es_caja_banco
      and m.fecha <= p.hasta_anterior
  ),
  flujo_totales as (
    select
      coalesce(sum(f.ingresos), 0)::numeric as ingresos,
      coalesce(sum(f.egresos), 0)::numeric as egresos
    from flujo_diario f
  ),
  flujo_puntos as (
    select coalesce(
      jsonb_agg(
        jsonb_build_object(
          'fecha', to_char(f.fecha, 'YYYY-MM-DD'),
          'ingresos', f.ingresos,
          'egresos', f.egresos
        )
        order by f.fecha
      ),
      '[]'::jsonb
    ) as puntos
    from flujo_diario f
  ),
  gastos_agrupados as (
    select
      m.cuenta_id,
      m.nombre_cuenta,
      sum(m.debito_centavos - m.credito_centavos) as valor
    from movimientos m
    cross join parametros p
    where m.tipo = 'gasto'
      and m.fecha > p.hasta_anterior
    group by m.cuenta_id, m.nombre_cuenta
    having sum(m.debito_centavos - m.credito_centavos) > 0
  ),
  gastos_top as (
    select g.nombre_cuenta as nombre, g.valor
    from gastos_agrupados g
    order by g.valor desc, g.nombre_cuenta collate "pg_catalog"."es-ES-x-icu"
    limit 5
  ),
  gastos_total as (
    select coalesce(sum(g.valor), 0)::numeric as total
    from gastos_top g
  ),
  gastos_items as (
    select coalesce(
      jsonb_agg(
        jsonb_build_object(
          'nombre', g.nombre,
          'valor', g.valor,
          'participacion', case
            when t.total > 0 then (floor((g.valor / t.total) * 10000 + 0.5) / 100)::numeric(12,2)
            else 0
          end
        )
        order by g.valor desc, g.nombre collate "pg_catalog"."es-ES-x-icu"
      ),
      '[]'::jsonb
    ) as items
    from gastos_top g
    cross join gastos_total t
  )
  select jsonb_build_object(
    'flujo', (
      select jsonb_build_object(
        'puntos', fp.puntos,
        'totalIngresos', ft.ingresos,
        'totalEgresos', ft.egresos,
        'variacionIngresos', case
          when fa.ingresos > 0
            then (floor(((ft.ingresos - fa.ingresos) / fa.ingresos) * 1000 + 0.5) / 10)::numeric(12,1)
          else null
        end,
        'variacionEgresos', case
          when fa.egresos > 0
            then (floor(((ft.egresos - fa.egresos) / fa.egresos) * 1000 + 0.5) / 10)::numeric(12,1)
          else null
        end
      )
      from flujo_puntos fp
      cross join flujo_totales ft
      cross join flujo_anterior fa
    ),
    'gastos', (
      select jsonb_build_object(
        'items', gi.items,
        'total', gt.total
      )
      from gastos_items gi
      cross join gastos_total gt
    )
  );
$$;

create or replace function public.dashboard_top_ventas(p_desde date, p_hasta date)
returns jsonb
language sql
stable
security invoker
set search_path = ''
as $$
  with parametros as (
    select
      coalesce(p_desde, current_date) as desde,
      coalesce(p_hasta, current_date) as hasta
  ),
  facturas_periodo as (
    select
      f.id,
      f.contacto_id,
      coalesce(c.nombre, 'Cliente') as nombre_cliente,
      round(f.total * 100)::numeric(20,0) as total_centavos
    from public.facturas f
    left join public.contactos c on c.id = f.contacto_id
    cross join parametros p
    where f.estado <> 'anulada'
      and f.fecha between p.desde and p.hasta
  ),
  clientes_agrupados as (
    select
      f.nombre_cliente as nombre,
      count(*) as documentos,
      sum(f.total_centavos) as total
    from facturas_periodo f
    group by f.contacto_id, f.nombre_cliente
  ),
  clientes_top as (
    select c.nombre, c.documentos, c.total
    from clientes_agrupados c
    order by c.total desc, c.nombre collate "pg_catalog"."es-ES-x-icu"
    limit 5
  ),
  clientes_json as (
    select coalesce(
      jsonb_agg(
        jsonb_build_object(
          'nombre', c.nombre,
          'documentos', c.documentos,
          'total', c.total
        )
        order by c.total desc, c.nombre collate "pg_catalog"."es-ES-x-icu"
      ),
      '[]'::jsonb
    ) as clientes
    from clientes_top c
  ),
  lineas_periodo as (
    select
      coalesce(l.producto_id::text, 'texto:' || l.descripcion) as clave,
      coalesce(pr.nombre, l.descripcion) as nombre,
      pr.referencia,
      l.cantidad,
      round(l.total * 100)::numeric(20,0) as total_centavos
    from public.factura_lineas l
    join facturas_periodo f on f.id = l.factura_id
    left join public.productos pr on pr.id = l.producto_id
  ),
  productos_agrupados as (
    select
      l.clave,
      min(l.nombre) as nombre,
      min(l.referencia) as referencia,
      sum(l.cantidad) as items,
      sum(l.total_centavos) as total
    from lineas_periodo l
    group by l.clave
  ),
  productos_top as (
    select p.nombre, p.referencia, p.items, p.total
    from productos_agrupados p
    order by p.total desc, p.nombre collate "pg_catalog"."es-ES-x-icu"
    limit 5
  ),
  productos_json as (
    select coalesce(
      jsonb_agg(
        jsonb_build_object(
          'nombre', p.nombre,
          'referencia', p.referencia,
          'items', p.items,
          'total', p.total
        )
        order by p.total desc, p.nombre collate "pg_catalog"."es-ES-x-icu"
      ),
      '[]'::jsonb
    ) as productos
    from productos_top p
  )
  select jsonb_build_object(
    'productos', (select productos from productos_json),
    'clientes', (select clientes from clientes_json)
  );
$$;

revoke all on function public.dashboard_widgets_flujo_gastos(date, date) from public, anon, authenticated;
grant execute on function public.dashboard_widgets_flujo_gastos(date, date) to authenticated;

revoke all on function public.dashboard_top_ventas(date, date) from public, anon, authenticated;
grant execute on function public.dashboard_top_ventas(date, date) to authenticated;
