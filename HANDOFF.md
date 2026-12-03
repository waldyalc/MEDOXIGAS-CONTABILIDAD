# Handoff — OXYMAT Ferretería ERP

> **Archivo vivo y compacto** (máx. ~100 líneas; solo bloque activo y estado actual).
> Histórico anterior al 26-11-2026 archivado en [docs/handoff-archivo/2026-11-26-historico.md](docs/handoff-archivo/2026-11-26-historico.md).
> Bitácora maestra DGII (Obsidian): [docs/bitacora-ecf-dgii.md](docs/bitacora-ecf-dgii.md) (copia fuera del repo en `/root/referencias/ecf-oxymat/BITACORA-ECF-DGII-OBSIDIAN.md`).
> Guía operativa Pasos 7–15: [docs/investigaciones/dgii-pasos-7-15.md](docs/investigaciones/dgii-pasos-7-15.md).

## Estado del repo y entornos (02-12-2026)

- **Repositorio activo:** `waldyalc/OXYMAT-FERRETERIA-ERP` (respaldo privado en `waldyalc/MEDOXIGAS-CONTABILIDAD-BACKUP` hasta `3dd86d2`).
- **Producción (`main` / Vercel):** `https://ferreteria.medoxigas.com` (y `https://medoxigas-contabilidad.vercel.app`) con Supabase **`MEDOXIGAS-CONTABILIDAD`** (`ljfdhrnvlsfaweuvnqxz`, `ca-central-1`). Aún en `3dd86d2` — **nada sube a `main` sin auditoría pre-`main` (`Gemini 4 Neon High`) + OK explícito de Waldy**. Migraciones de producción al día hasta `20261202142419_pos_apertura_traslado_turno.sql` y `src/lib/supabase/types.ts` sincronizado.
- **Pruebas / preview único del VPS (`develop`):** `https://medoxigas-agentes.tail25e53a.ts.net` (`medoxigas-preview.service`, puerto `3010`, `/root/OXYMAT-FERRETERIA-ERP`) con Supabase **`OXYMAT-PRUEBAS`** (`xjwxnuwrjwymufvijbeg`, `us-east-1`, organización `Nexo Contable` autorizada por Waldy). Todo desarrollo, POS, capturas y migraciones de `develop` van solo contra este proyecto.
- **Re-clonado Producción → Pruebas:** `node scripts/clonar-prod-a-pruebas.mjs --confirm` (lee producción en modo solo lectura y escribe solo en `xjwxnuwrjwymufvijbeg`). Credenciales CLI separadas: `/root/.supabase-pruebas.env` para pruebas y `/root/.supabase.env` para producción (`chmod 600`; **nunca** pedir token por chat, commitearlas ni usar `/root/NEXO-CONTABLE/.env.local` ni el proyecto `qadkuyyysjwtbxbzgimn`). CLI Supabase **v3.5.0**.
- **Variables receptoras OXYMAT en Vercel Production:** configuradas como secretos de plataforma tras `ERR-015`. Nunca imprimir ni copiar valores.

## Bloque activo cerrado en `develop` (03-12-2026 — POS impresión y teclado)

- **HEAD `develop`:** `f74ff4de` (39 commits adelante de `origin/develop`; sin push). Preview reiniciado, servicio `active`, build limpio del commit exacto. Capturas finales del bloque original: `/root/referencias/capturas-terminadas/2026-12-03-cierre-ola2-atajos/` y `/root/referencias/capturas-terminadas/2026-12-03-pos-flujo-rapido-final/`; corrección posterior: `/root/referencias/capturas-terminadas/2026-12-03-pos-sin-autofocus.png` y `2026-12-03-pos-tecla-mas-checkout.png`.
- **Integrado (cada track con Verifier `[accepted]`):**
  1. Resumen e-CF oculto en Facturación mientras emisión está apagada (`43d87c9`).
  2. POS sin Vendedor (`3e626c1`): UI sin selector; `pos_completar_venta` fuerza `vendedor_id = null` en POS/cotización/offline; pgTAP nuevo `pos_sin_vendedor_test.sql` 6/6.
  3. Spike QZ Tray (`bcba962`): `src/lib/pos/impresion-directa.ts` + `qz-tray@2.3.0` exacta; copias como trabajos secuenciales; doc `docs/investigaciones/qz-tray-pos.md` con Mixed Content/PNA.
  4. POS sin PDF Carta + ticket térmico 80 mm en Facturación ERP (`b8cfd2d9`): wrapper client `ticket-factura-erp.tsx`, código Carta/PDF POS eliminado, ERP conserva A4/`DocumentoPapel`.
  5. Atajos POS Enter/F8/F9 (`33bd7f62`): máquina pura `src/lib/pos/flujo-rapido.ts` — producto/código/scanner con prioridad sobre cobro; Enter baja catálogo→métodos→efectivo→cobrar→nueva venta; F8 manual sin autoimpresión; F9 cobra efectivo exacto sin checkout + 2 copias QZ; flujo Enter 1 copia; scanner serializado con timeout 8 s + abort + cleanup unmount; Enter exige efectivo suficiente (crédito/parcial solo por botón manual «Cobrar»); fallback QZ visible inline ligado por `ventaId` + toast global persistente; host offscreen persistente imprime la misma representación `TicketPos` (canal manual `ImpresionPos`/`window.print` intacto).
- **Validación post-merge:** `typecheck` rc=0, `check` rc=0, `test` 2450 passed/3 skipped, `test:pdf` verde, `build` rc=0.
- **Corrección posterior de Waldy integrada (`a13ea5fe`, `fe0b38ea`, `2815eae1`, `d2e12075`):** el buscador ya no autofocusa al entrar ni recupera foco tras clic en producto/cierre de modales; F2 enfoca, Escape vacío suelta; Enter queda reservado al terminador del scanner (incluye código alfanumérico exacto); la tecla `+` acepta producto/código o abre el flujo rápido (con la misma autoimpresión de 1 copia si queda efectivo exacto); F8/F9 siguen globales; error QZ indica revisar «Apps en este dispositivo»/«Acceso a la red local». Sonda live Playwright en preview: BODY sin foco inicial, F2 enfoca, Escape suelta, clic producto no roba foco, Enter no abre checkout, `+` abre checkout con total real. Actualización posterior: `+` abre directo en Efectivo con el exacto enfocado/seleccionado, escribirlo lo reemplaza y `+` cobra; sonda live cobró B0200018692 con 2000 (cambio RD$950) y mostró el fallback correcto porque el VPS no tiene QZ. Capturas `/root/referencias/capturas-terminadas/2026-12-03-pos-mas-efectivo.png` y `2026-12-03-pos-mas-cobrada.png`. Validación: `typecheck` rc=0, `check` rc=0 (warnings preexistentes), `test` 2466 passed/3 skipped, `build` rc=0 en copia limpia del commit.
- **Firma digital QZ implementada (`7d65b5df`, `4e56fe38`, `f74ff4de`):** los diálogos de QZ no se pueden recordar para peticiones anónimas (diseño intencional verificado en la fuente de QZ), así que se implementó la Opción A autofirmada aprobada por Waldy. Llave RSA 2048 en `QZ_PRIVATE_KEY_B64` (`.env.local` VPS + pendiente Vercel para `main`); certificado autofirmado OXYMAT válido hasta nov-2036 committed en `src/lib/pos/qz-certificado.ts` + `public/qz-caja/override.crt` (candado de sincronía). `GET /api/qz/certificado` público con compuerta 404-sin-llave; `POST /api/qz/firmar` exige sesión y nunca expone la llave; cliente cablea firma antes del websocket y degrada a anónimo sin romper la venta. Provisioning de caja: descargar `https://medoxigas-agentes.tail25e53a.ts.net/qz-caja/override.crt` + `instalar-certificado-qz.bat`, ejecutar el bat como administrador (copia a `C:\Program Files\QZ Tray\override.crt` y reinicia QZ), primer Allow+Remember a nombre de OXYMAT y luego silencioso. Verificación operativa: `node scripts/qz/verificar-firma-qz.mjs --http http://127.0.0.1:3010` OK en vivo (llave↔cert↔endpoint coinciden); endpoints vivos cert=200/override=200/bat=200/firmar-sin-sesión=307. Validación: `typecheck` rc=0, `check` rc=0, `test` 2491 passed/3 skipped/0 failed antes de que otro hilo empezara a editar `impresion.ts`/`ticket-pos.tsx` en el árbol compartido (1 fallo posterior `vista-previa-ticket` es de ese trabajo ajeno en curso, archivos disjuntos a este bloque). **Prueba real de Waldy (03-12):** cobró con el flujo `+` correcto pero el diálogo salió «anonymous» — el navegador no envió certificado (causa más probable: pestaña con JS anterior al deploy de firma; al retomar, `.bat` + Ctrl+F5 antes que cualquier hipótesis). **PAUSA DELIBERADA de Waldy:** provisioning físico de cajas y pase a producción quedan pendientes; runbook operativo completo en `docs/despliegue-qz-cajas.md` (checklist por caja, checklist Vercel con `QZ_PRIVATE_KEY_B64`, decisiones de compra de térmicas y opción premium QZ, troubleshooting). No hacer deploy ni provisioning sin orden de Waldy.
- **Pendiente fuera de este flujo:**
  - Migración `supabase/migrations/20261202231634_pos_ventas_sin_vendedor.sql` existe solo local: **NO aplicada a `OXYMAT-PRUEBAS` ni a producción**; hasta aplicarla el RPC remoto sigue en versión vieja.
  - pgTAP completo mantiene baseline rojo preexistente `kardex_recosteo_test.sql` (tests 41/56/60, reproducido en commit base).
  - QZ físico `not measured`: impresora real, certificado TLS, permiso LNA/Private Network Access, corte y fidelidad 57/80 mm en PC de caja. No se instaló QZ Tray en PCs ni se compró licencia/certificado.

## Bloque cerrado antes (02-12-2026 — Optimización de rendimiento)

- **HEAD `develop`:** `575a5b9` (29 commits adelante de `origin/develop`; sin push). Olas 1 y 2 del plan `docs/planes/2026-12-02-optimizacion-rendimiento-erp.md` integradas con Verifier `[accepted]`.
- **Ola 1:** saldos precalculados (`cuenta_saldos`/mensuales, triggers y backfill), RPCs Bancos y paginación real de servidor en ficha de banco.
- **Ola 2:** widgets de Inicio por RPC, Torre de Inventario agregada en SQL y POS con SSR ligero (1–2 contactos) + sincronización de clientes en segundo plano preservando IndexedDB/offline.
- **Validación integrada:** `typecheck` rc=0, `check` rc=0 (171 warnings preexistentes), `test` 2353 passed/3 skipped, `build` rc=0. pgTAP nuevas verdes: `saldos_precalculados` 58/58, `perf_inicio_widgets` 24/24, `perf_inventario_torre` 16/16. La suite pgTAP completa sigue fallando solo por baseline preexistente `kardex_recosteo_test.sql` tests 41/56/60, reproducido en base.
- **Preview:** reiniciado y HTTP 200. Capturas finales claro/oscuro/móvil sin errores en `/root/referencias/capturas-terminadas/2026-12-02-perf-ola2-final/` para `/dashboard`, `/dashboard/inventario`, `/pos` y `/dashboard/bancos`.
- **Migraciones:** aplicadas y registradas solo en `OXYMAT-PRUEBAS`: `20261202185443`, `20261202205717`, `20261202205718`. Verificación solo lectura en producción: ninguna de esas 3 migraciones ni las 5 RPCs nuevas existe/registrada allí. Producción requiere auditoría pre-`main` + OK explícito de Waldy antes de aplicar/push.
- **Medición preview actual (3 pasadas, mediana, 02-12-2026):** HTML/DOM listo — Bancos lista 174/423 ms, ficha banco 110/590 ms, Inicio 77/348 ms, Inventario 105/736 ms, POS 8/130 ms. Referencia: medición local al preview OXYMAT-PRUEBAS, no sustituye la comparativa final antes/después en producción. Venta POS offline interactiva completa `not measured`; posible hydration mismatch preexistente en `/dashboard/bancos` (`TextoTruncado`/`Tooltip`) fuera de ownership.

## Bloque cerrado hoy (02-12-2026 — Olas 1 y 2 en `develop`)

1. **Marca OXYMAT:** logo oficial (`public/marca/logo-oxymat.png` + `empresa.logo_url`) y color `#ee6c22` en todo ERP/POS/PDF/exportaciones + candado `src/lib/marca-oxymat.test.ts`.
2. **POS unificado y ciclo de efectivo exacto (`RD$0.00` en reposo):**
   - `/pos/historial` unifica ventas POS y Contabilidad (ventana 15 días), descarga PDF carta (`src/lib/pos/factura-pdf.tsx`), pagos multifactura (`pago_recibido_aplicaciones`), catálogo alfabético y favoritos persistentes.
   - Migraciones aplicadas en producción: `20261202020948_pos_traslado_cierre_y_bancos_activos.sql` y `20261202142419_pos_apertura_traslado_turno.sql` (58/58 pgTAP POS en verde).
   - `Terminal SANDY URBAEZ`: cajón `1110` en **`RD$0.00`**, **Fondo de tesorería (apertura y cierre)** → `1111 José Bija` (`RD$78,840.00`), transferencias POS → `1112 LISTA NEGRA` (`RD$193,280.21`). `ZZCAPTURA Caja 1` desactivada.
3. **Bancos y cajas + Ficha de Banco copia exacta de Alegra:**
   - Solo 3 cuentas activas visibles (`1110` `RD$0.00`, `1111 José Bija` `RD$78,840.00`, `1112 LISTA NEGRA- FONDO DE TESORERIA JARDI ALCANTARA` `tipo_banco: banco` en `RD$193,280.21` con los 509 movimientos 2026 del Excel cargados).
   - `/dashboard/bancos/[id]` reimplementada con las 7 columnas exactas de Alegra (`Fecha`, `Tercero` con RNC, `Conciliado`, `Cuenta contable` con tooltip completo, `Estado`, `Valor` verde/rojo, `Acciones`), orden descendente y `Asiento contable` en el movimiento más reciente.
   - Dashboard «Productos más vendidos» corregido (espacio entre referencia y nombre, HALLAZGO-18).

## Próximo bloque sugerido (hilo nuevo limpio — Bloque B: Saneamiento datos Alegra)

0. **Cola POS acordada con Waldy (prioridad del próximo hilo):** (a) banco origen en transferencias POS — selector Popular/Banreservas/BHD como trazabilidad en `pagos_recibidos.banco_origen`, todo cae contablemente en la misma cuenta `1112 LISTA NEGRA` configurada en terminal (diseño acordado 03-12-2026); (b) venta por monto — Q0 migración SQL a 4 decimales (solo, alto riesgo) y Q1 tarjeta en «Más opciones» sobre el último producto agregado, monto final con ITBIS incluido (diseño aprobado 02-12-2026); (c) aplicar la migración pendiente `20261202231634_pos_ventas_sin_vendedor.sql` a `OXYMAT-PRUEBAS`.

Según `Auditoria-Ferreteria-vs-Alegra.md` (verificado contra BD real — **NO re-importar HALLAZGO-05/06**: ya existen `1,674` asientos `Ingreso Alegra` y `3,175` `Egreso Alegra` en `asientos`):
1. **Fiscal/crítico:** corregir las 4 facturas `E31` renumeradas como `B01` (HALLAZGO-07), arreglar `B0200018457` / `B0200018454` (HALLAZGO-08), importar 33 notas de crédito de venta (HALLAZGO-03) y 150 facturas anuladas (HALLAZGO-04).
2. **Operación POS/Inventario:** poblar `producto_precios` (HALLAZGO-11), `categorias_productos` (HALLAZGO-13), ~313 imágenes faltantes (HALLAZGO-12), 35 cotizaciones (HALLAZGO-09), costos promedio en `0` (HALLAZGO-14) y `contacto_id` faltante en asientos `Ingreso/Egreso Alegra`.
3. **Opcional (requiere OK de Waldy):** borrado físico de `ZZCAPTURA Caja 1` y las 5 cuentas bancarias vacías sin movimientos (`1102`, `1106`, `1109`, `1120`, `1122`), y auditoría pre-`main` (`Gemini 4 Neon High`) para pasar `develop` → `main`.

## Estado e-CF OXYMAT SRL (`131488791`) — cerrado en pausa deliberada

1. **Pasos 1–12 DGII aprobados y verificados en `CerteCF`:** postulación, datos e-CF, ACECF, simulación e-CF, Representación Impresa, recepción e-CF, aprobación comercial y URLs de producción.
2. **Pasos 8–9:** aprobados tras `ERR-015` (certificado receptor ausente en Vercel) y redeploy `dpl_GnQ5Mpw2WWbePPokETBZ6zcmzztd`; sonda E2E con `<ARECF>` firmado en verde.
3. **Pasos 10–11:** aprobados tras `ERR-016` (rutas DGII sensibles a capitalización) con `0a6058f` en `main`, 5 tests en `src/lib/supabase/proxy.test.ts`, deploy `dpl_BfubQZSXPTB8QiFV8cm9GWMnpw` y sonda capitalizada en verde.
4. **Paso 12:** URLs de servicios de producción confirmadas (`ferreteria.medoxigas.com/api/ecf/131488791`).
5. **Pausa antes de Pasos 13–15:** completar esos pasos formaliza jurídicamente el cambio/activación en el directorio público DGII. Además, los endpoints receptores certificados validan y firman acuses, pero aún no persisten automáticamente XML entrantes en `ecf_recibidos`. La operación fiscal real sigue en Alegra.

## Candado duro anti-uso (regla permanente hasta orden de Waldy)

- **La facturación electrónica e-CF propia NO está en uso.** La UI (`/dashboard/configuracion/facturacion-electronica`, `/dashboard/compras/recepcion-ecf` y tarjetas en Facturación) queda visible a propósito solo para revisión de Waldy, en modo consulta.
- Emisión saliente bloqueada en servidor salvo `ECF_EMISION_HABILITADA=ACTIVA` (apagada/ausente por defecto).
- Candado automático: `src/lib/ecf/candado-emision.test.ts`.
- Regla fija: `AGENTS.md` y `docs/candados.md` prohíben habilitar la variable, poner `ecf_config.activo = true`, disparar envíos/runners `TesteCF`/`CerteCF`/`eCF`, reconectar auto-emisión al guardar factura o relajar el test sin orden explícita de Waldy.

## Pendiente solo si/cuando Waldy ordene reactivar

1. Implementar persistencia automática e idempotente de XML entrantes en `ecf_recibidos` desde los endpoints certificados de recepción/aprobación comercial.
2. Verificar `pnpm typecheck`, `pnpm check`, `pnpm test` (y `pnpm build` si toca rutas/proxy/runners) antes de cualquier deploy.
3. Prender `ECF_EMISION_HABILITADA=ACTIVA` solo en el entorno autorizado y activar `ecf_config.activo = true` solo para el RNC autorizado.
4. Completar Pasos 13–15 de OXYMAT y hacer corte desde Alegra con `último_eNCF + 1` por serie/tipo, sin duplicar ni reiniciar secuencias.
5. Solo después de cerrar OXYMAT: replicar el flujo limpio para **MEDOXIGAS ALC, SRL (`130893489`)**.

## Referencias rápidas

- Bitácora completa con 7 hilos principales + 3 de apoyo, `ERR-001`..`ERR-016`, Pasos 1–15 y runbook de reactivación: [docs/bitacora-ecf-dgii.md](docs/bitacora-ecf-dgii.md).
- Catálogo de candados: [docs/candados.md](docs/candados.md).
- Reglas de agentes y prohibición anti-uso e-CF: [AGENTS.md](AGENTS.md).
