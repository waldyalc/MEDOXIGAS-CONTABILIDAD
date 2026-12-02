-- ---------------------------------------------------------------------------
-- Saldos contables pre-calculados y RPCs de Bancos.
--
-- Migración aditiva y reintentable en lo razonable:
--   · crea tablas derivadas nuevas (nunca tablas de negocio);
--   · mantiene esas tablas con triggers statement-level y orden determinístico;
--   · reconstruye su contenido desde el mayor real al aplicarse;
--   · reemplaza solo lecturas existentes preservando firma y semántica.
--
-- No escribe en producción desde este archivo por sí solo: lo aplica el flujo
-- normal de migraciones. Las tablas derivadas pueden reconstruirse siempre
-- desde public.asientos + public.asiento_lineas.
-- ---------------------------------------------------------------------------

-- ---------------------------------------------------------------------------
-- Tablas derivadas
-- ---------------------------------------------------------------------------

create table if not exists public.cuenta_saldos (
  cuenta_id uuid primary key references public.cuentas (id) on delete cascade,
  debitos numeric(16,2) not null default 0,
  creditos numeric(16,2) not null default 0,
  movimientos bigint not null default 0,
  actualizado_en timestamptz not null default now()
);

create table if not exists public.cuenta_saldos_mensuales (
  cuenta_id uuid not null references public.cuentas (id) on delete cascade,
  mes date not null,
  es_transferencia boolean not null default false,
  debitos numeric(16,2) not null default 0,
  creditos numeric(16,2) not null default 0,
  movimientos bigint not null default 0,
  actualizado_en timestamptz not null default now(),
  constraint cuenta_saldos_mensuales_pkey primary key (cuenta_id, mes, es_transferencia),
  constraint cuenta_saldos_mensuales_primer_dia check (mes = date_trunc('month', mes)::date)
);

create index if not exists cuenta_saldos_mensuales_mes_transferencia_cuenta_idx
  on public.cuenta_saldos_mensuales (mes, es_transferencia, cuenta_id);

alter table public.cuenta_saldos enable row level security;
alter table public.cuenta_saldos_mensuales enable row level security;

revoke all on public.cuenta_saldos from public, anon, authenticated;
revoke all on public.cuenta_saldos_mensuales from public, anon, authenticated;
grant select on public.cuenta_saldos to authenticated;
grant select on public.cuenta_saldos_mensuales to authenticated;

drop policy if exists cuenta_saldos_lectura on public.cuenta_saldos;
create policy cuenta_saldos_lectura on public.cuenta_saldos
  for select to authenticated
  using ((select public.rol_actual()) is not null);

drop policy if exists cuenta_saldos_mensuales_lectura on public.cuenta_saldos_mensuales;
create policy cuenta_saldos_mensuales_lectura on public.cuenta_saldos_mensuales
  for select to authenticated
  using ((select public.rol_actual()) is not null);

-- ---------------------------------------------------------------------------
-- Aplicador incremental de deltas.
--
-- Recibe un arreglo JSONB con objetos:
--   {cuenta_id, mes, es_transferencia, debitos, creditos, movimientos}
-- Los montos pueden ser positivos (alta/nuevo estado) o negativos (baja/estado
-- viejo). El orden de los upserts es parte del contrato: primero la tabla
-- global por cuenta_id y después la mensual por (cuenta_id, mes,
-- es_transferencia). Todas las sesiones toman los mismos locks en el mismo
-- orden aunque sus asientos toquen las cuentas en orden distinto.
-- ---------------------------------------------------------------------------

create or replace function public._aplicar_deltas_saldos(p_deltas jsonb)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_delta record;
begin
  if p_deltas is null or jsonb_typeof(p_deltas) <> 'array' then
    return;
  end if;

  for v_delta in
    with entrada as (
      select
        d.cuenta_id,
        coalesce(d.debitos, 0)::numeric(16,2) as debitos,
        coalesce(d.creditos, 0)::numeric(16,2) as creditos,
        coalesce(d.movimientos, 0)::bigint as movimientos
      from jsonb_to_recordset(p_deltas) as d(
        cuenta_id uuid,
        mes date,
        es_transferencia boolean,
        debitos numeric,
        creditos numeric,
        movimientos bigint
      )
      where d.cuenta_id is not null
    ), agregado as (
      select
        e.cuenta_id,
        sum(e.debitos)::numeric(16,2) as debitos,
        sum(e.creditos)::numeric(16,2) as creditos,
        sum(e.movimientos)::bigint as movimientos
      from entrada e
      group by e.cuenta_id
    )
    select a.cuenta_id, a.debitos, a.creditos, a.movimientos
    from agregado a
    where a.debitos <> 0 or a.creditos <> 0 or a.movimientos <> 0
    order by a.cuenta_id
  loop
    insert into public.cuenta_saldos as cs (
      cuenta_id, debitos, creditos, movimientos, actualizado_en
    )
    values (
      v_delta.cuenta_id, v_delta.debitos, v_delta.creditos, v_delta.movimientos, now()
    )
    on conflict (cuenta_id) do update set
      debitos = cs.debitos + excluded.debitos,
      creditos = cs.creditos + excluded.creditos,
      movimientos = cs.movimientos + excluded.movimientos,
      actualizado_en = now();
  end loop;

  for v_delta in
    with entrada as (
      select
        d.cuenta_id,
        d.mes,
        d.es_transferencia,
        coalesce(d.debitos, 0)::numeric(16,2) as debitos,
        coalesce(d.creditos, 0)::numeric(16,2) as creditos,
        coalesce(d.movimientos, 0)::bigint as movimientos
      from jsonb_to_recordset(p_deltas) as d(
        cuenta_id uuid,
        mes date,
        es_transferencia boolean,
        debitos numeric,
        creditos numeric,
        movimientos bigint
      )
      where d.cuenta_id is not null
        and d.mes is not null
        and d.es_transferencia is not null
    ), agregado as (
      select
        e.cuenta_id,
        date_trunc('month', e.mes)::date as mes,
        e.es_transferencia,
        sum(e.debitos)::numeric(16,2) as debitos,
        sum(e.creditos)::numeric(16,2) as creditos,
        sum(e.movimientos)::bigint as movimientos
      from entrada e
      group by e.cuenta_id, date_trunc('month', e.mes)::date, e.es_transferencia
    )
    select a.cuenta_id, a.mes, a.es_transferencia, a.debitos, a.creditos, a.movimientos
    from agregado a
    where a.debitos <> 0 or a.creditos <> 0 or a.movimientos <> 0
    order by a.cuenta_id, a.mes, a.es_transferencia
  loop
    insert into public.cuenta_saldos_mensuales as csm (
      cuenta_id, mes, es_transferencia, debitos, creditos, movimientos, actualizado_en
    )
    values (
      v_delta.cuenta_id,
      v_delta.mes,
      v_delta.es_transferencia,
      v_delta.debitos,
      v_delta.creditos,
      v_delta.movimientos,
      now()
    )
    on conflict (cuenta_id, mes, es_transferencia) do update set
      debitos = csm.debitos + excluded.debitos,
      creditos = csm.creditos + excluded.creditos,
      movimientos = csm.movimientos + excluded.movimientos,
      actualizado_en = now();
  end loop;
end;
$$;

-- ---------------------------------------------------------------------------
-- Reconstrucción/backfill completo desde el mayor real.
-- Interna: no se concede a authenticated; la migración la usa una vez y pgTAP
-- puede repetirla para probar el backfill con datos controlados.
-- ---------------------------------------------------------------------------

create or replace function public._reconstruir_saldos_precalculados()
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  truncate public.cuenta_saldos, public.cuenta_saldos_mensuales;

  insert into public.cuenta_saldos (
    cuenta_id, debitos, creditos, movimientos, actualizado_en
  )
  select
    l.cuenta_id,
    sum(l.debito)::numeric(16,2),
    sum(l.credito)::numeric(16,2),
    count(*)::bigint,
    now()
  from public.asiento_lineas l
  group by l.cuenta_id
  order by l.cuenta_id;

  insert into public.cuenta_saldos_mensuales (
    cuenta_id, mes, es_transferencia, debitos, creditos, movimientos, actualizado_en
  )
  select
    l.cuenta_id,
    date_trunc('month', a.fecha)::date,
    a.origen_tipo = 'transferencia',
    sum(l.debito)::numeric(16,2),
    sum(l.credito)::numeric(16,2),
    count(*)::bigint,
    now()
  from public.asiento_lineas l
  join public.asientos a on a.id = l.asiento_id
  group by l.cuenta_id, date_trunc('month', a.fecha)::date, a.origen_tipo = 'transferencia'
  order by l.cuenta_id, date_trunc('month', a.fecha)::date, a.origen_tipo = 'transferencia';
end;
$$;

-- ---------------------------------------------------------------------------
-- Triggers statement-level sobre líneas del mayor
-- ---------------------------------------------------------------------------

create or replace function public._trg_asiento_lineas_saldos_ins()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_deltas jsonb;
begin
  with deltas as (
    select
      n.cuenta_id,
      date_trunc('month', a.fecha)::date as mes,
      a.origen_tipo = 'transferencia' as es_transferencia,
      sum(n.debito)::numeric(16,2) as debitos,
      sum(n.credito)::numeric(16,2) as creditos,
      count(*)::bigint as movimientos
    from nuevas n
    join public.asientos a on a.id = n.asiento_id
    group by n.cuenta_id, date_trunc('month', a.fecha)::date, a.origen_tipo = 'transferencia'
  )
  select jsonb_agg(
    jsonb_build_object(
      'cuenta_id', d.cuenta_id,
      'mes', d.mes,
      'es_transferencia', d.es_transferencia,
      'debitos', d.debitos,
      'creditos', d.creditos,
      'movimientos', d.movimientos
    )
    order by d.cuenta_id, d.mes, d.es_transferencia
  )
  into v_deltas
  from deltas d;

  if v_deltas is not null then
    perform public._aplicar_deltas_saldos(v_deltas);
  end if;

  return null;
end;
$$;

create or replace function public._trg_asiento_lineas_saldos_upd()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_deltas jsonb;
begin
  with cambios as (
    select
      n.cuenta_id,
      date_trunc('month', a.fecha)::date as mes,
      a.origen_tipo = 'transferencia' as es_transferencia,
      sum(n.debito)::numeric(16,2) as debitos,
      sum(n.credito)::numeric(16,2) as creditos,
      count(*)::bigint as movimientos
    from nuevas n
    join public.asientos a on a.id = n.asiento_id
    group by n.cuenta_id, date_trunc('month', a.fecha)::date, a.origen_tipo = 'transferencia'
    union all
    select
      v.cuenta_id,
      date_trunc('month', a.fecha)::date as mes,
      a.origen_tipo = 'transferencia' as es_transferencia,
      -sum(v.debito)::numeric(16,2) as debitos,
      -sum(v.credito)::numeric(16,2) as creditos,
      (-count(*))::bigint as movimientos
    from viejas v
    join public.asientos a on a.id = v.asiento_id
    group by v.cuenta_id, date_trunc('month', a.fecha)::date, a.origen_tipo = 'transferencia'
  ), deltas as (
    select
      c.cuenta_id,
      c.mes,
      c.es_transferencia,
      sum(c.debitos)::numeric(16,2) as debitos,
      sum(c.creditos)::numeric(16,2) as creditos,
      sum(c.movimientos)::bigint as movimientos
    from cambios c
    group by c.cuenta_id, c.mes, c.es_transferencia
    having sum(c.debitos) <> 0 or sum(c.creditos) <> 0 or sum(c.movimientos) <> 0
  )
  select jsonb_agg(
    jsonb_build_object(
      'cuenta_id', d.cuenta_id,
      'mes', d.mes,
      'es_transferencia', d.es_transferencia,
      'debitos', d.debitos,
      'creditos', d.creditos,
      'movimientos', d.movimientos
    )
    order by d.cuenta_id, d.mes, d.es_transferencia
  )
  into v_deltas
  from deltas d;

  if v_deltas is not null then
    perform public._aplicar_deltas_saldos(v_deltas);
  end if;

  return null;
end;
$$;

create or replace function public._trg_asiento_lineas_saldos_del()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_deltas jsonb;
begin
  -- En un borrado directo de líneas el asiento padre todavía existe. En un
  -- borrado en cascada ya no existe (la acción FK corre después de borrar el
  -- padre), así que este JOIN devuelve cero filas y no duplica el trabajo del
  -- trigger BEFORE DELETE de public.asientos.
  with deltas as (
    select
      v.cuenta_id,
      date_trunc('month', a.fecha)::date as mes,
      a.origen_tipo = 'transferencia' as es_transferencia,
      -sum(v.debito)::numeric(16,2) as debitos,
      -sum(v.credito)::numeric(16,2) as creditos,
      (-count(*))::bigint as movimientos
    from viejas v
    join public.asientos a on a.id = v.asiento_id
    group by v.cuenta_id, date_trunc('month', a.fecha)::date, a.origen_tipo = 'transferencia'
  )
  select jsonb_agg(
    jsonb_build_object(
      'cuenta_id', d.cuenta_id,
      'mes', d.mes,
      'es_transferencia', d.es_transferencia,
      'debitos', d.debitos,
      'creditos', d.creditos,
      'movimientos', d.movimientos
    )
    order by d.cuenta_id, d.mes, d.es_transferencia
  )
  into v_deltas
  from deltas d;

  if v_deltas is not null then
    perform public._aplicar_deltas_saldos(v_deltas);
  end if;

  return null;
end;
$$;

drop trigger if exists trg_asiento_lineas_saldos_ins on public.asiento_lineas;
create trigger trg_asiento_lineas_saldos_ins
after insert on public.asiento_lineas
referencing new table as nuevas
for each statement
execute function public._trg_asiento_lineas_saldos_ins();

drop trigger if exists trg_asiento_lineas_saldos_upd on public.asiento_lineas;
create trigger trg_asiento_lineas_saldos_upd
after update on public.asiento_lineas
referencing old table as viejas new table as nuevas
for each statement
execute function public._trg_asiento_lineas_saldos_upd();

drop trigger if exists trg_asiento_lineas_saldos_del on public.asiento_lineas;
create trigger trg_asiento_lineas_saldos_del
after delete on public.asiento_lineas
referencing old table as viejas
for each statement
execute function public._trg_asiento_lineas_saldos_del();

-- ---------------------------------------------------------------------------
-- Borrado en cascada desde asientos: capturar fecha/origen antes de perder el
-- padre. En el flujo normal del ERP no hay DELETE físico de asientos; esto es
-- defensa explícita para mantener íntegra la derivación si ocurre uno.
-- ---------------------------------------------------------------------------

create or replace function public._trg_asientos_saldos_del()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_deltas jsonb;
begin
  with lineas as (
    select
      l.cuenta_id,
      sum(l.debito)::numeric(16,2) as debitos,
      sum(l.credito)::numeric(16,2) as creditos,
      count(*)::bigint as movimientos
    from public.asiento_lineas l
    where l.asiento_id = old.id
    group by l.cuenta_id
  ), deltas as (
    select
      l.cuenta_id,
      date_trunc('month', old.fecha)::date as mes,
      old.origen_tipo = 'transferencia' as es_transferencia,
      -l.debitos as debitos,
      -l.creditos as creditos,
      -l.movimientos as movimientos
    from lineas l
  )
  select jsonb_agg(
    jsonb_build_object(
      'cuenta_id', d.cuenta_id,
      'mes', d.mes,
      'es_transferencia', d.es_transferencia,
      'debitos', d.debitos,
      'creditos', d.creditos,
      'movimientos', d.movimientos
    )
    order by d.cuenta_id, d.mes, d.es_transferencia
  )
  into v_deltas
  from deltas d;

  if v_deltas is not null then
    perform public._aplicar_deltas_saldos(v_deltas);
  end if;

  return old;
end;
$$;

drop trigger if exists trg_asientos_saldos_del on public.asientos;
create trigger trg_asientos_saldos_del
before delete on public.asientos
for each row
execute function public._trg_asientos_saldos_del();

-- ---------------------------------------------------------------------------
-- Cambio de fecha u origen del asiento: solo cambian los buckets mensuales.
-- El neto global por cuenta es cero porque las mismas líneas salen del bucket
-- viejo y entran al nuevo.
-- ---------------------------------------------------------------------------

create or replace function public._trg_asientos_saldos_upd()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_deltas jsonb;
begin
  with base as (
    select
      l.cuenta_id,
      sum(l.debito)::numeric(16,2) as debitos,
      sum(l.credito)::numeric(16,2) as creditos,
      count(*)::bigint as movimientos
    from public.asiento_lineas l
    where l.asiento_id = new.id
    group by l.cuenta_id
  ), cambios as (
    select
      b.cuenta_id,
      date_trunc('month', new.fecha)::date as mes,
      new.origen_tipo = 'transferencia' as es_transferencia,
      b.debitos,
      b.creditos,
      b.movimientos
    from base b
    union all
    select
      b.cuenta_id,
      date_trunc('month', old.fecha)::date as mes,
      old.origen_tipo = 'transferencia' as es_transferencia,
      -b.debitos as debitos,
      -b.creditos as creditos,
      -b.movimientos as movimientos
    from base b
  ), deltas as (
    select
      c.cuenta_id,
      c.mes,
      c.es_transferencia,
      sum(c.debitos)::numeric(16,2) as debitos,
      sum(c.creditos)::numeric(16,2) as creditos,
      sum(c.movimientos)::bigint as movimientos
    from cambios c
    group by c.cuenta_id, c.mes, c.es_transferencia
    having sum(c.debitos) <> 0 or sum(c.creditos) <> 0 or sum(c.movimientos) <> 0
  )
  select jsonb_agg(
    jsonb_build_object(
      'cuenta_id', d.cuenta_id,
      'mes', d.mes,
      'es_transferencia', d.es_transferencia,
      'debitos', d.debitos,
      'creditos', d.creditos,
      'movimientos', d.movimientos
    )
    order by d.cuenta_id, d.mes, d.es_transferencia
  )
  into v_deltas
  from deltas d;

  if v_deltas is not null then
    perform public._aplicar_deltas_saldos(v_deltas);
  end if;

  return new;
end;
$$;

drop trigger if exists trg_asientos_saldos_upd on public.asientos;
create trigger trg_asientos_saldos_upd
after update of fecha, origen_tipo on public.asientos
for each row
when (
  old.fecha is distinct from new.fecha
  or (old.origen_tipo = 'transferencia') is distinct from (new.origen_tipo = 'transferencia')
)
execute function public._trg_asientos_saldos_upd();

-- Índice pedido por la ficha paginada: localiza las líneas de una cuenta y su
-- cabecera sin recorrer el mayor completo.
create index if not exists asiento_lineas_cuenta_asiento_idx
  on public.asiento_lineas (cuenta_id, asiento_id);

-- Backfill inicial. La función trunca únicamente las dos tablas derivadas
-- recién creadas y las rellena desde el mayor real.
select public._reconstruir_saldos_precalculados();

-- ---------------------------------------------------------------------------
-- Verificación de integridad: devuelve cero filas en estado sano.
-- Compara la tabla derivada contra un recálculo directo del mayor.
-- ---------------------------------------------------------------------------

create or replace function public.verificar_integridad_saldos()
returns table (
  alcance text,
  cuenta_id uuid,
  mes date,
  es_transferencia boolean,
  debitos_precalculados numeric,
  creditos_precalculados numeric,
  movimientos_precalculados bigint,
  debitos_reales numeric,
  creditos_reales numeric,
  movimientos_reales bigint
)
language sql
stable
security invoker
set search_path = ''
as $$
  with directo_global as (
    select
      l.cuenta_id,
      sum(l.debito)::numeric(16,2) as debitos,
      sum(l.credito)::numeric(16,2) as creditos,
      count(*)::bigint as movimientos
    from public.asiento_lineas l
    group by l.cuenta_id
  ), diferencias_globales as (
    select
      'global'::text as alcance,
      coalesce(p.cuenta_id, d.cuenta_id) as cuenta_id,
      null::date as mes,
      null::boolean as es_transferencia,
      coalesce(p.debitos, 0)::numeric as debitos_precalculados,
      coalesce(p.creditos, 0)::numeric as creditos_precalculados,
      coalesce(p.movimientos, 0)::bigint as movimientos_precalculados,
      coalesce(d.debitos, 0)::numeric as debitos_reales,
      coalesce(d.creditos, 0)::numeric as creditos_reales,
      coalesce(d.movimientos, 0)::bigint as movimientos_reales
    from public.cuenta_saldos p
    full join directo_global d on d.cuenta_id = p.cuenta_id
    where coalesce(p.debitos, 0) <> coalesce(d.debitos, 0)
      or coalesce(p.creditos, 0) <> coalesce(d.creditos, 0)
      or coalesce(p.movimientos, 0) <> coalesce(d.movimientos, 0)
  ), directo_mensual as (
    select
      l.cuenta_id,
      date_trunc('month', a.fecha)::date as mes,
      a.origen_tipo = 'transferencia' as es_transferencia,
      sum(l.debito)::numeric(16,2) as debitos,
      sum(l.credito)::numeric(16,2) as creditos,
      count(*)::bigint as movimientos
    from public.asiento_lineas l
    join public.asientos a on a.id = l.asiento_id
    group by l.cuenta_id, date_trunc('month', a.fecha)::date, a.origen_tipo = 'transferencia'
  ), diferencias_mensuales as (
    select
      'mensual'::text as alcance,
      coalesce(p.cuenta_id, d.cuenta_id) as cuenta_id,
      coalesce(p.mes, d.mes) as mes,
      coalesce(p.es_transferencia, d.es_transferencia) as es_transferencia,
      coalesce(p.debitos, 0)::numeric as debitos_precalculados,
      coalesce(p.creditos, 0)::numeric as creditos_precalculados,
      coalesce(p.movimientos, 0)::bigint as movimientos_precalculados,
      coalesce(d.debitos, 0)::numeric as debitos_reales,
      coalesce(d.creditos, 0)::numeric as creditos_reales,
      coalesce(d.movimientos, 0)::bigint as movimientos_reales
    from public.cuenta_saldos_mensuales p
    full join directo_mensual d
      on d.cuenta_id = p.cuenta_id
     and d.mes = p.mes
     and d.es_transferencia = p.es_transferencia
    where coalesce(p.debitos, 0) <> coalesce(d.debitos, 0)
      or coalesce(p.creditos, 0) <> coalesce(d.creditos, 0)
      or coalesce(p.movimientos, 0) <> coalesce(d.movimientos, 0)
  )
  select * from diferencias_globales
  union all
  select * from diferencias_mensuales
  order by alcance, cuenta_id, mes, es_transferencia;
$$;

-- ---------------------------------------------------------------------------
-- Lecturas existentes preservando firma exacta y semántica de corte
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
  with posteriores as (
    select
      l.cuenta_id,
      sum(l.debito)::numeric(16,2) as debitos,
      sum(l.credito)::numeric(16,2) as creditos
    from public.asientos a
    join public.asiento_lineas l on l.asiento_id = a.id
    join public.cuentas c on c.id = l.cuenta_id
    where a.fecha > coalesce(p_fecha, current_date)
      and c.es_caja_banco
      and c.activa
    group by l.cuenta_id
  )
  select
    c.id,
    c.codigo,
    c.nombre,
    round(
      coalesce(s.debitos, 0) - coalesce(p.debitos, 0)
      - coalesce(s.creditos, 0) + coalesce(p.creditos, 0),
      2
    )
  from public.cuentas c
  left join public.cuenta_saldos s on s.cuenta_id = c.id
  left join posteriores p on p.cuenta_id = c.id
  where c.es_caja_banco
    and c.activa
  order by c.codigo;
$$;

create or replace function public.catalogo_saldos(p_hasta date default current_date)
returns table (
  cuenta_codigo text,
  saldo numeric
)
language sql
stable
security invoker
set search_path = ''
as $$
  with posteriores as (
    select
      l.cuenta_id,
      sum(l.debito)::numeric(16,2) as debitos,
      sum(l.credito)::numeric(16,2) as creditos
    from public.asientos a
    join public.asiento_lineas l on l.asiento_id = a.id
    where a.fecha > coalesce(p_hasta, current_date)
    group by l.cuenta_id
  )
  select
    c.codigo,
    round(
      case
        when c.naturaleza = 'debito'
          then coalesce(s.debitos, 0) - coalesce(p.debitos, 0)
            - coalesce(s.creditos, 0) + coalesce(p.creditos, 0)
        else coalesce(s.creditos, 0) - coalesce(p.creditos, 0)
          - coalesce(s.debitos, 0) + coalesce(p.debitos, 0)
      end,
      2
    )
  from public.cuentas c
  left join public.cuenta_saldos s on s.cuenta_id = c.id
  left join posteriores p on p.cuenta_id = c.id
  where coalesce(s.debitos, 0) - coalesce(p.debitos, 0) <> 0
    or coalesce(s.creditos, 0) - coalesce(p.creditos, 0) <> 0
  order by c.codigo;
$$;

-- ---------------------------------------------------------------------------
-- Bancos: ingresos y gastos por mes, excluyendo transferencias internas
-- ---------------------------------------------------------------------------

create or replace function public.bancos_ingresos_gastos_mensual(
  p_meses int default 6,
  p_hasta date default current_date
)
returns table (
  clave text,
  ingresos numeric,
  gastos numeric
)
language sql
stable
security invoker
set search_path = ''
as $$
  with params as (
    select
      greatest(1, coalesce(p_meses, 6))::int as meses,
      coalesce(p_hasta, current_date) as corte,
      date_trunc('month', coalesce(p_hasta, current_date))::date as mes_corte
  ), ventana as (
    select
      (p.mes_corte - ((p.meses - 1) * interval '1 month'))::date as mes_inicio,
      p.mes_corte,
      (p.mes_corte + interval '1 month - 1 day')::date as mes_fin,
      p.corte
    from params p
  ), meses as (
    select generate_series(v.mes_inicio, v.mes_corte, interval '1 month')::date as mes
    from ventana v
  ), agregado as (
    select
      csm.mes,
      sum(csm.debitos)::numeric(16,2) as debitos,
      sum(csm.creditos)::numeric(16,2) as creditos
    from public.cuenta_saldos_mensuales csm
    join public.cuentas c on c.id = csm.cuenta_id
    cross join ventana v
    where c.es_caja_banco
      and c.activa
      and not csm.es_transferencia
      and csm.mes between v.mes_inicio and v.mes_corte
    group by csm.mes
  ), posteriores as (
    select
      sum(l.debito)::numeric(16,2) as debitos,
      sum(l.credito)::numeric(16,2) as creditos
    from public.asiento_lineas l
    join public.asientos a on a.id = l.asiento_id
    join public.cuentas c on c.id = l.cuenta_id
    cross join ventana v
    where c.es_caja_banco
      and c.activa
      and a.origen_tipo <> 'transferencia'
      and a.fecha > v.corte
      and a.fecha between v.mes_corte and v.mes_fin
  )
  select
    to_char(m.mes, 'YYYY-MM') as clave,
    round(
      coalesce(a.debitos, 0)
      - case when m.mes = v.mes_corte then coalesce(p.debitos, 0) else 0 end,
      2
    ) as ingresos,
    round(
      coalesce(a.creditos, 0)
      - case when m.mes = v.mes_corte then coalesce(p.creditos, 0) else 0 end,
      2
    ) as gastos
  from meses m
  cross join ventana v
  left join agregado a on a.mes = m.mes
  left join posteriores p on true
  order by m.mes;
$$;

-- ---------------------------------------------------------------------------
-- Bancos: página de movimientos con saldo corrido exacto.
--
-- saldo_posterior es el saldo de la cuenta después de aplicar ese movimiento,
-- calculado con todo el histórico (no solo con las filas visibles del filtro).
-- total_entradas/total_salidas son los totales de todas las filas que cumplen
-- el filtro, no solo de la página devuelta.
-- ---------------------------------------------------------------------------

create or replace function public.bancos_movimientos_pagina(
  p_cuenta_id uuid,
  p_desde date default null,
  p_hasta date default null,
  p_limit int default 20,
  p_offset int default 0
)
returns table (
  linea_id uuid,
  asiento_id uuid,
  asiento_numero int,
  fecha date,
  descripcion text,
  asiento_descripcion text,
  origen_tipo text,
  origen_id uuid,
  contacto_id uuid,
  debito numeric,
  credito numeric,
  saldo_posterior numeric,
  total_filas bigint,
  total_entradas numeric,
  total_salidas numeric,
  tiene_movimientos boolean,
  saldo_actual numeric,
  saldo_corte numeric,
  numeracion_ingreso text,
  numeracion_egreso text
)
language plpgsql
stable
security invoker
set search_path = ''
as $$
declare
  v_limite int := greatest(1, coalesce(p_limit, 20));
  v_desplazamiento int := greatest(0, coalesce(p_offset, 0));
  v_saldo_actual numeric;
  v_tiene_movimientos boolean;
  v_neto_posterior numeric := 0;
begin
  select round(coalesce((
    select cs.debitos - cs.creditos
    from public.cuenta_saldos cs
    where cs.cuenta_id = p_cuenta_id
  ), 0), 2)::numeric
  into v_saldo_actual;

  select exists (
    select 1
    from public.asiento_lineas l
    where l.cuenta_id = p_cuenta_id
  )
  into v_tiene_movimientos;

  -- Sin corte superior no hay nada que descontar. Hacerlo en PL/pgSQL evita
  -- que el planificador tenga que atravesar el mayor completo cuando p_hasta
  -- llega NULL desde PostgREST.
  if p_hasta is not null then
    select coalesce(sum(l.debito - l.credito), 0)::numeric
    into v_neto_posterior
    from public.asiento_lineas l
    join public.asientos a on a.id = l.asiento_id
    where l.cuenta_id = p_cuenta_id
      and a.fecha > p_hasta;
  end if;

  return query
  with movimientos as (
    select
      l.id as linea_id,
      a.id as asiento_id,
      a.numero as asiento_numero,
      a.fecha,
      l.descripcion,
      a.descripcion as asiento_descripcion,
      a.origen_tipo,
      a.origen_id,
      l.contacto_id,
      l.debito,
      l.credito,
      (l.debito - l.credito)::numeric as neto,
      a.numeracion_ingreso,
      a.numeracion_egreso
    from public.asiento_lineas l
    join public.asientos a on a.id = l.asiento_id
    where l.cuenta_id = p_cuenta_id
      and (p_desde is null or a.fecha >= p_desde)
      and (p_hasta is null or a.fecha <= p_hasta)
  ), ordenados as (
    select
      m.*,
      row_number() over (order by m.fecha desc, m.asiento_numero desc, m.linea_id desc) as fila_numero,
      count(*) over () as total_filas,
      sum(m.debito) over () as total_entradas,
      sum(m.credito) over () as total_salidas
    from movimientos m
  ), previas as (
    select coalesce(sum(o.neto) filter (where o.fila_numero <= v_desplazamiento), 0)::numeric as neto_previas
    from ordenados o
  ), pagina as (
    select o.*
    from ordenados o
    where o.fila_numero > v_desplazamiento
      and o.fila_numero <= v_desplazamiento + v_limite
  ), con_saldo as (
    select
      pg.*,
      round(v_saldo_actual - v_neto_posterior, 2)::numeric as saldo_corte,
      round(
        v_saldo_actual
        - v_neto_posterior
        - pr.neto_previas
        - coalesce(
            sum(pg.neto) over (
              order by pg.fila_numero
              rows between unbounded preceding and 1 preceding
            ),
            0
          ),
        2
      )::numeric as saldo_posterior
    from pagina pg
    cross join previas pr
  )
  select
    cs.linea_id,
    cs.asiento_id,
    cs.asiento_numero,
    cs.fecha,
    cs.descripcion,
    cs.asiento_descripcion,
    cs.origen_tipo,
    cs.origen_id,
    cs.contacto_id,
    cs.debito,
    cs.credito,
    cs.saldo_posterior,
    cs.total_filas,
    round(coalesce(cs.total_entradas, 0), 2)::numeric,
    round(coalesce(cs.total_salidas, 0), 2)::numeric,
    v_tiene_movimientos,
    v_saldo_actual,
    cs.saldo_corte,
    cs.numeracion_ingreso,
    cs.numeracion_egreso
  from con_saldo cs
  order by cs.fila_numero;
end;
$$;

-- ---------------------------------------------------------------------------
-- Permisos: los usuarios solo leen; las tablas derivadas solo las escriben
-- funciones security definer controladas por triggers.
-- ---------------------------------------------------------------------------

revoke all on function public._aplicar_deltas_saldos(jsonb) from public, anon, authenticated;
revoke all on function public._reconstruir_saldos_precalculados() from public, anon, authenticated;
revoke all on function public._trg_asiento_lineas_saldos_ins() from public, anon, authenticated;
revoke all on function public._trg_asiento_lineas_saldos_upd() from public, anon, authenticated;
revoke all on function public._trg_asiento_lineas_saldos_del() from public, anon, authenticated;
revoke all on function public._trg_asientos_saldos_del() from public, anon, authenticated;
revoke all on function public._trg_asientos_saldos_upd() from public, anon, authenticated;

revoke all on function public.verificar_integridad_saldos() from public, anon, authenticated;
grant execute on function public.verificar_integridad_saldos() to authenticated;

revoke all on function public.saldos_caja_banco(date) from public, anon, authenticated;
grant execute on function public.saldos_caja_banco(date) to authenticated;

revoke all on function public.catalogo_saldos(date) from public, anon, authenticated;
grant execute on function public.catalogo_saldos(date) to authenticated;

revoke all on function public.bancos_ingresos_gastos_mensual(integer, date) from public, anon, authenticated;
grant execute on function public.bancos_ingresos_gastos_mensual(integer, date) to authenticated;

revoke all on function public.bancos_movimientos_pagina(uuid, date, date, integer, integer) from public, anon, authenticated;
grant execute on function public.bancos_movimientos_pagina(uuid, date, date, integer, integer) to authenticated;
