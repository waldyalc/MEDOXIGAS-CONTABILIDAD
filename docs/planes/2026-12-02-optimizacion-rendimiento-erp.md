# Plan Maestro de Optimización de Rendimiento — OXYMAT Ferretería ERP

**Fecha:** 2026-12-02  
**Autor del diagnóstico y plan:** Orquestador (Gemini 4 Neon High)  
**Rama base esperada:** `develop` (nunca tocar `main` ni aplicar migraciones a producción sin autorización explícita de Waldy)  
**Ámbito:** Optimización backend/SQL + paginación real de bancos + carga ligera del POS (sin cambiar de stack: Next.js 16 + Supabase Postgres).

---

## 1. Contexto y veredicto de auditoría (línea base)

Auditoría real en producción (`ferreteria.medoxigas.com`) con **185,551 líneas en `asiento_lineas`** y **3,067 contactos** (35 pantallas medidas hasta render real):

| Pantalla | Tiempo actual | Evaluación | Objetivo post-plan |
| --- | --- | --- | --- |
| **Bancos y cajas** (`/dashboard/bancos`) | **16.5s 1ra · 7.6–10.7s repetidas · 10.8s interno** | Inaceptable | **< 0.8s** |
| **Ficha de banco** (`/dashboard/bancos/[id]`) | Lento en cuentas con miles de movimientos | Crítico | **< 0.8s** |
| **Inicio / Dashboard** (`/dashboard`) | **4.4s (2.9s repetida)** | Lento | **< 1.0s** |
| **Contabilidad** (`/dashboard/contabilidad`) | **4.3s** | Lento | **< 0.6s** |
| **Inventario — Torre de control** (`/dashboard/inventario`) | **2.8s** | Mejorable | **< 1.0s** |
| **POS** (`/pos`) | **2.0s** | Mejorable | **< 0.8s** |
| Resto del sistema (30 pantallas) | **0.8–1.7s** | Bien / Aceptable | Mantener sin regresiones |

### Causa raíz verificada en código

No es un problema de lenguaje ni del navegador (el HTML llega en ~13ms). Hay **dos causas raíz concretas**:

1. **Sin saldos pre-calculados:** `saldos_caja_banco()` y `catalogo_saldos()` escanean y suman `asiento_lineas` en vivo en cada visita (185,551 filas).
2. **Agregación en Node.js con lotes HTTP secuenciales (`paginarConsulta` + `consultarEnLotes`):** en vez de ejecutar 1 consulta agregada en Postgres (~5–40 ms), varias pantallas bajan decenas de miles de filas de `asientos`, `asiento_lineas`, `facturas`, `factura_lineas` y `contactos` en docenas o cientos de viajes HTTP secuenciales entre Vercel y Supabase (`ca-central-1`):
   - `src/lib/bancos/consultas.ts` → `getIngresosGastosMensual()` (líneas 992–1059) y `cargarLineasCuenta()` (líneas 689–764; luego `PanelMovimientos` hace `.slice(0, 10)` en cliente).
   - `src/lib/inicio/consultas.ts` → `obtenerDatosWidgets()` (líneas 113–192) y `obtenerTopVentas()` (líneas 224–279).
   - `src/lib/inventario/torre-control-consultas.ts` → `cargarVentasPeriodo()` y `cargarComprasPeriodo()` (líneas 121–244).
   - `src/app/(pos)/pos/page.tsx` → `getContactosClientes()` (descarga 3,067 clientes bloqueando el SSR) + doble lectura de `getTerminal()` dentro de `getProductosPOS()`.

---

## 2. Arquitectura objetivo (el motor de saldos incrementales)

**Regla de oro:** No usar caché con TTL (Redis / `unstable_cache`) para saldos contables; un saldo contable desactualizado aunque sea por segundos rompe la confianza del usuario. La solución correcta vive **dentro de la misma transacción ACID de Postgres**:

### 2.1 Tablas nuevas (aditivas, con RLS)

1. **`public.cuenta_saldos`** (~150 filas — 1 fila por cuenta):
   ```sql
   create table if not exists public.cuenta_saldos (
     cuenta_id uuid primary key references public.cuentas (id) on delete cascade,
     debitos numeric(16,2) not null default 0,
     creditos numeric(16,2) not null default 0,
     movimientos bigint not null default 0,
     actualizado_en timestamptz not null default now()
   );
   ```
2. **`public.cuenta_saldos_mensuales`** (~3,000–5,000 filas — 1 fila por cuenta + mes + bandera transferencia):
   ```sql
   create table if not exists public.cuenta_saldos_mensuales (
     cuenta_id uuid not null references public.cuentas (id) on delete cascade,
     mes date not null, -- siempre date_trunc('month', fecha)::date (día 1 del mes)
     es_transferencia boolean not null default false,
     debitos numeric(16,2) not null default 0,
     creditos numeric(16,2) not null default 0,
     movimientos bigint not null default 0,
     actualizado_en timestamptz not null default now(),
     primary key (cuenta_id, mes, es_transferencia),
     constraint cuenta_saldos_mensuales_dia_uno check (mes = date_trunc('month', mes)::date)
   );
   create index if not exists cuenta_saldos_mensuales_mes_idx
     on public.cuenta_saldos_mensuales (mes, es_transferencia, cuenta_id);
   ```
3. **RLS y permisos (obligatorio en ambas tablas):**
   - `enable row level security`
   - `revoke all on public.cuenta_saldos, public.cuenta_saldos_mensuales from public, anon, authenticated;`
   - `grant select on public.cuenta_saldos, public.cuenta_saldos_mensuales to authenticated;`
   - Política de lectura: `for select to authenticated using ((select public.rol_actual()) is not null)`
   - Sin políticas de `insert/update/delete` para usuarios: solo las funciones trigger `security definer` escriben.

### 2.2 Triggers transaccionales anti-deadlock (CRÍTICO)

> **Hallazgo importante de auditoría:** Aunque el motor usa anulaciones por asiento inverso, existen RPCs (`kardex_recosteo_inventario`, `inventario_inicial_asiento`, `motor_impuestos`) que hacen `UPDATE` o `DELETE` en `public.asiento_lineas` y `UPDATE` en `public.asientos`. Por eso los triggers **deben cubrir todos los eventos** (`INSERT`, `UPDATE`, `DELETE` en `asiento_lineas`, y `UPDATE OF fecha, origen_tipo` en `asientos`).

- **Función auxiliar `public._aplicar_deltas_saldos(...)`** (`security definer`, `set search_path = ''`):
  - Aplica deltas a `cuenta_saldos` con `INSERT ... ON CONFLICT (cuenta_id) DO UPDATE ...` procesando las filas en **`ORDER BY cuenta_id`** (evita 100% los deadlocks cuando dos cajas POS venden al mismo milisegundo tocando `(Caja, Ventas)` en distinto orden).
  - Aplica deltas a `cuenta_saldos_mensuales` con `INSERT ... ON CONFLICT (cuenta_id, mes, es_transferencia) DO UPDATE ...` procesando en **`ORDER BY cuenta_id, mes, es_transferencia`**.
- **Triggers en `public.asiento_lineas` (3 triggers statement-level con transition tables):**
  - `trg_asiento_lineas_saldos_ins`: `AFTER INSERT ON public.asiento_lineas REFERENCING NEW TABLE AS nuevas FOR EACH STATEMENT`
  - `trg_asiento_lineas_saldos_upd`: `AFTER UPDATE ON public.asiento_lineas REFERENCING OLD TABLE AS viejas NEW TABLE AS nuevas FOR EACH STATEMENT`
  - `trg_asiento_lineas_saldos_del`: `AFTER DELETE ON public.asiento_lineas REFERENCING OLD TABLE AS viejas FOR EACH STATEMENT`
  - Cada trigger hace `JOIN public.asientos a ON a.id = t.asiento_id`, agrupa los deltas (`+nuevo`, `-viejo`) por `(cuenta_id, date_trunc('month', a.fecha)::date, a.origen_tipo = 'transferencia')`, ordena determinísticamente y actualiza ambas tablas en una sola sentencia SQL.
  - *Nota edge-case `ON DELETE CASCADE` desde `asientos`:* Si se borrara un asiento por cascada, Postgres ejecuta el trigger `DELETE` de `asiento_lineas` antes o mientras existe el padre; comprobar en pgTAP que `LEFT JOIN public.asientos` o un trigger `BEFORE DELETE` en `asientos` (si aplica) no pierda la fecha. Mejor: agregar también trigger `BEFORE DELETE` en `asientos` si alguna vez se ejecuta un `DELETE FROM asientos` en tests/recosteo, o probarlo explícitamente en pgTAP.
- **Trigger en `public.asientos`:**
  - `trg_asientos_saldos_upd`: `AFTER UPDATE OF fecha, origen_tipo ON public.asientos FOR EACH ROW WHEN (OLD.fecha IS DISTINCT FROM NEW.fecha OR (OLD.origen_tipo = 'transferencia') IS DISTINCT FROM (NEW.origen_tipo = 'transferencia'))`
  - Mueve los totales de las líneas de ese asiento del `(mes_viejo, es_transf_vieja)` al `(mes_nuevo, es_transf_nueva)` en `cuenta_saldos_mensuales` (`cuenta_saldos` global no cambia porque las sumas globales siguen iguales).
- **Backfill inicial en la misma migración (idempotente/reintentable):**
  - `TRUNCATE public.cuenta_saldos, public.cuenta_saldos_mensuales;` (seguro porque son tablas recién creadas/derivadas en la misma transacción) seguido de `INSERT INTO public.cuenta_saldos ... SELECT ... GROUP BY cuenta_id` e `INSERT INTO public.cuenta_saldos_mensuales ... SELECT ... GROUP BY cuenta_id, mes, es_transferencia`.
- **Función de auditoría `public.verificar_integridad_saldos()`:**
  - Devuelve las cuentas/meses con cualquier diferencia `<> 0` entre `cuenta_saldos` / `cuenta_saldos_mensuales` y el recálculo directo sobre `asiento_lineas`. En estado sano devuelve **0 filas**.

### 2.3 Contrato de RPCs SQL (exactas)

#### Ola 1 (migración `20261202XXXXXX_saldos_precalculados_y_bancos_perf.sql`)

1. **`public.saldos_caja_banco(p_fecha date default current_date)`** *(misma firma exacta)*
   - Lee de `public.cuenta_saldos` (join `public.cuentas c` con `c.es_caja_banco and c.activa`).
   - Para soportar cualquier `p_fecha` histórica: resta `posteriores` (solo líneas con `a.fecha > coalesce(p_fecha, current_date)`). Cuando `p_fecha = hoy` (99.9% de llamadas), `posteriores` devuelve 0 filas por índice `asientos_fecha_idx` en <0.2ms y la lectura total toma **~1–2 ms**.
2. **`public.catalogo_saldos(p_hasta date default current_date)`** *(misma firma exacta)*
   - Mismo patrón: lee de `public.cuenta_saldos` y resta solo `posteriores` (`a.fecha > coalesce(p_hasta, current_date)`). Misma fórmula según `c.naturaleza` (`debito` vs `credito`) y mismo filtro `<> 0`.
3. **`public.bancos_ingresos_gastos_mensual(p_meses int default 6, p_hasta date default current_date)`** *(nueva RPC)*
   - Devuelve `table (clave text, ingresos numeric, gastos numeric)` (ej. `'2026-12'`, `debitos`, `creditos`).
   - Lee directamente de `public.cuenta_saldos_mensuales m JOIN public.cuentas c ON c.id = m.cuenta_id` donde `c.es_caja_banco and c.activa and not m.es_transferencia and m.mes >= date_trunc('month', p_hasta) - ((p_meses - 1) || ' months')::interval and m.mes <= date_trunc('month', p_hasta)`.
   - **Nota de precisión si `p_hasta` no es fin de mes:** si existieran asientos con fecha `> p_hasta` dentro del mes actual, restarlos; así es 100% idéntico al comportamiento anterior.
   - Reemplaza ~120 viajes HTTP secuenciales por **1 llamada de ~2 ms**.
4. **`public.bancos_movimientos_pagina(p_cuenta_id uuid, p_desde date default null, p_hasta date default null, p_limit int default 20, p_offset int default 0)`** *(nueva RPC)*
   - Paginación real en Postgres para `/dashboard/bancos/[id]`.
   - Orden determinístico del más reciente al más antiguo: `a.fecha desc, a.numero desc, l.id desc`.
   - **Cálculo exacto del saldo corrido sin leer todo el histórico ("100,000 - 10,000 = 90,000"):**
     - `v_saldo_cuenta`: saldo total de la cuenta desde `public.cuenta_saldos` (`debitos - creditos`, 1 fila = <1 ms).
     - `v_neto_posterior_hasta`: si `p_hasta` es pasado, suma de `(debito - credito)` de esa cuenta con `a.fecha > p_hasta` (0 si `p_hasta` es null o >= hoy).
     - `v_neto_antes_de_pagina`: suma de `(debito - credito)` de las primeras `p_offset` filas (las más recientes que están en páginas anteriores a la actual).
     - `v_saldo_inicio_pagina = v_saldo_cuenta - v_neto_posterior_hasta - v_neto_antes_de_pagina`.
     - Sobre las `p_limit` filas de la página (10, 20 o 40 filas), un window function `sum(l.debito - l.credito) over (order by a.fecha desc, a.numero desc, l.id desc rows between unbounded preceding and 1 preceding)` calcula el `saldo_posterior` exacto de cada fila de la página!
   - Devuelve también `total_filas bigint`, `tiene_movimientos boolean`, `saldo_actual numeric` para que `PanelMovimientos` pinte el paginador real por URL (`?pagina=1&tamano=10&desde=...&hasta=...`) sin bajar miles de filas al navegador.
   - Índice de apoyo recomendado:
     ```sql
     create index if not exists asiento_lineas_cuenta_asiento_idx
       on public.asiento_lineas (cuenta_id, asiento_id);
     ```

#### Ola 2 (migración `20261202XXXXXX_perf_inicio_y_torre_control.sql`)

5. **`public.dashboard_widgets_flujo_gastos(p_desde date, p_hasta date)`** *(nueva RPC)*
   - Devuelve `jsonb` con `{ flujo: { puntos, totalIngresos, totalEgresos, variacionIngresos, variacionEgresos }, gastos: { items, total } }` con exactamente la misma semántica y redondeo en centavos/pesos que `src/lib/inicio/calculos.ts` (`agruparFlujo` y `agruparGastos`, excluyendo `origen_tipo = 'transferencia'`, comparando con `periodoAnterior`).
   - 1 sola pasada en Postgres por índice `asientos_fecha_idx` + `asiento_lineas_asiento_cuenta_idx` (~15–40 ms) en vez de decenas de lotes HTTP secuenciales.
6. **`public.dashboard_top_ventas(p_desde date, p_hasta date)`** *(nueva RPC)*
   - Devuelve `jsonb` con `{ productos: TopProducto[5], clientes: TopCliente[5] }` exactamente con las mismas reglas de `agruparTopProductos` y `agruparTopClientes` (facturas `estado <> 'anulada'`, totales con impuestos incluidos, top 5 ordenados por total desc).
   - Devuelve **10 objetos** en ~15–30 ms en vez de bajar miles de facturas y líneas a Vercel.
7. **`public.inventario_torre_control_agregados(p_fecha_desde date, p_fecha_corte date)`** *(nueva RPC)*
   - Reemplaza `cargarVentasPeriodo()` y `cargarComprasPeriodo()` en `src/lib/inventario/torre-control-consultas.ts`.
   - Agrega en Postgres por `(producto_id, fecha)` las ventas (`sum(cantidad * coalesce(nullif(factor_base,0),1))`, `sum(subtotal)`, `sum(costo_unitario * cantidad)`) y devuelve solo las filas agregadas + las compras necesarias para último costo/variación (o top últimas compras por producto con `row_number() over (partition by producto_id order by fecha desc, creado_en desc, orden desc)`), reduciendo el tráfico en ~90–95% y eliminando las docenas de lotes HTTP.
   - *Verificación obligatoria:* comparar el `TorreControl` calculado con el antiguo vs el nuevo sobre datos de prueba para asegurar 100% paridad numérica.

---

## 3. Mapa de Olas, Agentes y Ownership (cero conflictos)

### Resumen de dotación de agentes

- **Total de agentes Workers (implementación en worktree):** **5 workers** repartidos en **2 Olas** (máximo 3 corriendo a la vez; respeta el tope duro del VPS de 4 vCPUs / 15 GiB RAM).
- **Verifiers de ola (solo lectura, contexto fresco):** **2 Verifiers** (`SWE-2.1 Max`, `role: "review"`), uno por ola antes de hacer merge a `develop`.
- **Auditor pre-`main` (solo lectura, contexto fresco):** **1 Auditor** (`Gemini 4 Neon High`, `role: "review"`) antes de pedir autorización a Waldy para `main`.

> **Casting obligatorio (reglas globales de Waldy):**
> - Llamar `orchestrator_capabilities` 1 vez al inicio del hilo.
> - **Workers:** `{"providerInstanceId":"acpRegistry_devin","model":"swe-2-1-medium","options":{"thought_level":"max"}}` (`isolation: "worktree"`).
> - **Verifier de ola:** `{"providerInstanceId":"acpRegistry_devin","model":"swe-2-1-medium","options":{"thought_level":"max"}}` (`role: "review"`).
> - **Auditor pre-`main`:** `{"providerInstanceId":"antigravity","model":"gemini-4-neon","options":{"thought_level":"high"}}` (`role: "review"`).

### Secuencia exacta de Olas

```
OLA 1 (Motor de saldos + Bancos + Contabilidad)
 ├── Paso 1 (Secuencial): Worker 1A — SQL saldos pre-calculados + RPCs Bancos + pgTAP
 │     └── Verifier 1A → Merge a develop → (Opcional: regenerar tipos o verificar)
 └── Paso 2: Worker 1B — Backend/UI Bancos (gráfica + paginación real ficha banco)
       └── Verifier 1B → Merge a develop → pnpm build + preview + capturas + probar

OLA 2 (Inicio + Inventario Torre + POS) — 3 workers en PARALELO (archivos 100% disjuntos)
 ├── Worker 2A — SQL + TS Inicio/Dashboard (flujo, gastos, top ventas)
 ├── Worker 2B — SQL + TS Inventario Torre de control (agregados SQL)
 └── Worker 2C — POS carga ligera (contactos diferidos a IndexedDB + sin doble getTerminal)
       └── Nota SQL: Worker 2A y 2B crean migraciones con timestamps UTC distintos;
           NO tocan los mismos archivos TS ni las mismas funciones SQL.
       └── Verifier Ola 2 (revisa las 3 ramas) → Merge secuencial a develop →
           pgTAP local + typecheck + check + test + pnpm build + restart preview + capturas

CIERRE DE BLOQUE
 ├── Auditoría pre-main (Gemini 4 Neon High)
 ├── Actualizar HANDOFF.md + podar worktrees
 └── Reporte seco a Waldy pidiendo aprobación explícita para:
     (a) aplicar migraciones en Supabase producción (`supabase db push`)
     (b) correr `select * from public.verificar_integridad_saldos();` (debe dar 0 filas)
     (c) merge a `main` y deploy en Vercel + re-auditoría de tiempos reales.
```

> **Por qué Worker 1A va antes que Worker 1B:** `1B` consume las firmas exactas de las RPCs `bancos_ingresos_gastos_mensual` y `bancos_movimientos_pagina` creadas por `1A`. Separarlos en Paso 1 → Paso 2 garantiza cero desajuste de contratos y 100% de tests pasando.

---

## 4. Briefs listos para delegar (copiar y adaptar timestamp)

### Worker 1A — Motor de saldos pre-calculados + RPCs de Bancos (SQL + pgTAP)

- **Role:** `SQL Performance & Ledger Engineer`
- **Isolation:** `worktree`
- **Archivos en ownership (lista cerrada):**
  - `supabase/migrations/<TIMESTAMP_UTC>_saldos_precalculados_y_bancos_perf.sql` *(nuevo; generar timestamp UTC real con `date -u +%Y%m%d%H%M%S`)*
  - `supabase/tests/saldos_precalculados.sql` *(nuevo — suite pgTAP completa)*
  - `docs/contrato-db.md` *(documentar brevemente las nuevas tablas y RPCs si corresponde)*
- **NO tocar:** archivos bajo `src/`, `package.json`, migraciones ya existentes.
- **Requisitos exactos:**
  1. Leer `.agents/skills/motor-contable/SKILL.md`, `.agents/skills/supabase-migraciones/SKILL.md` y la skill `supabase-postgres-best-practices`.
  2. Crear tablas `public.cuenta_saldos` y `public.cuenta_saldos_mensuales` con RLS (`select` solo a `authenticated` con `(select public.rol_actual()) is not null`; sin permisos de escritura directa a clientes).
  3. Crear triggers statement-level (`AFTER INSERT`, `AFTER UPDATE`, `AFTER DELETE` con transition tables) en `public.asiento_lineas` y trigger `AFTER UPDATE OF fecha, origen_tipo` (y `BEFORE DELETE` si se borra un asiento) en `public.asientos`, actualizando ambas tablas con `ORDER BY cuenta_id[, mes, es_transferencia]` para prevenir deadlocks.
  4. Incluir backfill inicial idempotente en la misma migración.
  5. Crear `public.verificar_integridad_saldos()` (solo `authenticated`, devuelve 0 filas si todo cuadra al centavo contra `asiento_lineas`).
  6. Actualizar `public.saldos_caja_banco(p_fecha date default current_date)` y `public.catalogo_saldos(p_hasta date default current_date)` para leer desde `public.cuenta_saldos` restando solo líneas con `a.fecha > corte` (preservando firma, orden, filtro `c.activa`, `security invoker` y exactitud histórica).
  7. Crear `public.bancos_ingresos_gastos_mensual(p_meses int default 6, p_hasta date default current_date)` leyendo desde `public.cuenta_saldos_mensuales` (cuentas `es_caja_banco and activa`, `not es_transferencia`, descontando movimientos `> p_hasta` del último mes si los hubiera).
  8. Crear `public.bancos_movimientos_pagina(p_cuenta_id uuid, p_desde date default null, p_hasta date default null, p_limit int default 20, p_offset int default 0)` + índice `asiento_lineas_cuenta_asiento_idx (cuenta_id, asiento_id)`, devolviendo la página ordenada por `fecha desc, numero desc, linea_id desc` con `saldo_posterior` calculado hacia atrás desde `cuenta_saldos`, más `total_filas`, `saldo_actual`, `tiene_movimientos`.
  9. Escribir pruebas pgTAP exhaustivas en `supabase/tests/saldos_precalculados.sql` cubriendo: backfill, creación de factura + pago, anulación, transferencia (excluida de `bancos_ingresos_gastos_mensual`), asiento manual, `UPDATE` y `DELETE` directo en `asiento_lineas` (simulando recosteo), cambio de `fecha` y `origen_tipo` en `asientos`, corte histórico en `saldos_caja_banco` y `catalogo_saldos`, paginación + saldo corrido exacto en `bancos_movimientos_pagina` (páginas 1 y 2 + filtro `desde`/`hasta`), RLS (anon bloqueado, authenticated solo lectura) y `verificar_integridad_saldos()` devolviendo 0 filas.
  10. Correr `bash scripts/pgtap-local.sh` y entregar la salida real completa de las últimas líneas. Nunca aplicar contra el remoto.

---

### Worker 1B — Bancos y ficha de cuenta con RPCs y paginación real (TS + UI)

- **Role:** `Bancos Performance Engineer`
- **Isolation:** `worktree` *(creado DESPUÉS de integrar Worker 1A en `develop`)*
- **Archivos en ownership (lista cerrada):**
  - `src/lib/bancos/consultas.ts`
  - `src/lib/bancos/consultas.test.ts`
  - `src/lib/bancos/movimientos.ts` *(solo si necesita ajustar helper de enriquecimiento sin romper `calcularMovimientosBanco` ni sus tests)*
  - `src/lib/bancos/movimientos.test.ts` *(si se toca `movimientos.ts`)*
  - `src/app/(main)/dashboard/bancos/[id]/page.tsx`
  - `src/app/(main)/dashboard/bancos/[id]/_components/panel-movimientos.tsx`
  - `src/lib/supabase/types.ts` *(solo si se actualiza la declaración de tipos de las nuevas RPCs sin editar otros tipos a mano — preferir `pnpm db:types` si aplica en local o tipado explícito limpio sin `as any` ni extraer `supabase.rpc`)*
- **NO tocar:** `supabase/migrations/`, `package.json`, `src/app/globals.css`, `src/components/listas/tabla-lista.tsx`.
- **Requisitos exactos:**
  1. En `src/lib/bancos/consultas.ts`, reemplazar el cuerpo de `getIngresosGastosMensual()` para que llame **directamente** `cliente.rpc("bancos_ingresos_gastos_mensual", { p_meses: 6, p_hasta: hoy })` (recordar candado: `supabase.rpc` siempre directo, nunca extraído a variable). Mantener exactamente el mismo formato `PuntoIngresosGastos[]` (6 meses en orden cronológico, meses sin movimiento en 0).
  2. Migrar `getDetalleCuentaBanco(id, { desde, hasta, pagina, tamano })` para usar `cliente.rpc("bancos_movimientos_pagina", ...)` y **enriquecer documentos, contrapartidas, contactos y estado de conciliación ÚNICAMENTE para las 10–40 filas de la página actual** (eliminar el escaneo total histórico en la ficha de banco). Mantener `cargarLineasCuenta` solo si lo usan las conciliaciones bancarias (`src/lib/bancos/conciliaciones.ts`) — verificar con `grep` antes de tocarlo!
  3. Actualizar `src/app/(main)/dashboard/bancos/[id]/page.tsx` y `panel-movimientos.tsx` para aceptar `pagina` y `tamano` en `searchParams` (default `pagina=1`, `tamano=10`, conservando `desde`, `hasta`, `asiento` al cambiar de página o tamaño) y usar paginación en servidor preservando exactamente el diseño visual de Alegra.
  4. Actualizar el candado en `src/lib/bancos/consultas.test.ts`: ahora debe exigir que `getIngresosGastosMensual` use `rpc("bancos_ingresos_gastos_mensual")` y que **prohíba** `paginarConsulta` y `consultarEnLotes` dentro de `getIngresosGastosMensual` y `getDetalleCuentaBanco`.
  5. Verificar con `pnpm typecheck`, `pnpm check`, `pnpm test` y capturas claro/oscuro/móvil de `/dashboard/bancos` y `/dashboard/bancos/<id>` si se ajustó UI.

---

### Worker 2A — Inicio / Dashboard sin lotes HTTP (SQL + TS)

- **Role:** `Dashboard Performance Engineer`
- **Isolation:** `worktree` *(Ola 2, en paralelo con 2B y 2C)*
- **Archivos en ownership (lista cerrada):**
  - `supabase/migrations/<TIMESTAMP_UTC>_perf_inicio_widgets_rpc.sql` *(nuevo)*
  - `supabase/tests/perf_inicio_widgets.sql` *(nuevo — pgTAP)*
  - `src/lib/inicio/consultas.ts`
  - `src/lib/inicio/consultas.test.ts` *(nuevo o existente)*
- **NO tocar:** `src/lib/inicio/calculos.ts` (salvo exportar tipos si hace falta; mantener sus tests verdes), `src/app/(main)/dashboard/page.tsx`, `src/app/(main)/dashboard/_components/inicio/*` (el contrato de `RespuestaWidgets` y `RespuestaTopVentas` permanece 100% idéntico!).
- **Requisitos exactos:**
  1. Crear RPC `public.dashboard_widgets_flujo_gastos(p_desde date, p_hasta date)` (`stable`, `security invoker`, `set search_path = ''`, grant solo a `authenticated`). Debe producir exactamente la misma estructura y cálculo que `agruparFlujo` + `agruparGastos` en `src/lib/inicio/calculos.ts` (excluyendo `origen_tipo = 'transferencia'`, comparando con el período inmediato anterior del mismo largo, top 5 cuentas de gasto por `debito - credito > 0`).
  2. Crear RPC `public.dashboard_top_ventas(p_desde date, p_hasta date)` (`stable`, `security invoker`, `set search_path = ''`, grant solo a `authenticated`). Debe producir exactamente la misma salida que `agruparTopProductos` + `agruparTopClientes` (facturas `estado <> 'anulada'`, top 5 productos y top 5 clientes por total con impuestos).
  3. Actualizar `obtenerDatosWidgets()` y `obtenerTopVentas()` en `src/lib/inicio/consultas.ts` para invocar directamente esas 2 RPCs y eliminar `paginarConsulta` / `consultarEnLotes` de ese archivo.
  4. Agregar candado en `src/lib/inicio/consultas.test.ts` prohibiendo `paginarConsulta` y `consultarEnLotes` en `src/lib/inicio/consultas.ts`.
  5. Verificar `bash scripts/pgtap-local.sh`, `pnpm typecheck`, `pnpm check`, `pnpm test`.

---

### Worker 2B — Inventario Torre de Control agregada en SQL (SQL + TS)

- **Role:** `Inventory Performance Engineer`
- **Isolation:** `worktree` *(Ola 2, en paralelo con 2A y 2C — coordinar timestamp UTC con 2A para no colisionar)*
- **Archivos en ownership (lista cerrada):**
  - `supabase/migrations/<TIMESTAMP_UTC>_perf_inventario_torre_rpc.sql` *(nuevo — asegurarse que el timestamp sea distinto al de 2A)*
  - `supabase/tests/perf_inventario_torre.sql` *(nuevo — pgTAP)*
  - `src/lib/inventario/torre-control-consultas.ts`
  - `src/lib/inventario/torre-control-consultas.test.ts` *(nuevo o existente)*
- **NO tocar:** `src/app/(main)/dashboard/inventario/_components/*`, `package.json`.
- **Requisitos exactos:**
  1. Leer `src/lib/inventario/torre-control.ts` completo para verificar exactamente qué campos de `ventas` y `compras` consume `calcularTorreControl()`.
  2. Crear RPC `public.inventario_torre_control_agregados(p_fecha_desde date, p_fecha_corte date)` (`stable`, `security invoker`, `set search_path = ''`, grant solo a `authenticated`) que agregue en Postgres las ventas diarias por `(producto_id, fecha)` (en lugar de devolver línea por línea cada factura) y las compras agregadas/últimas compras relevantes por producto, eliminando los bucles de `consultarEnLotes` / `ejecutarConConcurrencia` sobre `factura_lineas` y `facturas_proveedor_lineas`.
  3. Actualizar `src/lib/inventario/torre-control-consultas.ts` para usar la RPC manteniendo 100% idéntico el objeto `TorreControl` devuelto a la UI.
  4. Agregar test de paridad (mismo resultado contra `calcularTorreControl`) + candado prohibiendo bajar `factura_lineas` en lotes desde `torre-control-consultas.ts`.
  5. Verificar `bash scripts/pgtap-local.sh`, `pnpm typecheck`, `pnpm check`, `pnpm test`.

---

### Worker 2C — POS carga inicial ligera sin romper offline (Next.js + IndexedDB)

- **Role:** `POS Startup Performance Engineer`
- **Isolation:** `worktree` *(Ola 2, en paralelo con 2A y 2B)*
- **Archivos en ownership (lista cerrada):**
  - `src/app/(pos)/pos/page.tsx`
  - `src/app/(pos)/pos/_components/vender/vender-pos.tsx`
  - `src/lib/pos/acciones.ts` *(o crear `src/lib/pos/contactos-sync.ts` / action liviana para sincronizar contactos en segundo plano)*
  - `src/lib/pos/consultas.ts` *(agregar `getContactoClientePorId` / lista mínima para SSR sin romper `getContactosClientes` usado en otros módulos)*
  - Tests nuevos/actualizados del flujo POS en `src/lib/pos/`
- **NO tocar:** `src/lib/facturacion/consultas.ts` (otros módulos pueden usar `getContactosClientes`), `supabase/migrations/`, `package.json`.
- **Requisitos exactos:**
  1. En `src/app/(pos)/pos/page.tsx`:
     - Pasar `almacen_id: terminal.almacen_id` y `lista_precio_id: terminal.lista_precio_defecto_id ?? undefined` directamente a `getProductosPOS(...)` para evitar la consulta redundante de `getTerminal()`.
     - Reemplazar `getContactosClientes()` (que baja 3,067 filas secuenciales en SSR) por una lectura puntual de **1–2 contactos iniciales** (`consumidorFinalId` y `terminal.contacto_defecto_id`).
  2. En `src/app/(pos)/pos/_components/vender/vender-pos.tsx`:
     - Mantener el arranque instantáneo con el contacto por defecto + hidratación inmediata desde IndexedDB (`leerOffline<ContactoResumen[]>("contactos", ambito)`).
     - Disparar en segundo plano (después del primer render, sin bloquear la pantalla ni la venta) una sincronización de la lista completa de clientes activos para actualizar estado + IndexedDB, preservando cualquier contacto creado offline pendiente de subir.
     - Asegurar que el selector de clientes funciona de inmediato con Consumidor Final y con los contactos en IndexedDB aunque el usuario esté offline o la sincronización en segundo plano aún no haya terminado.
  3. Verificar `pnpm typecheck`, `pnpm check`, `pnpm test` y probar carga visual/captura de `/pos` sin errores de consola.

---

## 5. Gate obligatorio de verificación (Verifier + Auditoría pre-`main`)

### Checklist del Verifier de Ola (`SWE-2.1 Max`, `role: "review"`, contexto fresco)
Antes de hacer `git merge` de **cualquier** rama a `develop`, el Verifier debe comprobar (siguiendo `.agents/agents/verifier.md`):
1. `git diff develop...<rama> --stat` → **solo archivos de ownership** del track.
2. **Cero** cambios no pedidos en `package.json`, `pnpm-lock.yaml`, `AGENTS.md`, `globals.css`, ni migraciones previas.
3. **Seguridad y RLS:** toda tabla nueva tiene `enable row level security` + `revoke all from anon, authenticated` + política `select` con `(select public.rol_actual()) is not null`. Toda RPC tiene `set search_path = ''` y `grant execute ... to authenticated`.
4. **Doble partida y anti-deadlock:** triggers cubren `INSERT`, `UPDATE`, `DELETE` en `asiento_lineas` y `UPDATE OF fecha, origen_tipo` en `asientos`; updates a tablas de saldos van en `ORDER BY` determinístico; `verificar_integridad_saldos()` da 0 filas.
5. **Re-ejecutar comandos reales** y pegar últimas líneas:
   - `bash scripts/pgtap-local.sh` (tracks con SQL)
   - `pnpm typecheck`
   - `pnpm check`
   - `pnpm test`
6. Veredicto explícito **`[accepted]`** o **`[rejected]`** con `archivo:línea`.

### Despliegue al Preview del VPS (`develop`) tras cada Ola
```bash
pnpm build
systemctl restart medoxigas-preview
curl -sfI http://127.0.0.1:3010/login | head -n 5
pnpm captura --ruta /dashboard/bancos --salida /root/referencias/capturas-terminadas/2026-12-02-perf-bancos --base http://localhost:3010
```

### Checklist irreversible (SOLO con orden explícita de Waldy)
1. Pasar **Auditoría pre-`main`** con `Gemini 4 Neon High` (`role: "review"`).
2. Pedir OK explícito a Waldy antes de:
   - Aplicar las migraciones nuevas a Supabase producción (`set -a && . /root/.supabase.env && set +a && supabase db push` — **nunca** correrlo sin luz verde de Waldy).
   - Verificar en producción (solo lectura) que `select * from public.verificar_integridad_saldos();` devuelve **0 filas**.
   - Hacer merge a `main` y push para deploy en Vercel.
3. Medir tiempos reales de nuevo en `ferreteria.medoxigas.com` (Bancos, Ficha de Banco, Inicio, Contabilidad, Inventario, POS) y entregar comparativa antes vs después.

---

## 6. Extra de infraestructura (0 código, validar con Waldy)
- Verificar en **Vercel → Project Settings → Functions → Function Region** que esté en región cercana a Supabase `ca-central-1` (ej. `iad1` Washington D.C. o `cle1` Cleveland), nunca en Europa/Oeste.
- Verificar en **Supabase Dashboard** el plan/recursos de `ljfdhrnvlsfaweuvnqxz` (CPU/RAM) solo si después de aplicar Olas 1 y 2 quedara algún pico de latencia.
