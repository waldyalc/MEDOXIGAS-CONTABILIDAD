---
title: "Bitácora Maestra e-CF DGII — Medoxigas Contabilidad & OXYMAT SRL"
alias:
  - Bitácora e-CF DGII
  - Runbook Facturación Electrónica RD
tags:
  - dgii
  - e-cf
  - facturacion-electronica
  - oxymat
  - medoxigas
  - runbook
  - errores-y-soluciones
created: 2026-11-27
updated: 2026-12-01
estado_actual: "Pasos 1–12 Aprobados ✅ · Pausado deliberadamente antes de Pasos 13–15 (Modo Solo Consulta UI + Candado ECF_EMISION_HABILITADA) 🔒"
piloto: "OXYMAT, SRL (RNC 131488791)"
empresa_principal: "MEDOXIGAS ALC, SRL (RNC 130893489)"
---

# Bitácora Maestra — Facturación Electrónica e-CF (DGII RD)

> [!IMPORTANT] Propósito de este documento (Obsidian + respaldo Google Drive)
> Registro vivo, auditable y **100 % libre de secretos** de toda la arquitectura, configuración, hilos de trabajo, decisiones técnicas y **cada error real encontrado con la DGII** (causa raíz, solución aplicada, commit y candado automático para que nunca se repita).
>
> **Regla de seguridad:** este archivo **NUNCA** debe contener contraseñas de `.p12`, claves privadas, valores de `ECF_ENCRYPTION_KEY`, tokens de Vercel/Supabase ni archivos `.env*`. Solo se mencionan nombres de variables cuando son necesarios para operar el sistema.

> [!WARNING] Estado operativo al 01-12-2026
> La certificación técnica de OXYMAT llegó hasta el **Paso 12 aprobado**, pero la facturación electrónica propia **NO está en uso**. El proceso quedó **cerrado en pausa deliberada** antes de los Pasos 13–15. La operación fiscal real sigue en Alegra. Ver la Sección 6 antes de tocar cualquier parte de `src/lib/ecf/`, `ecf_config` o variables `ECF_*`.

---

## 1. Mapa de empresas, entornos y arquitectura

### Empresas del grupo (Desarrollo Propio compartido)
- **Empresa piloto (certificada técnicamente hasta Paso 12):** `OXYMAT, SRL` — RNC `131488791`
  - Sucursal: `PRINCIPAL` · Dirección fiscal oficial (Alegra / DGII): `APTO, No. 101, APTO. RES DORADO III, DORADO II, Santo Domingo Norte, Santo Domingo` (`Municipio: 320301`, `Provincia: 320000`).
  - Correo emisor oficial: `oxymatsrl@gmail.com` · Sin `<TablaTelefonoEmisor>` en los XML de simulación (opcional en XSD, idéntico al XML real de Alegra).
  - Certificado digital: `.p12` real (Viafirma, persona física representante autorizado en OFV, vigente hasta `23 abr 2027`), almacenado **cifrado con AES-256-GCM** en `public.ecf_config` de Supabase.
- **Empresa principal (pendiente; solo se certificará si/cuando Waldy reactive el proyecto):** `MEDOXIGAS ALC, SRL` — RNC `130893489`.
- **Operación actual (Alegra):** sigue facturando en producción **sin interrupción**. Ninguna prueba en `TesteCF` o `CerteCF` tocó secuencias reales ni la producción en Alegra.

### Los 3 ambientes oficiales de la DGII
| Ambiente | Base URL DGII | Para qué sirve | Valor fiscal |
| :--- | :--- | :--- | :--- |
| **`TesteCF`** | `https://ecf.dgii.gov.do/testecf/...` | Laboratorio libre de ensayos. Valida formato básico pero **NO** cuenta para los contadores de certificación. | Ninguno |
| **`CerteCF`** | `https://ecf.dgii.gov.do/certecf/...` | **Examen oficial de certificación** (15 pasos). Más estricto que `TesteCF` (compara literales exactos del Excel oficial). | Ninguno |
| **`eCF` (Producción)** | `https://ecf.dgii.gov.do/ecf/...` | Facturación fiscal real. **Bloqueado por código** (`confirmarProduccion: true` obligatorio; los runners de pruebas nunca pueden apuntar aquí). | Real (DGII) |

### Infraestructura propia del sistema
- **Repositorio:** `waldyalc/MEDOXIGAS-CONTABILIDAD`
  - `main` → Producción en Vercel (`https://ferreteria.medoxigas.com` y `https://medoxigas-contabilidad.vercel.app`).
  - `feat/pos-alegra-exacto` → Rama consolidada de desarrollo y preview oficial único del VPS (`https://medoxigas-agentes.tail25e53a.ts.net`, puerto `3010`, servicio `medoxigas-preview.service`).
  - `main` quedó sincronizado en `feat/pos-alegra-exacto` el 01-12-2026 (`f854d89`, incluye `0a6058f`).
- **Base de datos (Supabase `ljfdhrnvlsfaweuvnqxz`):**
  - `public.ecf_config`: configuración por RNC, metadatos públicos del certificado y secretos cifrados (`cert_cifrado`, `cert_pass_cifrada` protegidos sin `SELECT` directo; solo lectura vía RPC `obtener_ecf_secreto_firma` para `admin`/`contador` y escritura vía `guardar_ecf_certificado` solo `admin`).
  - `public.ecf_envios`: trazabilidad de XML enviados (`unique (rnc_emisor, ambiente, encf)`), `track_id`, `codigo_seguridad`, `url_qr`, `xml_firmado`, `xml_rfce`, `respuesta_dgii`, `secuencia_utilizada`.
  - `public.ecf_recibidos`: bandeja de e-CF recibidos como receptor electrónico (`ARECF` / `ACECF`). **Importante:** la tabla y la UI existen, pero los endpoints receptores certificados todavía son stateless; ver Secciones 5 y 6.
  - Migraciones aplicadas:
    - `supabase/migrations/20261126160051_ecf_dgii.sql`
    - `supabase/migrations/20261127131500_ecf_config_rpc_certificado.sql` (`64/64` pruebas pgTAP en verde).
- **URLs propias como Receptor Electrónico (multi-RNC):**
  - Prefijo OXYMAT: `https://ferreteria.medoxigas.com/api/ecf/131488791`
  - Semilla: `GET /api/ecf/{rnc}/fe/autenticacion/api/semilla`
  - Validación certificado: `POST /api/ecf/{rnc}/fe/autenticacion/api/validacioncertificado`
  - Recepción e-CF (`ARECF`): `POST /api/ecf/{rnc}/fe/recepcion/api/ecf`
  - Aprobación comercial (`ACECF`): `POST /api/ecf/{rnc}/fe/aprobacioncomercial/api/ecf`
  - Desde `0a6058f` estas rutas se canonizan internamente de forma insensible a mayúsculas/minúsculas, como exige la DGII (`ERR-016`).
- **Archivos de referencia locales en el VPS (FUERA del repo — nunca se commitean):**
  - 15 XSD oficiales DGII v1.0: `/root/referencias/ecf-xsd/`
  - Excel oficial Paso 2 (25 `ECF` + 4 `RFCE`): `/root/referencias/ecf-oxymat/131488791-27112026113533.xlsx`
  - 4 XML íntegros `< RD$250,000` aprobados en Paso 2: `/root/referencias/ecf-oxymat/xml-menor-250mil/`
  - Excel oficial Paso 3 (11 `ACECF`): `/root/referencias/ecf-oxymat/131488791-27112026175301.xlsx`
  - 25 XML firmados + 4 RFCE + manifiesto QR aprobados en Paso 4 (`secuenciaBase=1201`): `/root/referencias/ecf-oxymat/paso4-simulacion-1201/`
  - 11 PDFs de Representación Impresa verificados en Paso 5: `/root/referencias/ecf-oxymat/paso5-ri-pdf/` y `/root/referencias/ecf-oxymat/paso5-ri-portal/`

---

## 2. Índice cronológico de hilos de trabajo (T3 Code)

> Convención: «principal» significa hilo operativo del proceso e-CF; «apoyo» significa hilo de arquitectura/coordinación sin cambios fiscales directos.

| # | Fecha | Tipo | Hilo exacto (T3 Code) | Objetivo, subagentes clave y resultado | Commits clave |
| :---: | :--- | :--- | :--- | :--- | :--- |
| 1 | 26–27 Nov 2026 | Principal | `o`<br>`6d30d5e1-7db8-4812-97bb-3931c8c38b65`<br>(1,255 ítems, Gemini 4 Neon) | Investigación DGII 2026 (`docs/investigacion-ecf-dgii-2026.md`, `docs/dominio-ecf-dgii.md`, `docs/migracion-ecf-desarrollo-propio.md`), arquitectura multi-RNC, migraciones Supabase (`20261126160051_ecf_dgii.sql`, `20261127131500_ecf_config_rpc_certificado.sql`, `64/64` pgTAP), motor XML/XMLDSig/PKCS#12/XSD/Excel, receptor multi-RNC `/api/ecf/[rnc]/fe/...`, portal `/dashboard/configuracion/facturacion-electronica`, UI Compras → Recepción e-CF y tarjeta emisión estilo Alegra, QR ISO-18004 + ticket 80 mm y firma XML de postulación compatible `.NET SignedXml`.<br><br>**Subagentes clave:** `ecf-motor-xml-firma-tests-20261126`, `ecf-motor-p12-xsd-excel-20261126`, `ecf-receptor-api-db-20261126`, `ecf-ui-recepcion-y-piloto-oxymat-20261126`, `ecf-ui-emision-factura-alegra-20261126`, `ecf-fix-xml-firma-xsd-dgii-20261127`, `ecf-certificado-p12-rpc-y-paso1-20261127`, `ecf-portal-paso1-p12-y-paso2-testecf-excel-20261127`, `ecf-qr-representacion-impresa-y-ticket-80mm-20261127`, `verifier-ola1-ecf-testecf-20261127`.<br><br>**Errores cerrados:** `ERR-001`..`ERR-004` (`ERR-002` cerrado definitivamente en Hilo 5).<br><br>**Resultado:** **Paso 1 DGII (Postulación Desarrollo Propio `CerteCF`) APROBADO EN VERDE** para OXYMAT SRL (`131488791`). | `ab5076e`, `66a2ba1`, `9cb3d62`, `1d4310f`, `1f449d4`, `40338cb`, `89d34b9`, `a33e9a0`, `4a80f94`, `5eb1c17` |
| 1A | 26–27 Nov 2026 | Apoyo | `Better Orchestrator Planning and Review`<br>`e4add2c5-6204-4ed7-9fd2-cebbbdaaf24a` | Protocolo de hilos cortos y memoria persistente en Markdown para no perder contexto e-CF entre sesiones. Sin commits fiscales directos. | — |
| 1B | 26–27 Nov 2026 | Apoyo | `Cloudflare vs Vercel Platform Decision`<br>`b302cfbf-eeeb-4801-9ca3-924774c01e82` | Decisión de permanecer en Vercel por soporte Node.js de `firma.ts`/`pkcs12.ts`. Sin commits fiscales directos. | — |
| 2 | 27 Nov 2026 | Principal | `Start OXYMAT CerteCF Step 2`<br>`b64e804c-7332-43b2-8ff1-c17831a3988f`<br>(342 ítems, 9 subagentes workers/verifiers, Gemini 4 Neon + SWE-2.1 Max) | Alineación 1:1 contra los 15 XSD oficiales DGII v1.0 (`/root/referencias/ecf-xsd/`) y las 127 columnas activas del Excel oficial (`/root/referencias/ecf-oxymat/131488791-27112026113533.xlsx`), orden topológico (`E32→E33`, `E31→E34`, `E44→E34`), polling `ConsultaResultado`, preservación literal de 2,360/2,360 celdas numéricas, idempotencia de casos ya aceptados sin re-firmar `RFCE` y descarga de 4 XML `< 250Mil`.<br><br>**Subagentes/tracks clave:** 9 workers/verifiers; ramas de integración verificables `t3/ampliar-motor-ecf-xsd-excel` y `t3/ecf-excel-decimal-literal`, más verifiers de ola CerteCF.<br><br>**Errores cerrados:** `ERR-005`..`ERR-010`.<br><br>**Resultado:** **Paso 2 DGII (Pruebas de Datos e-CF `CerteCF`) APROBADO EN VERDE (`21/21` + `4/4` RFCE + `4/4` `< 250Mil`)**. | `19f44ff`, `c8933cd`, `f625ead`, `6150e91`, `ce32c91`, `e6ab7db`, `4423cce`, `e138094`, `2f50643`, `19a8296`, `45fa8e1` |
| 2A | 27 Nov 2026 | Apoyo | `Awaiting User Request`<br>`98d80e78-7e47-45ca-a410-c7de15f441db`<br>(8 ítems) | Hilo puente corto de transición Paso 2 → Paso 3; resumen operativo, sin cambios fiscales directos. | — |
| 3 | 27–28 Nov 2026 | Principal | `DGII Step 3 ACECF Approval Tests`<br>`b1be4e35-00a5-43d3-b81b-21fc541cc508`<br>(228 ítems, 9 subagentes workers/verifiers, Gemini 4 Neon + SWE-2.1 Max) | Alineación `ACECF` contra `ACECF_v.1.0.xsd`, parser OOXML sin deriva de 18 dígitos sobre `/root/referencias/ecf-oxymat/131488791-27112026175301.xlsx` (11 filas), runner API idempotente `POST /api/ecf/pruebas/ejecutar-acecf`, UI Paso 3 `SetExcelAcecf`, persistencia de ambiente (`CerteCF`/`TesteCF`) y creación oficial de `docs/bitacora-ecf-dgii.md`.<br><br>**Subagentes/tracks clave:** 9 workers/verifiers; rama verificable `t3/acecf-dgii-xsd-excel-alignment`, tracks runner/UI/ambiente y verifiers.<br><br>**Errores cerrados:** `ERR-011`.<br><br>**Resultado:** **Paso 3 DGII (Pruebas de Datos Aprobación Comercial `ACECF`) APROBADO EN VERDE A LA PRIMERA (`11/11`)**. | `bac223d`, `9d176e6`, `3b1ad2b`, `5630fb1`, `d4b1ae1`, `5114166`, `7925600`, `4b06891`, `9eb0c69`, `cd29eaa`, `80e5c42`, `91c1431` |
| 4 | 28 Nov 2026 | Principal | `Paso 4 DGII en CerteCF OXYMAT`<br>`fee79d45-73b6-421c-9b04-c99238584166`<br>(230 ítems, 7 subagentes workers/verifiers, Gemini 4 Neon + SWE-2.1 Max) | Generador oficial de 25 casos en orden 18/3/4 (`simulacion-paso4.ts`), calco 1:1 de `<Emisor>` OXYMAT con XML real de Alegra, runner idempotente `POST /api/ecf/pruebas/ejecutar-simulacion` con candado `detenidoPorRechazo` en `CerteCF`, reintento 3× ante cortes de red RFCE, UI `SetSimulacionPaso4` con candado rojo anti-descarga `< 250Mil` sin `4/4` aceptados y respaldo íntegro en `/root/referencias/ecf-oxymat/paso4-simulacion-1201/`.<br><br>**Subagentes/tracks clave:** 7 workers/verifiers; merges verificables «Track 1A generador 25 casos», «Track 1B tipos y UI `SetSimulacionPaso4`» y «Track 2A runner API idempotente + conexión UI».<br><br>**Errores cerrados:** `ERR-012`, `ERR-013`.<br><br>**Resultado:** **Paso 4 DGII (Pruebas de Simulación e-CF) APROBADO EN VERDE (`25/25` + `4/4` `< 250Mil`, `secuenciaBase=1201`)**. | `050fe37`, `53cd47a`, `99d2e08`, `10c0763`, `c21f8a0`, `4b5f3e6`, `7afb8ea`, `c666558`, `25de738`, `5c86962`, `8c2864d` |
| 5 | 28 Nov 2026 | Principal | `Electronic Invoicing Merge Readiness`<br>`b241f022-2c62-43e1-ad69-d47b8b4b8293`<br>(234 ítems, 11 subagentes workers/verifiers + Auditor pre-`main` Gemini 4 Neon High) | Hardening pre-`main` y pre-Paso 7: Track 1A migró `pkcs12.ts` a `node-forge@1.4.4` en memoria (0 `openssl`/`child_process`, cerrando `ERR-002`); Track 1B endureció verificador XMLDSig (`ds:`, `RSA-SHA1`/`RSA-SHA256`, allowlist exacta, jerarquía única, vigencia X.509) y receptor con parser canónico por ruta XSD (`ACECF` `RNCEmisor` o `RNCComprador`, `TotalITBIS` opcional en exentos, hora RD `America/Santo_Domingo`, `ECF_P12_BASE64_<rnc>`, cerrando `ERR-014`); Track 1C añadió `maxDuration = 60` en los 3 runners + `docs/investigaciones/dgii-pasos-7-15.md`. Auditoría pre-`main` `[accepted]` (`docs/revisiones/20261128-ecf-pasos-2-7.md`) y promoción a `main`.<br><br>**Subagentes/tracks clave:** 11 workers/verifiers; Tracks 1A/1B/1C + Auditor pre-`main` Gemini 4 Neon High.<br><br>**Resultado:** producción Vercel (`https://ferreteria.medoxigas.com`) actualizada en `main` (`1105529`) con `node-forge` y receptor endurecido. | `47a7881`, `7726d81`, `46e8edf`, `2c00ddb`, `b9b265b`, `5266c7e`, `c23eaf4`, `f7a4f5a`, `ad6e568`, `3fc1154`, `ab04e7a`, `9a51dc2`, `4d8bf9b`, `eb6e987`, `1105529` |
| 6 | 28 Nov–1 Dic 2026 | Principal | `DGII Paso 5 RI PDF Generation`<br>`68abdafb-3933-41f1-9088-32da55532ac9`<br>(697 ítems, 6 subagentes workers/verifiers, SWE-2.1 Max) | **Paso 5 (28 Nov):** generación y verificación automática de 11 PDFs de Representación Impresa usando plantillas reales del sistema (`DocumentoPapel`, NC/ND vía Chromium print en `src/lib/impresion/renderizar-papel-pdf.tsx`), QR byte-exact vs manifiesto `1201`, total 585,640 bytes, respaldo en `/root/referencias/ecf-oxymat/paso5-ri-pdf/` y `paso5-ri-portal/`.<br>**Paso 6 (30 Nov):** aprobado en verde por la DGII (validación manual de los 11 PDFs/QR).<br>**Pasos 7–9 (1 Dic):** URLs de prueba registradas; `ERR-015` por certificado receptor ausente en Vercel; env vars sensibles cargadas + redeploy `dpl_GnQ5Mpw2WWbePPokETBZ6zcmzztd`; sonda E2E en verde y Pasos 8–9 aprobados.<br>**Pasos 10–11 (1 Dic):** `ERR-016` por sensibilidad a mayúsculas/minúsculas; fix `0a6058f` en `main`, deploy `dpl_BfubQZSXPTB8QiFV8cm9GWMnpw`, sonda capitalizada en verde y Pasos 10–11 aprobados.<br>**Paso 12 (1 Dic):** URLs de producción confirmadas (`ferreteria.medoxigas.com/api/ecf/131488791`).<br>**Cierre:** pausa deliberada antes de Pasos 13–15 por impacto normativo y por persistencia pendiente en `ecf_recibidos`.<br><br>**Subagentes/tracks clave:** 6 workers/verifiers; tracks RI PDF/plantillas, verificación QR, hardening receptor, sondas E2E y verifiers de Pasos 5–12. | `84a343f`, `b7cc86e`, `9ace0d0`, `cfdbdca`, `e381691`, `f4b84d9`, `1d08789`, `9ef84c8`, `7dd8bb7`, `9482436`, `a09d209`, `0168de5`, `b463683`, `d506c24`, `0a6058f` |
| 7 | 1 Dic 2026 | Principal | `E-Invoicing Docs and Safety Toggle`<br>`e040901d-7ac9-450e-bf0e-b79e756a782e`<br>(Gemini 4 Neon + SWE-2.1 Max) | Consolidación completa de todos los hilos e-CF en esta bitácora, implementación del candado duro de servidor `ECF_EMISION_HABILITADA=ACTIVA` (Track 1A) manteniendo la UI 100 % visible en modo solo consulta, test candado `src/lib/ecf/candado-emision.test.ts` y regla explícita en `AGENTS.md` / `docs/candados.md` (Track 1B).<br><br>**Resultado:** proceso e-CF documentado y bloqueado contra uso accidental. | Commits Track 1A/1B en git log del 01-12-2026 |

---

## 3. Reglas técnicas innegociables de la DGII (lo que aprendimos)

> [!TIP] Lista de verificación obligatoria antes de cualquier cambio futuro en `src/lib/ecf/`
> 1. **Firma XMLDSig compatible con `.NET SignedXml` de DGII:**
>    - `CanonicalizationMethod`: **Canonical XML 1.0 inclusivo sin comentarios** (`http://www.w3.org/TR/2001/REC-xml-c14n-20010315`). **Prohibido** Exclusive C14N (`xml-exc-c14n#`).
>    - `SignatureMethod`: `http://www.w3.org/2001/04/xmldsig-more#rsa-sha256`.
>    - `DigestMethod`: `http://www.w3.org/2001/04/xmlenc#sha256`.
>    - `Transform`: `http://www.w3.org/2000/09/xmldsig#enveloped-signature` con `<Reference URI="">`.
>    - `<KeyInfo>`: **solo** `<X509Data><X509Certificate>...</X509Certificate></X509Data>` (sin `<KeyValue>` ni `<RSAKeyValue>`).
>    - `<Signature>` siempre como **último hijo directo** del elemento raíz.
>    - Al calcular `DigestValue`: compactar espacios/indentación entre etiquetas (`PreserveWhitespace = false`), pero si se firma un XML generado por la DGII (como el de postulación o declaración jurada), **dejar intactos los `\r\n  ` del archivo de salida**.
> 2. **Cero etiquetas vacías:** nunca emitir `<Tag/>` ni `<Tag></Tag>`; si un campo opcional no tiene valor (o viene `#e` en el Excel), omitirlo por completo.
> 3. **Nombres de archivo oficiales en `multipart/form-data` (campo `xml`):**
>    - `e-CF` y `RFCE`: `<RNCEmisor><eNCF>.xml` (ej. `131488791E310000000007.xml`).
>    - `ACECF` (Aprobación Comercial) y `ARECF` (Acuse de Recibo): `<RNCComprador><eNCF>.xml` (sin guiones bajos, usando el RNC del comprador que firma).
> 4. **Zona horaria obligatoria:** `America/Santo_Domingo` (`UTC-4`, formato `DD-MM-YYYY HH:mm:ss`) en `FechaHoraFirma`, acuses y fechas generadas; nunca usar UTC del VPS.
> 5. **Orden de envío obligatorio (dependencias):** toda factura base (`E31`, `E32`, `E44`, etc.) **debe** ser aceptada antes de enviar sus Notas de Débito (`E33`) o Notas de Crédito (`E34`) referenciadas por `NCFModificado`.
> 6. **Facturas de Consumo `< RD$250,000` (`E32` + `RFCE`):**
>    - Primero se firma el `<ECF>` completo (y se extrae `CodigoSeguridad` = primeros 6 caracteres de `<SignatureValue>`).
>    - Ese mismo `CodigoSeguridad` se coloca en `<CodigoSeguridadeCF>` del `<RFCE>`, se firma el `<RFCE>` y se envía a `fc.dgii.gov.do/{ambiente}/recepcionfc/api/recepcion/ecf`.
>    - **CRÍTICO:** nunca volver a firmar un `E32 < 250Mil` cuyo `RFCE` ya fue aceptado, o el `CodigoSeguridad` cambiará y el XML íntegro dejará de coincidir con el resumen aceptado por la DGII.
> 7. **Consistencia de decimales según XSD:**
>    - En **`e-CF` (`CerteCF`)**: preservar el texto decimal exacto del Excel oficial (`1500.0000`, `57.0000`, `1`, `24`, `5.00`, `1.00`, `10.00`).
>    - En **`ACECF` (`ACECF_v.1.0.xsd`)**: `Decimal18D2Validation` exige `<xs:pattern value='[0-9]+(\.[0-9]{2})'/>` (**exactamente 2 decimales obligatorios**; `228460.5` debe enviarse `228460.50`, `25000000` debe enviarse `25000000.00`).
> 8. **Rutas receptoras insensibles a mayúsculas/minúsculas:** la DGII puede llamar `/fe/Autenticacion/api/ValidacionCertificado` u otras capitalizaciones. El proxy debe canonizarlas (`canonizarRutaReceptorEcf`, `0a6058f`) sin exponer `/login` ni romper la protección del dashboard.
> 9. **Candado operativo actual:** mientras el proceso esté dormido, ningún cambio puede reactivar envíos salientes, `ecf_config.activo = true` ni pruebas DGII sin orden explícita de Waldy. Ver Sección 6.

---

## 4. Registro completo de errores, causas raíz y soluciones

> Formato obligatorio de 5 campos: fecha/hilo, mensaje exacto o síntoma, causa raíz, solución aplicada y candado/verificación.

### ERR-001 — Error en estructura de URL de Autenticación durante Postulación (Paso 1)
- **1) Fecha / Hilo:** 27-11-2026 · Hilo 1 (`o`, `6d30d5e1-7db8-4812-97bb-3931c8c38b65`).
- **2) Mensaje exacto / síntoma:** `Se ha identificado un error en la estructura de la Url: https://ferreteria.medoxigas.com/fe/autenticacion/api/[semilla|validacioncertificado] del servicio de Autenticación, favor validar y volver a intentarlo`.
- **3) Causa raíz:** Al presionar `GENERAR ARCHIVO` en el Paso 1, el portal DGII hace una llamada HTTP en vivo a la URL de semilla y exige `HTTP 200` con XML `<SemillaModel>`. La DGII sí acepta sub-rutas por RNC (`/api/ecf/131488791`) siempre que respondan vivas en HTTPS 443.
- **4) Solución aplicada:** Publicar en producción Vercel `GET /api/ecf/131488791/fe/autenticacion/api/semilla` respondiendo `HTTP 200` (`application/xml; charset=utf-8`) con `<SemillaModel><valor>...</valor><fecha>...</fecha></SemillaModel>`.
- **5) Candado / verificación:** Prueba en vivo con `curl` → `HTTP 200`; el portal DGII generó `202611275421801.xml` en verde.

### ERR-002 — Fallo al abrir certificado `.p12` en Vercel Serverless (Paso 1)
- **1) Fecha / Hilo:** 27-11-2026 · Hilo 1 (`o`); cierre definitivo 28-11-2026 · Hilo 5 (`Electronic Invoicing Merge Readiness`).
- **2) Mensaje exacto / síntoma:** Al firmar `202611275421801.xml` desde Vercel, el servidor fallaba al descifrar/leer el `.p12` aun estando guardado correctamente en `ecf_config`.
- **3) Causa raíz:** `src/lib/ecf/pkcs12.ts` ejecutaba el binario del sistema `openssl`, que **no viene instalado en el runtime Serverless de Vercel** (en el VPS sí existe OpenSSL).
- **4) Solución aplicada:** Mitigación temporal: firmar/correr certificación desde el preview del VPS. Solución definitiva (`46e8edf`, `9a51dc2`): migrar `src/lib/ecf/pkcs12.ts` a `node-forge@1.4.4` en memoria, sin `openssl` ni `child_process`, con cobertura para `.p12` modernos (AES-256), legados (RC2-40/SHA-1) y cadena CA; receptor con credenciales por RNC vía `ECF_CERT_PEM_<rnc>`/`ECF_KEY_PEM_<rnc>` o `ECF_P12_BASE64_<rnc>`/`ECF_P12_PASS_<rnc>`.
- **5) Candado / verificación:** `src/lib/ecf/pkcs12-xsd-excel.test.ts` con candado anti-OpenSSL y cobertura moderna/legada; auditoría pre-`main` `[accepted]` y deploy en `main` (`1105529`).

### ERR-003 — `Error XML. Firma Inválida.` al subir el XML de postulación firmado (Paso 1)
- **1) Fecha / Hilo:** 27-11-2026 · Hilo 1 (`o`).
- **2) Mensaje exacto / síntoma:** `Error XML. Firma Inválida.`
- **3) Causa raíz:** El archivo `202611275421801.xml` venía indentado con `\r\n  `. `.NET SignedXml` carga con `PreserveWhitespace = false` antes de calcular SHA-256 (`DigestValue`); nuestro firmador hasheaba incluyendo espacios de indentación. Además se había agregado el sufijo `-firmado` al nombre del archivo.
- **4) Solución aplicada (`a33e9a0`):** Compactar espacios/indentación entre etiquetas al calcular `DigestValue` y conservar el nombre original exacto (`202611275421801.xml`).
- **5) Candado / verificación:** Tests en `src/lib/ecf/ecf.test.ts` validando C14N inclusivo y compatibilidad `.NET`.

### ERR-004 — `Los datos correspondientes al representante fueron alterados en el XML de postulación` (Paso 1)
- **1) Fecha / Hilo:** 27-11-2026 · Hilo 1 (`o`).
- **2) Mensaje exacto / síntoma:** `Los datos correspondientes al representante fueron alterados en el XML de postulación, favor corregir y volver a enviar.`
- **3) Causa raíz:** El fix de `ERR-003` compactó el XML **de salida** y eliminó `\r\n  ` originales del bloque `<Representante>`. La firma ya era válida, pero el validador de postulación comparó el contenido contra el XML emitido originalmente y lo trató como alteración.
- **4) Solución aplicada (`4a80f94`):** Mantener el XML original byte por byte, insertar `<Signature>` antes del cierre raíz y aplicar compactación solo en memoria para `DigestValue`.
- **5) Candado / verificación:** **Paso 1 DGII APROBADO EN VERDE** para OXYMAT SRL (`131488791`).

### ERR-005 — Brecha inicial entre el motor e-CF y los 15 XSD / 127 columnas del Excel oficial (Paso 2)
- **1) Fecha / Hilo:** 27-11-2026 · Hilo 2 (`Start OXYMAT CerteCF Step 2`).
- **2) Mensaje exacto / síntoma:** Hallazgo prevenido antes de disparar: el parser inicial cubría ~33 columnas, pero el Excel oficial `131488791-27112026113533.xlsx` contiene **127 columnas activas** (25 `ECF` + 4 `RFCE`) abarcando `E31`–`E47`.
- **3) Causa raíz:** Faltaban formas de pago múltiples, impuestos adicionales/ISC, subcantidades, otra moneda, transporte/aduanas (`E46`), pagos al exterior (`E47`), descuentos/recargos globales/por línea y dependencias `E33`/`E34`.
- **4) Solución aplicada (`f625ead`, `6150e91`, `ce32c91`, `19f44ff`, `c8933cd`):** Descargar los 15 XSD oficiales v1.0 y alinear `tipos.ts`, `xml.ts`, `validador-xsd.ts` y `excel-pruebas.ts`; implementar orden topológico, polling `ConsultaResultado`, hora RD y descarga de XML `< 250Mil`. El Verifier atrapó `MontoPago` obligatorio en `FormaDePago`, variante `E44` en `ImpuestosAdicionales` y cardinalidad `1..10` en `ANECF`.
- **5) Candado / verificación:** Validación independiente `xmlschema 3.4.5` (`29/29 válidos`) + test integral `src/lib/ecf/pkcs12-xsd-excel.test.ts`.

### ERR-006 — 3 rechazos en ensayo `TesteCF`: `E41` (`IndicadorMontoGravado`) y `E34`/`E41` (`MontosubRecargo`) (Paso 2)
- **1) Fecha / Hilo:** 27-11-2026 · Hilo 2 (`Start OXYMAT CerteCF Step 2`).
- **2) Mensaje exacto / síntoma:** En `TesteCF` pasaron 22/25 a la primera; `E410000000007`/`E410000000008`: `El campo IndicadorMontoGravado no es válido`; `E340000000002`/`E410000000007`: `El campo MontosubRecargo no es válido`.
- **3) Causa raíz:** `src/lib/ecf/xml.ts` omitía `<IndicadorMontoGravado>0</IndicadorMontoGravado>` en `E41`. Además, el Excel DGII usa el encabezado con typo `MontosubRecargo` y el fallback solo corría si el arreglo estaba vacío.
- **4) Solución aplicada (`e6ab7db`):** Emitir `IndicadorMontoGravado` también en `E41` y leer `MontoSubRecargo`/`MontosubRecargo` por índice en cada ítem.
- **5) Candado / verificación:** Auditoría automatizada `TOTAL MISSING TAGS ACROSS ALL 25 CASES: 0` + aserciones explícitas para `E410000000007` y `E340000000002` en `pkcs12-xsd-excel.test.ts`.

### ERR-007 — 20/25 rechazados en el primer envío a `CerteCF` por formato literal decimal (Paso 2)
- **1) Fecha / Hilo:** 27-11-2026 · Hilo 2 (`Start OXYMAT CerteCF Step 2`).
- **2) Mensaje exacto / síntoma:** En `TesteCF` pasaban, pero en `CerteCF` 20 de 25 casos fueron rechazados sin quemar secuencia (`secuenciaUtilizada = false`).
- **3) Causa raíz:** `CerteCF` compara el texto decimal exacto contra el Excel oficial, no solo equivalencia numérica: `1500.00` vs `1500.0000`, `57.00` vs `57.0000`, `1.00` vs `1`, `24.00` vs `24`, `5` vs `5.00`, `1` vs `1.00`/`10.00`. Los `E33`/`E34` fallaron en cascada por sus bases.
- **4) Solución aplicada (`4423cce`, `2f50643`):** Preservar el texto literal de los 7 campos numéricos mediante propiedades `*Texto` en `tipos.ts` / `excel-pruebas.ts` / `xml.ts`.
- **5) Candado / verificación:** Test automatizado en `src/lib/ecf/pkcs12-xsd-excel.test.ts` auditando **2,360/2,360 celdas útiles** con 0 discrepancias y 29/29 XSD válidos.

### ERR-008 — Riesgo de romper `CodigoSeguridad` de `RFCE` ya aceptados al reintentar el Excel (Paso 2)
- **1) Fecha / Hilo:** 27-11-2026 · Hilo 2 (`Start OXYMAT CerteCF Step 2`).
- **2) Mensaje exacto / síntoma:** Riesgo detectado tras aceptación parcial: re-correr el Excel re-firmaba los 4 `E32 < 250Mil` con nueva `FechaHoraFirma` y cambiaba el `CodigoSeguridad` ya registrado en sus `RFCE` aceptados.
- **3) Causa raíz:** El runner no distinguía casos ya aceptados de casos pendientes y podía re-firmar XML que debían quedar inmutables.
- **4) Solución aplicada (`e138094`):** En `src/app/api/ecf/pruebas/ejecutar-excel/route.ts`, cargar registros previos de `ecf_envios` por `(rnc_emisor, ambiente, encf)` y reutilizar sin re-firmar ni re-enviar cualquier caso `aceptado` o `aceptado_condicional`.
- **5) Candado / verificación:** Tests de idempotencia en `src/app/api/ecf/pruebas/ejecutar-excel/ejecutar-excel.test.ts`.

### ERR-009 — Cola lenta en `CerteCF` (`En Proceso` ~4 min) y 5 casos viejos con `secuenciaUtilizada = false` (Paso 2)
- **1) Fecha / Hilo:** 27-11-2026 · Hilo 2 (`Start OXYMAT CerteCF Step 2`).
- **2) Mensaje exacto / síntoma:** Un envío de 20 casos tardó ~4 minutos y dejó varios `En Proceso`; luego el portal marcaba `20/21` comprobantes y `0/4` RFCE aunque la tabla local mostraba `25/25 aceptados`.
- **3) Causa raíz:** Saturación transitoria de la cola DGII; además, 5 casos aceptados antes del fix decimal (`E430000000010` + 4 `RFCE`) conservaban `<CantidadItem>1.00</CantidadItem>` y `secuenciaUtilizada = false`, por lo que no debían reutilizarse como definitivos.
- **4) Solución aplicada:** No reenviar mientras `TrackId` siguen `En Proceso`; consultar `ConsultaResultado`. Reenviar limpio los 5 casos con `<CantidadItem>1</CantidadItem>` y generar los 4 nuevos XML íntegros `< 250Mil` (`131488791E320000000011.xml`, `...13.xml`, `...14.xml`, `...15.xml`).
- **5) Candado / verificación:** **Paso 2 DGII APROBADO EN VERDE (`21/21` Comprobantes + `4/4` RFCE + `4/4` `< 250Mil`)**.

### ERR-010 — Selector de ambiente volvía a `TesteCF` al recargar + bloqueo de descargas múltiples en Chrome (Paso 2)
- **1) Fecha / Hilo:** 27-11-2026 · Hilo 2 (`Start OXYMAT CerteCF Step 2`); solución de persistencia en Hilo 3.
- **2) Mensaje exacto / síntoma:** Al recargar `/dashboard/configuracion/facturacion-electronica`, el selector regresaba a `TesteCF`; además Chrome bloqueaba 3 de 4 descargas automáticas de XML.
- **3) Causa raíz:** El ambiente elegido no persistía por usuario/configuración y la UI disparaba múltiples descargas automáticas en una sola acción.
- **4) Solución aplicada:** Persistir ambiente (`TesteCF`/`CerteCF`) en `ecf_config` para `admin` + `localStorage` para `contador`/fallback, manteniendo bloqueada la persistencia automática de `Producción`. Operativamente, descargar XML `< 250Mil` uno por uno.
- **5) Candado / verificación:** Persistencia cubierta en la UI del portal e-CF durante Hilo 3; Paso 3 aprobado sin ambigüedad de ambiente.

### ERR-011 — Diferencia crítica del XSD `ACECF_v.1.0.xsd`: `MontoTotal` exige 2 decimales obligatorios (Paso 3 — prevenido)
- **1) Fecha / Hilo:** 27-11-2026 · Hilo 3 (`DGII Step 3 ACECF Approval Tests`).
- **2) Mensaje exacto / síntoma:** Hallazgo antes de enviar: en `e-CF`, `Decimal18D2Validation` permite decimales opcionales; en `ACECF_v.1.0.xsd`, el patrón `[0-9]+(\.[0-9]{2})` exige exactamente `.dd`.
- **3) Causa raíz:** El Excel oficial Paso 3 guarda `MontoTotal` en formato General (`228460.5`, `25000000`, `400000`); emitirlo crudo falla XSD. Además `DateValidation` usa sintaxis regex `.NET` `(?:20|20)` que requiere normalización al auditar con Python `xmlschema`.
- **4) Solución aplicada:** Normalización exacta sin pérdida flotante a 2 decimales en `generarXmlAcecf` + `parsearExcelAcecfDgii`, refuerzo de `validarAcecf` y confirmación del endpoint/campo multipart en el OpenAPI DGII en vivo (`POST /{ambiente}/aprobacioncomercial/api/aprobacioncomercial`, archivo `<RNCComprador><eNCF>.xml`).
- **5) Candado / verificación:** Test candado 11/11 contra Excel real y `ACECF_v.1.0.xsd`; **Paso 3 aprobado en verde a la primera (`11/11`)**.

### ERR-012 — `El campo TelefonoEmisor del área Emisor de la sección Encabezado de la línea 1 no es válido` (Paso 4 `CerteCF`)
- **1) Fecha / Hilo:** 28-11-2026 · Hilo 4 (`Paso 4 DGII en CerteCF OXYMAT`).
- **2) Mensaje exacto / síntoma:** `El campo TelefonoEmisor del área Emisor de la sección Encabezado de la línea 1 no es válido` (`E310000001001`, `secuenciaUtilizada: true`, detenido en caso #1 por `detenidoPorRechazo`).
- **3) Causa raíz:** `TelefonoValidationType` exige `\d{3}-\d{3}-\d{4}` (máx. 12 caracteres). La configuración traía `+1 809-604-6949` y el fallback local traía `8297417125`; `xmlTablaTelefonosEmisor` emitía el valor crudo y el validador no cubría ese tipo.
- **4) Solución aplicada (`25de738`):** `normalizarTelefonoDgii` convierte `+1 809-604-6949`/`8297417125` a `809-604-6949`/`829-741-7125`, omite valores no normalizables, añade `RE_TELEFONO` al validador XSD y corrige el fallback de OXYMAT.
- **5) Candado / verificación:** Test `ERR-012` en `src/lib/ecf/simulacion-paso4.test.ts` para normalización y rechazo de teléfonos inválidos.

### ERR-013 — `fetch failed` en 3/4 `RFCE` + descarga prematura de XML `< 250Mil` reinició Paso 4 (`CerteCF`)
- **1) Fecha / Hilo:** 28-11-2026 · Hilo 4 (`Paso 4 DGII en CerteCF OXYMAT`).
- **2) Mensaje exacto / síntoma:** `Las pruebas de simulación de eCF han sido reiniciadas debido a que se han rechazado comprobantes. - No se ha encontrado el Resumen de Factura de Consumo Electrónica asociada a la Factura de Consumo Electrónica recibida, o en su defecto, no se encuentra en un estado válido. Antes de enviar la factura, procurar enviar su Resumen Electrónico y que este haya sido aceptado.`
- **3) Causa raíz:** `fc.dgii.gov.do/certecf/recepcionfc` tuvo 3 cortes transitorios (`TypeError: fetch failed`) en `E320000001103`, `1105` y `1106`; el runner no reintentaba red transitoria. Además la UI habilitaba descargas `< 250Mil` aunque solo `1/4` RFCE estaba aceptado.
- **4) Solución aplicada (`5c86962`):** `enviarEcfDgiiConReintentoRed` reintenta hasta 3 veces con backoff (`1.2s`, `2.4s`) ante `fetch failed`/`ECONNRESET`/`ETIMEDOUT`/`socket`, reenviando exactamente el mismo XML firmado. `BloqueCuartoPasoDgii` bloquea descargas y muestra alerta roja hasta tener `4/4` RFCE aceptados/condicionales.
- **5) Candado / verificación:** Test `ERR-013` en `src/app/api/ecf/pruebas/ejecutar-simulacion/ejecutar-simulacion.test.ts` simulando dos fallos seguidos y validando 3 intentos con el mismo XML hasta `aceptado`; **Paso 4 aprobado (`25/25` + `4/4`)**.

### ERR-014 — Cuatro bugs del receptor atrapados antes de Producción/Paso 7 (prevenidos)
- **1) Fecha / Hilo:** 28-11-2026 · Hilo 5 (`Electronic Invoicing Merge Readiness`).
- **2) Mensaje exacto / síntoma:** Hallazgos prevenidos antes de exponer receptor: `<ACECF>` validaba el RNC incorrecto; `TotalITBIS` se exigía incluso en exentos; `FechaHoraAcuseRecibo` podía salir UTC; XMLDSig con prefijo `ds:` y custodia `.p12` por RNC necesitaban hardening.
- **3) Causa raíz:** En la prueba real DGII simula un comprador que aprueba/rechaza comprobantes emitidos por OXYMAT: la validación correcta es `RNCEmisor = 131488791`; `RNCComprador` puede ser el comprador simulado. Los e-CF exentos pueden omitir `TotalITBIS`. `ARECF_v1.0.xsd` exige hora `dd-MM-yyyy HH:mm:ss` operativamente en `America/Santo_Domingo`. El verificador necesitaba allowlist exacta y rechazo de bypass estructurales.
- **4) Solución aplicada (`46e8edf`, `9a51dc2`, `4d8bf9b`):** `node-forge` puro; verificador XMLDSig endurecido (`ds:`, `RSA-SHA1`/`RSA-SHA256`, allowlist exacta de URIs sin `.trim()`, jerarquía estricta, rechazo de `<Signature>` anidada y certificados vencidos); receptor migrado a parser estructural por ruta XSD sobre XML canónico sin comentarios/CDATA/namespaces ajenos (`ACECF` `RNCEmisor || RNCComprador`, `TotalITBIS` opcional solo en exentos/tasa 0%, hora RD, multipart case-insensitive + BOM, credenciales `ECF_P12_BASE64_<rnc>`); `maxDuration = 60` en runners.
- **5) Candado / verificación:** `pkcs12-xsd-excel.test.ts` (30 tests), `ecf.test.ts` (42 tests), `receptor.test.ts` (21 tests); auditoría pre-`main` `[accepted]` en `docs/revisiones/20261128-ecf-pasos-2-7.md` y promoción a `main` (`1105529`).

### ERR-015 — Certificado receptor ausente en Vercel Production → `InternalServerError` en Paso 8
- **1) Fecha / Hilo:** 01-12-2026 · Hilo 6 (`DGII Paso 5 RI PDF Generation`, `68abdafb-3933-41f1-9088-32da55532ac9`).
- **2) Mensaje exacto / síntoma:** Al presionar «ENVIAR PRUEBA DE COMPROBANTES», la DGII recibió `InternalServerError` (log del portal ~8:44 AM).
- **3) Causa raíz:** Faltaban `ECF_CERT_PEM_131488791` / `ECF_KEY_PEM_131488791` en Vercel Production; el receptor no podía firmar los `<ARECF>` aunque la aplicación y las URLs ya estaban publicadas.
- **4) Solución aplicada:** Extracción legítima del certificado desde `ecf_config` mediante RPC `obtener_ecf_secreto_firma` + descifrado local con `ECF_ENCRYPTION_KEY` (sin escribir secretos en docs ni commits), carga como variables de entorno sensibles de producción en Vercel y redeploy `dpl_GnQ5Mpw2WWbePPokETBZ6zcmzztd` (READY ~8:55 AM).
- **5) Candado / verificación:** Sonda E2E post-fix (~8:58 AM): semilla `200` → token `200` → recepción `200` → `<ARECF>` `Estado=0` (`RECIBIDO`) firmado digitalmente; Pasos 8–9 aprobados en verde. El runbook de reactivación exige verificar por nombre las variables receptoras antes de pulsar pruebas DGII.

### ERR-016 — Proxy sensible a mayúsculas/minúsculas → `HTTP BadRequest` en Paso 10
- **1) Fecha / Hilo:** 01-12-2026 · Hilo 6 (`DGII Paso 5 RI PDF Generation`, `68abdafb-3933-41f1-9088-32da55532ac9`).
- **2) Mensaje exacto / síntoma:** `fallo en la comunicación con su servicio de autenticación, Error: HTTP BadRequest` (portal DGII, reintentos ~10:10 y 10:52 AM).
- **3) Causa raíz:** La especificación DGII exige servicios insensibles a mayúsculas/minúsculas. El arnés DGII llamó rutas capitalizadas tipo `/fe/Autenticacion/api/ValidacionCertificado`; el proxy solo reconocía minúsculas, redirigía a `/login` y el POST de la semilla firmada caía en la página de login, terminando en `HTTP 400/BadRequest`. Los Pasos 8–9 pasaron porque esa etapa autenticó en minúsculas.
- **4) Solución aplicada:** Commit `0a6058f` en `main`: `canonizarRutaReceptorEcf` en `src/lib/supabase/proxy.ts` canoniza por rewrite interno cualquier capitalización válida de las rutas receptoras e-CF sin abrir rutas ajenas. Deploy `dpl_BfubQZSXPTB8QiFV8cm9GWMnpw` READY ~3:10 PM.
- **5) Candado / verificación:** 5 tests en `src/lib/supabase/proxy.test.ts`; sonda E2E con rutas 100 % capitalizadas estilo DGII en verde (semilla `200` → token → aprobación comercial `200`) y control de que `/dashboard` sigue protegido; Pasos 10–11 aprobados en verde.

---

## 5. Progreso de los 15 pasos de certificación DGII — OXYMAT SRL (`131488791`)

- [x] **Paso 1 — Postulación Desarrollo Propio (`CerteCF`)** — Aprobado en verde (`27-11-2026`).
- [x] **Paso 2 — Pruebas de Datos e-CF (`CerteCF`)** — Aprobado en verde: `21/21` Comprobantes + `4/4` Resúmenes `RFCE` + `4/4` XML `< 250Mil` (`27-11-2026`).
- [x] **Paso 3 — Pruebas de Datos Aprobación Comercial (`ACECF`, 11 filas)** — Aprobado en verde a la primera (`28-11-2026`, `80e5c42`).
- [x] **Paso 4 — Pruebas de Simulación e-CF (`25/25` en orden 18/3/4 + `4/4` `< 250Mil`, `secuenciaBase=1201`)** — Aprobado en verde (`28-11-2026`, `5c86962`). Respaldo completo en `/root/referencias/ecf-oxymat/paso4-simulacion-1201/`.
- [x] **Paso 5 — Pruebas de Simulación Representación Impresa (11 PDFs con QR oficial, ≤ 10 MB)** — Completado y subido al portal DGII (`28-11-2026`). Los 11 PDFs quedaron verificados automáticamente: plantillas reales del sistema vía Chromium print, QR byte-exact vs manifiesto `1201`, literales exactos vs XML, geometría QR ≥ 2 cm del borde, `qpdf` limpio, total `585,640` bytes. Evidencia en `/root/referencias/ecf-oxymat/paso5-ri-pdf/` + `manifiesto-paso5.json`.
- [x] **Paso 6 — Validación Representación Impresa** — Aprobado en verde (`30-11-2026`, `d506c24`): la DGII validó los 11 PDFs y códigos QR del Paso 5.
- [x] **Paso 7 — URL Servicios Prueba** — Completado/aprobado (`01-12-2026`): URLs públicas HTTPS registradas para `https://ferreteria.medoxigas.com/api/ecf/131488791`.
- [x] **Paso 8 — Inicio Prueba Recepción e-CF** — Aprobado en verde (`01-12-2026`) tras corregir `ERR-015` y redeploy `dpl_GnQ5Mpw2WWbePPokETBZ6zcmzztd`.
- [x] **Paso 9 — Recepción e-CF** — Aprobado en verde (`01-12-2026`): la DGII envió e-CF válidos/negativos y el receptor respondió `<ARECF>` firmado conforme a `ARECF_v1.0.xsd`.
- [x] **Paso 10 — Inicio Prueba Recepción Aprobación Comercial** — Aprobado en verde (`01-12-2026`) tras corregir `ERR-016` con `0a6058f` y redeploy `dpl_BfubQZSXPTB8QiFV8cm9GWMnpw`.
- [x] **Paso 11 — Recepción Aprobación Comercial** — Aprobado en verde (`01-12-2026`): la DGII envió `<ACECF>` firmados simulando aprobación/rechazo de comprobantes emitidos por OXYMAT (`RNCEmisor = 131488791`) con rutas capitalizadas.
- [x] **Paso 12 — URL Servicios Producción** — Completado/aprobado (`01-12-2026`): URLs definitivas confirmadas (`ferreteria.medoxigas.com/api/ecf/131488791`).
- [ ] **Paso 13 — Declaración Jurada** — **En pausa deliberada.** Cuando se reactive: descargar, firmar XMLDSig sin alterar bytes ni nombre original, y subir al portal.
- [ ] **Paso 14 — Verificación Estatus** — **En pausa deliberada.** Confirmación final de estatus por DGII.
- [ ] **Paso 15 — Finalizado** — **En pausa deliberada.** Autorización como Emisor Electrónico y corte desde Alegra usando `último_eNCF + 1` por serie/tipo, sin duplicar ni reiniciar secuencias.

> [!WARNING] Por qué se pausó exactamente antes de Pasos 13–15
> La investigación normativa realizada el 01-12-2026 (Ley 32-23, Decreto 587-24, Norma General 01-2020 y FAQ/oficiales DGII) concluyó que completar los Pasos 13–15 formaliza jurídicamente el cambio/activación del contribuyente como emisor/receptor en el directorio público de la DGII. Aunque Alegra no dejaría de poder emitir sus propios e-CF por sí sola, las URLs públicas de recepción de OXYMAT pasarían de Alegra a Medoxigas.
>
> Diagnóstico honesto del módulo de recepción: la UI (`/dashboard/compras/recepcion-ecf`) y la tabla `ecf_recibidos` ya existen en producción e importan XML manualmente, pero los endpoints receptores certificados (`/api/ecf/[rnc]/fe/recepcion/api/ecf` y `/api/ecf/[rnc]/fe/aprobacioncomercial/api/ecf`) son actualmente **stateless**: validan, firman y responden correctamente el acuse, pero todavía **no persisten automáticamente** los XML entrantes en `ecf_recibidos`. Pausar antes de Pasos 13–15 protege la operación real en Alegra hasta que Waldy decida migrar y se cierre esa pieza.

### Requisitos transversales antes de producción/reactivación

- [x] **Migración `node-forge` + hardening receptor integrados (`46e8edf`, `9a51dc2`, `4d8bf9b`):** `src/lib/ecf/pkcs12.ts` libre de `openssl`, receptor endurecido y verificado (`[accepted]`).
- [x] **Certificado receptor en Vercel Production configurado (`ERR-015` cerrado):** variables receptoras de OXYMAT cargadas como secretos de plataforma y sonda E2E en verde. Nunca documentar valores.
- [x] **Rutas receptoras case-insensitive (`ERR-016` cerrado):** `0a6058f` + `src/lib/supabase/proxy.test.ts`; `main` sincronizado en `feat/pos-alegra-exacto` (`f854d89`).
- [x] **Auditoría pre-`main` (Gemini 4 Neon High)** aprobada (`[accepted]`, 0 bloqueantes) en `docs/revisiones/20261128-ecf-pasos-2-7.md` y promovida a `main`.
- [ ] **Persistencia automática de XML entrantes en `ecf_recibidos`:** pieza chica pendiente, obligatoria antes de finalizar Pasos 13–15 si se reactiva.
- [ ] **Repetición limpia para MEDOXIGAS ALC, SRL (`130893489`):** solo si/cuando Waldy ordene reactivar y después de cerrar OXYMAT por completo.

---

## 6. Modo Dormido / Candado de Seguridad y Runbook de Reactivación Rápida

### Estado dormido (regla operativa actual)

1. **La facturación electrónica e-CF propia NO está en uso.** La operación fiscal real de OXYMAT/Medoxigas sigue en Alegra.
2. **La UI se queda visible a propósito, en modo solo consulta/revisión:** `/dashboard/configuracion/facturacion-electronica`, `/dashboard/compras/recepcion-ecf` y las tarjetas e-CF en Facturación pueden abrirse para que Waldy revise el trabajo realizado, pero no deben interpretarse como una invitación a activar el sistema.
3. **El envío saliente queda bloqueado en duro por servidor.** La variable `ECF_EMISION_HABILITADA` debe permanecer ausente/distinta de `ACTIVA`. Solo el valor exacto `ECF_EMISION_HABILITADA=ACTIVA` permite emisión saliente, y únicamente después de una orden explícita de Waldy.
4. **Cobertura esperada del candado Track 1A:** `src/lib/ecf/cliente-dgii.ts`, `src/lib/facturacion/emision-ecf-acciones.ts`, runners de pruebas, switch `ecf_config.activo = true` y auto-emisión al guardar factura en `src/components/documento-venta/documento-venta-form.tsx`.
5. **Candado automático:** `src/lib/ecf/candado-emision.test.ts` debe fallar si alguien reconecta emisión, relaja el gate o activa el switch sin la variable de servidor.
6. **Queda intacto:** motor XML/RFCE/ACECF/ARECF, firma XMLDSig, custodia cifrada `.p12`, receptor multi-RNC, tablas `ecf_envios`/`ecf_recibidos`, UI, XSD/Excel de referencia, PDFs/QR y todo el historial de certificación.

### Lo que ningún agente puede hacer sin orden explícita de Waldy

- Habilitar `ECF_EMISION_HABILITADA=ACTIVA` en cualquier entorno.
- Poner `ecf_config.activo = true` para cualquier RNC.
- Disparar envíos o runners contra `TesteCF`, `CerteCF` o `eCF` Producción.
- Reconectar la emisión automática al guardar factura.
- Relajar, borrar o esquivar `src/lib/ecf/candado-emision.test.ts`.
- Completar Pasos 13–15 en el portal DGII.
- Escribir secretos, PEM, contraseñas `.p12`, tokens o valores `.env*` en Markdown, prompts, logs o commits.

### Pieza chica pendiente antes de finalizar Pasos 13–15

Implementar persistencia automática e idempotente en los endpoints receptores certificados:

1. En `POST /api/ecf/[rnc]/fe/recepcion/api/ecf`, después de validar XSD/firma y antes o después de firmar el `<ARECF>` (según la transacción final que se diseñe), insertar/actualizar el XML entrante en `public.ecf_recibidos` con RNC de ruta, e-NCF, emisor/comprador, tipo, estado, XML crudo, acuse generado, respuesta y timestamps.
2. En `POST /api/ecf/[rnc]/fe/aprobacioncomercial/api/ecf`, persistir igualmente el `<ACECF>` entrante y su resultado, sin duplicar por reintentos DGII.
3. La escritura debe ser idempotente ante reenvíos DGII y no debe convertir en rechazo un XML válido por un error posterior de persistencia sin una estrategia explícita de reintento/alerta.
4. Agregar tests unitarios/integration y, si toca SQL, pgTAP local. Luego verificar que `/dashboard/compras/recepcion-ecf` muestre los XML recibidos sin importación manual.

### Runbook de reactivación rápida (solo con orden explícita de Waldy)

> La acción operativa de prender el candado toma ~2 minutos una vez cerrada la pieza de persistencia; el redeploy/restart puede tardar más. No improvisar pasos ni omitir verificaciones.

1. **Orden explícita:** confirmar por escrito de Waldy: RNC objetivo, ambiente (`TesteCF`, `CerteCF` o `eCF`) y si autoriza completar Pasos 13–15.
2. **Cerrar persistencia:** implementar y verificar la pieza de `ecf_recibidos` descrita arriba. Sin esto, no se debe formalizar el cambio de receptor.
3. **Verificación local:** `pnpm typecheck`, `pnpm check`, `pnpm test`; si hubo SQL, `bash scripts/pgtap-local.sh`; si hubo rutas/proxy/runners, `pnpm build`.
4. **Verificación de plataforma:** confirmar que existen las variables receptoras por nombre (`ECF_CERT_PEM_131488791`/`ECF_KEY_PEM_131488791` o el par `.p12` equivalente) sin imprimir valores; hacer sonda de semilla/validación con `curl`.
5. **Prender candado:** configurar `ECF_EMISION_HABILITADA=ACTIVA` en el entorno autorizado (Vercel Production o preview, según la orden) y redeploy/restart correspondiente.
6. **Activar RNC:** marcar `ecf_config.activo = true` solo para el RNC autorizado, preferiblemente desde la UI. La activación de BD por sí sola no basta si falta la variable de servidor.
7. **Sonda controlada:** probar primero en el ambiente autorizado por Waldy (nunca asumir Producción). Confirmar que las rutas capitalizadas siguen canonizando (`ERR-016`).
8. **Portal DGII:** completar Paso 13 (Declaración Jurada firmada byte-intacta), Paso 14 (Verificación Estatus) y Paso 15 (Finalizado).
9. **Corte operativo:** migrar emisión desde Alegra usando `último_eNCF + 1` por serie/tipo, sin duplicar ni reiniciar secuencias. Mantener monitoreo de `ecf_envios` y `ecf_recibidos` durante los primeros días.
10. **MEDOXIGAS ALC, SRL (`130893489`):** repetir el flujo limpio solo después de cerrar OXYMAT y con nueva autorización de Waldy.

---

## 7. Protocolo para agregar nuevos errores y respaldo en Obsidian/Google Drive

Cada vez que aparezca un error nuevo con la DGII (si el sistema se reactiva, durante Pasos 13–15 o en producción), agregar una entrada `ERR-0XX` en la Sección 4 con estos 5 campos obligatorios:
1. **Fecha / Hilo**
2. **Mensaje exacto DGII** (copiado literal) o síntoma verificado
3. **Causa raíz** (`archivo:línea` cuando aplique)
4. **Solución aplicada** (commit SHA, deploy o cambio operativo)
5. **Candado automático / verificación** (test unitario/XSD, regla Biome, sonda o checklist que impide repetirlo)

> [!TIP] Cómo llevarlo a Obsidian y Google Drive
> - Archivo versionado en el repo: `docs/bitacora-ecf-dgii.md`
> - Copia lista para respaldo fuera del repo: `/root/referencias/ecf-oxymat/BITACORA-ECF-DGII-OBSIDIAN.md`
> - Incluye frontmatter YAML, callouts nativos de Obsidian (`[!IMPORTANT]`, `[!TIP]`, `[!WARNING]`), tablas Markdown y cero secretos: puedes arrastrarlo directo a tu bóveda de Obsidian y sincronizarlo con Google Drive con total seguridad.
