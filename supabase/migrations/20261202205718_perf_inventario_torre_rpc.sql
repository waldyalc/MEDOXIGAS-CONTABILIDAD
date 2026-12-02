-- ---------------------------------------------------------------------------
-- Torre de Control de inventario: agregación en Postgres.
--
-- La lectura anterior bajaba todas las líneas de ventas/compras del histórico
-- y las agrupaba en TypeScript. Esta RPC devuelve solo:
--   · ventas agregadas por (producto_id, fecha), separando dentro del mismo
--     bucket las sumas de líneas con costo de las líneas sin costo (la Torre
--     usa el subtotal como respaldo ABC solo cuando el costo total de una
--     línea es cero);
--   · las dos compras válidas más recientes por producto, únicas filas que la
--     Torre necesita para evaluar el último costo y si el costo subió.
--
-- Contrato jsonb:
--   ventas:  [{producto_id, fecha,
--              cantidad_base_con_costo, subtotal_centavos_con_costo,
--              costo_total_centavos_con_costo,
--              cantidad_base_sin_costo, subtotal_centavos_sin_costo}]
--   compras: [{producto_id, fecha, creado_en, orden_linea, cantidad,
--              factor_base, costo_unitario_centavos}]
--
-- Es de solo lectura: stable + security invoker, por lo que las políticas RLS
-- de las tablas de documentos siguen gobernando qué filas ve el usuario.
-- ---------------------------------------------------------------------------

create or replace function public.inventario_torre_control_agregados(
  p_fecha_desde date,
  p_fecha_corte date
)
returns jsonb
language sql
stable
security invoker
set search_path = ''
as $$
  with ventas_base as (
    select
      fl.producto_id,
      f.fecha,
      round(greatest(fl.cantidad, 0) * coalesce(fl.factor_base, 1), 2) as cantidad_base,
      greatest(round(fl.subtotal * 100), 0)::bigint as subtotal_centavos,
      round(greatest(fl.cantidad, 0) * greatest(round(fl.costo_unitario * 100), 0))::bigint as costo_total_centavos
    from public.factura_lineas fl
    join public.facturas f on f.id = fl.factura_id
    where f.estado <> 'anulada'
      and f.fecha >= p_fecha_desde
      and f.fecha <= p_fecha_corte
  ), ventas_agregadas as (
    select
      vb.producto_id,
      vb.fecha,
      round(coalesce(sum(vb.cantidad_base) filter (where vb.costo_total_centavos > 0), 0), 2) as cantidad_base_con_costo,
      coalesce(sum(vb.subtotal_centavos) filter (where vb.costo_total_centavos > 0), 0)::bigint as subtotal_centavos_con_costo,
      coalesce(sum(vb.costo_total_centavos) filter (where vb.costo_total_centavos > 0), 0)::bigint as costo_total_centavos_con_costo,
      round(coalesce(sum(vb.cantidad_base) filter (where vb.costo_total_centavos = 0), 0), 2) as cantidad_base_sin_costo,
      coalesce(sum(vb.subtotal_centavos) filter (where vb.costo_total_centavos = 0), 0)::bigint as subtotal_centavos_sin_costo
    from ventas_base vb
    where vb.producto_id is not null
      and vb.cantidad_base > 0
    group by vb.producto_id, vb.fecha
  ), compras_base as (
    select
      fpl.producto_id,
      fp.fecha,
      fp.creado_en,
      fpl.orden,
      fpl.cantidad,
      coalesce(fpl.factor_base, 1) as factor_base,
      greatest(round(fpl.costo * 100), 0)::bigint as costo_unitario_centavos,
      round(greatest(fpl.cantidad, 0) * coalesce(fpl.factor_base, 1), 2) as cantidad_base
    from public.facturas_proveedor_lineas fpl
    join public.facturas_proveedor fp on fp.id = fpl.factura_proveedor_id
    where fp.estado <> 'anulada'
      and fp.fecha >= p_fecha_desde
      and fp.fecha <= p_fecha_corte
  ), compras_ordenadas as (
    select
      cb.*,
      row_number() over (
        partition by cb.producto_id
        order by
          cb.fecha desc,
          -- Date.parse() del cliente conserva milisegundos; truncar aquí evita
          -- que dos cabeceras dentro del mismo milisegundo cambien el desempate
          -- histórico que después cae en orden_linea.
          date_trunc('milliseconds', cb.creado_en) desc,
          cb.orden desc
      ) as rango_reciente
    from compras_base cb
    where cb.producto_id is not null
      and cb.cantidad_base > 0
      and cb.costo_unitario_centavos > 0
  ), compras_relevantes as (
    select
      co.producto_id,
      co.fecha,
      co.creado_en,
      co.orden,
      co.cantidad,
      co.factor_base,
      co.costo_unitario_centavos
    from compras_ordenadas co
    where co.rango_reciente <= 2
  )
  select jsonb_build_object(
    'ventas', coalesce((
      select jsonb_agg(
        jsonb_build_object(
          'producto_id', va.producto_id,
          'fecha', va.fecha,
          'cantidad_base_con_costo', va.cantidad_base_con_costo,
          'subtotal_centavos_con_costo', va.subtotal_centavos_con_costo,
          'costo_total_centavos_con_costo', va.costo_total_centavos_con_costo,
          'cantidad_base_sin_costo', va.cantidad_base_sin_costo,
          'subtotal_centavos_sin_costo', va.subtotal_centavos_sin_costo
        )
        order by va.producto_id, va.fecha
      )
      from ventas_agregadas va
    ), '[]'::jsonb),
    'compras', coalesce((
      select jsonb_agg(
        jsonb_build_object(
          'producto_id', cr.producto_id,
          'fecha', cr.fecha,
          'creado_en', cr.creado_en,
          'orden_linea', cr.orden,
          'cantidad', cr.cantidad,
          'factor_base', cr.factor_base,
          'costo_unitario_centavos', cr.costo_unitario_centavos
        )
        order by cr.producto_id, cr.fecha, date_trunc('milliseconds', cr.creado_en), cr.orden
      )
      from compras_relevantes cr
    ), '[]'::jsonb)
  );
$$;

revoke all on function public.inventario_torre_control_agregados(date, date) from public, anon, authenticated;
grant execute on function public.inventario_torre_control_agregados(date, date) to authenticated;
