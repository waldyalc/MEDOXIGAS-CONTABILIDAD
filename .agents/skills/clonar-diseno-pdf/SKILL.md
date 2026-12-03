---
name: clonar-diseno-pdf
description: Clona con precisión visual el diseño de un PDF de referencia (tickets POS, cierres de caja, facturas) generando plantillas HTML/CSS y compilándolas con Playwright en Node.js.
---

# Reglas de Diseño PDF en Node.js

Está estrictamente prohibido usar librerías de coordenadas manuales como `pdfkit`, `jspdf` o `pdfmake` con posiciones absolutas. Todo diseño debe construirse en **HTML5 + CSS3** y compilarse mediante **Playwright**.

## Flujo de Trabajo Obligatorio

### 1. Extraer vista visual del PDF de referencia
Convierte el PDF objetivo a imágenes PNG de alta resolución:
`node <ruta_skill>/scripts/pdf_inspector.mjs inspect "ruta/al/referencia.pdf" ./tmp_pdf_ref`
Inspecciona visualmente `page_1.png` dentro de `./tmp_pdf_ref` para identificar ancho del papel (`80mm`, `58mm`, `Letter`, `A4`), alineación de columnas, tipografía, pesos (`font-weight`) y bordes (`dashed` vs `solid`).

### 2. Maquetar la plantilla HTML/CSS
Crea una plantilla HTML limpia con CSS embebido:
- Usa `box-sizing: border-box;` en `*`.
- Para filas clave-valor (cierres de caja, recibos), usa Flexbox (`display: flex; justify-content: space-between;`) con `font-variant-numeric: tabular-nums;`.
- Asegura que las cifras tengan `white-space: nowrap;` para evitar saltos de línea indeseados.

### 3. Renderizar y Verificar Visualmente (Bucle de Corrección)
Compila tu HTML de prueba a PDF y luego a PNG para compararlo con el original:
`node <ruta_skill>/scripts/pdf_inspector.mjs render ./tmp_prueba.html ./tmp_salida.pdf 80mm`
`node <ruta_skill>/scripts/pdf_inspector.mjs inspect ./tmp_salida.pdf ./tmp_pdf_out`
Compara visualmente `./tmp_pdf_ref/page_1.png` contra `./tmp_pdf_out/page_1.png`. Ajusta el CSS hasta que sean idénticos y borra las carpetas temporales (`./tmp_pdf_ref`, `./tmp_pdf_out`, `./tmp_prueba.html`, `./tmp_salida.pdf`) antes de terminar.

### 4. Integrar en el backend Node.js
Conecta la plantilla HTML validada con los datos reales del sistema usando Playwright para generar el Buffer del PDF final.
