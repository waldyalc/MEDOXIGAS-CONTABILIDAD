# Handoff — OXYMAT Ferretería ERP

> **Archivo vivo y compacto** (máx. ~100 líneas; solo bloque activo y estado actual).
> Histórico anterior al 26-11-2026 archivado en [docs/handoff-archivo/2026-11-26-historico.md](docs/handoff-archivo/2026-11-26-historico.md).
> Bitácora maestra DGII (Obsidian): [docs/bitacora-ecf-dgii.md](docs/bitacora-ecf-dgii.md) (copia fuera del repo en `/root/referencias/ecf-oxymat/BITACORA-ECF-DGII-OBSIDIAN.md`).
> Guía operativa Pasos 7–15: [docs/investigaciones/dgii-pasos-7-15.md](docs/investigaciones/dgii-pasos-7-15.md).

## Estado del repo y entornos (03-12-2026)

- **Repositorio activo:** `waldyalc/OXYMAT-FERRETERIA-ERP` (respaldo privado en `waldyalc/MEDOXIGAS-CONTABILIDAD-BACKUP` hasta `3dd86d2`). Ramas limpias en local y GitHub (`main` y `develop`; 0 worktrees sobrantes).
- **Aislamiento anti-colisiones (03-12-2026):** T3 Code configurado con `defaultThreadEnvMode: "worktree"` y candado en `AGENTS.md` (prohibido editar código directo en la raíz `/root/OXYMAT-FERRETERIA-ERP`).
- **Producción (`main` / Vercel):** `https://ferreteria.medoxigas.com` (y `https://medoxigas-contabilidad.vercel.app`) con Supabase **`MEDOXIGAS-CONTABILIDAD`** (`ljfdhrnvlsfaweuvnqxz`, `ca-central-1`). **90/90 migraciones aplicadas** (hasta `20261203015825_secuencias_propiedad_columnas.sql`). **Nada sube a `main` sin auditoría pre-`main` (`Gemini 4 Neon High`) + OK explícito de Waldy.**
- **Pruebas / preview único del VPS (`develop`):** `https://medoxigas-agentes.tail25e53a.ts.net` (`medoxigas-preview.service`, puerto `3010`, `/root/OXYMAT-FERRETERIA-ERP`) con Supabase **`OXYMAT-PRUEBAS`** (`xjwxnuwrjwymufvijbeg`, `us-east-1`, organización `Nexo Contable` autorizada por Waldy). **90/90 migraciones aplicadas** y `supabase/.temp/project-ref` enlazado a `xjwxnuwrjwymufvijbeg`.
- **Re-clonado Producción → Pruebas:** `node scripts/clonar-prod-a-pruebas.mjs --confirm` (lee producción en modo solo lectura y escribe solo en `xjwxnuwrjwymufvijbeg`). Credenciales CLI separadas: `/root/.supabase-pruebas.env` para pruebas y `/root/.supabase.env` para producción (`chmod 600`; **nunca** pedir token por chat, commitearlas ni usar `/root/NEXO-CONTABLE/.env.local` ni el proyecto `qadkuyyysjwtbxbzgimn`). CLI Supabase **v3.5.0**.
- **Variables en Vercel Production:** receptoras OXYMAT ya configuradas (`ERR-015`). **Pendiente manual cuando se reactive QZ en cajas:** registrar `QZ_PRIVATE_KEY_B64` en Vercel Production (runbook `docs/despliegue-qz-cajas.md` §4); sin ella producción funciona normal en modo anónimo QZ.

## Release integrado a `main` (03-12-2026 — POS, Tickets 80 mm, Firma QZ, Login y Guardias e-CF)

- **Auditoría pre-`main`:** **`[accepted]`** por `Gemini 4 Neon High` en [docs/revisiones/20261203-release-pos-tickets-login.md](docs/revisiones/20261203-release-pos-tickets-login.md).
- **Incluido en el release:**
  1. **POS sin vendedor + secuencias `OWNED BY`:** migraciones `20261202231634_pos_ventas_sin_vendedor.sql` y `20261203015825_secuencias_propiedad_columnas.sql` (pgTAP nuevas `6/6` y `2/2`, aplicadas en pruebas y producción).
  2. **POS teclado rápido y QZ Tray:** `+` abre directo en Efectivo con monto seleccionado y cobra; Enter reservado a scanner; F8 manual / F9 2 copias; firma RSA-SHA512 server-side (`/api/qz/certificado`, `/api/qz/firmar`, `/qz-caja/*`); runbook completo en `docs/despliegue-qz-cajas.md` (provisioning físico de cajas en pausa por Waldy).
  3. **Tickets térmicos POS 80 mm copia exacta de Alegra:** rediseño de cierre de turno (`ticket-cierre-pos.tsx`) y factura POS (`ticket-pos.tsx`, fix de notas desde checkout y reimpresión ERP, prueba con 20 productos en `pnpm test:pdf`) + eliminación de Carta PDF muerto en POS + ticket térmico desde detalle ERP + skill `clonar-diseno-pdf`.
  4. **Login OXYMAT + Gráfico Inicio + Guardia e-CF:** `/login` rediseñado sin textos internos + selectores E2E/captura actualizados (`Iniciar sesión`); fix Recharts en `grafico-ventas-resumen.tsx`; resumen e-CF oculto y conteo bloqueado en `0` mientras `ECF_EMISION_HABILITADA` está apagada.
- **Validación integrada:** `pnpm typecheck` rc=0, `pnpm check` rc=0, `pnpm test` **2510 passed / 3 skipped**, `pnpm test:pdf` **2/2 passed**, `pnpm build` rc=0, `pgtap-local.sh` todas las suites nuevas en verde (solo baseline preexistente `kardex_recosteo_test.sql` 41/56/60).
- **Rechazado y pospuesto por Verifier:** rama vieja `t3/bancos-enlace-movimientos` descartada en limpieza porque quedó desconectada tras el pase de Bancos a RPC paginada (`bancos_movimientos_pagina`); si se retoma, implementar directamente dentro de `enriquecerMovimientosPagina` en `src/lib/bancos/consultas.ts`.
- **Migración datos Alegra (03-12):** delta 02-12 (42 facturas lógicas, 40 pagos, `E310000000042` por RD$650 aprobado por Waldy) y backfill de 25 turnos POS ya aplicados en pruebas y producción.

## Próximo bloque sugerido (hilo nuevo limpio — Bloque B: Saneamiento datos Alegra / Cola POS)

0. **Cola POS acordada con Waldy:** (a) banco origen en transferencias POS (`pagos_recibidos.banco_origen` Popular/Banreservas/BHD, contablemente cae en `1112 LISTA NEGRA`); (b) venta por monto (Q0 migración SQL a 4 decimales + Q1 tarjeta en «Más opciones»); (c) cuando Waldy compre/conecte la impresora térmica, seguir `docs/despliegue-qz-cajas.md` (registrar `QZ_PRIVATE_KEY_B64` en Vercel + correr `.bat` en caja).
1. **Mejora menor no bloqueante (auditoría pre-`main`):** mover `supabase.auth.getUser()` al inicio de `POST /api/qz/firmar` (hoy ya protegido por middleware `proxy.ts`).
2. **Saneamiento Alegra (`Auditoria-Ferreteria-vs-Alegra.md` — NO re-importar HALLAZGO-05/06):** corregir 4 facturas `E31` renumeradas como `B01` (HALLAZGO-07), `B0200018457`/`B0200018454` (HALLAZGO-08), 33 notas de crédito (HALLAZGO-03), 150 anuladas (HALLAZGO-04), `producto_precios`/`categorias_productos`/imágenes/costos promedio en `0`.
3. **Opcional (requiere OK de Waldy):** borrado físico de `ZZCAPTURA Caja 1` y las 5 cuentas bancarias vacías sin movimientos (`1102`, `1106`, `1109`, `1120`, `1122`), y portar el enlace determinista de extractos bancarios a `enriquecerMovimientosPagina`.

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
