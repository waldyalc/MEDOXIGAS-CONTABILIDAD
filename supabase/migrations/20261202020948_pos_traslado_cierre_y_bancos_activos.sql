-- ---------------------------------------------------------------------------
-- POS: traslado automático del efectivo al cerrar turno, bancos solo activos
-- y catálogo en orden alfabético.
--
-- Migración aditiva y reintentable. No borra ni reescribe datos: las cuentas
-- inactivas conservan su mayor y siguen visibles en los reportes contables,
-- pero dejan de ensuciar la pantalla operativa de Bancos y cajas.
-- ---------------------------------------------------------------------------

alter table public.pos_terminales
  add column if not exists cuenta_cierre_id uuid references public.cuentas (id);

alter table public.pos_turnos
  add column if not exists asiento_traslado_id uuid references public.asientos (id);

-- ---------------------------------------------------------------------------
-- Bancos y cajas: solo cuentas activas en la lectura operativa
-- ---------------------------------------------------------------------------

create or replace function public.saldos_caja_banco(p_fecha date default current_date)
returns table (
  cuenta_id uuid,
  codigo text,
  nombre text,
  saldo numeric
)
language sql
stable
security invoker
set search_path = ''
as $$
  with totales as (
    select l.cuenta_id, sum(l.debito) as debitos, sum(l.credito) as creditos
    from public.cuentas c
    join public.asiento_lineas l on l.cuenta_id = c.id
    where c.es_caja_banco
      and c.activa
    group by l.cuenta_id
  ),
  posteriores as (
    select l.cuenta_id, sum(l.debito) as debitos, sum(l.credito) as creditos
    from public.asientos a
    join public.asiento_lineas l on l.asiento_id = a.id
    where a.fecha > coalesce(p_fecha, current_date)
    group by l.cuenta_id
  )
  select
    c.id,
    c.codigo,
    c.nombre,
    round(
      coalesce(t.debitos, 0) - coalesce(p.debitos, 0)
      - coalesce(t.creditos, 0) + coalesce(p.creditos, 0),
      2
    )
  from public.cuentas c
  left join totales t on t.cuenta_id = c.id
  left join posteriores p on p.cuenta_id = c.id
  where c.es_caja_banco
    and c.activa
  order by c.codigo;
$$;

revoke all on function public.saldos_caja_banco(date) from public, anon, authenticated;
grant execute on function public.saldos_caja_banco(date) to authenticated;

-- ---------------------------------------------------------------------------
-- Catálogo POS: alfabético case-insensitive, sin desordenar por favoritos
-- ---------------------------------------------------------------------------

create or replace function public.pos_catalogo_productos(
  p_almacen_id uuid default null,
  p_lista_precio_id uuid default null,
  p_busqueda text default null,
  p_categoria_id uuid default null,
  p_solo_favoritos boolean default false,
  p_limit int default 50,
  p_offset int default 0
)
returns table (
  producto_id uuid,
  nombre text,
  referencia text,
  marca text,
  tipo text,
  categoria_id uuid,
  favorito_pos boolean,
  imagen_path text,
  unidad_medida text,
  precio numeric,
  itbis_tasa numeric,
  stock numeric,
  disponible numeric,
  unidades jsonb
)
language sql
stable
security invoker
set search_path = ''
as $$
  with almacen as (
    select coalesce(
      p_almacen_id,
      (select a.id from public.almacenes a where a.activo order by a.es_principal desc, a.creado_en limit 1)
    ) as id
  )
  select
    pr.id,
    pr.nombre,
    pr.referencia,
    pr.marca,
    pr.tipo,
    pr.categoria_id,
    pr.favorito_pos,
    pr.imagen_path,
    pr.unidad_medida,
    public._precio_lista(pr.id, pr.precio, p_lista_precio_id),
    pr.itbis_tasa,
    coalesce(e.cantidad, 0),
    case
      when pr.tipo = 'combo' then public._disponibilidad_combo(pr.id, (select id from almacen))
      else coalesce(e.cantidad, 0)
    end,
    coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', pu.id,
        'nombre', pu.nombre,
        'factor_base', pu.factor_base,
        'precio', coalesce(
          pu.precio,
          round(public._precio_lista(pr.id, pr.precio, p_lista_precio_id) * pu.factor_base, 2)
        )
      ) order by pu.factor_base, pu.nombre)
      from public.producto_unidades pu
      where pu.producto_id = pr.id
        and pu.activa
        and pu.es_venta
    ), '[]'::jsonb)
  from public.productos pr
  left join public.existencias e
    on e.producto_id = pr.id and e.almacen_id = (select id from almacen)
  where pr.activo
    and pr.tipo in ('producto', 'servicio', 'combo')
    and (p_categoria_id is null or pr.categoria_id = p_categoria_id)
    and (not coalesce(p_solo_favoritos, false) or pr.favorito_pos)
    and (
      coalesce(btrim(p_busqueda), '') = ''
      or pr.nombre ilike '%' || btrim(p_busqueda) || '%'
      or coalesce(pr.referencia, '') ilike '%' || btrim(p_busqueda) || '%'
      or coalesce(pr.marca, '') ilike '%' || btrim(p_busqueda) || '%'
      or exists (
        select 1
        from public.producto_codigos_barra cb
        where cb.producto_id = pr.id
          and cb.codigo ilike '%' || btrim(p_busqueda) || '%'
      )
    )
  order by lower(pr.nombre), pr.id
  limit greatest(1, least(coalesce(p_limit, 50), 200))
  offset greatest(coalesce(p_offset, 0), 0);
$$;

revoke all on function public.pos_catalogo_productos(uuid, uuid, text, uuid, boolean, int, int)
  from public, anon, authenticated;
grant execute on function public.pos_catalogo_productos(uuid, uuid, text, uuid, boolean, int, int)
  to authenticated;

-- ---------------------------------------------------------------------------
-- Terminales: cuenta destino opcional para el cierre
-- ---------------------------------------------------------------------------

create or replace function public.pos_crear_terminal(p jsonb)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_rol text;
  v_id uuid;
  v_nombre text;
  v_almacen_id uuid;
  v_cuenta_efectivo_id uuid;
  v_cuenta_debito_id uuid;
  v_cuenta_credito_id uuid;
  v_cuenta_transferencia_id uuid;
  v_cuenta_cierre_id uuid;
  v_numeracion_id uuid;
  v_lista_id uuid;
  v_contacto_id uuid;
  v_centro_costo_id uuid;
  v_plantilla jsonb;
  v_activa boolean;
begin
  v_rol := public.rol_actual();
  if v_rol is null or v_rol not in ('admin', 'contador') then
    raise exception 'sin permiso' using errcode = '42501';
  end if;

  if p is null then
    raise exception 'datos de la terminal requeridos' using errcode = '22023';
  end if;

  v_nombre := nullif(btrim(coalesce(p->>'nombre', '')), '');
  if v_nombre is null or length(v_nombre) > 80 then
    raise exception 'el nombre de la terminal es obligatorio' using errcode = '22023';
  end if;

  if exists (
    select 1 from public.pos_terminales t
    where lower(btrim(t.nombre)) = lower(v_nombre)
  ) then
    raise exception 'ya existe una terminal con ese nombre' using errcode = '22023';
  end if;

  v_almacen_id := nullif(p->>'almacen_id', '')::uuid;
  if v_almacen_id is null
     or not exists (select 1 from public.almacenes a where a.id = v_almacen_id and a.activo) then
    raise exception 'el almacén de la terminal no existe o está inactivo' using errcode = '22023';
  end if;

  v_cuenta_efectivo_id := nullif(p->>'cuenta_efectivo_id', '')::uuid;
  if v_cuenta_efectivo_id is null
     or not exists (
       select 1 from public.cuentas c
       where c.id = v_cuenta_efectivo_id and c.activa and c.es_caja_banco
     ) then
    raise exception 'la cuenta de efectivo debe ser una cuenta de caja o banco activa'
      using errcode = '22023';
  end if;

  v_cuenta_cierre_id := nullif(p->>'cuenta_cierre_id', '')::uuid;
  if v_cuenta_cierre_id is not null then
    if v_cuenta_cierre_id = v_cuenta_efectivo_id then
      raise exception 'la cuenta destino de cierre debe ser distinta a la cuenta de efectivo'
        using errcode = '22023';
    end if;

    perform public._pos_validar_cuenta_cobro(
      v_cuenta_cierre_id, 'destino de cierre', v_cuenta_efectivo_id, null
    );
  end if;

  v_activa := public._pos_booleano(p->>'activa', true);

  if v_activa and exists (
    select 1 from public.pos_terminales t
    where t.activa and t.cuenta_efectivo_id = v_cuenta_efectivo_id
  ) then
    raise exception 'ya existe una terminal activa con esa cuenta de efectivo' using errcode = '22023';
  end if;

  v_cuenta_debito_id := nullif(p->>'cuenta_tarjeta_debito_id', '')::uuid;
  if v_cuenta_debito_id is not null then
    perform public._pos_validar_cuenta_cobro(
      v_cuenta_debito_id, 'tarjeta de débito', v_cuenta_efectivo_id, null
    );
  end if;

  v_cuenta_credito_id := nullif(p->>'cuenta_tarjeta_credito_id', '')::uuid;
  if v_cuenta_credito_id is not null then
    perform public._pos_validar_cuenta_cobro(
      v_cuenta_credito_id, 'tarjeta de crédito', v_cuenta_efectivo_id, null
    );
  end if;

  v_cuenta_transferencia_id := nullif(p->>'cuenta_transferencia_id', '')::uuid;
  if v_cuenta_transferencia_id is not null then
    perform public._pos_validar_cuenta_cobro(
      v_cuenta_transferencia_id, 'transferencia', v_cuenta_efectivo_id, null
    );
  end if;

  v_numeracion_id := nullif(p->>'numeracion_defecto_id', '')::uuid;
  if v_numeracion_id is null
     or not exists (
       select 1 from public.numeraciones n
       where n.id = v_numeracion_id
         and n.activa
         and n.tipo_comprobante in ('01', '02', '14', '15', '16')
     ) then
    raise exception 'la numeración de la terminal no existe, está inactiva o no es de factura de venta'
      using errcode = '22023';
  end if;

  v_lista_id := nullif(p->>'lista_precio_defecto_id', '')::uuid;
  if v_lista_id is not null
     and not exists (select 1 from public.listas_precios lp where lp.id = v_lista_id and lp.activo) then
    raise exception 'la lista de precios o el centro de costo no existe o está inactivo'
      using errcode = '22023';
  end if;

  v_centro_costo_id := nullif(p->>'centro_costo_id', '')::uuid;
  if v_centro_costo_id is not null
     and not exists (select 1 from public.centros_costo cc where cc.id = v_centro_costo_id and cc.activo) then
    raise exception 'la lista de precios o el centro de costo no existe o está inactivo'
      using errcode = '22023';
  end if;

  v_contacto_id := nullif(p->>'contacto_defecto_id', '')::uuid;
  if v_contacto_id is null
     or not exists (
       select 1 from public.contactos c
       where c.id = v_contacto_id and c.activo and c.tipo in ('cliente', 'ambos')
     ) then
    raise exception 'el contacto por defecto debe ser un cliente activo' using errcode = '22023';
  end if;

  v_plantilla := public._pos_plantilla_ticket(null, p->'plantilla_ticket');

  begin
    insert into public.pos_terminales (
      nombre, almacen_id, cuenta_efectivo_id, cuenta_tarjeta_debito_id,
      cuenta_tarjeta_credito_id, cuenta_transferencia_id, cuenta_cierre_id, numeracion_defecto_id,
      lista_precio_defecto_id, contacto_defecto_id, centro_costo_id, plantilla_ticket, activa
    )
    values (
      v_nombre, v_almacen_id, v_cuenta_efectivo_id, v_cuenta_debito_id,
      v_cuenta_credito_id, v_cuenta_transferencia_id, v_cuenta_cierre_id, v_numeracion_id,
      v_lista_id, v_contacto_id, v_centro_costo_id, v_plantilla, v_activa
    )
    returning id into v_id;
  exception when unique_violation then
    raise exception 'ya existe una terminal con ese nombre' using errcode = '22023';
  end;

  return v_id;
end;
$$;

create or replace function public.pos_actualizar_terminal(p_id uuid, p jsonb)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_rol text;
  v_terminal public.pos_terminales%rowtype;
  v_nombre text;
  v_almacen_id uuid;
  v_cuenta_efectivo_id uuid;
  v_cuenta_debito_id uuid;
  v_cuenta_credito_id uuid;
  v_cuenta_transferencia_id uuid;
  v_cuenta_cierre_id uuid;
  v_numeracion_id uuid;
  v_lista_id uuid;
  v_contacto_id uuid;
  v_centro_costo_id uuid;
  v_plantilla jsonb;
  v_activa boolean;
  v_turno_abierto boolean;
begin
  v_rol := public.rol_actual();
  if v_rol is null or v_rol not in ('admin', 'contador') then
    raise exception 'sin permiso' using errcode = '42501';
  end if;

  if p_id is null then
    raise exception 'la terminal no existe' using errcode = '22023';
  end if;

  select * into v_terminal
  from public.pos_terminales t
  where t.id = p_id
  for update;

  if not found then
    raise exception 'la terminal no existe' using errcode = '22023';
  end if;

  if p is null then
    raise exception 'datos de la terminal requeridos' using errcode = '22023';
  end if;

  v_turno_abierto := exists (
    select 1 from public.pos_turnos t
    where t.terminal_id = p_id and t.estado = 'abierto'
  );

  if v_turno_abierto then
    if p ? 'activa' and not public._pos_booleano(p->>'activa', v_terminal.activa) then
      raise exception 'no se puede desactivar una terminal con un turno abierto' using errcode = '22023';
    end if;

    if (p ? 'cuenta_efectivo_id'
        and nullif(p->>'cuenta_efectivo_id', '')::uuid is distinct from v_terminal.cuenta_efectivo_id)
       or (p ? 'almacen_id'
        and nullif(p->>'almacen_id', '')::uuid is distinct from v_terminal.almacen_id)
       or (p ? 'numeracion_defecto_id'
        and nullif(p->>'numeracion_defecto_id', '')::uuid is distinct from v_terminal.numeracion_defecto_id) then
      raise exception 'cierra el turno antes de cambiar la cuenta de efectivo, el almacén o la numeración'
        using errcode = '22023';
    end if;
  end if;

  v_nombre := case
    when p ? 'nombre' then nullif(btrim(coalesce(p->>'nombre', '')), '')
    else v_terminal.nombre
  end;
  if v_nombre is null or length(v_nombre) > 80 then
    raise exception 'el nombre de la terminal es obligatorio' using errcode = '22023';
  end if;

  if exists (
    select 1 from public.pos_terminales t
    where lower(btrim(t.nombre)) = lower(v_nombre) and t.id <> p_id
  ) then
    raise exception 'ya existe una terminal con ese nombre' using errcode = '22023';
  end if;

  v_almacen_id := case
    when p ? 'almacen_id' then nullif(p->>'almacen_id', '')::uuid
    else v_terminal.almacen_id
  end;
  if v_almacen_id is null
     or not exists (select 1 from public.almacenes a where a.id = v_almacen_id and a.activo) then
    raise exception 'el almacén de la terminal no existe o está inactivo' using errcode = '22023';
  end if;

  v_cuenta_efectivo_id := case
    when p ? 'cuenta_efectivo_id' then nullif(p->>'cuenta_efectivo_id', '')::uuid
    else v_terminal.cuenta_efectivo_id
  end;
  if v_cuenta_efectivo_id is null
     or not exists (
       select 1 from public.cuentas c
       where c.id = v_cuenta_efectivo_id and c.activa and c.es_caja_banco
     ) then
    raise exception 'la cuenta de efectivo debe ser una cuenta de caja o banco activa'
      using errcode = '22023';
  end if;

  v_activa := case
    when p ? 'activa' then public._pos_booleano(p->>'activa', v_terminal.activa)
    else v_terminal.activa
  end;

  if v_activa and exists (
    select 1 from public.pos_terminales t
    where t.activa and t.cuenta_efectivo_id = v_cuenta_efectivo_id and t.id <> p_id
  ) then
    raise exception 'ya existe una terminal activa con esa cuenta de efectivo' using errcode = '22023';
  end if;

  v_cuenta_debito_id := case
    when p ? 'cuenta_tarjeta_debito_id' then nullif(p->>'cuenta_tarjeta_debito_id', '')::uuid
    else v_terminal.cuenta_tarjeta_debito_id
  end;
  if v_cuenta_debito_id is not null then
    perform public._pos_validar_cuenta_cobro(
      v_cuenta_debito_id, 'tarjeta de débito', v_cuenta_efectivo_id, p_id
    );
  end if;

  v_cuenta_credito_id := case
    when p ? 'cuenta_tarjeta_credito_id' then nullif(p->>'cuenta_tarjeta_credito_id', '')::uuid
    else v_terminal.cuenta_tarjeta_credito_id
  end;
  if v_cuenta_credito_id is not null then
    perform public._pos_validar_cuenta_cobro(
      v_cuenta_credito_id, 'tarjeta de crédito', v_cuenta_efectivo_id, p_id
    );
  end if;

  v_cuenta_transferencia_id := case
    when p ? 'cuenta_transferencia_id' then nullif(p->>'cuenta_transferencia_id', '')::uuid
    else v_terminal.cuenta_transferencia_id
  end;
  if v_cuenta_transferencia_id is not null then
    perform public._pos_validar_cuenta_cobro(
      v_cuenta_transferencia_id, 'transferencia', v_cuenta_efectivo_id, p_id
    );
  end if;

  v_cuenta_cierre_id := case
    when p ? 'cuenta_cierre_id' then nullif(p->>'cuenta_cierre_id', '')::uuid
    else v_terminal.cuenta_cierre_id
  end;
  if v_cuenta_cierre_id is not null then
    if v_cuenta_cierre_id = v_cuenta_efectivo_id then
      raise exception 'la cuenta destino de cierre debe ser distinta a la cuenta de efectivo'
        using errcode = '22023';
    end if;

    perform public._pos_validar_cuenta_cobro(
      v_cuenta_cierre_id, 'destino de cierre', v_cuenta_efectivo_id, p_id
    );
  end if;

  v_numeracion_id := case
    when p ? 'numeracion_defecto_id' then nullif(p->>'numeracion_defecto_id', '')::uuid
    else v_terminal.numeracion_defecto_id
  end;
  if v_numeracion_id is null
     or not exists (
       select 1 from public.numeraciones n
       where n.id = v_numeracion_id
         and n.activa
         and n.tipo_comprobante in ('01', '02', '14', '15', '16')
     ) then
    raise exception 'la numeración de la terminal no existe, está inactiva o no es de factura de venta'
      using errcode = '22023';
  end if;

  v_lista_id := case
    when p ? 'lista_precio_defecto_id' then nullif(p->>'lista_precio_defecto_id', '')::uuid
    else v_terminal.lista_precio_defecto_id
  end;
  if v_lista_id is not null
     and not exists (select 1 from public.listas_precios lp where lp.id = v_lista_id and lp.activo) then
    raise exception 'la lista de precios o el centro de costo no existe o está inactivo'
      using errcode = '22023';
  end if;

  v_centro_costo_id := case
    when p ? 'centro_costo_id' then nullif(p->>'centro_costo_id', '')::uuid
    else v_terminal.centro_costo_id
  end;
  if v_centro_costo_id is not null
     and not exists (select 1 from public.centros_costo cc where cc.id = v_centro_costo_id and cc.activo) then
    raise exception 'la lista de precios o el centro de costo no existe o está inactivo'
      using errcode = '22023';
  end if;

  v_contacto_id := case
    when p ? 'contacto_defecto_id' then nullif(p->>'contacto_defecto_id', '')::uuid
    else v_terminal.contacto_defecto_id
  end;
  if v_contacto_id is null
     or not exists (
       select 1 from public.contactos c
       where c.id = v_contacto_id and c.activo and c.tipo in ('cliente', 'ambos')
     ) then
    raise exception 'el contacto por defecto debe ser un cliente activo' using errcode = '22023';
  end if;

  v_plantilla := case
    when p ? 'plantilla_ticket' then public._pos_plantilla_ticket(v_terminal.plantilla_ticket, p->'plantilla_ticket')
    else v_terminal.plantilla_ticket
  end;

  begin
    update public.pos_terminales t
    set nombre = v_nombre,
        almacen_id = v_almacen_id,
        cuenta_efectivo_id = v_cuenta_efectivo_id,
        cuenta_tarjeta_debito_id = v_cuenta_debito_id,
        cuenta_tarjeta_credito_id = v_cuenta_credito_id,
        cuenta_transferencia_id = v_cuenta_transferencia_id,
        cuenta_cierre_id = v_cuenta_cierre_id,
        numeracion_defecto_id = v_numeracion_id,
        lista_precio_defecto_id = v_lista_id,
        contacto_defecto_id = v_contacto_id,
        centro_costo_id = v_centro_costo_id,
        plantilla_ticket = v_plantilla,
        activa = v_activa,
        actualizado_en = now()
    where t.id = p_id;
  exception when unique_violation then
    raise exception 'ya existe una terminal con ese nombre' using errcode = '22023';
  end;

  return p_id;
end;
$$;

-- ---------------------------------------------------------------------------
-- Turnos: traslado contable automático y comprobante en el resumen
-- ---------------------------------------------------------------------------

create or replace function public.pos_resumen_turno(p_turno_id uuid)
returns jsonb
language plpgsql
stable
security invoker
set search_path = ''
as $$
declare
  v_turno public.pos_turnos%rowtype;
  v_terminal public.pos_terminales%rowtype;
  v_cuenta_cierre_nombre text;
begin
  if p_turno_id is null then
    raise exception 'el turno no existe' using errcode = '22023';
  end if;

  select * into v_turno
  from public.pos_turnos t
  where t.id = p_turno_id;

  if not found then
    raise exception 'el turno no existe' using errcode = '22023';
  end if;

  select * into v_terminal
  from public.pos_terminales t
  where t.id = v_turno.terminal_id;

  select c.nombre into v_cuenta_cierre_nombre
  from public.cuentas c
  where c.id = v_terminal.cuenta_cierre_id;

  return jsonb_build_object(
    'turno', jsonb_build_object(
      'id', v_turno.id,
      'numero', v_turno.numero,
      'terminal_id', v_turno.terminal_id,
      'abierto_por', v_turno.abierto_por,
      'cerrado_por', v_turno.cerrado_por,
      'abierto_en', v_turno.abierto_en,
      'cerrado_en', v_turno.cerrado_en,
      'estado', v_turno.estado,
      'base_inicial', v_turno.base_inicial,
      'efectivo_esperado', v_turno.efectivo_esperado,
      'efectivo_real', v_turno.efectivo_real,
      'diferencia', v_turno.diferencia,
      'asiento_diferencia_id', v_turno.asiento_diferencia_id,
      'asiento_traslado_id', v_turno.asiento_traslado_id,
      'observaciones', v_turno.observaciones
    ),
    'terminal', jsonb_build_object(
      'id', v_terminal.id,
      'nombre', v_terminal.nombre,
      'almacen_id', v_terminal.almacen_id,
      'cuenta_efectivo_id', v_terminal.cuenta_efectivo_id,
      'cuenta_cierre_id', v_terminal.cuenta_cierre_id,
      'cuenta_cierre_nombre', v_cuenta_cierre_nombre,
      'plantilla_ticket', v_terminal.plantilla_ticket
    ),
    'empresa', (
      select to_jsonb(e) from public.empresa e where e.id = 1
    ),
    'resumen', public._pos_resumen(p_turno_id),
    'asiento_traslado', (
      select jsonb_build_object(
        'id', a.id, 'numero', a.numero, 'fecha', a.fecha,
        'descripcion', a.descripcion, 'total', a.total
      )
      from public.asientos a
      where a.id = v_turno.asiento_traslado_id
    )
  );
end;
$$;

create or replace function public.pos_cerrar_turno(p jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_rol text;
  v_turno public.pos_turnos%rowtype;
  v_terminal public.pos_terminales%rowtype;
  v_turno_id uuid;
  v_terminal_id uuid;
  v_real numeric(14,2);
  v_diferencia numeric(14,2);
  v_esperado numeric(14,2);
  v_observaciones text;
  v_registrar boolean;
  v_cuenta_id uuid;
  v_asiento_id uuid;
  v_asiento_traslado_id uuid;
  v_cuenta_cierre_nombre text;
begin
  v_rol := public.rol_actual();
  if v_rol is null or v_rol not in ('admin', 'contador') then
    raise exception 'sin permiso' using errcode = '42501';
  end if;

  if p is null then
    raise exception 'datos del cierre requeridos' using errcode = '22023';
  end if;

  v_turno_id := nullif(p->>'turno_id', '')::uuid;
  if v_turno_id is null then
    raise exception 'el turno no existe' using errcode = '22023';
  end if;

  select t.terminal_id into v_terminal_id
  from public.pos_turnos t
  where t.id = v_turno_id;

  if v_terminal_id is null then
    raise exception 'el turno no existe' using errcode = '22023';
  end if;

  select * into v_terminal
  from public.pos_terminales t
  where t.id = v_terminal_id
  for share;

  select c.nombre into v_cuenta_cierre_nombre
  from public.cuentas c
  where c.id = v_terminal.cuenta_cierre_id;

  select * into v_turno
  from public.pos_turnos t
  where t.id = v_turno_id
  for update;

  if not found then
    raise exception 'el turno no existe' using errcode = '22023';
  end if;
  if v_turno.estado <> 'abierto' then
    raise exception 'el turno ya está cerrado' using errcode = '22023';
  end if;

  if not (p ? 'efectivo_real')
     or p->'efectivo_real' is null
     or jsonb_typeof(p->'efectivo_real') = 'null'
     or btrim(coalesce(p->>'efectivo_real', '')) = '' then
    raise exception 'el efectivo real es obligatorio' using errcode = '22023';
  end if;

  v_real := public._pos_monto(p->>'efectivo_real');
  if v_real is null or v_real < 0 then
    raise exception 'el efectivo real no puede ser negativo' using errcode = '22023';
  end if;

  v_observaciones := nullif(btrim(coalesce(p->>'observaciones', '')), '');
  if v_observaciones is not null and length(v_observaciones) > 500 then
    raise exception 'las observaciones no pueden exceder 500 caracteres' using errcode = '22023';
  end if;

  v_registrar := public._pos_booleano(p->>'registrar_diferencia', true);

  v_esperado := (public._pos_resumen(v_turno_id)->'efectivo'->>'efectivo_esperado')::numeric;

  if v_esperado < 0 then
    raise exception 'el efectivo esperado es negativo; revisa los pagos y devoluciones del turno antes de cerrar'
      using errcode = '22023';
  end if;

  v_diferencia := round(v_real - v_esperado, 2);

  if v_registrar and v_diferencia <> 0 then
    if v_diferencia > 0 then
      select c.id into v_cuenta_id
      from public.config_contable cc
      join public.cuentas c on c.id = cc.cuenta_id
      where cc.clave = 'sobrante_caja'
        and c.activa
        and c.acepta_movimientos;

      if v_cuenta_id is null then
        raise exception 'no hay una cuenta configurada para sobrante o faltante de caja'
          using errcode = '22023';
      end if;

      v_asiento_id := public._crear_asiento(
        current_date,
        'Diferencia de cierre del turno ' || v_turno.numero::text,
        'pos_diferencia',
        v_turno_id,
        jsonb_build_array(
          jsonb_build_object(
            'cuenta_id', v_terminal.cuenta_efectivo_id,
            'debito', v_diferencia,
            'credito', 0,
            'centro_costo_id', v_terminal.centro_costo_id,
            'descripcion', 'Sobrante de caja turno ' || v_turno.numero::text
          ),
          jsonb_build_object(
            'cuenta_id', v_cuenta_id,
            'debito', 0,
            'credito', v_diferencia,
            'centro_costo_id', v_terminal.centro_costo_id,
            'descripcion', 'Sobrante de caja turno ' || v_turno.numero::text
          )
        )
      );
    else
      select c.id into v_cuenta_id
      from public.config_contable cc
      join public.cuentas c on c.id = cc.cuenta_id
      where cc.clave = 'faltante_caja'
        and c.activa
        and c.acepta_movimientos;

      if v_cuenta_id is null then
        raise exception 'no hay una cuenta configurada para sobrante o faltante de caja'
          using errcode = '22023';
      end if;

      v_asiento_id := public._crear_asiento(
        current_date,
        'Diferencia de cierre del turno ' || v_turno.numero::text,
        'pos_diferencia',
        v_turno_id,
        jsonb_build_array(
          jsonb_build_object(
            'cuenta_id', v_cuenta_id,
            'debito', abs(v_diferencia),
            'credito', 0,
            'centro_costo_id', v_terminal.centro_costo_id,
            'descripcion', 'Faltante de caja turno ' || v_turno.numero::text
          ),
          jsonb_build_object(
            'cuenta_id', v_terminal.cuenta_efectivo_id,
            'debito', 0,
            'credito', abs(v_diferencia),
            'centro_costo_id', v_terminal.centro_costo_id,
            'descripcion', 'Faltante de caja turno ' || v_turno.numero::text
          )
        )
      );
    end if;
  end if;

  if v_terminal.cuenta_cierre_id is not null and v_real > 0 then
    if v_terminal.cuenta_cierre_id = v_terminal.cuenta_efectivo_id then
      raise exception 'la cuenta destino de cierre debe ser distinta a la cuenta de efectivo'
        using errcode = '22023';
    end if;

    if not exists (
      select 1
      from public.cuentas c
      where c.id = v_terminal.cuenta_cierre_id
        and c.activa
        and c.es_caja_banco
        and c.acepta_movimientos
    ) then
      raise exception 'la cuenta destino de cierre no está activa'
        using errcode = '22023';
    end if;

    v_asiento_traslado_id := public._crear_asiento(
      current_date,
      'Traslado de cierre del turno ' || v_turno.numero::text || ' (' || v_terminal.nombre || ')',
      'transferencia',
      v_turno_id,
      jsonb_build_array(
        jsonb_build_object(
          'cuenta_id', v_terminal.cuenta_cierre_id,
          'debito', v_real,
          'credito', 0,
          'centro_costo_id', v_terminal.centro_costo_id,
          'descripcion', 'Traslado de efectivo al cierre turno ' || v_turno.numero::text
        ),
        jsonb_build_object(
          'cuenta_id', v_terminal.cuenta_efectivo_id,
          'debito', 0,
          'credito', v_real,
          'centro_costo_id', v_terminal.centro_costo_id,
          'descripcion', 'Traslado de efectivo al cierre turno ' || v_turno.numero::text
        )
      )
    );
  end if;

  update public.pos_turnos t
  set estado = 'cerrado',
      cerrado_por = auth.uid(),
      cerrado_en = now(),
      efectivo_esperado = v_esperado,
      efectivo_real = v_real,
      diferencia = v_diferencia,
      asiento_diferencia_id = v_asiento_id,
      asiento_traslado_id = v_asiento_traslado_id,
      observaciones = coalesce(v_observaciones, t.observaciones)
  where t.id = v_turno_id;

  select * into v_turno
  from public.pos_turnos t
  where t.id = v_turno_id;

  return jsonb_build_object(
    'turno', jsonb_build_object(
      'id', v_turno.id,
      'numero', v_turno.numero,
      'terminal_id', v_turno.terminal_id,
      'abierto_por', v_turno.abierto_por,
      'cerrado_por', v_turno.cerrado_por,
      'abierto_en', v_turno.abierto_en,
      'cerrado_en', v_turno.cerrado_en,
      'estado', v_turno.estado,
      'base_inicial', v_turno.base_inicial,
      'efectivo_esperado', v_turno.efectivo_esperado,
      'efectivo_real', v_turno.efectivo_real,
      'diferencia', v_turno.diferencia,
      'asiento_diferencia_id', v_turno.asiento_diferencia_id,
      'asiento_traslado_id', v_turno.asiento_traslado_id,
      'observaciones', v_turno.observaciones
    ),
    'terminal', jsonb_build_object(
      'id', v_terminal.id,
      'nombre', v_terminal.nombre,
      'cuenta_cierre_id', v_terminal.cuenta_cierre_id,
      'cuenta_cierre_nombre', v_cuenta_cierre_nombre,
      'plantilla_ticket', v_terminal.plantilla_ticket
    ),
    'empresa', public._pos_empresa(),
    'resumen', public._pos_resumen(v_turno_id),
    'asiento_diferencia', (
      select jsonb_build_object(
        'id', a.id, 'numero', a.numero, 'fecha', a.fecha,
        'descripcion', a.descripcion, 'total', a.total
      )
      from public.asientos a
      where a.id = v_asiento_id
    ),
    'asiento_traslado', (
      select jsonb_build_object(
        'id', a.id, 'numero', a.numero, 'fecha', a.fecha,
        'descripcion', a.descripcion, 'total', a.total
      )
      from public.asientos a
      where a.id = v_asiento_traslado_id
    )
  );
end;
$$;

revoke all on function public.pos_crear_terminal(jsonb) from public, anon, authenticated;
revoke all on function public.pos_actualizar_terminal(uuid, jsonb) from public, anon, authenticated;
revoke all on function public.pos_resumen_turno(uuid) from public, anon, authenticated;
revoke all on function public.pos_cerrar_turno(jsonb) from public, anon, authenticated;

grant execute on function public.pos_crear_terminal(jsonb) to authenticated;
grant execute on function public.pos_actualizar_terminal(uuid, jsonb) to authenticated;
grant execute on function public.pos_resumen_turno(uuid) to authenticated;
grant execute on function public.pos_cerrar_turno(jsonb) to authenticated;
