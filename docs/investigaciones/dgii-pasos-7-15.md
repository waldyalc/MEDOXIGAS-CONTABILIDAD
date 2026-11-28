---
title: "DGII CerteCF — guía operativa Pasos 6 al 15"
created: 2026-11-28
updated: 2026-11-28
empresa_piloto: "OXYMAT, SRL (RNC 131488791)"
estado: "Paso 6 en validación DGII"
---

# DGII CerteCF — guía técnica y operativa de los Pasos 6 al 15

> **Alcance:** certificación como Emisor Electrónico de **OXYMAT, SRL (`131488791`)** en `CerteCF`, y repetición posterior para **MEDOXIGAS ALC, SRL (`130893489`)**. Este documento no contiene contraseñas, claves privadas, tokens ni valores de variables de entorno.

## 1. Estado actual

- **Pasos 1–5:** completados y en verde para OXYMAT.
- **Paso 5 — Pruebas de Simulación Representación Impresa:** los 11 PDFs fueron generados, verificados y **subidos al portal DGII**.
- **Paso actual:** **Paso 6 — Validación Representación Impresa**, en espera de aprobación manual de la DGII.
- **Producción actual:** Alegra sigue operando sin interrupción. Ninguna prueba de `CerteCF` consume secuencias reales ni altera la operación en Alegra.
- Los runners internos de pruebas DGII (`ejecutar-excel`, `ejecutar-acecf`, `ejecutar-simulacion`) declaran `maxDuration = 60` para evitar cortes por el timeout serverless por defecto.

## 2. Mapa exacto de los 15 pasos del portal CerteCF

| Paso | Nombre del portal | Estado OXYMAT |
| ---: | --- | --- |
| 1 | Postulación Desarrollo Propio | ✅ Aprobado |
| 2 | Pruebas de Datos e-CF | ✅ Aprobado |
| 3 | Pruebas de Datos Aprobación Comercial | ✅ Aprobado |
| 4 | Pruebas de Simulación e-CF | ✅ Aprobado |
| 5 | Pruebas de Simulación Representación Impresa | ✅ Completado y subido |
| 6 | Validación Representación Impresa | 🟡 En curso — espera manual DGII |
| 7 | URL Servicios Prueba | ⬜ Pendiente |
| 8 | Inicio Prueba Recepción e-CF | ⬜ Pendiente |
| 9 | Recepción e-CF | ⬜ Pendiente |
| 10 | Inicio Prueba Recepción Aprobación Comercial | ⬜ Pendiente |
| 11 | Recepción Aprobación Comercial | ⬜ Pendiente |
| 12 | URL Servicios Producción | ⬜ Pendiente |
| 13 | Declaración Jurada | ⬜ Pendiente |
| 14 | Verificación Estatus | ⬜ Pendiente |
| 15 | Finalizado | ⬜ Pendiente |

## 3. Paso 6 — Validación Representación Impresa

Es una etapa **pasiva**: la DGII revisa manualmente los 11 PDFs de representación impresa y sus códigos QR subidos en el Paso 5.

### Qué hacer

1. No reenviar ni regenerar los PDFs mientras el portal siga en validación.
2. Conservar como evidencia la carpeta local `/root/referencias/ecf-oxymat/paso5-ri-pdf/` y su `manifiesto-paso5.json`.
3. Si la DGII rechaza una representación, copiar el mensaje literal en `docs/bitacora-ecf-dgii.md` como un nuevo `ERR-0XX` antes de tocar plantillas o QR.
4. Solo continuar al Paso 7 cuando el portal marque la validación en verde.

## 4. Paso 7 — URL Servicios Prueba

En este paso se registran las URLs públicas HTTPS del receptor electrónico. Para OXYMAT deben quedar exactamente así:

| Servicio | Método | URL pública OXYMAT |
| --- | --- | --- |
| Autenticación Semilla | `GET` | `https://ferreteria.medoxigas.com/api/ecf/131488791/fe/autenticacion/api/semilla` |
| Autenticación Validación | `POST` | `https://ferreteria.medoxigas.com/api/ecf/131488791/fe/autenticacion/api/validacioncertificado` |
| Recepción e-CF | `POST` | `https://ferreteria.medoxigas.com/api/ecf/131488791/fe/recepcion/api/ecf` |
| Recepción Aprobación Comercial | `POST` | `https://ferreteria.medoxigas.com/api/ecf/131488791/fe/aprobacioncomercial/api/ecf` |

Cuando OXYMAT termine 100 %, se repetirá el mismo patrón para MEDOXIGAS cambiando el RNC:

`https://ferreteria.medoxigas.com/api/ecf/130893489/...`

### Prerrequisito obligatorio en Vercel Production antes de pulsar Paso 8

Antes de iniciar la prueba de recepción, el despliegue de producción debe poder **firmar los acuses `<ARECF>`** con el certificado del receptor para el RNC. Configurar en Vercel Production una de estas dos custodias, nunca ambas de forma inconsistente:

1. **PEM por RNC:**
   - `ECF_CERT_PEM_131488791`
   - `ECF_KEY_PEM_131488791`
2. **PKCS#12 codificado por RNC:**
   - `ECF_P12_BASE64_131488791`
   - `ECF_P12_PASS_131488791`

Además:

- `ECF_ENCRYPTION_KEY` ya existe en el entorno y debe conservarse.
- `ECF_TOKEN_SECRET` puede usarse para separar el secreto de tokens del receptor; si no existe, el sistema usa la custodia servidor ya configurada.
- No escribir valores reales en tickets, documentación, chats ni commits.
- Verificar que el despliegue activo de `https://ferreteria.medoxigas.com` incluya la migración de `src/lib/ecf/pkcs12.ts` a `node-forge`; el binario `openssl` no existe en el runtime Serverless de Vercel.
- Probar en vivo con `curl` **antes** de presionar el botón de inicio del Paso 8 en CerteCF.

## 5. Pasos 8–9 — Inicio Prueba Recepción e-CF y Recepción e-CF

### Flujo que ejecutará la DGII

1. La DGII llama `GET /fe/autenticacion/api/semilla`.
2. Firma la semilla recibida y la envía a `POST /fe/autenticacion/api/validacioncertificado`.
3. Si la semilla firmada es válida, el servidor devuelve un token Bearer temporal.
4. La DGII envía e-CFs de prueba a `POST /fe/recepcion/api/ecf` usando `multipart/form-data`, campo `xml`, y encabezado `Authorization: Bearer <token>`.
5. El servidor debe responder `HTTP 200` con `content-type: application/xml` y un acuse `<ARECF>` firmado con XMLDSig conforme a `ARECF_v1.0.xsd`.

### Contrato del `<ARECF>`

- Raíz: `<ARECF>`.
- Nodo obligatorio: `<DetalleAcusedeRecibo>`.
- `Version`: `1.0`.
- `RNCEmisor`: RNC del emisor del e-CF recibido.
- `RNCComprador`: RNC receptor/comprador; para estas pruebas debe corresponder con el RNC de la ruta cuando aplique.
- `eNCF`: comprobante recibido.
- `Estado`:
  - `0` = e-CF recibido.
  - `1` = e-CF no recibido.
- `CodigoMotivoNoRecibido` cuando `Estado = 1`:
  - `1` = error de especificación.
  - `2` = error de firma digital.
  - `3` = envío duplicado.
  - `4` = RNC comprador no corresponde.
- `FechaHoraAcuseRecibo`: formato exacto `dd-MM-yyyy HH:mm:ss` en hora de República Dominicana (`America/Santo_Domingo`, UTC-4), nunca la hora UTC cruda del servidor.

### Casos que debe soportar el receptor

- e-CF válido firmado correctamente → `Estado 0` y `<ARECF>` firmado.
- e-CF exento **sin `<TotalITBIS>`** → no debe rechazarse solo por ausencia de ese tag; tratado como operación exenta/ITBIS cero según corresponda.
- XML mal formado o campos faltantes → `Estado 1`, `CodigoMotivoNoRecibido 1`.
- Firma XMLDSig inválida → `Estado 1`, `CodigoMotivoNoRecibido 2`.
- Envío duplicado, cuando la DGII lo incluya como caso negativo → `Estado 1`, `CodigoMotivoNoRecibido 3`.
- `RNCComprador` distinto del receptor probado → `Estado 1`, `CodigoMotivoNoRecibido 4`.
- Sin token o token expirado → `HTTP 401`, sin acuse.
- El `<ARECF>` de salida debe usar XMLDSig compatible con DGII, incluyendo firmas con prefijo `ds:` cuando corresponda, canonicalización inclusiva y certificado en `<X509Certificate>`.

## 6. Pasos 10–11 — Inicio Prueba Recepción Aprobación Comercial y Recepción Aprobación Comercial

### Flujo que ejecutará la DGII

1. La DGII se autentica igual que en los Pasos 8–9.
2. Envía archivos `<ACECF>` firmados a `POST /fe/aprobacioncomercial/api/ecf`.
3. Esos `<ACECF>` simulan un comprador que aprueba o rechaza comprobantes **emitidos por OXYMAT**.
4. Por tanto, en los casos válidos de OXYMAT:
   - `RNCEmisor = 131488791`.
   - `RNCComprador` es el RNC del comprador simulado, **no necesariamente** el RNC de la ruta.
5. El servidor valida firma XMLDSig, estructura y campos mínimos; luego responde `HTTP 200` para confirmar recepción.

### Validaciones mínimas del `<ACECF>`

- Raíz `<ACECF>` bien formada.
- `RNCEmisor` válido y correspondiente al emisor que recibe la aprobación (`131488791` en la prueba OXYMAT).
- `RNCComprador` válido.
- `eNCF` válido y coherente con el tipo de comprobante.
- `Estado`:
  - `1` = aprobación comercial.
  - `2` = rechazo comercial.
- Si `Estado = 2`, `DetalleMotivoRechazo` es obligatorio.
- Firma XMLDSig válida.

> **Bug prevenido:** no validar `RNCComprador` contra el RNC de la ruta como si el comprador fuera OXYMAT. La validación correcta del lado receptor de aprobaciones es que `RNCEmisor` corresponda al RNC cuyos comprobantes están siendo aprobados/rechazados.

## 7. Paso 12 — URL Servicios Producción

Cuando las pruebas de recepción queden aprobadas, el portal pedirá las URLs definitivas de producción. Se registran las mismas rutas públicas HTTPS, ya apuntando al despliegue productivo estable:

- `https://ferreteria.medoxigas.com/api/ecf/131488791/fe/autenticacion/api/semilla`
- `https://ferreteria.medoxigas.com/api/ecf/131488791/fe/autenticacion/api/validacioncertificado`
- `https://ferreteria.medoxigas.com/api/ecf/131488791/fe/recepcion/api/ecf`
- `https://ferreteria.medoxigas.com/api/ecf/131488791/fe/aprobacioncomercial/api/ecf`

No registrar URLs del preview del VPS ni URLs temporales. Antes de este paso debe existir una corrida verificada en producción y la auditoría pre-`main` correspondiente.

## 8. Paso 13 — Declaración Jurada

1. Descargar desde el portal DGII el XML oficial de Declaración Jurada.
2. Firmarlo digitalmente con XMLDSig **sin alterar el XML original byte por byte**:
   - no reformatear;
   - no cambiar `\r\n`, indentación ni encoding;
   - no renombrar el archivo;
   - insertar únicamente la firma en el lugar XMLDSig correspondiente.
3. Usar el firmador del portal interno `/dashboard/configuracion/facturacion-electronica` → Paso 1 `Firmar XML`. La implementación compatible con producción usa `node-forge`, por lo que no depende del binario `openssl` del VPS.
4. Subir al portal DGII el archivo firmado conservando el **nombre original exacto** descargado.
5. Si DGII rechaza la declaración, comparar el archivo original y el firmado byte por byte antes de reintentar; no editar el contenido manualmente.

## 9. Pasos 14–15 — Verificación Estatus y Finalizado

### Paso 14 — Verificación Estatus

- Confirmar en el portal que todos los pasos quedaron validados.
- Guardar evidencia textual/captura del estatus final fuera del repo si hace falta, sin exponer secretos.
- Resolver cualquier observación DGII antes de operar en producción.

### Paso 15 — Finalizado

- OXYMAT queda autorizado como Emisor Electrónico.
- Solo entonces se prepara el corte operativo desde Alegra.

### Protocolo de corte desde Alegra

1. Levantar el inventario de series y tipos de comprobante usados por OXYMAT en Alegra.
2. Para cada serie/tipo, tomar `último_eNCF` emitido en Alegra y arrancar en Medoxigas con `último_eNCF + 1`.
3. Nunca reiniciar secuencias ni reutilizar un e-NCF ya emitido.
4. Bloquear validaciones de duplicados por `(tipo, serie, secuencia)` antes del corte.
5. Definir fecha/hora de corte, dejar Alegra en solo lectura o fuera de uso para nuevas emisiones y emitir el primer comprobante real en Medoxigas con la secuencia calculada.
6. Repetir el proceso completo para MEDOXIGAS únicamente después de cerrar OXYMAT en verde.

## 10. Checklist operativo `curl` antes de pulsar Paso 8

Ejecutar contra producción real solamente cuando Waldy lo indique. Los archivos temporales deben vivir fuera del repo y borrarse después de la prueba. No pegar tokens ni claves en el reporte.

### 10.1 Variables de conveniencia

```bash
BASE="https://ferreteria.medoxigas.com/api/ecf/131488791"
```

### 10.2 Semilla

```bash
curl -sS \
  -o /tmp/dgii-semilla.xml \
  -w 'semilla http=%{http_code} content_type=%{content_type}\n' \
  "$BASE/fe/autenticacion/api/semilla"

sed -n '1p' /tmp/dgii-semilla.xml
```

**Esperado:** `http=200`, `content_type` XML y un `<SemillaModel>` con `<valor>` y `<fecha>`.

### 10.3 Validación de certificado

1. Firmar `/tmp/dgii-semilla.xml` con el certificado autorizado usando el firmador interno o el procedimiento operativo aprobado.
2. Guardar el resultado como `/tmp/dgii-semilla-firmada.xml` sin editar manualmente su contenido.
3. Enviarla:

```bash
curl -sS \
  -o /tmp/dgii-token.json \
  -w 'validacion http=%{http_code} content_type=%{content_type}\n' \
  -F 'xml=@/tmp/dgii-semilla-firmada.xml;type=text/xml' \
  "$BASE/fe/autenticacion/api/validacioncertificado"
```

**Esperado:** `http=200` y respuesta JSON con token temporal. Extraerlo solo en memoria para la prueba:

```bash
TOKEN="$(python3 - <<'PY'
import json
print(json.load(open('/tmp/dgii-token.json'))['token'])
PY
)"
```

### 10.4 Recepción e-CF (`ARECF`)

Usar un e-CF de prueba firmado, guardado fuera del repo como `/tmp/dgii-ecf-prueba.xml`:

```bash
curl -sS \
  -o /tmp/dgii-arecf.xml \
  -w 'recepcion http=%{http_code} content_type=%{content_type}\n' \
  -H "Authorization: Bearer $TOKEN" \
  -F 'xml=@/tmp/dgii-ecf-prueba.xml;type=text/xml' \
  "$BASE/fe/recepcion/api/ecf"

sed -n '1p' /tmp/dgii-arecf.xml
```

**Esperado:** `http=200`, `content_type=application/xml`, raíz `<ARECF>`, firma XMLDSig presente y `FechaHoraAcuseRecibo` en hora RD. Comparar el reloj local de referencia con:

```bash
TZ=America/Santo_Domingo date '+%d-%m-%Y %H:%M:%S'
```

También probar el guardrail de autenticación:

```bash
curl -sS -o /tmp/dgii-sin-token.out -w 'sin_token http=%{http_code}\n' \
  -F 'xml=@/tmp/dgii-ecf-prueba.xml;type=text/xml' \
  "$BASE/fe/recepcion/api/ecf"
```

**Esperado:** `http=401`.

### 10.5 Recepción Aprobación Comercial (`ACECF`)

Usar un `<ACECF>` de prueba firmado, guardado fuera del repo como `/tmp/dgii-acecf-prueba.xml`, con `RNCEmisor = 131488791`:

```bash
curl -sS \
  -o /tmp/dgii-acecf-respuesta.json \
  -w 'aprobacion http=%{http_code} content_type=%{content_type}\n' \
  -H "Authorization: Bearer $TOKEN" \
  -F 'xml=@/tmp/dgii-acecf-prueba.xml;type=text/xml' \
  "$BASE/fe/aprobacioncomercial/api/ecf"

cat /tmp/dgii-acecf-respuesta.json
```

**Esperado:** `http=200` para un `<ACECF>` válido; `4xx` controlado para firma inválida, estructura inválida o `RNCEmisor` incorrecto.

### 10.6 Criterio de avance

No iniciar el Paso 8 si cualquiera de estos chequeos falla:

- semilla no devuelve `HTTP 200` XML;
- la semilla firmada no produce token;
- recepción devuelve `500` por certificado de firma no configurado;
- el `<ARECF>` sale sin firma, con fecha UTC o con formato distinto de `dd-MM-yyyy HH:mm:ss`;
- un e-CF exento sin `TotalITBIS` es rechazado solo por esa ausencia;
- un `<ACECF>` con `RNCEmisor = 131488791` es rechazado por exigir incorrectamente que `RNCComprador` sea el RNC de la ruta;
- la firma XMLDSig no soporta el formato esperado por DGII (`ds:` / canonicalización / certificado X509).

## 11. Evidencia y bitácora

- Mantener el detalle de errores y hallazgos en `docs/bitacora-ecf-dgii.md`.
- Toda incidencia nueva se documenta como `ERR-0XX` con mensaje literal, causa raíz, solución y candado.
- No commitear archivos temporales, XML con certificados, `.p12`, `.env*` ni tokens.
