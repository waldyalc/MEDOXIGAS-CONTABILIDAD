---
title: "QZ Tray POS — spike de impresión directa"
created: 2026-12-02
updated: 2026-12-03
estado: "Firma autofirmada implementada en servidor y cliente; provisioning real de caja e impresión física silenciosa not measured"
---

# QZ Tray POS — spike de impresión directa

> **Alcance:** cliente de impresión en `src/lib/pos/impresion-directa.ts` (HTML/pixel) más carril de firma digital server-side implementado el 03-12-2026 (sección 6). Este documento no contiene claves privadas ni secretos.

## 1. Decisión del spike

Se eligió **HTML/pixel** (`type: "pixel", format: "html", flavor: "plain"`) como primera vía porque:

- reutiliza el ticket ya renderizado por la UI del POS en vez de duplicar otra representación;
- deja al driver del sistema el manejo inicial de papel térmico de 80/57 mm;
- permite validar rápido disponibilidad, impresora predeterminada, preferencia por caja y errores visibles;
- no requiere implementar todavía comandos RAW ESC/POS ni una tabla de compatibilidad por marca/modelo.

El spike **no instala QZ Tray en ninguna PC**, **no compra licencia**, **no configura certificado** y **no implementa firma**. Solo detecta si el cliente local existe y falla de forma tipificada cuando no está disponible.

## 2. Contrato público para la integración UI

`src/lib/pos/impresion-directa.ts` expone este contrato estable:

```ts
export type CopiasImpresionDirecta = 1 | 2;
export type ResultadoImpresionDirecta =
  | { estado: "enviada"; impresora: string; trabajos: number }
  | { estado: "no-disponible"; motivo: string }
  | { estado: "error"; mensaje: string };

export async function imprimirTicketDirecto(input: {
  elemento: HTMLElement;
  copias: CopiasImpresionDirecta;
  titulo: string;
  anchoMm: 80 | 57;
}): Promise<ResultadoImpresionDirecta>
```

También expone `diagnosticarImpresionDirecta()` para que una integración posterior pueda consultar disponibilidad sin imprimir. Ninguna de estas funciones debe bloquear el completado de la venta: la UI debe mostrar el resultado y conservar el flujo actual de impresión como respaldo hasta que Waldy apruebe lo contrario.

## 3. Flujo técnico implementado

1. **Carga diferida:** `qz-tray` se carga con dynamic import solo cuando se ejecuta la impresión/diagnóstico en navegador. En SSR devuelve `no-disponible` sin tocar `window` ni cargar el cliente.
2. **Conexión local:** si `qz.websocket.isActive()` es falso, se llama `qz.websocket.connect()` sin opciones. Con `qz-tray@2.3.0`, una página HTTPS usa por defecto WSS en los puertos seguros y una página no HTTPS usa por defecto WS en los puertos inseguros; no hay downgrade automático de HTTPS a WS. Las consecuencias de Mixed Content, Local Network Access, certificado y validación en caja están en la sección 4. El POS no abre puertos ni instala nada.
3. **Impresora:** se lee primero `qz.printers.getDefault()`. Si no hay predeterminada usable, el resultado es `no-disponible`.
4. **Preferencia por caja sin SQL:** la clave local documentada es `oxymat-pos:impresion-directa:impresora`. Si existe, se valida con `qz.printers.find(nombre)`; si está vacía, no existe o falla, se usa la predeterminada. No hay UI ni migración en este spike.
5. **Configuración inicial:** `qz.configs.create(impresora, { size: { width: anchoMm, height: 250 }, units: "mm", margins: 0, colorType: "grayscale", scaleContent: false, jobName: titulo })`.
6. **Copias:** cada copia es un trabajo QZ separado y secuencial. Para dos copias se esperan `1000 ms` entre trabajos; no se usa `Promise.all`.
7. **Errores:** fallos de carga, conexión o lectura de impresora devuelven `no-disponible`; fallos de `qz.print` devuelven `error` con mensaje en español. No hay fallos silenciosos ni excepciones que rompan la venta.

## 4. Red, navegador y permisos locales

Esta sección separa bloqueos que suelen confundirse porque todos pueden terminar en el mismo síntoma («QZ Tray no responde» o «Unable to establish connection»): Mixed Content, Local Network Access (LNA), validación TLS del WebSocket, diálogo de confianza de QZ y red/firewall local. Que uno esté resuelto no implica que los demás lo estén.

### 4.1 Comportamiento verificado de `qz-tray@2.3.0`

Hechos verificados contra la API de QZ y el paquete instalado en esta rama:

- `qz.websocket.connect()` usa por defecto los hosts `localhost` y luego `localhost.qz.io`.
- Puertos seguros WSS: `8181`, `8282`, `8383`, `8484`. Puertos inseguros WS: `8182`, `8283`, `8384`, `8485`.
- `usingSecure` es `true` por defecto. Si `location.protocol !== "https:"` y el llamador no fuerza `usingSecure`, el cliente lo cambia a `false`.
- Como este spike llama `connect()` sin opciones: en HTTPS intenta solamente WSS/puertos seguros; en HTTP u otro esquema no HTTPS intenta solamente WS/puertos inseguros. **No existe downgrade automático de HTTPS a WS** con esta configuración.
- El host alternativo `localhost.qz.io` depende de DNS. Debe validarse en cada PC de caja; en HTTPS se accede por WSS, por lo que no depende de una exención de Mixed Content, pero sí sigue siendo una conexión hacia loopback si resuelve a `127.0.0.1`/`::1`.
- `qz-tray@2.3.0` puede usar una biblioteca opcional `lna` para mejorar la detección del permiso del navegador. En esta rama `pnpm-lock.yaml` no contiene `lna` ni la UI carga `qz-lna.js`; por tanto, el texto exacto del error puede seguir siendo genérico. **Not measured:** si el bundle final logra cargar esa detección opcional en un navegador real.

### 4.2 Mixed Content: qué bloquea y qué no

**Hecho verificado:** Mixed Content es la política que impide que una página HTTPS dependa de recursos o conexiones inseguras. Para WebSocket hay dos consecuencias distintas:

1. `wss://` **no es Mixed Content** porque ya usa TLS. Si falla, hay que mirar primero confianza del certificado, LNA/permiso, QZ apagado, firewall/antivirus o puerto incorrecto.
2. `ws://` desde una página HTTPS sí entra en el terreno de Mixed Content, pero Chrome/WICG contempla una exención para destinos reconocibles sintácticamente como locales/loopback antes de resolver DNS: IP literal privada o loopback, `localhost`/`*.localhost` y nombres `.local`. La documentación actual de Chrome indica que esos `ws://` locales pueden quedar exentos de Mixed Content **y a la vez** quedar sujetos al permiso LNA. Son dos compuertas independientes.

Diferencia importante: la API `WebSocket` no tiene una opción `targetAddressSpace` como `fetch()`. Por eso, si un endpoint local se oculta detrás de un hostname DNS ordinario que no es `.local` ni `localhost`, no debe asumirse que `ws://` será eximido antes de DNS; la vía conceptualmente limpia es `wss://`. En el camino actual del spike esto no debería ser el bloqueo principal, porque en HTTPS QZ ya usa WSS.

**No se debe proponer como solución** desactivar Mixed Content, marcar orígenes inseguros como seguros con flags, ni pedir al usuario que ignore advertencias TLS. Esas vías quedan descartadas para este ERP.

### 4.3 CORS-RFC1918 / Private Network Access vs Local Network Access

**Hechos verificados:**

- CORS-RFC1918 fue renombrado **Private Network Access (PNA)**. Ese experimento usaba preflights con `Access-Control-Request-Private-Network: true` y esperaba `Access-Control-Allow-Private-Network: true` del servidor local.
- Chrome dejó ese rollout en pausa y lo reemplazó por **Local Network Access (LNA)**, basado en permiso del usuario. La guía actual de Chrome dice explícitamente que no hay que depender de los preflights PNA y que nunca llegaron a ser un requisito de bloqueo enforceado. Por tanto, el POS/QZ no debe diseñarse alrededor de esos headers.
- CORS ordinario y LNA responden preguntas distintas: CORS controla principalmente qué respuestas cross-origin puede leer una página; LNA decide si el navegador permite iniciar una petición/conexión hacia una red local o loopback más privada que el origen. Un header `Access-Control-Allow-Origin` del servicio local **no concede** permiso LNA ni autoriza impresión.
- Chrome 142 (octubre 2025) introdujo restricciones LNA con permiso: de sitio público a IP local/loopback y de sitio local/intranet a loopback. El permiso está restringido a secure contexts; si se concede, Chrome también relaja Mixed Content para esas peticiones locales.
- Chrome 145 separó los permisos en `local-network` y `loopback-network`.
- Chrome 147 (estable el 7 de abril de 2026) extendió LNA a WebSockets. A la fecha de este documento, hay que asumir que un Chrome actual puede pedir permiso o bloquear el WebSocket de QZ aunque QZ esté instalado y el certificado sea válido.
- Edge y otros Chromium tienden a seguir el motor Chromium, pero **not measured**: versión exacta de Edge/Chromium en la PC de caja y fecha exacta de paridad de su rollout.

La clasificación relevante de LNA es `public → local → loopback`. La especificación incluye `100.64.0.0/10` (Carrier-Grade NAT, usado habitualmente por Tailscale) dentro de `local`. La regla importa cuando el destino es **más privado** que el origen: público→loopback, público→local o local→loopback.

### 4.4 Escenarios esperados para este POS

| Acceso al POS desde la caja | Espacio de origen probable | Protocolo QZ por defecto | Expectativa en Chrome actual |
| --- | --- | --- | --- |
| `http://localhost:<puerto>` en desarrollo local | loopback | WS (`8182` y alternos) | loopback→loopback no cruza a un espacio más privado; LNA no debería dispararse por defecto. Puede seguir apareciendo el diálogo propio de QZ por falta de firma. |
| `https://localhost:<puerto>` en desarrollo local | loopback | WSS (`8181` y alternos) | loopback→loopback no debería disparar LNA; sí se requiere que el certificado TLS local de QZ sea confiable. |
| `http://192.168.x.x`, `http://<host-interno>` u otra página HTTP no loopback | local o público, pero inseguro | WS | si cruza hacia loopback, Chrome puede denegarlo porque LNA está restringido a secure contexts. No es una vía soportada del spike ni se debe habilitar con flags. |
| `https://medoxigas-agentes.tail25e53a.ts.net` | normalmente local si resuelve a `100.64.0.0/10`; validar DNS real | WSS | local→loopback cruza a un espacio más privado; Chrome 147+ puede pedir permiso `loopback-network` o bloquear. También debe validarse TLS de QZ. |
| `https://ferreteria.medoxigas.com` u otro dominio público HTTPS | público | WSS | public→loopback cruza a un espacio más privado; Chrome 147+ puede pedir permiso `loopback-network` o bloquear. También debe validarse TLS de QZ. |

Estas filas son expectativa documental, no medición física. La PC de caja puede variar por versión del navegador, políticas empresariales, proxy, antivirus, DNS y estado del permiso.

### 4.5 Certificado TLS, permiso del navegador y diálogo de QZ: tres capas distintas

1. **Certificado TLS del WebSocket (`wss://`)**: QZ usa un certificado autofirmado generado para `localhost`/su host alternativo; el instalador debe provisionar la confianza necesaria para que el navegador acepte el endpoint local. Sirve para el handshake TLS del WebSocket. No firma trabajos de impresión ni elimina por sí solo los diálogos de QZ.
2. **Permiso LNA del navegador**: Chrome puede preguntar si el sitio puede acceder a aplicaciones/dispositivos locales o a la red local. Es una decisión del navegador por origen y espacio de red. No la concede QZ, no la concede un certificado TLS y no la concede un header HTTP del servicio local.
3. **Diálogo de confianza/firma de QZ Tray**: después de conectar, QZ puede mostrar su propio diálogo porque las acciones privilegiadas no están firmadas. Esa firma usa un certificado/clave de aplicación distinto del certificado TLS del WebSocket. El spike no implementa firma ni provisioning.
4. **Impresora/spooler/firewall**: aun con las tres capas anteriores correctas, QZ puede no ver la térmica, el puerto puede estar ocupado o el antivirus/firewall puede interferir. No se desactiva seguridad como solución; se diagnostica y se documenta.

### 4.6 Validación concreta pendiente en la PC de caja

Con aprobación de Waldy, la prueba física debe registrar estos pasos y evidencias:

1. **Inventario exacto:** versión de Windows, navegador y versión (`chrome://version` o equivalente), versión de QZ Tray, URL exacta del POS y si la caja entra por Tailscale, LAN o Internet.
2. **QZ Tray corriendo:** confirmar icono en bandeja, una sola instancia activa y apertura después de instalar. No instalar ni reiniciar nada sin registrar la versión.
3. **Prueba de aislamiento con demo oficial:** abrir `https://demo.qz.io` en el mismo navegador, conectar y observar por separado (a) prompt LNA del navegador y (b) diálogo de confianza de QZ. Si el demo oficial no conecta, no se depura primero el POS.
4. **Endpoint TLS y puertos:** abrir `https://localhost:8181` solo para inspeccionar certificado/respuesta y `http://localhost:8182` solo para comprobar que el servidor Jetty local responde. Si el puerto primario está ocupado, QZ puede estar en alternos (`8282`/`8283`, etc.). En Windows puede inspeccionarse con `Get-NetTCPConnection -LocalPort 8181,8182,8282,8283,8383,8384,8484,8485 -State Listen` en PowerShell. No usar «continuar al sitio inseguro» como solución permanente.
5. **DNS real de la caja:** registrar `nslookup localhost.qz.io` y `nslookup medoxigas-agentes.tail25e53a.ts.net` (o el hostname productivo usado). Confirmar si el primero resuelve a loopback y si el origen Tailscale cae en `100.64.0.0/10`; no asumirlo.
6. **DevTools:** repetir diagnóstico/impresión con la consola abierta y el filtro de red `WS`. Copiar el error exacto: `ERR_CONNECTION_REFUSED`, `ERR_CERT_AUTHORITY_INVALID`, texto de Mixed Content, texto de LNA/permiso denegado, o éxito de handshake. Si el error es genérico de QZ, registrar también el host/puerto que aparece en consola.
7. **Permisos del sitio:** revisar la configuración del origen del POS en el navegador (permisos de red local/loopback o texto equivalente como acceso a aplicaciones/dispositivos del equipo). Probar resetear el permiso, repetir desde un gesto explícito del usuario y permitirlo conscientemente. No usar flags de bypass.
8. **Comparación controlada HTTP/HTTPS:** `http://localhost` solo es válido como control de desarrollo local. La caja real debe probarse en el HTTPS definitivo. Si se deseara HTTP por LAN, el bloqueo esperado debe documentarse y escalarse; no se convierte en workaround.
9. **Impresora:** confirmar térmica encendida, instalada, con página de prueba del sistema y predeterminada, o guardar el nombre exacto en `localStorage` bajo `oxymat-pos:impresion-directa:impresora`. Comparar ese nombre con el que devuelve QZ, no con el nombre visible aproximado.
10. **Evidencia mínima:** captura del prompt del navegador, captura del diálogo de QZ si aparece, error/éxito exacto de consola, puerto usado, versión de QZ/navegador, impresora seleccionada y resultado físico del ticket.

### 4.7 Opciones legítimas que siguen pendientes de decisión

No forman parte de este spike y requieren decisión explícita de Waldy más prueba física:

- política empresarial de navegador para preconceder LNA al dominio del POS en equipos administrados;
- provisioning/licencia Company Branded de QZ o certificado de firma para reducir diálogos;
- modo print server o `usingSecure: false` en escenarios especiales, que cambiaría el análisis de red y debe evaluarse aparte;
- integrar detección LNA más explícita en la UI si la prueba real confirma errores genéricos.

## 5. Serialización HTML/pixel

QZ renderiza el HTML en su WebKit embebido, fuera del DOM y CSS de la aplicación. Por eso el spike:

- clona el `HTMLElement` del ticket ya renderizado;
- copia estilos computados inline suficientes para un layout simple: `display`, dimensiones, márgenes/paddings, flex/grid relevantes, fuentes, `line-height`, color/fondo, bordes, alineación, `white-space`, `object-fit` y saltos `break/page-break`;
- expande los contenedores con `display: contents` después de copiar estilos, porque ese patrón es de alto riesgo en WebKit embebido y el ticket actual lo usa en los totales;
- elimina elementos no imprimibles o ejecutables (`script`, `iframe`, `object`, `embed`, `link`, `meta`, `base`) y atributos inline `on*`;
- genera un documento completo con `<meta charset="utf-8">`, `body` sin margen y `@page { size: <ancho>mm 250mm; margin: 0; }`;
- convierte `src`/`srcset` relativos de imágenes a URLs absolutas usando el `baseURI` del documento.

Esto es suficiente para validar el carril técnico, pero no garantiza paridad visual exacta con Chrome.

## 6. Firma digital implementada (03-12-2026)

**Hecho verificado contra la fuente de QZ Tray (`qzind/tray`):** para peticiones anónimas (sin firma), el «Remember this decision» del diálogo **no persiste a propósito** — QZ impide whitelistear certificados no confiables. El autor lo confirma: el único método para suprimir los diálogos es firmar las peticiones. Por eso se implementó la ruta autofirmada (gratis), aprobada por Waldy el 03-12-2026.

### 6.1 Modelo de confianza verificado en el código fuente de QZ

1. QZ carga como raíces confiables el root built-in de QZ Industries **más** cualquier `override.crt` colocado en el directorio de instalación (`C:\Program Files\QZ Tray\override.crt` en Windows) o lo indicado en la propiedad `authcert.override` (`Certificate.scanAdditionalCAs`, `qz/auth/Certificate.java`).
2. Cada petición privilegiada debe llevar certificado + firma RSA-SHA512 válida dentro de la ventana de timestamp (`PrintSocketClient`): firma inválida/ausente = `UNSIGNED`; certificado + firma válidos = `TRUSTED`.
3. `allowedFromDialog` solo omite el diálogo cuando el certificado ya está en la whitelist (`allowed.dat`) o muestra el diálogo en modo **confiable** (verde, con el nombre de la organización) donde «Remember this decision» sí funciona. Una vez recordado, cero diálogos para siempre en esa caja.
4. Consecuencia práctica: con certificado autofirmado provisionado como `override.crt`, el flujo es **un solo clic recordado por caja** y luego impresión silenciosa permanente.

### 6.2 Material criptográfico OXYMAT

- Par de llaves RSA 2048 + certificado autofirmado x509 generado con `scripts/qz/generar-certificado-qz.sh` el 03-12-2026. Sujeto: `O=OXYMAT, SRL`, `CN=OXYMAT Ferreteria POS`. Válido hasta el **30-11-2036** (renovar antes; el candado `qz-firma.test.ts` exige vigencia hasta al menos 2035).
- Fingerprint SHA-256 del certificado: `52:11:75:9D:FB:36:78:C2:30:6C:CB:33:05:E2:C9:CC:4F:60:89:D1:E7:71:0A:98:AC:58:80:28:DF:68:8E:83`.
- **Llave privada (secreto):** vive en `/root/.qz-firma/private-key.pem` (chmod 600, fuera del repo) y codificada en base64 de una línea en la variable `QZ_PRIVATE_KEY_B64` de `.env.local` (preview VPS). Para producción (Vercel) hay que registrar la misma variable en el dashboard de Vercel al pasar a `main` — paso pendiente documentado, no olvidar.
- **Certificado (público, no es secreto):** constante committed en `src/lib/pos/qz-certificado.ts` y copia servible en `public/qz-caja/override.crt`; el candado `qz-certificado.test.ts` obliga a que ambos sean el mismo PEM.

### 6.3 Carril implementado

1. `GET /api/qz/certificado` — público por diseño (exento del proxy de auth con candado en `proxy.test.ts`): sirve el PEM **solo si** el servidor tiene la llave configurada; si no, 404. Esta compuerta evita el escenario peor que anónimo: anunciar certificado sin poder firmar (QZ deshabilita hasta el botón Allow con firmas inválidas).
2. `POST /api/qz/firmar` — exige sesión Supabase (401 sin ella), valida largo máximo y firma byte a byte el `toSign` del cliente QZ con RSA-SHA512, devolviendo base64 en texto plano. La llave jamás aparece en respuestas (candado incluido).
3. Cliente (`impresion-directa.ts`): antes de abrir el websocket sondea `/api/qz/certificado`; si está disponible cablea `qz.security.setCertificatePromise` + `setSignatureAlgorithm("SHA512")` + `setSignaturePromise` contra `/api/qz/firmar`. Si el probe falla, sigue en modo anónimo con los diálogos visibles — la venta nunca se bloquea.
4. Rotación de certificado invalida el provisioning de las cajas: solo con aviso a Waldy y re-provisioning.

### 6.4 Provisioning de cada caja (procedimiento operativo)

1. Tener QZ Tray instalado y corriendo (icono en la bandeja de Windows).
2. Descargar en la caja, en la misma carpeta, los dos archivos públicos del ERP:
   - `https://<host-del-pos>/qz-caja/override.crt`
   - `https://<host-del-pos>/qz-caja/instalar-certificado-qz.bat`
3. Clic derecho sobre `instalar-certificado-qz.bat` → **Ejecutar como administrador**. El script copia `override.crt` a `C:\Program Files\QZ Tray\override.crt` y reinicia QZ Tray.
4. En Chrome/Edge, permitir «Apps en este dispositivo» / «Acceso a la red local» para el origen del POS si el navegador lo pide.
5. Primera impresión: aparece el diálogo de QZ **a nombre de OXYMAT, SRL** (ya no «Untrusted website»). Marcar «Remember this decision» + **Allow**. Desde ahí: impresión silenciosa permanente en esa caja.
6. Verificación operativa en el VPS: `node scripts/qz/verificar-firma-qz.mjs --http http://localhost:3010` comprueba llave↔certificado↔endpoint sin imprimir secretos.

**Not measured:** el provisioning real en una caja Windows, la primera impresión confiable y la supresión permanente de diálogos se validan con Waldy en la caja física.

### 6.5 Primera prueba en caja real de Waldy (03-12-2026) y pausa deliberada

Waldy cobró una venta real en la caja (flujo `+` correcto de punta a punta) y el diálogo de QZ salió como **«An anonymous request — Untrusted website»**. Verificación posterior:

1. El chunk del cliente servido por el preview sí contiene el cableado de firma (`/api/qz/certificado` presente en `.next/static/chunks/`).
2. El endpoint `/api/qz/certificado` respondía 200 públicamente en ese momento.
3. Según `PrintSocketClient.java`, «anonymous» significa que el navegador **no envió certificado alguno** — un certificado enviado pero no provisionado mostraría el CN de OXYMAT en modo no confiable, no «anonymous».

**Causa más probable:** la pestaña del POS corría JavaScript anterior al deploy de la firma (la sesión venía de antes; el websocket anónimo ya establecido tampoco se re-firma por diseño — el certificado se presenta una sola vez por conexión). **Primera acción al retomar:** correr el instalador `.bat` y recargar el POS con Ctrl+F5 antes de cualquier otra hipótesis.

**Decisión de Waldy (03-12-2026): pausar aquí la automatización.** Implementación desplegada en preview; provisioning físico de cajas y pase a producción quedan pendientes y documentados en el runbook `docs/despliegue-qz-cajas.md` (checklist por caja, checklist de producción/Vercel, decisiones de compra y troubleshooting).

## 7. Riesgos de fidelidad del WebKit embebido

El motor embebido de QZ/Java no equivale al Chrome actual del POS. Riesgos conocidos:

- flexbox y unidades `mm` deberían comportarse razonablemente, pero CSS Grid sigue siendo zona de cautela según la versión de JavaFX/OpenJFX; pseudo-elementos, sombras, filtros y fuentes cargadas por la app también pueden variar;
- diferencias de métricas de fuente y saltos de línea que pueden cambiar el alto del ticket;
- `@page size` puede comportarse distinto según driver, versión de QZ y sistema operativo;
- la altura inicial fija de `250 mm` puede paginar tickets largos o dejar espacio excesivo en tickets cortos;
- imágenes remotas deben ser resolubles desde la PC de caja; una URL absoluta no garantiza acceso si la red o el login fallan;
- `qz.print` resuelve cuando el documento fue **enviado** a la cola, no cuando la térmica terminó físicamente.

Por eso la integración UI debe conservar una salida visible y un respaldo de impresión hasta completar pruebas reales.

## 8. Cuándo RAW ESC/POS sería la alternativa

RAW ESC/POS queda **documentado pero no implementado**. Sería candidato si el piloto real demuestra que HTML/pixel no cumple alguno de estos requisitos:

- control exacto de ancho, interlineado, negrita, doble alto/ancho y alineación;
- corte automático confiable o apertura de gaveta mediante comandos;
- QR/códigos de barras o caracteres especiales que el WebKit rasterice mal;
- velocidad insuficiente por rasterización de HTML;
- comportamiento inconsistente entre drivers térmicos.

El costo sería construir una representación separada del ticket, tabla de comandos por impresora/encoding y pruebas por modelo. No debe introducirse en este spike.

## 9. Estado de medición y prueba real pendiente

**Actualización 03-12-2026:** la ejecución operativa de esta validación física ahora se rige por el runbook `docs/despliegue-qz-cajas.md` (pausada por decisión de Waldy hasta nuevo aviso).


**Not measured:** impresión física silenciosa, fidelidad visual real, corte, velocidad, comportamiento de diálogos, compatibilidad 57/80 mm en la térmica de una caja, prompt/permiso LNA real en Chrome o Edge, persistencia del permiso por origen, validez del certificado TLS de QZ en una caja, resolución DNS de `localhost.qz.io`/Tailscale en esa caja y comportamiento del módulo opcional `lna` en el bundle real.

Para medirlo en una PC real se requiere, con aprobación de Waldy:

1. Tener QZ Tray instalado y abierto en la PC de prueba; este spike no lo instala.
2. Configurar una térmica real como predeterminada o guardar su nombre exacto en `localStorage` con la clave documentada.
3. Abrir el POS en el HTTPS definitivo; usar `http://localhost` solo como control de desarrollo local. Registrar por separado el prompt LNA del navegador y el diálogo de confianza de QZ, sin bypasses.
4. Ejecutar la validación de red/navegador de la sección 4.6 antes de interpretar cualquier fallo como problema de serialización HTML.
5. Imprimir un ticket de una copia y otro de dos copias en 80 mm; repetir en 57 mm si aplica.
6. Comparar alineación, fuente, logo, cortes, separación entre copias y tiempo total contra el ticket actual.
7. Registrar el resultado en este documento antes de decidir integración completa, certificado, política empresarial o RAW ESC/POS.

## 10. Fuentes externas consultadas

Consultadas el 2026-12-03; si alguna cambia, la validación física manda sobre la expectativa documental:

- Chrome 142 release notes, “Local network access restrictions”: <https://developer.chrome.com/release-notes/142>
- Chrome 145 release notes, “Local Network Access split permissions”: <https://developer.chrome.com/release-notes/145>
- Chrome 147 release notes, “Local network access restrictions for WebSockets”: <https://developer.chrome.com/release-notes/147>
- Guía actual de Chrome sobre Local Network Access, permisos `local-network`/`loopback-network`, Mixed Content y WebSocket: <https://developer.chrome.com/docs/modern-web-guidance/guides/security/local-network-access>
- Anuncio de Chrome sobre Local Network Access y reemplazo del enfoque PNA: <https://developer.chrome.com/blog/local-network-access>
- Historial de Private Network Access/CORS-RFC1918 y nota sobre localhost/Mixed Content: <https://developer.chrome.com/blog/private-network-access-update>
- Especificación WICG Local Network Access, espacios `public`/`local`/`loopback` e integración WebSocket: <https://wicg.github.io/local-network-access/>
- API de QZ `qz.websocket.connect`, hosts y puertos por defecto: <https://qz.io/api/qz.websocket>
- Documento de QZ sobre impacto de LNA en QZ Tray: <https://qz.io/docs/lna>
- Arquitectura de QZ Tray, WebSocket seguro y certificado autofirmado: <https://github.com/qzind/tray/wiki/Architecture>
- Guía de instalación/prueba de QZ Tray y puertos seguros/inseguros: <https://qz.io/docs/using-qz-tray>
- Firma de mensajes de QZ para diálogos de acciones privilegiadas: <https://qz.io/docs/signing>
