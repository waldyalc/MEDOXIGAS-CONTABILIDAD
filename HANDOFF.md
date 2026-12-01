# Handoff — OXYMAT Ferretería ERP

> **Archivo vivo y compacto** (máx. ~100 líneas; solo bloque activo y estado actual).
> Histórico anterior al 26-11-2026 archivado en [docs/handoff-archivo/2026-11-26-historico.md](docs/handoff-archivo/2026-11-26-historico.md).
> Bitácora maestra DGII (Obsidian): [docs/bitacora-ecf-dgii.md](docs/bitacora-ecf-dgii.md) (copia fuera del repo en `/root/referencias/ecf-oxymat/BITACORA-ECF-DGII-OBSIDIAN.md`).
> Guía operativa Pasos 7–15: [docs/investigaciones/dgii-pasos-7-15.md](docs/investigaciones/dgii-pasos-7-15.md).

## Estado del repo y entornos (01-12-2026)

- **Repositorio activo:** `waldyalc/OXYMAT-FERRETERIA-ERP` (renombrado desde `MEDOXIGAS-CONTABILIDAD` para evolucionar hacia ERP completo; respaldo privado completo en `waldyalc/MEDOXIGAS-CONTABILIDAD-BACKUP` hasta `3dd86d2`).
- **Producción Vercel (`main`):** `https://ferreteria.medoxigas.com` (y `https://medoxigas-contabilidad.vercel.app`). Sincronizado con el cierre del candado duro e-CF (`3dd86d2`).
- **Preview único del VPS (`develop`):** `https://medoxigas-agentes.tail25e53a.ts.net` (`medoxigas-preview.service`, puerto `3010`, `/root/OXYMAT-FERRETERIA-ERP`). La rama histórica `feat/pos-alegra-exacto` quedó cerrada y sustituida por `develop`.
- **Supabase producción (`ljfdhrnvlsfaweuvnqxz`):** migraciones e-CF aplicadas; certificado `.p12` de OXYMAT cifrado en `ecf_config`; Pasos 2–4 persistidos en `ecf_envios` (`certecf`). No hay valores de secretos en este archivo.
- **Variables receptoras OXYMAT en Vercel Production:** configuradas como secretos de plataforma tras `ERR-015`. Nunca imprimir ni copiar valores.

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
