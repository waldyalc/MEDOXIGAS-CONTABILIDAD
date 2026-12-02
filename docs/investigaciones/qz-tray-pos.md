---
title: "QZ Tray POS — spike de impresión directa"
created: 2026-12-02
updated: 2026-12-02
estado: "Spike implementado en cliente; impresión física silenciosa not measured"
---

# QZ Tray POS — spike de impresión directa

> **Alcance:** cliente de spike en `src/lib/pos/impresion-directa.ts` para que el POS pueda detectar QZ Tray y enviar el ticket ya renderizado como HTML/pixel. Este documento no contiene certificados, claves privadas ni secretos.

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
2. **Conexión local:** si `qz.websocket.isActive()` es falso, se llama `qz.websocket.connect()`. QZ Tray usa WebSocket local; en HTTPS intenta puertos seguros WSS y en HTTP puede caer a WS. El POS no abre puertos ni instala nada.
3. **Impresora:** se lee primero `qz.printers.getDefault()`. Si no hay predeterminada usable, el resultado es `no-disponible`.
4. **Preferencia por caja sin SQL:** la clave local documentada es `oxymat-pos:impresion-directa:impresora`. Si existe, se valida con `qz.printers.find(nombre)`; si está vacía, no existe o falla, se usa la predeterminada. No hay UI ni migración en este spike.
5. **Configuración inicial:** `qz.configs.create(impresora, { size: { width: anchoMm, height: 250 }, units: "mm", margins: 0, colorType: "grayscale", scaleContent: false, jobName: titulo })`.
6. **Copias:** cada copia es un trabajo QZ separado y secuencial. Para dos copias se esperan `1000 ms` entre trabajos; no se usa `Promise.all`.
7. **Errores:** fallos de carga, conexión o lectura de impresora devuelven `no-disponible`; fallos de `qz.print` devuelven `error` con mensaje en español. No hay fallos silenciosos ni excepciones que rompan la venta.

## 4. Serialización HTML/pixel

QZ renderiza el HTML en su WebKit embebido, fuera del DOM y CSS de la aplicación. Por eso el spike:

- clona el `HTMLElement` del ticket ya renderizado;
- copia estilos computados inline suficientes para un layout simple: `display`, dimensiones, márgenes/paddings, flex/grid relevantes, fuentes, `line-height`, color/fondo, bordes, alineación, `white-space`, `object-fit` y saltos `break/page-break`;
- expande los contenedores con `display: contents` después de copiar estilos, porque ese patrón es de alto riesgo en WebKit embebido y el ticket actual lo usa en los totales;
- elimina elementos no imprimibles o ejecutables (`script`, `iframe`, `object`, `embed`, `link`, `meta`, `base`) y atributos inline `on*`;
- genera un documento completo con `<meta charset="utf-8">`, `body` sin margen y `@page { size: <ancho>mm 250mm; margin: 0; }`;
- convierte `src`/`srcset` relativos de imágenes a URLs absolutas usando el `baseURI` del documento.

Esto es suficiente para validar el carril técnico, pero no garantiza paridad visual exacta con Chrome.

## 5. Limitación de diálogos sin firma

Sin certificado/firma, QZ Tray puede mostrar diálogos de seguridad o permiso al conectar o imprimir. Eso es comportamiento esperado de QZ y **no se intenta evitar**.

Las opciones futuras son:

1. **Certificado premium de QZ:** requiere compra/aprobación explícita de Waldy.
2. **Root propio provisionado:** requiere generar/provisionar una cadena de confianza en cada caja, documentar el procedimiento y obtener aprobación explícita de Waldy.
3. **Operar con diálogos visibles:** aceptable para una prueba piloto controlada, pero no debe prometerse como impresión silenciosa.

No se implementó ningún bypass, endpoint de firma, certificado ni clave privada.

## 6. Riesgos de fidelidad del WebKit embebido

El motor embebido de QZ/Java no equivale al Chrome actual del POS. Riesgos conocidos:

- flexbox y unidades `mm` deberían comportarse razonablemente, pero CSS Grid sigue siendo zona de cautela según la versión de JavaFX/OpenJFX; pseudo-elementos, sombras, filtros y fuentes cargadas por la app también pueden variar;
- diferencias de métricas de fuente y saltos de línea que pueden cambiar el alto del ticket;
- `@page size` puede comportarse distinto según driver, versión de QZ y sistema operativo;
- la altura inicial fija de `250 mm` puede paginar tickets largos o dejar espacio excesivo en tickets cortos;
- imágenes remotas deben ser resolubles desde la PC de caja; una URL absoluta no garantiza acceso si la red o el login fallan;
- `qz.print` resuelve cuando el documento fue **enviado** a la cola, no cuando la térmica terminó físicamente.

Por eso la integración UI debe conservar una salida visible y un respaldo de impresión hasta completar pruebas reales.

## 7. Cuándo RAW ESC/POS sería la alternativa

RAW ESC/POS queda **documentado pero no implementado**. Sería candidato si el piloto real demuestra que HTML/pixel no cumple alguno de estos requisitos:

- control exacto de ancho, interlineado, negrita, doble alto/ancho y alineación;
- corte automático confiable o apertura de gaveta mediante comandos;
- QR/códigos de barras o caracteres especiales que el WebKit rasterice mal;
- velocidad insuficiente por rasterización de HTML;
- comportamiento inconsistente entre drivers térmicos.

El costo sería construir una representación separada del ticket, tabla de comandos por impresora/encoding y pruebas por modelo. No debe introducirse en este spike.

## 8. Estado de medición y prueba real pendiente

**Not measured:** impresión física silenciosa, fidelidad visual real, corte, velocidad, comportamiento de diálogos y compatibilidad 57/80 mm en la térmica de una caja.

Para medirlo en una PC real se requiere, con aprobación de Waldy:

1. Tener QZ Tray instalado y abierto en la PC de prueba; este spike no lo instala.
2. Configurar una térmica real como predeterminada o guardar su nombre exacto en `localStorage` con la clave documentada.
3. Abrir el POS por HTTPS/HTTP según el escenario real y aceptar manualmente cualquier diálogo de seguridad que aparezca.
4. Imprimir un ticket de una copia y otro de dos copias en 80 mm; repetir en 57 mm si aplica.
5. Comparar alineación, fuente, logo, cortes, separación entre copias y tiempo total contra el ticket actual.
6. Registrar el resultado en este documento antes de decidir integración completa, certificado o RAW ESC/POS.
