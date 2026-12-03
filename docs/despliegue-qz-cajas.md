# Runbook — impresión silenciosa POS con QZ Tray en cajas + pase a producción

Runbook operativo para retomar la automatización de impresión directa del POS.
Decisión de Waldy (03-12-2026): **la implementación queda lista y desplegada en
preview, pero el provisioning físico de cajas y el pase a producción se pausan
hasta nuevo aviso**. Este documento es la única guía necesaria para retomarlo.

La teoría y el modelo de confianza están en
`docs/investigaciones/qz-tray-pos.md` (sección 6). Aquí solo va lo operativo.

---

## 1. Estado actual (03-12-2026)

**Implementado, verificado y desplegado en el preview**
(`https://medoxigas-agentes.tail25e53a.ts.net`):

- Firma server-side RSA-SHA512 de cada petición QZ (llave privada solo en el
  servidor, variable `QZ_PRIVATE_KEY_B64` en `.env.local` del VPS).
- Certificado autofirmado OXYMAT (válido hasta el 30-11-2036) servido en
  `GET /api/qz/certificado` y descargable en `/qz-caja/override.crt`.
- Instalador de caja descargable en `/qz-caja/instalar-certificado-qz.bat`.
- Cliente POS cableado: sondea el certificado antes de conectar el websocket y,
  si el servidor puede firmar, presenta certificado + firma; si no, cae a modo
  anónimo con diálogos visibles. La venta jamás se bloquea por impresión.
- Flujo rápido de cobro con `+` (catálogo → efectivo → monto → `+` → cobrado)
  validado en vivo por Waldy.
- Endpoints vivos verificados: certificado=200, override.crt=200, bat=200,
  firmar sin sesión=307 (protegido). Verificación criptográfica
  llave↔certificado↔endpoint OK con `node scripts/qz/verificar-firma-qz.mjs
  --http http://localhost:3010`.
- Suite: 2491 tests pasando, typecheck/check verdes, build limpio del commit.
- Commits en `develop` (sin push): `7d65b5df`, `4e56fe38`, `f74ff4de`,
  `e43f0dd1`.

**Pendiente (todo lo físico/manual):**

- Provisioning de la primera caja real (pasos en sección 3).
- Validación del primer diálogo confiable y de la impresión silenciosa.
- Pase a producción (`main`/Vercel) — checklist en sección 4.
- Decisiones de compra — sección 5.

## 2. Qué pasó en la primera prueba real de Waldy (03-12-2026)

Waldy cobró una venta en la caja y el diálogo de QZ salió como **«An anonymous
request — Untrusted website»**. Hechos verificados después:

1. El chunk del cliente servido por el preview **sí contiene** el cableado de
   firma (`/api/qz/certificado` está en los chunks estáticos desplegados).
2. El endpoint `/api/qz/certificado` responde 200 públicamente.
3. En el código fuente de QZ (`PrintSocketClient.java`), «anonymous» significa
   que el navegador **no envió certificado alguno** en la conexión. Si el
   certificado se enviara pero no estuviera provisionado, el diálogo saldría
   **a nombre de OXYMAT** en modo no confiable — no diría «anonymous».

**Causa más probable:** la pestaña del POS venía cargada de antes del deploy de
la firma (15:09) y corría el JavaScript viejo sin el cableado. Al retomar, el
primer paso es recargar con Ctrl+F5 después de correr el instalador.

## 3. Checklist por caja (preview o producción, el procedimiento es el mismo)

Ejecutar en cada PC de caja, en orden. Tiempo estimado: 5-10 minutos la primera
vez.

1. **Impresora instalada y predeterminada en Windows.** Sin esto nada imprime
   aunque todo lo demás esté perfecto. Para probar sin hardware: habilitar
   «Microsoft Print to PDF» (`Win+R` → `optionalfeatures` → marcar la casilla)
   y ponerla como predeterminada; cada impresión abrirá el diálogo de guardar
   PDF — eso **es** la prueba de que el ticket salió del ERP.
2. **QZ Tray instalado y corriendo** (icono en la bandeja junto al reloj).
   Descarga: `https://qz.io/download/`. Verificación: en `https://demo.qz.io`
   debe decir `Connection: Active` y, tras pulsar «Find Default Printer», debe
   aparecer el nombre de la impresora.
3. **Descargar en la misma carpeta** (ej. Descargas):
   - `https://<host-del-pos>/qz-caja/override.crt`
   - `https://<host-del-pos>/qz-caja/instalar-certificado-qz.bat`
4. **Clic derecho sobre el `.bat` → Ejecutar como administrador.** El script
   copia `override.crt` a `C:\Program Files\QZ Tray\override.crt` y reinicia
   QZ Tray. Debe terminar con «LISTO».
5. **Recargar el POS con Ctrl+F5** (obligatorio si la pestaña estaba abierta de
   antes — el cableado de firma vive en el JavaScript de la página).
6. Si Chrome/Edge pide permiso de «Apps en este dispositivo» / «Acceso a la red
   local» para el origen del POS: **Permitir**.
7. **Primera impresión:** el diálogo de QZ debe salir **a nombre de OXYMAT,
   SRL** (ya no «Untrusted website»). Marcar «Remember this decision» + Allow.
   **Not measured:** es posible que ni siquiera este primer diálogo aparezca —
   la fuente de QZ auto-whitelistea certificados que coinciden con un root
   provisionado; ambos comportamientos son correctos.
8. **Desde ahí: impresión silenciosa permanente en esa caja.** Probar el flujo
   real: agregar producto → `+` → escribir monto → `+` → cobrado → ticket sale
   sin tocar nada.

## 4. Checklist pase a producción (`main` / Vercel)

Cuando Waldy apruebe el pase de `develop` a `main` (proceso normal con
auditoría pre-`main`), la impresión firmada requiere **un paso extra que no
debe olvidarse**:

1. **Registrar `QZ_PRIVATE_KEY_B64` en las variables de entorno de Vercel**
   (Production). El valor es el mismo que ya vive en `.env.local` del VPS
   (una línea base64). También se puede regenerar desde
   `/root/.qz-firma/private-key.pem` con:
   `base64 -w0 /root/.qz-firma/private-key.pem` — nunca pegar el valor en
   chats, commits ni tickets; solo en el dashboard de Vercel.
2. Sin esa variable, producción seguirá funcionando pero en modo anónimo
   (diálogos de QZ en cada impresión) — la compuerta de diseño evita estados
   a medias: `/api/qz/certificado` devuelve 404 y el cliente no presenta
   certificado.
3. Tras el deploy, verificar en producción:
   - `https://ferreteria.medoxigas.com/api/qz/certificado` → 200 con el PEM.
   - `https://ferreteria.medoxigas.com/qz-caja/override.crt` → 200.
   - `https://ferreteria.medoxigas.com/qz-caja/instalar-certificado-qz.bat` →
     200 y el archivo descargado conserva saltos de línea CRLF (candado en
     `.gitattributes`: `*.bat text eol=crlf`).
4. **El certificado es el mismo en preview y producción** (misma llave), así
   que una caja ya provisionada no necesita re-provisioning al cambiar de
   host — el `override.crt` no depende del dominio.
5. En las instrucciones de caja, usar las URLs de producción
   (`https://ferreteria.medoxigas.com/qz-caja/...`).

## 5. Decisiones de compra pendientes (Waldy)

1. **Impresora térmica por caja.** Criterios: 80 mm (el sistema también soporta
   57 mm), driver oficial de Windows instalable, USB o Ethernet según el
   mueble de caja, cortador automático muy recomendable. No necesita ser marca
   específica porque imprimimos en modo pixel/HTML (vale cualquier impresora
   visible para Windows); las térmicas comunes en RD son Epson TM-T20/TM-T88,
   Xprinter y Star. Comprar **una primero**, validar el flujo completo y
   recién entonces replicar al resto de cajas.
2. **Opcional — QZ Premium Support (~USD 749/año):** certificado firmado por la
   raíz de QZ que ya viene confiable de fábrica en todo QZ Tray. Eliminaría el
   paso 3-4 del provisioning por caja (no habría que copiar `override.crt` en
   ninguna PC) y daría soporte del vendor. **No es necesario** con pocas cajas:
   el paso manual es una sola vez por PC y toma ~2 minutos. Reevaluar solo si
   el número de cajas crece o el provisioning manual se vuelve carga.
3. **Renovación del certificado autofirmado:** expira el 30-11-2036. El candado
   `qz-firma.test.ts` empieza a fallar si la vigencia baja de 2035 — es la
   alarma temprana. Rotar el certificado invalida el provisioning de todas las
   cajas (hay que re-correr el `.bat` en cada una): hacerlo solo con aviso y
   plan.

## 6. Troubleshooting

| Síntoma | Causa probable | Solución |
| --- | --- | --- |
| Diálogo dice **«anonymous request / Untrusted website»** | El navegador no envió certificado: pestaña con JS viejo o probe fallido | Ctrl+F5 en el POS; verificar que `https://<host>/api/qz/certificado` responde 200 desde esa PC; revisar consola del navegador |
| Diálogo sale **a nombre de OXYMAT** pero reaparece en cada impresión | `override.crt` no está instalado o QZ no se reinició | Re-correr el `.bat` como administrador; verificar que existe `C:\Program Files\QZ Tray\override.crt` |
| `demo.qz.io` dice **«Connection: Waiting»** | QZ Tray no está corriendo | Abrir QZ Tray desde el menú Inicio; debe quedar icono en la bandeja |
| **No imprime nada** tras el Allow y sin aviso rojo | No hay impresora predeterminada en Windows | Instalar impresora y marcarla predeterminada; desactivar «Permitir que Windows administre mi impresora predeterminada» |
| Se abre **diálogo de guardar PDF** al imprimir | La predeterminada es «Microsoft Print to PDF» | Esperado en pruebas sin hardware: el PDF generado es la evidencia de que el ticket salió |
| Aviso en el POS: «QZ Tray no responde en esta PC…» | QZ apagado o Chrome bloquea la conexión local | Abrir QZ; en el candado de la URL del POS permitir «Apps en este dispositivo» / «Acceso a la red local» y recargar |
| El endpoint `/api/qz/certificado` da **404** | El servidor no tiene `QZ_PRIVATE_KEY_B64` cargada | Agregar la variable a `.env.local` (VPS) o Vercel (producción) y reiniciar el servicio |
| Error «el servidor no pudo firmar…» en consola | Sesión vencida o llave corrupta | Re-login en el POS; verificar con `node scripts/qz/verificar-firma-qz.mjs --http http://localhost:3010` en el VPS |
| Todo falla después de rotar el certificado | Las cajas tienen el `override.crt` viejo | Re-correr el `.bat` en **todas** las cajas con el nuevo certificado |

Logs de QZ Tray en Windows: menú del icono de la bandeja → «Advanced» →
«Open data directory», o en `%APPDATA%\qz` / `%PROGRAMDATA%\qz` según versión.

## 7. Cosas que no se deben hacer

- No rotar/regenerar el certificado sin plan de re-provisioning de cajas.
- No copiar la llave privada a ninguna caja, navegador, chat ni commit — la
  firma es exclusivamente server-side.
- No servir `/api/qz/certificado` cuando el servidor no tiene llave (la
  compuerta 404 existe a propósito: anunciar certificado sin poder firmar es
  peor que anónimo porque QZ deshabilita hasta el botón Allow).
- No quitar el fallback anónimo del cliente: es lo que garantiza que una venta
  jamás se bloquea por culpa de la impresión.
