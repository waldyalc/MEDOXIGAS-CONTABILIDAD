# Catálogo de candados (tests y reglas)

Regla de oro: cada corrección de Waldy se convierte en un **test** (Vitest, pgTAP o Playwright) o una **regla de Biome** que falle si alguien repite el error, con mensaje claro de cómo arreglarlo de raíz. Ver `.agents/skills/biome/SKILL.md`.

## Candados activos

- `src/lib/selects-nativos.test.ts` — prohíbe `<select>` y `NativeSelect` fuera de `components/ui`.
- `src/lib/rpc-sin-extraer.test.ts` — prohíbe guardar `supabase.rpc` en una variable o convertirlo con `as`; llamar siempre `supabase.rpc("nombre", args)` directo.
- `src/lib/numeraciones/acciones.test.ts` — la server action de numeraciones llama la RPC directa con el payload validado y devuelve errores en español.
- `src/lib/paginacion.test.ts` — reportes, bancos, fichas y selectores críticos leen por lotes (`paginarConsulta`/`consultarEnLotes`), sin topes de 300/500/1,000; ventas/rentabilidad por producto no se corta en 20,000 líneas.
- `src/lib/tablas-listas.test.ts` — las listas migradas usan `TablaLista` (48 px en `<TableHead>`, `EsqueletoTabla` 48/56 px); las listas maestro-detalle del POS usan el kit compartido (`TarjetaLista`/`BarraLista`/`PillEstado`).
- `src/lib/bancos/consultas.test.ts` — `getIngresosGastosMensual` lee `asientos` por índice de fecha y luego líneas con `consultarEnLotes` (evita `statement_timeout`).
- `src/lib/diseno-paginas.test.ts` — pantallas migradas usan `EncabezadoPagina` + migas sin `text-3xl` suelto; POS usa `EncabezadoPagina` sin migas.
- `src/lib/fichas-sin-datos-ejemplo.test.ts` — prohíbe `*_EJEMPLO` y datos ficticios en fichas de contacto y producto.
- `src/lib/fechas-nativas.test.ts` — prohíbe `<input type="date">` fuera de `components/ui`; exige `DatePicker` / `DatePickerCampo`.
- `src/lib/reportes-encabezado.test.ts` — todos los reportes usan `EncabezadoReporte` o `EncabezadoPagina`, sin `<h1>` sueltos.
- `src/lib/supabase/migraciones.test.ts` — exige `YYYYMMDDHHMMSS_nombre.sql`, sin duplicados ni vacíos, y timestamp UTC real posterior a `20261123000000`.
- `src/lib/supabase/reset-virgen.test.ts` — exige todas las tablas `public.*` clasificadas una sola vez en `docs/pruebas/reset-base-virgen.sql`, dentro de `BEGIN…COMMIT`, sin tocar `perfiles` ni `auth.users`.
- `tests/e2e/numeraciones.spec.ts` — guardar B16 sin cambios cierra el diálogo y un nombre en blanco muestra error en español.
- `supabase/tests/anular_ajuste_costo_test.sql` y `anular_compra_costo_test.sql` — anular entrada/compra revierte cantidad y costo promedio.
- `supabase/tests/fix_actualizar_cuenta_invariantes_test.sql`, `fix_actualizar_numeracion_gastos_menores_test.sql` y `fix_saldos_iniciales_lock_test.sql` — invariantes de cuentas, series B13 y lock en saldos iniciales.
- `supabase/tests/fix_nc_residuo_credito_test.sql` — NC parciales cuadran exactas por residuo y NC manual no genera sobrecrédito salvo `permite_saldo_a_favor` del POS.
- `src/lib/pos/ticket-pdf-carril.test.ts` — `ticket-pdf.test.tsx` (Chromium + Poppler) queda excluido de `pnpm test` y corre solo en `pnpm test:pdf` / job `pdf`.
- `src/lib/pos/diseno-pos.test.ts` — POS usa tokens `--pos-*` derivados de `--brand-primary`; prohíbe `--primary` y hexes directos en `src/app/(pos)/pos/`; turno/pestañas en `barra-inferior-pos.tsx`; Sheet móvil deja 44 px abajo.
- `src/lib/marca.test.ts` — fuente única de marca (`src/lib/marca.ts` + `--brand-primary` en `globals.css`) alimenta ERP, POS y PWA; prohíbe el teal de Alegra en `src/`.
- `src/lib/contactos/dialogo-nuevo-contacto.test.ts` + `src/components/contactos/dialogo-nuevo-contacto.test.tsx` — alta rápida unificada con `DialogoNuevoContacto`; en el POS `permitirProveedor={false}`.
- `src/lib/pos/mas-opciones.test.ts` + `tests/e2e/pos-mas-opciones.spec.ts` — el `⋯` del carrito abre el panel «Más opciones» a todo el panel con cierre por X y Esc.
- `src/lib/binarios-grandes.test.ts` (+ `src/lib/binarios-permitidos.txt`) — bloquea binarios nuevos >200 KB e imágenes con «alegra» en el nombre o bajo `docs/diseno/alegra-pos/`.
- `src/lib/facturacion/totales-factura-ui.test.ts` + `totales-nota.test.ts` — Subtotal bruto con Descuento, B03/B04 con otros impuestos y propina, bloqueo de anulación con notas activas, fecha de anulación >= factura, conversión B14/B15/B16 y `hoyRd()`.
- `.github/workflows/supabase.yml` — en PR, toda migración nueva en `supabase/migrations/` exige al menos un archivo tocado en `supabase/tests/`.
- `src/lib/ecf/candado-emision.test.ts` — la facturación electrónica e-CF queda dormida por defecto: bloquea todo envío saliente a DGII en `src/lib/ecf/cliente-dgii.ts`, `src/lib/facturacion/emision-ecf-acciones.ts`, runners de pruebas, el switch `ecf_config.activo = true` y la auto-emisión al guardar factura en `src/components/documento-venta/documento-venta-form.tsx` salvo `ECF_EMISION_HABILITADA=ACTIVA` y orden explícita de Waldy.
- `src/lib/supabase/proxy.test.ts` — las rutas receptoras `/api/ecf/[rnc]/fe/...` son insensibles a mayúsculas/minúsculas como exige DGII (`ERR-016`, fix `0a6058f`), canonizan capitalizaciones arbitrarias sin abrir rutas ajenas y mantienen protegido `/dashboard`.
- `src/lib/pos/diseno-pos.test.ts` — el botón Vender deshabilitado hereda `bg-pos-primario` (atenuado por el `disabled:opacity-50` del Button base); prohíbe redefinir el fondo disabled, el gris fijo `#c2c9d6` y el gris oscuro independiente.
- `supabase/tests/secuencias_propiedad_test.sql` — toda secuencia usada en un default `nextval` queda vinculada con `owned by` a su columna, para que `pg_get_serial_sequence` la detecte y el clonado producción → pruebas la sincronice (evita `duplicate key` como `facturas_numero_key`).
- `src/lib/pos/flujo-rapido.test.ts` + `src/lib/pos/flujo-rapido-vender-integracion.test.tsx` + `src/lib/pos/flujo-rapido-cableado.test.ts` — en el catálogo POS Enter queda reservado al terminador del scanner (incluye códigos alfanuméricos exactos y nunca abre cobro), la tecla `+` acepta producto/código o abre el flujo rápido, y el buscador no roba el foco al entrar ni tras hacer clic en un producto.
- `src/lib/pos/flujo-rapido.test.ts` + `src/lib/pos/checkout-pos-integracion.test.tsx` + `src/lib/pos/flujo-rapido-cableado.test.ts` — el flujo iniciado con `+` abre «Pagar factura» directamente en el detalle de Efectivo con el monto exacto enfocado y seleccionado para reemplazarlo al escribir, `+` también acepta dentro del checkout, y F8/clic manual conservan la pantalla de métodos.
- `src/lib/pos/qz-firma.test.ts` + `src/lib/pos/qz-certificado.test.ts` + `src/app/api/qz/certificado/route.test.ts` + `src/app/api/qz/firmar/route.test.ts` + `src/lib/pos/impresion-directa.test.ts` + `src/lib/supabase/proxy.test.ts` — la firma QZ usa RSA-SHA512 verificable contra el cert committed, el cert es x509 autofirmado OXYMAT vigente hasta al menos 2035, `/api/qz/certificado` es público pero devuelve 404 sin llave configurada (nunca firma a medias), `/api/qz/firmar` exige sesión y jamás expone la llave, el cliente cae a modo anónimo sin romper la venta si el probe falla, y `public/qz-caja/override.crt` + el instalador `.bat` se mantienen sincronizados con el certificado servido.
- `src/lib/pos/impresion.test.ts` + `src/lib/pos/ticket-pdf.test.tsx` — la factura POS imprime notas de la venta y «ITBIS incluido» solo cuando corresponde; el PDF copia coordenadas Alegra y una venta de 20 productos pagina sin texto pegado al borde ni pérdida de ítems, notas o pie.
