-- Vincula las secuencias internas de numeración con la columna que las usa.
--
-- Motivo: estas secuencias se crearon con `create sequence` + default nextval,
-- pero sin `owned by`. Postgres no las reporta en pg_get_serial_sequence y el
-- clonado producción -> pruebas no podía sincronizarlas. Tras un clonado,
-- facturas_numero_seq volvía a 1 aunque facturas.numero ya iba por miles y el
-- POS offline fallaba con duplicate key "facturas_numero_key".
--
-- Migración aditiva e idempotente: no cambia datos ni valores de secuencia;
-- solo declara la dependencia correcta de cada secuencia con su columna.

alter sequence public.ajustes_inventario_numero_seq
  owned by public.ajustes_inventario.numero;
alter sequence public.asientos_numero_seq
  owned by public.asientos.numero;
alter sequence public.conteos_inventario_numero_seq
  owned by public.conteos_inventario.numero;
alter sequence public.cotizacion_lineas_orden_seq
  owned by public.cotizacion_lineas.orden;
alter sequence public.cotizaciones_numero_seq
  owned by public.cotizaciones.numero;
alter sequence public.factura_lineas_orden_seq
  owned by public.factura_lineas.orden;
alter sequence public.facturas_numero_seq
  owned by public.facturas.numero;
alter sequence public.facturas_proveedor_numero_seq
  owned by public.facturas_proveedor.numero;
alter sequence public.facturas_proveedor_lineas_orden_seq
  owned by public.facturas_proveedor_lineas.orden;
alter sequence public.facturas_recurrentes_numero_seq
  owned by public.facturas_recurrentes.numero;
alter sequence public.gastos_menores_numero_seq
  owned by public.gastos_menores.numero;
alter sequence public.nota_credito_compra_lineas_orden_seq
  owned by public.nota_credito_compra_lineas.orden;
alter sequence public.nota_credito_venta_lineas_orden_seq
  owned by public.nota_credito_venta_lineas.orden;
alter sequence public.nota_debito_venta_lineas_orden_seq
  owned by public.nota_debito_venta_lineas.orden;
alter sequence public.notas_credito_compra_numero_seq
  owned by public.notas_credito_compra.numero;
alter sequence public.notas_credito_venta_numero_seq
  owned by public.notas_credito_venta.numero;
alter sequence public.notas_debito_venta_numero_seq
  owned by public.notas_debito_venta.numero;
alter sequence public.orden_compra_lineas_orden_seq
  owned by public.orden_compra_lineas.orden;
alter sequence public.ordenes_compra_numero_seq
  owned by public.ordenes_compra.numero;
alter sequence public.pagos_proveedor_numero_seq
  owned by public.pagos_proveedor.numero;
alter sequence public.pagos_recibidos_numero_seq
  owned by public.pagos_recibidos.numero;
alter sequence public.pos_turno_movimientos_numero_seq
  owned by public.pos_turno_movimientos.numero;
alter sequence public.pos_turnos_numero_seq
  owned by public.pos_turnos.numero;
alter sequence public.remision_lineas_orden_seq
  owned by public.remision_lineas.orden;
alter sequence public.remisiones_numero_seq
  owned by public.remisiones.numero;
alter sequence public.transferencias_inventario_numero_seq
  owned by public.transferencias_inventario.numero;
