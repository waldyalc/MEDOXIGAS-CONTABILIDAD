---
name: ticket-80mm
description: Mantener las medidas exactas del ticket PDF POS (factura, prefactura, cotización) y del cierre térmico de 80/57 mm; generar y comprobar los cuatro PDFs.
---

# Contrato de impresión POS — MSG-22

Fuente: mediciones PyMuPDF de Coder en `/root/referencias/plan-pos-2/medidas-alegra.txt`; la tabla del cierre se actualizó el 03-12-2026 con el PDF `Alegra Punto de venta.pdf` aportado por Waldy.
Las medidas son reglas de diseño, nunca datos de otra empresa para imprimir.
No copiar logos, datos, HTML ni CSS de Alegra. Usar solo configuración de Medoxigas.
Esta especificación sustituye la corrección provisional basada en em del PR #120.

## Plantilla única y ciclo de impresión

- `src/components/pos/ticket-pos.tsx`: UNA plantilla para factura, prefactura y cotización.
- `src/lib/pos/impresion.ts`: builders de payload; no duplicar cálculos ni generar NCF para documentos de presentación.
- `src/components/pos/ticket-cierre-pos.tsx`: variante de cierre térmico que usa el ancho de la plantilla de la terminal (80 mm por defecto; fallback 57 mm); `src/lib/pos/impresion-cierre.ts` prepara datos.
- `src/components/pos/impresion-pos.tsx`: portal y ciclo `window.print()`.
- Prefactura: carrito en memoria, sin escrituras, pagos, factura ni NCF. Cotización: lectura, sin NCF.
- El portal de prefactura/cotización vive en `vender-pos.tsx`, nunca en un panel condicionado por `matchMedia`. El ancho del papel puede cambiar esa condición y desmontar el portal durante print.
- Páginas nombradas de 80×250 y 57×250 mm. En la factura/ticket el margen de hoja es 5.6 mm vertical y 5 mm horizontal, repetido en cada página para que 20+ ítems paginen sin texto pegado ni cortado; el contenido usa el ancho disponible. El cierre conserva margen de hoja cero con su padding exacto. No romper Carta global.

## Tipografía (pt reales, no em ni escalado)

Arial normal/bold; en Linux Liberation Sans normal/bold es el sustituto métrico. No usar system-ui antes de Arial ni escalar el PDF para hacerlo caber.

| Elemento | pt | Peso |
|---|---:|---|
| Empresa | 13.50 | bold |
| Sucursal, RNC, dirección, teléfono, correo, régimen | 9.00 | normal; etiquetas Sucursal/Teléfono/Régimen bold |
| Cliente: nombre | 13.50 | bold |
| Dirección y documento cliente | 9.00 | normal |
| Título del documento, NCF | 9.00 | bold |
| Fecha, tipo/método pago, vendedor, vencimiento | 9.00 | valor normal, etiqueta bold |
| Item / Total de tabla | 8.10 | bold |
| Nombre y total del ítem | 7.29 | normal |
| Cantidad × precio | 6.55 | normal; cantidad bold en referencia |
| Subtotal, exento, gravado, impuestos | 9.00 | etiqueta bold, importe normal |
| Total: e importe | 13.50 | bold |
| Total recibido, líneas, productos | 9.00 | etiqueta bold, valor normal |
| Pie propio configurable | 9.00 | normal |
| Cierre: título | 26.25 | normal, una línea |
| Cierre: fecha, filas, observaciones | 7.50 | normal |
| Cierre: total ventas/movimientos | 7.50 | bold |
| Cierre: dinero en efectivo del cierre | 9.00 | normal |

Logo: caja 69.8×20.9 mm, x=5.0 y=5.6 mm, centrada, object-contain sin deformación y a color como la referencia; solo si hay `logo_url`. Nunca sustituirlo por un logo inventado. Los separadores de cabecera/cliente son sólidos de .75 pt `#474747`, x=5 mm y ancho 69.8 mm. Los totales van en filas empujadas a la derecha con 7 px entre etiqueta e importe; no en una rejilla de ancho completo. Las notas de la venta se imprimen antes de `ITBIS incluido`, conservando saltos; el aviso de ITBIS solo sale con precio unitario visible, precios con impuestos y al menos una línea gravada.

## Tabla completa de posiciones de referencia (mm)

Coordenadas de origen de texto PyMuPDF; varían verticalmente al omitir datos o envolver nombres/direcciones propios. No fijar coordenadas absolutas para datos dinámicos.

| Papel 80.1×250.1 mm: elemento | x | y |
|---|---:|---:|
| Empresa | 22.8 | 31.1 |
| Sucursal etiqueta / valor | 25.7 / 42.1 | 37.6 |
| RNC | 27.7 | 42.4 |
| Dirección línea 1 / 2 | 7.1 / 22.6 | 47.4 / 52.2 |
| Teléfono etiqueta / valor | 22.2 / 38.1 | 56.4 |
| Correo | 18.4 | 61.2 |
| Régimen etiqueta / valor | 19.7 / 36.1 | 65.7 |
| Cliente etiqueta / nombre | 10.8 / 30.1 | 74.3 |
| Dirección cliente línea 1 / 2 | 8.0 / 22.6 | 81.3 / 86.0 |
| Título | 24.2 | 94.2 |
| NCF | 26.3 | 99.0 |
| Fecha etiqueta / valor | 19.9 / 32.0 | 103.5 |
| Tipo de pago etiqueta / valor | 22.7 / 45.3 | 108.3 |
| Método etiqueta / valor | 20.7 / 48.0 | 112.7 |
| Vendedor etiqueta / valor | 16.1 / 33.5 | 117.5 |
| Vencimiento etiqueta / valor | 21.4 / 43.0 | 122.0 |
| Item / Total | 5.0 / 57.1 | 130.5 |
| Nombre ítem / importe | 5.0 / 57.2 | 136.3 |
| Cantidad / × precio | 5.0 / 6.9 | 139.5 |
| Subtotal etiqueta / importe | 45.1 / 60.7 | 148.7 |
| Subtotal exento etiqueta / importe | 33.6 / 60.7 | 153.2 |
| Subtotal gravado etiqueta / importe | 33.1 / 62.5 | 158.0 |
| Total etiqueta / importe | 39.1 / 53.6 | 162.4 |
| Recibido etiqueta / importe | 5.0 / 28.5 | 171.8 |
| Líneas etiqueta / cantidad | 5.0 / 29.7 | 176.5 |
| Productos etiqueta / cantidad | 5.0 / 36.2 | 181.0 |
| Pie línea 1 / 2 | 10.2 / 32.4 | 193.2 / 196.9 |
| Línea de plataforma de referencia (NO reproducir) | 9.7 | 205.1 |

| Papel cierre Alegra 80.1×250.1 mm: elemento | x pt | y pt (`pdftotext -bbox`) |
|---|---:|---:|
| Título `Cierre` | 15.75 | 41.49 |
| Fecha etiqueta | 15.75 | 94.46 |
| Total ventas etiqueta / importe | 15.75 / 162.64 | 121.46 |
| Base etiqueta / importe | 15.75 / 166.82 | 153.71 |
| Efectivo etiqueta / importe | 15.75 / 163.21 | 176.21 |
| Débito etiqueta / importe | 15.75 / 181.42 | 198.71 |
| Crédito etiqueta / importe | 15.75 / 181.42 | 221.21 |
| Transferencias etiqueta / importe | 15.75 / 166.82 | 243.71 |
| Devolución etiqueta / importe | 15.75 / 181.42 | 266.21 |
| Movimientos etiqueta / importe (referencia sin retiros) | 15.75 / 162.64 | 288.71 |
| Dinero etiqueta / importe (referencia sin retiros) | 15.75 / 152.98 | 315.85 |
| Observaciones etiqueta / valor (referencia sin retiros) | 15.75 / 208.51 | 344.96 / 339.71 |

La referencia Alegra actual del cierre es de **80 mm**, con margen de hoja cero, padding lateral 15.75 pt y superior 40.5 pt. El título y la etiqueta `Observaciones:` usan `#6c757d`; las separaciones de filas son líneas sólidas de .75 pt `#474747`. Los importes van alineados a la derecha (`xMax` ≈ 211.02 pt), en una sola línea y con `font-variant-numeric: tabular-nums`. El paso de filas es 22.5 pt.
La referencia no trae fila `Retiros en efectivo`; OXYMAT sí la conserva por negocio. Cuando está presente ocupa el paso normal después de `Devolución de dinero` y desplaza `Total de movimientos`, `Dinero en efectivo del cierre` y `Observaciones` 22.5 pt sin cambiar su ritmo.
En 57 mm se conservan la misma tipografía y ritmo; solo el título puede usar márgenes horizontales negativos de 4.5 pt para no salirse del papel. No reducir/comprimir la fuente. Las filas largas envuelven solo por falta física de ancho.
Débito/crédito se separan solo si los datos permiten atribuirlos; no inventar un desglose histórico.

## Datos de Configuración > Empresa

Logo (`logo_url`), nombre, Sucursal (`sucursal`), RNC, dirección, Teléfono, correo, Régimen (`regimen`), en ese orden. Omitir vacíos, no inventar logo ni información fiscal. El RNC configurado de Medoxigas es 130893489.
Cliente: nombre, dirección y RNC/cédula reales. Vendedor y vencimiento solo cuando existan; la prefactura no inventa vencimiento.
La propuesta SQL sucursal/régimen permanece en docs/pruebas hasta aprobación y timestamp UTC válido; no aplicar migraciones ni cargar datos para capturas.

## Verificación obligatoria

Ejecutar `pnpm test:pdf` (Chromium Playwright instalado y Poppler: pdfinfo, pdffonts, pdftotext, pdftoppm). Corre en su propio carril (`vitest.pdf.config.mts`), fuera de `pnpm test` y del job `ci`; el job `pdf` de CI lo ejecuta con esas herramientas. Genera cuatro PDFs desde los componentes reales sin servidor, credenciales ni base.

- `pdfinfo archivo.pdf`: una página, 80 o 57 mm de ancho, 250 mm de alto (tolerancia de redondeo Chromium).
- `pdffonts archivo.pdf`: Arial/LiberationSans normal y bold incrustadas; no system-ui.
- `pdftotext -bbox archivo.pdf salida.html`: mide cajas de palabras, NO confundir alto de caja con tamaño nominal de fuente. Para Arial/Liberation Sans el alto de caja es 1.1171875×pt; el test convierte antes de comparar ±0.3 pt.
- Para inspección nominal adicional se puede usar PyMuPDF `page.get_text('dict')` y `span['size']`.
- `pdftoppm -png -r 150 -singlefile archivo.pdf salida`: renderizar AMBOS lados a los mismos dpi, sin resize. Capturar factura/prefactura/cotización y ambos cierres reales; no comparar PNGs de distinto dpi. La factura larga de candado lleva 20 ítems y notas: todas las páginas deben medir 80×250 mm, ninguna palabra puede empezar por encima del margen superior de 15 pt ni cruzar el margen inferior de 694 pt, y los 20 ítems, notas y pie deben aparecer.
- Comparar por encabezado, cliente, documento, ítems, totales y pie; ocultar datos sensibles del referente antes de publicar. Guardar en docs/diseno/capturas/pos-10/.
- `pnpm typecheck`, `pnpm check`, `pnpm test`, `pnpm build`. Revisar que sigue sin escrituras y no aparece marca ajena en los tickets.
