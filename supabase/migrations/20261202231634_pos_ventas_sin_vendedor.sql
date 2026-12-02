-- POS: las ventas nuevas cobradas por pos_completar_venta no llevan vendedor.
-- Migración aditiva autorizada por Waldy. Copia la definición vigente de
-- 20261125121000_pos_rpc.sql y cambia únicamente la cadena de vendedor: el POS
-- ignora tanto vendedor_id del payload (incluida la cola offline legacy) como
-- cotizaciones.vendedor_id. Las cotizaciones y conversiones fuera del POS no
-- cambian.

create or replace function public.pos_completar_venta(p jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_rol text;
  v_terminal public.pos_terminales%rowtype;
  v_terminal_id uuid;
  v_turno public.pos_turnos%rowtype;
  v_turno_id uuid;
  v_fuentes int := 0;
  v_cotizacion public.cotizaciones%rowtype;
  v_cotizacion_id uuid;
  v_contacto public.contactos%rowtype;
  v_contacto_id uuid;
  v_contacto_payload uuid;
  v_lista_id uuid;
  v_numeracion public.numeraciones%rowtype;
  v_numeracion_id uuid;
  v_tipo text;
  v_fecha date;
  v_vencimiento date;
  v_vendedor_id uuid;
  v_centro_costo_id uuid;
  v_notas text;
  v_terminos text;
  v_pie text;
  v_lineas_in jsonb;
  v_lineas jsonb;
  v_simple jsonb;
  v_descripcion_simple text;
  v_monto_simple numeric(14,2);
  v_factura_id uuid;
  v_factura public.facturas%rowtype;
  v_pagos_in jsonb;
  v_pago jsonb;
  v_pagos_norm jsonb := '[]'::jsonb;
  v_pagos_json jsonb := '[]'::jsonb;
  v_metodo_pos text;
  v_metodo_db text;
  v_monto numeric(14,2);
  v_recibido numeric(14,2);
  v_cuenta_pago uuid;
  v_cuenta_nombre text;
  v_total_aplicado numeric(14,2) := 0;
  v_efectivo_recibido numeric(14,2) := 0;
  v_efectivo_aplicado numeric(14,2) := 0;
  v_cambio numeric(14,2) := 0;
  v_nuevo_saldo numeric(14,2);
  v_saldo_actual numeric(14,2);
  v_pago_id uuid;
  v_pago_numero int;
  v_pago_estado text;
  v_cambio_asignado boolean := false;
  v_lineas_json jsonb := '[]'::jsonb;
  v_impuestos jsonb := '[]'::jsonb;
  v_totales jsonb;
begin
  v_rol := public.rol_actual();
  if v_rol is null or v_rol not in ('admin', 'contador') then
    raise exception 'sin permiso' using errcode = '42501';
  end if;

  if p is null then
    raise exception 'datos de la venta requeridos' using errcode = '22023';
  end if;

  v_terminal_id := nullif(p->>'terminal_id', '')::uuid;
  if v_terminal_id is null then
    raise exception 'la terminal no existe o está inactiva' using errcode = '22023';
  end if;

  -- 1. Terminal y turno (orden de bloqueo: terminal → turno → motor).
  select * into v_terminal
  from public.pos_terminales t
  where t.id = v_terminal_id
  for share;

  if not found or not v_terminal.activa then
    raise exception 'la terminal no existe o está inactiva' using errcode = '22023';
  end if;

  v_turno_id := nullif(p->>'turno_id', '')::uuid;
  if v_turno_id is not null then
    select * into v_turno
    from public.pos_turnos t
    where t.id = v_turno_id and t.terminal_id = v_terminal_id
    for update;

    if not found then
      raise exception 'el turno no pertenece a la terminal' using errcode = '22023';
    end if;
    if v_turno.estado <> 'abierto' then
      raise exception 'el turno ya está cerrado' using errcode = '22023';
    end if;
  else
    select * into v_turno
    from public.pos_turnos t
    where t.terminal_id = v_terminal_id and t.estado = 'abierto'
    order by t.abierto_en
    limit 1
    for update;

    if not found then
      raise exception 'no hay un turno abierto en la terminal %', v_terminal.nombre
        using errcode = '22023';
    end if;
    v_turno_id := v_turno.id;
  end if;

  -- 2. Fuente de la venta: líneas, venta simple o cotización (exactamente una).
  if p ? 'lineas' and jsonb_typeof(p->'lineas') = 'array' and jsonb_array_length(p->'lineas') > 0 then
    v_fuentes := v_fuentes + 1;
  end if;
  if p ? 'venta_simple' and jsonb_typeof(p->'venta_simple') = 'object' then
    v_fuentes := v_fuentes + 1;
  end if;
  if nullif(p->>'cotizacion_id', '') is not null then
    v_fuentes := v_fuentes + 1;
  end if;

  if v_fuentes <> 1 then
    raise exception 'indica líneas, venta simple o una cotización, no varias a la vez'
      using errcode = '22023';
  end if;

  -- 3. Contacto, lista, numeración, fechas y vendedor.
  v_contacto_payload := nullif(p->>'contacto_id', '')::uuid;
  v_cotizacion_id := nullif(p->>'cotizacion_id', '')::uuid;

  if v_cotizacion_id is not null then
    select * into v_cotizacion
    from public.cotizaciones c
    where c.id = v_cotizacion_id
    for update;

    if not found or v_cotizacion.estado <> 'abierta' then
      raise exception 'la cotización no existe o no está abierta' using errcode = '22023';
    end if;

    if v_contacto_payload is not null and v_contacto_payload <> v_cotizacion.contacto_id then
      raise exception 'la cotización pertenece a otro contacto' using errcode = '22023';
    end if;

    v_contacto_id := v_cotizacion.contacto_id;
    v_centro_costo_id := v_cotizacion.centro_costo_id;
  else
    v_contacto_id := coalesce(v_contacto_payload, v_terminal.contacto_defecto_id);
    v_centro_costo_id := v_terminal.centro_costo_id;
  end if;

  -- Toda venta cobrada en POS es de mostrador: no hereda ni acepta vendedor.
  v_vendedor_id := null;

  select * into v_contacto
  from public.contactos c
  where c.id = v_contacto_id and c.activo;

  if not found then
    raise exception 'el contacto no existe o está inactivo' using errcode = '22023';
  end if;

  v_lista_id := coalesce(nullif(p->>'lista_precio_id', '')::uuid, v_terminal.lista_precio_defecto_id);
  if v_lista_id is not null
     and not exists (select 1 from public.listas_precios lp where lp.id = v_lista_id and lp.activo) then
    raise exception 'la lista de precios o el centro de costo no existe o está inactivo'
      using errcode = '22023';
  end if;

  v_numeracion_id := nullif(p->>'numeracion_id', '')::uuid;
  if v_numeracion_id is not null then
    select * into v_numeracion
    from public.numeraciones n
    where n.id = v_numeracion_id;

    if not found
       or not v_numeracion.activa
       or v_numeracion.tipo_comprobante not in ('01', '02', '14', '15', '16') then
      raise exception 'la numeración de la terminal no existe, está inactiva o no es de factura de venta'
        using errcode = '22023';
    end if;
    v_tipo := v_numeracion.tipo_comprobante;
  else
    v_tipo := nullif(btrim(coalesce(p->>'tipo_comprobante', '')), '');

    if v_tipo is not null then
      if v_tipo not in ('01', '02', '14', '15', '16') then
        raise exception 'tipo de comprobante inválido' using errcode = '22023';
      end if;
    else
      select n.tipo_comprobante into v_tipo
      from public.numeraciones n
      where n.id = v_terminal.numeracion_defecto_id;

      if v_tipo is null then
        raise exception 'la numeración de la terminal no existe, está inactiva o no es de factura de venta'
          using errcode = '22023';
      end if;
    end if;
  end if;

  if v_vendedor_id is not null
     and not exists (select 1 from public.vendedores v where v.id = v_vendedor_id and v.activo) then
    raise exception 'vendedor no encontrado o inactivo' using errcode = '22023';
  end if;

  v_fecha := coalesce((p->>'fecha')::date, current_date);
  v_vencimiento := coalesce((p->>'vencimiento')::date, v_fecha);
  if v_vencimiento < v_fecha then
    raise exception 'el vencimiento no puede ser anterior a la fecha' using errcode = '22023';
  end if;

  -- 4. Líneas resueltas.
  if v_cotizacion_id is not null then
    select coalesce(jsonb_agg(jsonb_build_object(
      'producto_id', cl.producto_id,
      'descripcion', cl.descripcion,
      'cantidad', cl.cantidad,
      'unidad_id', cl.unidad_id,
      'precio', cl.precio,
      'descuento_pct', cl.descuento_pct,
      'itbis_tasa', cl.itbis_tasa,
      'impuesto_id', cl.impuesto_id
    ) order by cl.id), '[]'::jsonb)
    into v_lineas
    from public.cotizacion_lineas cl
    where cl.cotizacion_id = v_cotizacion_id;

    if jsonb_array_length(v_lineas) = 0 then
      raise exception 'la cotización no tiene líneas' using errcode = '22023';
    end if;
  elsif p ? 'venta_simple' and jsonb_typeof(p->'venta_simple') = 'object' then
    v_simple := p->'venta_simple';
    v_descripcion_simple := nullif(btrim(coalesce(v_simple->>'descripcion', '')), '');
    v_monto_simple := public._pos_monto(v_simple->>'monto');

    if v_descripcion_simple is null or v_monto_simple is null or v_monto_simple <= 0 then
      raise exception 'la venta simple requiere una descripción y un monto mayor a cero'
        using errcode = '22023';
    end if;

    v_lineas := public._pos_resolver_lineas(jsonb_build_array(jsonb_build_object(
      'descripcion', v_descripcion_simple,
      'cantidad', 1,
      'precio', v_monto_simple,
      'descuento_pct', 0,
      'itbis_tasa', coalesce(public._pos_monto(v_simple->>'itbis_tasa'), 0)
    )), v_lista_id);
  else
    v_lineas_in := p->'lineas';
    v_lineas := public._pos_resolver_lineas(v_lineas_in, v_lista_id);
  end if;

  -- 5. Factura real: NCF, ITBIS, inventario y asiento (sin pago todavía).
  v_notas := case
    when p ? 'notas' then nullif(btrim(coalesce(p->>'notas', '')), '')
    when v_cotizacion_id is not null then v_cotizacion.notas
    else null
  end;
  v_terminos := case
    when p ? 'terminos' then nullif(btrim(coalesce(p->>'terminos', '')), '')
    when v_cotizacion_id is not null then v_cotizacion.terminos
    else null
  end;
  v_pie := case
    when p ? 'pie' then nullif(btrim(coalesce(p->>'pie', '')), '')
    else null
  end;

  v_factura_id := public.crear_factura(jsonb_build_object(
    'tipo_comprobante', v_tipo,
    'contacto_id', v_contacto_id,
    'fecha', v_fecha,
    'vencimiento', v_vencimiento,
    'notas', v_notas,
    'terminos', v_terminos,
    'pie', v_pie,
    'vendedor_id', v_vendedor_id,
    'centro_costo_id', v_centro_costo_id,
    'almacen_id', v_terminal.almacen_id,
    'lineas', v_lineas
  ));

  select * into v_factura
  from public.facturas f
  where f.id = v_factura_id;

  -- 6. Pagos: validación, cambio solo sobre efectivo y crédito.
  v_pagos_in := coalesce(p->'pagos', '[]'::jsonb);
  if jsonb_typeof(v_pagos_in) <> 'array' then
    raise exception 'los pagos deben venir en una lista' using errcode = '22023';
  end if;

  for v_pago in select * from jsonb_array_elements(v_pagos_in) loop
    v_metodo_pos := nullif(btrim(coalesce(v_pago->>'metodo', '')), '');
    if v_metodo_pos is null
       or v_metodo_pos not in ('efectivo', 'tarjeta_debito', 'tarjeta_credito', 'transferencia') then
      raise exception 'el método de pago no es válido' using errcode = '22023';
    end if;

    v_metodo_db := case
      when v_metodo_pos = 'efectivo' then 'efectivo'
      when v_metodo_pos = 'transferencia' then 'transferencia'
      else 'tarjeta'
    end;

    v_monto := public._pos_monto(v_pago->>'monto');
    if v_monto is null or v_monto <= 0 then
      raise exception 'el monto del pago debe ser mayor a cero' using errcode = '22023';
    end if;

    v_cuenta_pago := nullif(v_pago->>'cuenta_id', '')::uuid;
    if v_cuenta_pago is null then
      v_cuenta_pago := case v_metodo_pos
        when 'efectivo' then v_terminal.cuenta_efectivo_id
        when 'tarjeta_debito' then v_terminal.cuenta_tarjeta_debito_id
        when 'tarjeta_credito' then v_terminal.cuenta_tarjeta_credito_id
        else v_terminal.cuenta_transferencia_id
      end;

      if v_cuenta_pago is null then
        raise exception 'la terminal no tiene una cuenta configurada para %',
          replace(v_metodo_pos, '_', ' ') using errcode = '22023';
      end if;
    end if;

    if not exists (
      select 1 from public.cuentas c
      where c.id = v_cuenta_pago and c.activa and c.es_caja_banco
    ) then
      raise exception 'la cuenta de % debe ser una cuenta de caja o banco activa',
        replace(v_metodo_pos, '_', ' ') using errcode = '22023';
    end if;

    if v_metodo_pos = 'efectivo' then
      if v_cuenta_pago <> v_terminal.cuenta_efectivo_id then
        raise exception 'el efectivo solo puede ir a la cuenta de efectivo de la terminal'
          using errcode = '22023';
      end if;

      v_recibido := coalesce(public._pos_monto(v_pago->>'monto_recibido'), v_monto);
      if v_recibido < v_monto then
        raise exception 'el monto recibido en efectivo no puede ser menor al monto del pago'
          using errcode = '22023';
      end if;

      v_efectivo_recibido := round(v_efectivo_recibido + v_recibido, 2);
      v_efectivo_aplicado := round(v_efectivo_aplicado + v_monto, 2);
    else
      if v_cuenta_pago = v_terminal.cuenta_efectivo_id or exists (
        select 1 from public.pos_terminales t
        where t.activa and t.cuenta_efectivo_id = v_cuenta_pago
      ) then
        raise exception 'una tarjeta o transferencia no puede acreditarse a un cajón de efectivo'
          using errcode = '22023';
      end if;

      if v_pago ? 'monto_recibido'
         and jsonb_typeof(v_pago->'monto_recibido') <> 'null'
         and public._pos_monto(v_pago->>'monto_recibido') is distinct from v_monto then
        raise exception 'solo el efectivo admite monto recibido y cambio' using errcode = '22023';
      end if;

      v_recibido := null;
    end if;

    v_total_aplicado := round(v_total_aplicado + v_monto, 2);

    v_pagos_norm := v_pagos_norm || jsonb_build_array(jsonb_build_object(
      'metodo_pos', v_metodo_pos,
      'metodo_db', v_metodo_db,
      'monto', v_monto,
      'cuenta_id', v_cuenta_pago,
      'monto_recibido', v_recibido
    ));
  end loop;

  if v_total_aplicado > v_factura.total then
    raise exception 'la suma de los pagos no puede exceder el total de la venta'
      using errcode = '22023';
  end if;

  v_nuevo_saldo := round(v_factura.total - v_total_aplicado, 2);
  v_cambio := round(v_efectivo_recibido - v_efectivo_aplicado, 2);

  if v_nuevo_saldo > 0 and v_cambio > 0 then
    raise exception 'no se puede dar cambio en una venta que queda a crédito' using errcode = '22023';
  end if;

  if v_nuevo_saldo > 0 then
    if v_contacto.id = v_terminal.contacto_defecto_id then
      raise exception 'no se puede vender a crédito al Consumidor Final; selecciona un cliente o cobra el total'
        using errcode = '22023';
    end if;

    select * into v_contacto
    from public.contactos c
    where c.id = v_contacto_id
    for update;

    -- La factura recién creada ya está en la tabla: se excluye del saldo previo.
    select coalesce(sum(round(f.total - f.pagado - f.retenido - f.credito, 2)), 0)
    into v_saldo_actual
    from public.facturas f
    where f.contacto_id = v_contacto_id
      and f.id <> v_factura_id
      and f.estado <> 'anulada'
      and round(f.total - f.pagado - f.retenido - f.credito, 2) > 0;

    if v_contacto.limite_credito is not null
       and round(v_saldo_actual + v_nuevo_saldo, 2) > v_contacto.limite_credito then
      raise exception 'la venta a crédito excede el límite del contacto (límite %, saldo actual %, saldo nuevo %)',
        v_contacto.limite_credito, v_saldo_actual, v_nuevo_saldo using errcode = '22023';
    end if;
  end if;

  -- 7. Un recibo por método, ligado al turno.
  for v_pago in select * from jsonb_array_elements(v_pagos_norm) loop
    v_metodo_pos := v_pago->>'metodo_pos';
    v_cuenta_pago := (v_pago->>'cuenta_id')::uuid;
    v_monto := (v_pago->>'monto')::numeric;

    v_pago_id := public.registrar_pago_recibido(jsonb_build_object(
      'factura_id', v_factura_id,
      'contacto_id', v_contacto_id,
      'fecha', v_fecha,
      'cuenta_id', v_cuenta_pago,
      'metodo', v_pago->>'metodo_db',
      'monto', v_monto
    ));

    update public.pagos_recibidos p
    set turno_id = v_turno_id
    where p.id = v_pago_id
    returning p.numero, p.estado into v_pago_numero, v_pago_estado;

    select c.nombre into v_cuenta_nombre
    from public.cuentas c
    where c.id = v_cuenta_pago;

    v_pagos_json := v_pagos_json || jsonb_build_array(jsonb_build_object(
      'id', v_pago_id,
      'numero', v_pago_numero,
      'fecha', v_fecha,
      'metodo', v_pago->>'metodo_db',
      'metodo_pos', v_metodo_pos,
      'cuenta_id', v_cuenta_pago,
      'cuenta_nombre', v_cuenta_nombre,
      'monto', v_monto,
      'monto_recibido', coalesce((v_pago->>'monto_recibido')::numeric, v_monto),
      'cambio', case
        when v_metodo_pos = 'efectivo' and not v_cambio_asignado then v_cambio
        else 0
      end,
      'estado', v_pago_estado
    ));

    if v_metodo_pos = 'efectivo' then
      v_cambio_asignado := true;
    end if;
  end loop;

  -- 8. Trazabilidad POS en la factura.
  update public.facturas f
  set origen = 'pos',
      turno_id = v_turno_id,
      monto_recibido = round(v_efectivo_recibido, 2),
      cambio = round(v_cambio, 2)
  where f.id = v_factura_id;

  if v_cotizacion_id is not null then
    update public.cotizaciones c
    set estado = 'convertida',
        factura_id = v_factura_id
    where c.id = v_cotizacion_id;
  end if;

  select * into v_factura
  from public.facturas f
  where f.id = v_factura_id;

  -- 9. Payload completo para imprimir.
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', fl.id,
    'producto_id', fl.producto_id,
    'producto_nombre', pr.nombre,
    'referencia', pr.referencia,
    'descripcion', fl.descripcion,
    'cantidad', fl.cantidad,
    'unidad_id', fl.unidad_id,
    'unidad_nombre', fl.unidad_nombre,
    'factor_base', fl.factor_base,
    'precio', fl.precio,
    'descuento_pct', fl.descuento_pct,
    'itbis_tasa', fl.itbis_tasa,
    'impuesto_id', fl.impuesto_id,
    'subtotal', fl.subtotal,
    'itbis', fl.itbis,
    'total', fl.total,
    'costo_unitario', fl.costo_unitario
  ) order by fl.id), '[]'::jsonb)
  into v_lineas_json
  from public.factura_lineas fl
  left join public.productos pr on pr.id = fl.producto_id
  where fl.factura_id = v_factura_id;

  select coalesce(jsonb_agg(jsonb_build_object(
    'id', i.id,
    'codigo', i.codigo,
    'nombre', i.nombre,
    'tipo', i.tipo,
    'tarifa', i.tarifa,
    'cuenta_id', i.cuenta_id,
    'activo', i.activo,
    'orden', i.orden
  ) order by i.orden), '[]'::jsonb)
  into v_impuestos
  from public.impuestos i
  where i.id in (
    select fl.impuesto_id
    from public.factura_lineas fl
    where fl.factura_id = v_factura_id and fl.impuesto_id is not null
  );

  v_totales := jsonb_build_object(
    'subtotal', v_factura.subtotal,
    'descuento', v_factura.descuento,
    'itbis', v_factura.itbis,
    'otros_impuestos', v_factura.otros_impuestos,
    'propina', v_factura.propina,
    'total', v_factura.total,
    'pagado', v_factura.pagado,
    'retenido', v_factura.retenido,
    'credito', v_factura.credito,
    'saldo', round(v_factura.total - v_factura.pagado - v_factura.retenido - v_factura.credito, 2),
    'monto_recibido', v_factura.monto_recibido,
    'cambio', v_factura.cambio
  );

  return jsonb_build_object(
    'factura', jsonb_build_object(
      'id', v_factura.id,
      'numero', v_factura.numero,
      'ncf', v_factura.ncf,
      'tipo_comprobante', v_factura.tipo_comprobante,
      'fecha', v_factura.fecha,
      'vencimiento', v_factura.vencimiento,
      'estado', v_factura.estado,
      'subtotal', v_factura.subtotal,
      'descuento', v_factura.descuento,
      'itbis', v_factura.itbis,
      'otros_impuestos', v_factura.otros_impuestos,
      'propina', v_factura.propina,
      'total', v_factura.total,
      'pagado', v_factura.pagado,
      'retenido', v_factura.retenido,
      'credito', v_factura.credito,
      'saldo', round(v_factura.total - v_factura.pagado - v_factura.retenido - v_factura.credito, 2),
      'monto_recibido', v_factura.monto_recibido,
      'cambio', v_factura.cambio,
      'notas', v_factura.notas,
      'terminos', v_factura.terminos,
      'pie', v_factura.pie,
      'origen', v_factura.origen,
      'turno_id', v_factura.turno_id,
      'almacen_id', v_factura.almacen_id,
      'vendedor_id', v_factura.vendedor_id,
      'centro_costo_id', v_factura.centro_costo_id,
      'asiento_id', v_factura.asiento_id
    ),
    'contacto', to_jsonb(v_contacto),
    'empresa', public._pos_empresa(),
    'terminal', jsonb_build_object(
      'id', v_terminal.id,
      'nombre', v_terminal.nombre,
      'plantilla_ticket', v_terminal.plantilla_ticket
    ),
    'turno', jsonb_build_object(
      'id', v_turno.id,
      'numero', v_turno.numero,
      'abierto_en', v_turno.abierto_en,
      'base_inicial', v_turno.base_inicial,
      'efectivo_esperado_actual',
        (public._pos_resumen(v_turno_id)->'efectivo'->>'efectivo_esperado')::numeric
    ),
    'cajero', public._pos_usuario(auth.uid()),
    'vendedor', (
      select jsonb_build_object('id', v.id, 'nombre', v.nombre)
      from public.vendedores v
      where v.id = v_factura.vendedor_id
    ),
    'almacen', (
      select jsonb_build_object('id', a.id, 'nombre', a.nombre)
      from public.almacenes a
      where a.id = v_factura.almacen_id
    ),
    'lista_precio', (
      select jsonb_build_object('id', lp.id, 'nombre', lp.nombre)
      from public.listas_precios lp
      where lp.id = v_lista_id
    ),
    'lineas', v_lineas_json,
    'pagos', v_pagos_json,
    'impuestos', v_impuestos,
    'totales', v_totales,
    'ncf_vence', (
      select n.vence
      from public.numeraciones n
      where v_factura.ncf like n.prefijo || '%'
      order by length(n.prefijo) desc
      limit 1
    )
  );
end;
$$;

revoke all on function public.pos_completar_venta(jsonb) from public, anon, authenticated;
grant execute on function public.pos_completar_venta(jsonb) to authenticated;
