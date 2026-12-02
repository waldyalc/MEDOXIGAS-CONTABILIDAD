-- ---------------------------------------------------------------------------
-- POS: apertura de turno con traslado automático desde el fondo de tesorería
-- y comprobante de apertura visible en apertura, resumen y cierre.
--
-- Migración aditiva y reintentable. Solo crea la columna nueva y reemplaza las
-- RPC de turnos; no reescribe turnos históricos ni mueve datos existentes.
-- ---------------------------------------------------------------------------

alter table public.pos_turnos
  add column if not exists asiento_apertura_id uuid references public.asientos (id);

-- ---------------------------------------------------------------------------
-- Apertura del turno
-- ---------------------------------------------------------------------------

create or replace function public.pos_abrir_turno(p jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_rol text;
  v_terminal public.pos_terminales%rowtype;
  v_terminal_id uuid;
  v_turno_id uuid;
  v_numero int;
  v_base numeric(14,2);
  v_observaciones text;
  v_abierto int;
  v_asiento_apertura_id uuid;
  v_cuenta_cierre_nombre text;
  v_cuenta_efectivo_nombre text;
begin
  v_rol := public.rol_actual();
  if v_rol is null or v_rol not in ('admin', 'contador') then
    raise exception 'sin permiso' using errcode = '42501';
  end if;

  if p is null then
    raise exception 'datos del turno requeridos' using errcode = '22023';
  end if;

  v_terminal_id := nullif(p->>'terminal_id', '')::uuid;
  if v_terminal_id is null then
    raise exception 'la terminal no existe o está inactiva' using errcode = '22023';
  end if;

  select * into v_terminal
  from public.pos_terminales t
  where t.id = v_terminal_id
  for update;

  if not found or not v_terminal.activa then
    raise exception 'la terminal no existe o está inactiva' using errcode = '22023';
  end if;

  v_base := coalesce(public._pos_monto(p->>'base_inicial'), 0);
  if v_base < 0 then
    raise exception 'la base inicial no puede ser negativa' using errcode = '22023';
  end if;

  v_observaciones := nullif(btrim(coalesce(p->>'observaciones', '')), '');
  if v_observaciones is not null and length(v_observaciones) > 500 then
    raise exception 'las observaciones no pueden exceder 500 caracteres' using errcode = '22023';
  end if;

  select count(*)::int into v_abierto
  from public.pos_turnos t
  where t.terminal_id = v_terminal_id and t.estado = 'abierto';

  if v_abierto > 0 then
    select t.numero into v_numero
    from public.pos_turnos t
    where t.terminal_id = v_terminal_id and t.estado = 'abierto'
    order by t.abierto_en
    limit 1;

    raise exception 'la terminal ya tiene un turno abierto (turno No %)', v_numero
      using errcode = '22023';
  end if;

  select c.nombre into v_cuenta_cierre_nombre
  from public.cuentas c
  where c.id = v_terminal.cuenta_cierre_id;

  if v_base > 0 and v_terminal.cuenta_cierre_id is not null then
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

    select c.nombre into v_cuenta_efectivo_nombre
    from public.cuentas c
    where c.id = v_terminal.cuenta_efectivo_id;
  end if;

  begin
    insert into public.pos_turnos (terminal_id, abierto_por, base_inicial, observaciones)
    values (v_terminal_id, auth.uid(), v_base, v_observaciones)
    returning id, numero into v_turno_id, v_numero;
  exception when unique_violation then
    raise exception 'la terminal ya tiene un turno abierto' using errcode = '22023';
  end;

  if v_base > 0 and v_terminal.cuenta_cierre_id is not null then
    v_asiento_apertura_id := public._crear_asiento(
      current_date,
      'Transferencias bancarias, desde la cuenta ' || v_cuenta_cierre_nombre
        || ' hacia la cuenta ' || v_cuenta_efectivo_nombre
        || ' · Apertura de turno ' || v_numero::text,
      'transferencia',
      v_turno_id,
      jsonb_build_array(
        jsonb_build_object(
          'cuenta_id', v_terminal.cuenta_efectivo_id,
          'debito', v_base,
          'credito', 0,
          'centro_costo_id', v_terminal.centro_costo_id,
          'descripcion', 'Apertura de turno ' || v_numero::text || ' (' || v_terminal.nombre || ')'
        ),
        jsonb_build_object(
          'cuenta_id', v_terminal.cuenta_cierre_id,
          'debito', 0,
          'credito', v_base,
          'centro_costo_id', v_terminal.centro_costo_id,
          'descripcion', 'Apertura de turno ' || v_numero::text || ' (' || v_terminal.nombre || ')'
        )
      )
    );

    update public.pos_turnos t
    set asiento_apertura_id = v_asiento_apertura_id
    where t.id = v_turno_id;
  end if;

  return jsonb_build_object(
    'turno', jsonb_build_object(
      'id', v_turno_id,
      'numero', v_numero,
      'terminal_id', v_terminal_id,
      'abierto_por', auth.uid(),
      'abierto_en', (select t.abierto_en from public.pos_turnos t where t.id = v_turno_id),
      'base_inicial', v_base,
      'estado', 'abierto',
      'asiento_apertura_id', v_asiento_apertura_id
    ),
    'terminal', jsonb_build_object(
      'id', v_terminal.id,
      'nombre', v_terminal.nombre,
      'almacen_id', v_terminal.almacen_id,
      'cuenta_efectivo_id', v_terminal.cuenta_efectivo_id,
      'cuenta_cierre_id', v_terminal.cuenta_cierre_id,
      'cuenta_cierre_nombre', v_cuenta_cierre_nombre
    ),
    'empresa', public._pos_empresa(),
    'resumen', public._pos_resumen(v_turno_id),
    'asiento_apertura', (
      select jsonb_build_object(
        'id', a.id, 'numero', a.numero, 'fecha', a.fecha,
        'descripcion', a.descripcion, 'total', a.total
      )
      from public.asientos a
      where a.id = v_asiento_apertura_id
    )
  );
end;
$$;

-- ---------------------------------------------------------------------------
-- Resumen y cierre del turno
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
      'asiento_apertura_id', v_turno.asiento_apertura_id,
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
    'asiento_apertura', (
      select jsonb_build_object(
        'id', a.id, 'numero', a.numero, 'fecha', a.fecha,
        'descripcion', a.descripcion, 'total', a.total
      )
      from public.asientos a
      where a.id = v_turno.asiento_apertura_id
    ),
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
  v_cuenta_efectivo_nombre text;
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

  select c.nombre into v_cuenta_efectivo_nombre
  from public.cuentas c
  where c.id = v_terminal.cuenta_efectivo_id;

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
      'Transferencias bancarias, desde la cuenta ' || v_cuenta_efectivo_nombre
        || ' hacia la cuenta ' || v_cuenta_cierre_nombre
        || ' · Cierre de turno ' || v_turno.numero::text,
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
      'asiento_apertura_id', v_turno.asiento_apertura_id,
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
    'asiento_apertura', (
      select jsonb_build_object(
        'id', a.id, 'numero', a.numero, 'fecha', a.fecha,
        'descripcion', a.descripcion, 'total', a.total
      )
      from public.asientos a
      where a.id = v_turno.asiento_apertura_id
    ),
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

revoke all on function public.pos_abrir_turno(jsonb) from public, anon, authenticated;
revoke all on function public.pos_resumen_turno(uuid) from public, anon, authenticated;
revoke all on function public.pos_cerrar_turno(jsonb) from public, anon, authenticated;

grant execute on function public.pos_abrir_turno(jsonb) to authenticated;
grant execute on function public.pos_resumen_turno(uuid) to authenticated;
grant execute on function public.pos_cerrar_turno(jsonb) to authenticated;
