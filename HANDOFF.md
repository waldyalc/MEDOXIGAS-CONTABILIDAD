# Handoff — Medoxigas Contabilidad

> **Archivo vivo y compacto** (máx. ~100 líneas; solo bloque activo y estado actual).
> Histórico anterior al 26-11-2026 archivado en [docs/handoff-archivo/2026-11-26-historico.md](docs/handoff-archivo/2026-11-26-historico.md).
> Bitácora maestra DGII (Obsidian): [docs/bitacora-ecf-dgii.md](docs/bitacora-ecf-dgii.md) (copia en `/root/referencias/ecf-oxymat/BITACORA-ECF-DGII-OBSIDIAN.md`).
> Guía operativa Pasos 6–15: [docs/investigaciones/dgii-pasos-7-15.md](docs/investigaciones/dgii-pasos-7-15.md).

## Estado del repo y entornos (28-11-2026)

- **Producción Vercel (`main` promovido desde `feat/pos-alegra-exacto` tras auditoría `[accepted]` en [docs/revisiones/20261128-ecf-pasos-2-7.md](docs/revisiones/20261128-ecf-pasos-2-7.md)):** `https://ferreteria.medoxigas.com` (y `https://medoxigas-contabilidad.vercel.app`). Env vars actuales en Vercel: `ECF_ENCRYPTION_KEY`, `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`. Token en `/root/.vercel.env` (`chmod 600`, fuera del repo).
- **Preview único del VPS (`feat/pos-alegra-exacto`):** `https://medoxigas-agentes.tail25e53a.ts.net` (`medoxigas-preview.service`, puerto `3010`, `active`, `HTTP 200`).
- **Base de datos Supabase producción (`ljfdhrnvlsfaweuvnqxz`):**
  - Migración `supabase/migrations/20261127131500_ecf_config_rpc_certificado.sql` aplicada (`64/64` pgTAP en `ecf_dgii_test.sql`). Sin migraciones nuevas desde Paso 1.
  - Certificado `.p12` real de **OXYMAT, SRL (`131488791`)** cifrado en `ecf_config` (Viafirma, vigente hasta `23 abr 2027`).
  - Paso 2 (`25`), Paso 3 (`11` `ACECF`) y Paso 4 (`25/25` simulación `secuenciaBase=1201`) persistidos en `ecf_envios` (`certecf`).

## Bloques cerrados — OXYMAT, SRL (`131488791`) en `CerteCF`

1. **Pasos 1–4 DGII:** APROBADOS EN VERDE (Postulación, Datos e-CF 21+4, ACECF 11/11, Simulación e-CF 25/25 + 4/4 `<250Mil` `secuenciaBase=1201`). Respaldo XML en `/root/referencias/ecf-oxymat/paso4-simulacion-1201/`.
2. **Paso 5 DGII (`Pruebas de Simulación Representación Impresa` — `0168de5`):** COMPLETADO Y SUBIDO AL PORTAL DGII (`11` PDFs con plantillas reales `DocumentoPapel`/NC/ND vía `src/lib/impresion/renderizar-papel-pdf.tsx`, QR byte-exact vs manifiesto `1201`, total `585,640` bytes en `/root/referencias/ecf-oxymat/paso5-ri-pdf/`).
3. **Hardening pre-`main` y pre-Paso 7 (`46e8edf`, `9a51dc2`, `4d8bf9b` — Ola 1 `[accepted]`):**
   - **Track 1A (`46e8edf`, `ERR-002` cerrado):** `src/lib/ecf/pkcs12.ts` migrado a `node-forge@1.4.4` (+ `@types/node-forge@1.3.14`, aprobado por Waldy) en memoria, 0 dependencias de `openssl`/`child_process`.
   - **Track 1B (`9a51dc2`, `ERR-014` cerrado):** verificador XMLDSig endurecido (`ds:`, `RSA-SHA1`/`RSA-SHA256`, allowlist exacta de URIs sin `.trim()`, jerarquía única `<SignedInfo>/<Reference URI="">/<DigestValue>`, rechazo `<Signature>` anidada y certificados vencidos; byte-identidad de `firmarXmlDsig` preservada); receptor migrado a parser estructural por ruta XSD sobre XML canónico sin comentarios/CDATA/namespaces ajenos (`ACECF` `RNCEmisor || RNCComprador`, `TotalITBIS` opcional solo en exentos/tasa 0%, `FechaHoraAcuseRecibo` en hora RD, `leerXmlMultipart` case-insensitive + BOM, `resolverCredencialesFirmaRncAsync` con `ECF_P12_BASE64_<rnc>` + `ECF_P12_PASS_<rnc>`).
   - **Track 1C (`4d8bf9b`):** `export const maxDuration = 60;` en los 3 runners de pruebas, guía operativa [docs/investigaciones/dgii-pasos-7-15.md](docs/investigaciones/dgii-pasos-7-15.md) y actualización de [docs/bitacora-ecf-dgii.md](docs/bitacora-ecf-dgii.md).
   - Worktrees de Paso 5 y Ola 1 podados (`t3/ecf-ri-pdf-paso5`, `t3/ecf-pkcs12-node-forge`, `t3/harden-ecf-xmldsig-receptor`, `t3/dgii-certificacion-pasos-7-15`). *(Quedan 3 worktrees ajenos previos: `t3/contacto-dedup-y-cierre`, `fix/sidebar-menu-limpieza`, `t3/fix-pos-devoluciones-schema-refresh`.)*

## Bloque activo: Paso 6 DGII (Validación RI) → Pasos 7–15 en Producción

- **En espera de la DGII:** **Paso 6 — Validación Representación Impresa** (revisión manual de los 11 PDFs/QR por la DGII).
- **Promoción a `main` completada (`28-11-2026`):** Auditoría pre-`main` `[accepted]` en [docs/revisiones/20261128-ecf-pasos-2-7.md](docs/revisiones/20261128-ecf-pasos-2-7.md), `feat/pos-alegra-exacto` integrada a `main` y desplegada en Vercel (`https://ferreteria.medoxigas.com`).
- **Siguiente acción antes de pulsar Paso 8 (cuando DGII apruebe Paso 6):**
  1. Cargar en Vercel Production el certificado receptor de OXYMAT (`ECF_CERT_PEM_131488791` + `ECF_KEY_PEM_131488791`, o `ECF_P12_BASE64_131488791` + `ECF_P12_PASS_131488791`) y ejecutar el checklist `curl` en vivo de [docs/investigaciones/dgii-pasos-7-15.md](docs/investigaciones/dgii-pasos-7-15.md).
  2. Ejecutar Pasos 7–15 de OXYMAT y corte desde Alegra (`último_eNCF + 1`).
- **Después de cerrar OXYMAT 100 %:** repetir el flujo limpio para **MEDOXIGAS ALC, SRL (`130893489`)**.
