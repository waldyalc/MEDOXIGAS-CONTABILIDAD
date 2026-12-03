# Auditoría pre-`main` — Release POS, Tickets 80 mm, Firma QZ, Login y Guardias e-CF

- **Fecha:** 2026-12-03
- **Veredicto:** `[accepted]`
- **Rango auditado:** `origin/main...571e4b6a` (`204ac3b1964fb06073f8b434d375f9f17354f961` → `571e4b6a7b66084d6a94e3ca2fec6ae37bd71d9e`, 96 archivos, +9031 / -1497 líneas)
- **Repositorio:** `/root/OXYMAT-FERRETERIA-ERP` (árbol limpio, auditoría en modo solo lectura)
- **Auditor:** Gemini 4 Neon (High) — rol Auditor pre-`main`

---

## 1. Resumen ejecutivo por bloque de la checklist

### 1.1 Diff completo y secretos — **OK**
- No hay llaves privadas, archivos `.env*`, tokens, `service_role`, exports crudos de `/root/alegra-refs/` ni color teal de Alegra (`#00b19d`) en ningún commit del rango `origin/main..571e4b6a`.
- Las únicas menciones a `BEGIN PRIVATE KEY` en el diff corresponden a validaciones de formato y fixtures sintéticos en `src/lib/pos/qz-firma.ts:35`, `scripts/qz/verificar-firma-qz.mjs:39` y `src/app/api/qz/certificado/route.test.ts:40`.
- `public/qz-caja/` contiene únicamente `override.crt` e `instalar-certificado-qz.bat` (verificado con `file`: DOS batch file con terminadores CRLF, asegurado por `.gitattributes:13`).
- `public/qz-caja/override.crt` verificado con `openssl x509`: es exclusivamente un certificado público X.509 (`BEGIN CERTIFICATE`, `O=OXYMAT, SRL, OU=POS, CN=OXYMAT Ferreteria POS`, vigencia `Dec 3 14:29:34 2026 GMT` → `Nov 30 14:29:34 2036 GMT`, SHA-256 `52:11:75:9D:FB:36:78:C2:30:6C:CB:33:05:E2:C9:CC:4F:60:89:D1:E7:71:0A:98:AC:58:80:28:DF:68:8E:83`), idéntico a `CERTIFICADO_QZ_PEM` en `src/lib/pos/qz-certificado.ts:15-39`.

### 1.2 Seguridad y rutas públicas (`proxy.ts` y `/api/qz/*`) — **OK**
- `src/lib/supabase/proxy.ts:46-50`: abre sin sesión únicamente `/api/qz/certificado` y `/qz-caja/`. `/api/qz/firmar` permanece protegida (redirige a `/login` con HTTP 307 sin sesión; verificado en `src/lib/supabase/proxy.test.ts:97-101`).
- `src/app/api/qz/certificado/route.ts:23-32`: `GET` público con `Cache-Control: no-store`; responde 404 si `!firmaQzDisponible()` para impedir certificados anunciados sin llave; cuando la llave existe devuelve solo el PEM público.
- `src/app/api/qz/firmar/route.ts:24-67`: `POST` con `Cache-Control: no-store`, valida JSON y tamaño de `solicitud` (string no vacío `<= 10_000` caracteres, líneas 8 y 37–46), exige sesión autenticada mediante `supabase.auth.getUser()` (líneas 48–55, devuelve 401 sin usuario) antes de invocar `firmarMensajeQz` (RSA-SHA512 en `src/lib/pos/qz-firma.ts:54-56`), y nunca expone la llave privada.
- **Hallazgo menor (no bloqueante, defensa en profundidad):** `src/app/api/qz/firmar/route.ts:25-55` comprueba `obtenerClavePrivadaQz()` (503) y valida el cuerpo JSON (400) antes de `supabase.auth.getUser()` (401). Dado que `proxy.ts` bloquea en middleware toda petición sin sesión a `/api/qz/firmar` y nunca se genera firma sin sesión, no es bloqueante; como mejora posterior conviene mover el chequeo de sesión al inicio de `POST`.

### 1.3 Migraciones SQL, contabilidad y RLS — **OK**
- Ninguna migración ya aplicada fue editada (`git diff --name-status -- supabase/` solo agrega 2 migraciones y 2 pruebas pgTAP).
- `supabase/migrations/20261202231634_pos_ventas_sin_vendedor.sql`:
  - Timestamp UTC válido, 100% aditiva/idempotente (`create or replace function`), `security definer`, `set search_path = ''` (líneas 8–12).
  - Conserva validación de rol (`admin`/`contador`, líneas 68–71), `revoke all ... from public, anon, authenticated` y `grant execute ... to authenticated` (líneas 626–627), y preserva intacto el motor contable de doble partida (`public.crear_factura` en líneas 279–291 y `public.registrar_pago_recibido` en líneas 432–439) y RLS.
  - Diff exacto contra `supabase/migrations/20261125121000_pos_rpc.sql:1502-2124`: el único cambio lógico es forzar `v_vendedor_id := null;` (líneas 161–162) ignorando `vendedor_id` del payload y `cotizaciones.vendedor_id` únicamente en ventas cobradas por POS.
  - **Observación menor (no bloqueante):** `supabase/migrations/20261202231634_pos_ventas_sin_vendedor.sql:211-214` mantiene un `if v_vendedor_id is not null` ahora inalcanzable; es inocuo.
- `supabase/migrations/20261203015825_secuencias_propiedad_columnas.sql`:
  - Timestamp UTC válido, 26 sentencias `alter sequence ... owned by ...` (líneas 12–63) 100% aditivas e idempotentes; no modifica filas ni el valor actual de ninguna secuencia.
  - **Observación menor (no bloqueante):** `supabase/tests/secuencias_propiedad_test.sql:43` cierra con `select * from finish();` sin `rollback;` explícito (inofensivo al ejecutar solo consultas `SELECT`).
- En pgTAP local (`bash scripts/pgtap-local.sh`) ambas migraciones aplican sin error; `pos_sin_vendedor_test.sql` pasó `6/6` y `secuencias_propiedad_test.sql` pasó `2/2` (además de `pos_test.sql` `91/91`, `pos_traslado_cierre_y_bancos_activos.sql` `58/58` y `ecf_dgii_test.sql` `64/64`).

### 1.4 Candado duro e-CF — **OK**
- `src/lib/ecf/candado-emision.test.ts` no fue modificado y pasó `6/6` tests.
- `ECF_EMISION_HABILITADA` continúa apagada/fail-closed por defecto.
- `src/app/(main)/dashboard/facturacion/page.tsx:91,106-117` condiciona el `<Suspense>`, skeleton y `<TarjetasEmisionContadas>` a `estaEmisionEcfHabilitada()`.
- `src/lib/facturacion/consultas.ts:224,257` retorna `{ sinEmision: 0, enProceso: 0 }` en `getResumenEmisionFacturas()` y lista vacía en `getFacturasLista()` cuando llega `?emision=` con emisión deshabilitada, sin afectar el listado regular ni `getFacturaVista()`.

### 1.5 Dependencias (`package.json`) — **OK**
- `dependencies`: `qz-tray@2.3.0` (`package.json:49`) — únicamente importada vía `import("qz-tray")` dinámico en cliente tras guardia `typeof window === "undefined"` (`src/lib/pos/impresion-directa.ts:198-204`), tipada en `src/types/qz-tray.d.ts`.
- `devDependencies`: `pdf-to-img@7.0.2` y `playwright@1.64.1` (`package.json:77-78`) — únicamente importadas en `.agents/skills/clonar-diseno-pdf/scripts/pdf_inspector.mjs:1-2`; cero referencias en `src/`.

### 1.6 Regresiones funcionales clave y reglas del proyecto — **OK**
- **Sin violaciones de candados en el diff `src/`:** cero `<select>`/`NativeSelect` en UI (solo un fixture DOM en test), cero `<input type="date">`, cero `as any`/`@ts-ignore`/`@ts-expect-error`, cero `supabase.rpc` extraído o casteado.
- **Rediseño `/login`:** `src/app/login/page.tsx:22-65` y `src/components/login-form.tsx:87-307` usan identidad OXYMAT (`/marca/logo-oxymat.png` + tokens `bg-primary`), sin textos internos ni marcas ajenas; selectores E2E/carga/captura actualizados a `"Iniciar sesión"`.
- **Gráfico de Inicio:** `src/app/(main)/dashboard/_components/inicio/grafico-ventas-resumen.tsx:64-97` añade `<XAxis dataKey="etiqueta" type="category" allowDuplicatedCategory={false} hide />`, `isAnimationActive={false}` y `dot={mostrarPuntoUnico}` con candado en `grafico-ventas-resumen.test.ts`.
- **Atajos POS (`+`/Enter/F8/F9):** máquina pura en `src/lib/pos/flujo-rapido.ts:29-525`, separando Enter (terminador de scanner con timeout 8 s y cancelación por abort/unmount) de `+` (aceptar producto o abrir cobro directo en efectivo con monto seleccionado), F8 (manual sin autoimpresión) y F9 (contado exacto + 2 copias QZ con candado síncrono `candadoF9Ref` en `vender-pos.tsx:117,361-416`). La venta nunca se bloquea si QZ falla y muestra fallback visible.
- **Tickets 80 mm (cierre y factura):** `src/components/pos/ticket-cierre-pos.tsx:16-80`, `src/components/pos/ticket-pos.tsx:70-386` y `src/lib/pos/impresion.ts:595-650` replican medidas/coordenadas Alegra e imprimen notas multilínea (`whitespace-pre-line`) y «ITBIS incluido» cuando aplica; validado con PDF real de 1 y 20 productos en `pnpm test:pdf`.

---

## 2. Riesgos conocidos, pasos manuales pre-`main` y puntos `not measured`

### Pasos obligatorios antes / durante el pase a `main`
1. **Aplicar las 2 migraciones en Supabase Producción (`ljfdhrnvlsfaweuvnqxz`) ANTES del merge a `main`:**
   - `supabase/migrations/20261202231634_pos_ventas_sin_vendedor.sql`
   - `supabase/migrations/20261203015825_secuencias_propiedad_columnas.sql`
   *(Ambas son 100% aditivas/idempotentes; sin embargo, producción debe recibirlas con OK explícito de Waldy antes de desplegar `main`.)*
2. **Variable `QZ_PRIVATE_KEY_B64` en Vercel Production:**
   - Requerida para activar la firma silenciosa QZ en `https://ferreteria.medoxigas.com` (runbook en `docs/despliegue-qz-cajas.md:93-120`).
   - Si no se configura aún en Vercel, la app degrada de forma segura: `GET /api/qz/certificado` devuelve `404` y el POS opera en modo anónimo (diálogos de QZ visibles) sin bloquear ventas.
3. **Provisioning físico en PCs de caja (pausado por Waldy):**
   - Requiere descargar `/qz-caja/override.crt` + `/qz-caja/instalar-certificado-qz.bat` y ejecutar como administrador según `docs/despliegue-qz-cajas.md:60-91`.

### Puntos `not measured` en esta auditoría
- `pnpm build`: **`not measured`** en esta corrida (no ejecutado para mantener el checkout `/root/OXYMAT-FERRETERIA-ERP` estrictamente en solo lectura y no sobreescribir `.next/` del servicio activo `medoxigas-preview.service`).
- `pnpm test:e2e`: **`not measured`** en esta corrida.
- Impresión física QZ Tray con impresora térmica 80/57 mm, diálogo confiable en Windows y permiso Chrome/Edge PNA/LNA: **`not measured`** (pendiente de caja real).
- Capturas en disco de `/login` y del gráfico de Inicio en `/root/referencias/capturas-terminadas/`: **`not measured`** (existen capturas de POS, cierre/factura 80 mm y ticket ERP en `/root/referencias/capturas-terminadas/2026-12-03-*`, pero no de `/login` ni `/dashboard` de este bloque).
- Baseline pgTAP preexistente: `kardex_recosteo_test.sql` falla en asserts 41/56/60 (fallo heredado previo a `origin/main...571e4b6a`, ya documentado en `HANDOFF.md:30` y ajeno a las migraciones auditadas).

---

## 3. Verificación real en terminal (últimas 10 líneas reales por comando)

### `pnpm typecheck` (exit code 0)
```text
> oxymat-ferreteria-erp@0.1.0 typecheck /root/OXYMAT-FERRETERIA-ERP
> tsc --noEmit
```

### `pnpm check` (exit code 0 — 0 errores; 172 warnings y 38 infos preexistentes)
```text
    152     │ - ··const·textoPagina·=·await·page.locator("body").innerText();
        152 │ + ··const·textoPagina·=·await·page.locator("body").textContent();
    153 153 │     const coincidencia = /Mostrando\s+\d+\s*[–-]\s*\d+\s+de\s+([\d.,]+)/.exec(textoPagina);
    154 154 │   
  

The number of diagnostics exceeds the limit allowed. Use --max-diagnostics to increase it.
Diagnostics not shown: 190.
Checked 1411 files in 3s. No fixes applied.
Found 172 warnings.
Found 38 infos.
```

### `pnpm vitest run src/lib/ecf/candado-emision.test.ts src/lib/supabase/proxy.test.ts src/app/api/qz src/lib/pos/qz-firma.test.ts src/lib/pos/qz-certificado.test.ts src/components/login-form.test.tsx src/lib/facturacion/consultas-emision.test.ts src/lib/facturacion/resumen-emision-ui.test.ts` (exit code 0)
```text
 ✓ src/app/api/qz/certificado/route.test.ts (3 tests) 11ms
 ✓ src/lib/facturacion/resumen-emision-ui.test.ts (4 tests) 6ms
 ✓ src/lib/pos/qz-certificado.test.ts (2 tests) 4ms

 Test Files  9 passed (9)
      Tests  47 passed (47)
   Start at  16:11:03
   Duration  1.09s (import 59%, tests 24%, transform 15%, worker 2%)

    Isolate  9 workers spawned · ~137ms startup each (spawn + environment, per file)
             at least ~273ms faster with isolate: false — reuses workers across files instead of one per file
```

### `pnpm test` (suite unitaria completa — exit code 0)
```text
 ✓ src/lib/reportes/ventas/v3/parametros.test.ts (5 tests) 6ms

 Test Files  265 passed | 1 skipped (266)
      Tests  2510 passed | 3 skipped (2513)
   Start at  16:11:44
   Duration  49.02s (import 69%, tests 23%, environment 3%, transform 3%, worker 1%)

     Import  670 modules were evaluated 1178 times · 74.12s total, 69% of tracked time
             ~5.68s faster with isolate: false — shared modules are evaluated once per worker instead of once per file
             learn more: https://vitest.dev/guide/improving-performance#test-isolation
```

### `pnpm test:pdf` (tickets térmicos 80 mm — exit code 0)
```text
 ✓ src/lib/pos/ticket-pdf.test.tsx (2 tests) 2413ms
   ✓ MSG-22: genera cuatro PDFs reales con tipografía exacta y papel térmico 1597ms
   ✓ la factura POS copia las coordenadas de Alegra y 20 productos no rompen el PDF 814ms

 Test Files  1 passed (1)
      Tests  2 passed (2)
   Start at  16:12:49
   Duration  3.23s (tests 78%, import 20%, transform 2%)
```

### `bash scripts/pgtap-local.sh` (todas las migraciones aplicadas sin error; exit code 1 solo por baseline preexistente `kardex_recosteo_test.sql` 41/56/60)
```text
   pos_sin_vendedor_test.sql: 6 ok, 0 fallidos (psql=0)
   pos_sync_operacion_test.sql: 31 ok, 0 fallidos (psql=0)
   pos_tablas_test.sql: 40 ok, 0 fallidos (psql=0)
   pos_test.sql: 91 ok, 0 fallidos (psql=0)
   pos_traslado_cierre_y_bancos_activos.sql: 58 ok, 0 fallidos (psql=0)
   producto_campos_alegra_test.sql: 27 ok, 0 fallidos (psql=0)
   reportes_libros_test.sql: 17 ok, 0 fallidos (psql=0)
   retenciones_test.sql: 27 ok, 0 fallidos (psql=0)
   saldos_caja_banco_test.sql: 5 ok, 0 fallidos (psql=0)
   saldos_iniciales_test.sql: 24 ok, 0 fallidos (psql=0)
   saldos_precalculados.sql: 58 ok, 0 fallidos (psql=0)
   secuencias_propiedad_test.sql: 2 ok, 0 fallidos (psql=0)
   tipos_entrada_diario_test.sql: 16 ok, 0 fallidos (psql=0)
Hay pruebas fallidas.
```
