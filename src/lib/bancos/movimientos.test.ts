import { describe, expect, test } from "vitest";

import {
  type ContrapartidaBanco,
  calcularMovimientosBanco,
  type DocumentoVinculado,
  type LineaBanco,
  resolverCuentaContable,
  resolverEstadoMovimiento,
  resolverTerceroMovimiento,
  type TerceroVinculado,
} from "./movimientos";

function contacto(nombre = "WURTH DOMINICANA S A", id = "contacto-1"): TerceroVinculado {
  return { id, nombre, rncCedula: "131234567" };
}

function documento(cambios: Partial<DocumentoVinculado> = {}): DocumentoVinculado {
  return { etiqueta: "Documento", href: null, ...cambios };
}

function contrapartida(cambios: Partial<ContrapartidaBanco> = {}): ContrapartidaBanco {
  return {
    id: "contrapartida-1",
    cuentaId: "cuenta-contrapartida",
    cuentaCodigo: "1103",
    cuentaNombre: "Cuentas por cobrar clientes",
    contacto: null,
    descripcion: null,
    debito: 0,
    credito: 100,
    ...cambios,
  };
}

function linea(cambios: Partial<LineaBanco> = {}): LineaBanco {
  const { documento: documentoCambios, ...resto } = cambios;
  return {
    id: "linea-1",
    asientoId: "asiento-1",
    asientoNumero: 1,
    asientoDescripcion: null,
    origenTipo: "manual",
    fecha: "2026-11-01",
    descripcion: null,
    debito: 0,
    credito: 0,
    cuenta: { id: "cuenta-banco", codigo: "1102", nombre: "Banco Popular" },
    contactoLinea: null,
    contrapartidas: [],
    conciliado: false,
    documento: documento(documentoCambios),
    ...resto,
  };
}

const lineas: LineaBanco[] = [
  linea({ id: "a", fecha: "2026-11-01", asientoNumero: 1, debito: 1000 }),
  linea({ id: "b", fecha: "2026-11-02", asientoNumero: 2, credito: 400 }),
  linea({ id: "c", fecha: "2026-11-03", asientoNumero: 3, debito: 200 }),
];

describe("calcularMovimientosBanco", () => {
  test("acumula entrada y salida en el saldo y devuelve el más reciente primero", () => {
    const resultado = calcularMovimientosBanco(lineas);

    expect(resultado.movimientos.map((movimiento) => movimiento.id)).toEqual(["c", "b", "a"]);
    expect(resultado.movimientos.map((movimiento) => movimiento.saldoCentavos)).toEqual([80000, 60000, 100000]);
    expect(resultado.saldoCentavos).toBe(80000);
    expect(resultado.totalEntradasCentavos).toBe(120000);
    expect(resultado.totalSalidasCentavos).toBe(40000);
  });

  test("el filtro desde arrastra el saldo anterior pero no suma sus totales", () => {
    const resultado = calcularMovimientosBanco(lineas, "2026-11-02", "2026-11-03");

    expect(resultado.movimientos.map((movimiento) => movimiento.id)).toEqual(["c", "b"]);
    expect(resultado.movimientos[0]?.saldoCentavos).toBe(80000);
    expect(resultado.movimientos[1]?.saldoCentavos).toBe(60000);
    expect(resultado.totalEntradasCentavos).toBe(20000);
    expect(resultado.totalSalidasCentavos).toBe(40000);
  });

  test("el filtro hasta corta el saldo y los movimientos posteriores", () => {
    const resultado = calcularMovimientosBanco(lineas, undefined, "2026-11-02");

    expect(resultado.movimientos.map((movimiento) => movimiento.id)).toEqual(["b", "a"]);
    expect(resultado.saldoCentavos).toBe(60000);
  });

  test("ordena internamente aunque las líneas lleguen desordenadas", () => {
    const resultado = calcularMovimientosBanco([
      linea({ id: "c", fecha: "2026-11-03", asientoNumero: 3, debito: 200 }),
      linea({ id: "a", fecha: "2026-11-01", asientoNumero: 1, debito: 1000 }),
      linea({ id: "b", fecha: "2026-11-02", asientoNumero: 2, credito: 400 }),
    ]);

    expect(resultado.movimientos.map((movimiento) => movimiento.id)).toEqual(["c", "b", "a"]);
    expect(resultado.movimientos.map((movimiento) => movimiento.saldoCentavos)).toEqual([80000, 60000, 100000]);
  });

  test("conserva el documento, la conciliación y el tercero resuelto de la línea", () => {
    const resultado = calcularMovimientosBanco([
      linea({
        documento: documento({ etiqueta: "Factura #7", href: "/dashboard/facturacion/1" }),
        contactoLinea: contacto(),
        conciliado: true,
      }),
    ]);

    expect(resultado.movimientos[0]?.documento.etiqueta).toBe("Factura #7");
    expect(resultado.movimientos[0]?.tercero?.nombre).toBe("WURTH DOMINICANA S A");
    expect(resultado.movimientos[0]?.conciliado).toBe(true);
  });
});

describe("resolverTerceroMovimiento", () => {
  test("gana el contacto escrito directamente en la línea del banco", () => {
    const directo = contacto("CONTACTO EN LINEA", "contacto-linea");
    const resultado = resolverTerceroMovimiento(
      linea({
        contactoLinea: directo,
        contrapartidas: [contrapartida({ contacto: contacto("CONTRAPARTIDA", "contacto-contra") })],
        documento: documento({ contacto: contacto("DOCUMENTO", "contacto-doc") }),
      }),
    );

    expect(resultado).toEqual(directo);
  });

  test("sin contacto directo usa el primer contacto de las contrapartidas del asiento", () => {
    const esperado = contacto("PEGATOD PROVEDOR", "contacto-contra");
    const resultado = resolverTerceroMovimiento(
      linea({
        contrapartidas: [contrapartida({ contacto: null }), contrapartida({ id: "otra", contacto: esperado })],
        documento: documento({ contacto: contacto("DOCUMENTO", "contacto-doc") }),
      }),
    );

    expect(resultado).toEqual(esperado);
  });

  test("sin contacto en líneas usa el contacto del documento origen", () => {
    const esperado = contacto("FEMERI SRL", "contacto-doc");
    const resultado = resolverTerceroMovimiento(linea({ documento: documento({ contacto: esperado }) }));

    expect(resultado).toEqual(esperado);
  });

  test("una transferencia entre cuentas propias puede quedar sin tercero", () => {
    expect(resolverTerceroMovimiento(linea({ origenTipo: "transferencia" }))).toBeNull();
  });
});

describe("resolverCuentaContable", () => {
  test("pago a proveedor con facturas asociadas lista sus NCF o números", () => {
    const resultado = resolverCuentaContable(
      linea({
        origenTipo: "pago_proveedor",
        documento: documento({ referencias: ["B0100000050", "#8"] }),
      }),
    );

    expect(resultado.resumen).toBe("Facturas de proveedor: B0100000050, #8");
  });

  test("pago recibido con facturas asociadas lista sus NCF o números", () => {
    const resultado = resolverCuentaContable(
      linea({
        origenTipo: "pago_recibido",
        documento: documento({ referencias: ["B0100000001", "B0200000002"] }),
      }),
    );

    expect(resultado.resumen).toBe("Facturas de venta: B0100000001, B0200000002");
  });

  test("factura de venta directa prefiere el NCF", () => {
    const resultado = resolverCuentaContable(
      linea({ origenTipo: "factura", documento: documento({ referencia: "B0100000001" }) }),
    );

    expect(resultado.resumen).toBe("Factura de venta: B0100000001");
  });

  test("factura de proveedor directa usa su número o NCF de proveedor", () => {
    const resultado = resolverCuentaContable(
      linea({ origenTipo: "factura_proveedor", documento: documento({ referencia: "B0100000050" }) }),
    );

    expect(resultado.resumen).toBe("Factura de proveedor: B0100000050");
  });

  test("usa una descripción de transferencia ya descriptiva", () => {
    const descripcion = "Transferencias bancarias, desde la cuenta Caja general hacia la cuenta Banco Popular";
    const resultado = resolverCuentaContable(linea({ origenTipo: "transferencia", asientoDescripcion: descripcion }));

    expect(resultado.resumen).toBe(descripcion);
  });

  test("construye la transferencia de entrada desde la contrapartida hacia la cuenta propia", () => {
    const resultado = resolverCuentaContable(
      linea({
        origenTipo: "transferencia",
        asientoDescripcion: "Transferencia entre cuentas",
        debito: 100,
        contrapartidas: [contrapartida({ cuentaCodigo: "1101", cuentaNombre: "Caja general" })],
      }),
    );

    expect(resultado.resumen).toBe(
      "Transferencias bancarias, desde la cuenta Caja general hacia la cuenta Banco Popular",
    );
  });

  test("construye la transferencia de salida desde la cuenta propia hacia la contrapartida", () => {
    const resultado = resolverCuentaContable(
      linea({
        origenTipo: "transferencia",
        asientoDescripcion: "Transferencia entre cuentas",
        credito: 100,
        contrapartidas: [contrapartida({ cuentaCodigo: "1101", cuentaNombre: "Caja general" })],
      }),
    );

    expect(resultado.resumen).toBe(
      "Transferencias bancarias, desde la cuenta Banco Popular hacia la cuenta Caja general",
    );
  });

  test("apertura y cierre de turno usan su descripción explícita", () => {
    expect(
      resolverCuentaContable(linea({ origenTipo: "pos_movimiento", asientoDescripcion: "Apertura de turno 14" }))
        .resumen,
    ).toBe("Apertura de turno 14");
    expect(
      resolverCuentaContable(linea({ origenTipo: "pos_movimiento", asientoDescripcion: "Cierre de turno 14" })).resumen,
    ).toBe("Cierre de turno 14");
  });

  test("combina una cuenta real de gasto con el motivo específico importado", () => {
    const resultado = resolverCuentaContable(
      linea({
        origenTipo: "manual",
        asientoDescripcion: "Egreso Alegra #24484: PAGO DE FLETE FERRETERIA MEDINA",
        contrapartidas: [contrapartida({ cuentaCodigo: "6108", cuentaNombre: "FLETE Y TRANSPORTE" })],
      }),
    );

    expect(resultado.resumen).toBe("FLETE Y TRANSPORTE · PAGO DE FLETE FERRETERIA MEDINA");
    expect(resultado.detalle).toContain("Cuenta: 6108 · FLETE Y TRANSPORTE");
    expect(resultado.detalle).toContain("Motivo: PAGO DE FLETE FERRETERIA MEDINA");
    expect(resultado.detalle).toContain("Asiento #1");
  });

  test("si la contrapartida es la cuenta puente 3301 manda el motivo real", () => {
    const resultado = resolverCuentaContable(
      linea({
        origenTipo: "manual",
        asientoDescripcion: "COMPRA DE BLOCK · BANRESERVAS",
        contrapartidas: [contrapartida({ cuentaCodigo: "3301", cuentaNombre: "Transferencias bancarias" })],
      }),
    );

    expect(resultado.resumen).toBe("COMPRA DE BLOCK · BANRESERVAS");
    expect(resultado.detalle).toContain("Cuenta: 3301 · Transferencias bancarias");
    expect(resultado.detalle).toContain("Asiento #1");
  });

  test("extrae el motivo después de la numeración genérica de Alegra", () => {
    const resultado = resolverCuentaContable(
      linea({
        asientoDescripcion: "Pago Alegra #24484: DEPOSITO · BANRESERVAS",
        contrapartidas: [contrapartida({ cuentaCodigo: "3301", cuentaNombre: "Transferencias bancarias" })],
      }),
    );

    expect(resultado.resumen).toBe("DEPOSITO · BANRESERVAS");
  });

  test("descarta textos genéricos vacíos de Alegra y usa el nombre de la contrapartida", () => {
    const resultado = resolverCuentaContable(
      linea({
        asientoDescripcion: "Egreso Alegra #24484:",
        contrapartidas: [contrapartida({ cuentaCodigo: "4201", cuentaNombre: "Ingreso por Pronto Pago" })],
      }),
    );

    expect(resultado.resumen).toBe("Ingreso por Pronto Pago");
  });

  test("si no hay motivo ni contrapartida usa la etiqueta del documento", () => {
    const resultado = resolverCuentaContable(
      linea({ asientoDescripcion: "Pago Alegra #24484", documento: documento({ etiqueta: "Pago recibido #12" }) }),
    );

    expect(resultado.resumen).toBe("Pago recibido #12");
  });
});

describe("resolverEstadoMovimiento", () => {
  test("marca anulado por origen de anulación o estado del documento", () => {
    expect(resolverEstadoMovimiento(linea({ origenTipo: "anulacion" }))).toBe("Anulado");
    expect(resolverEstadoMovimiento(linea({ documento: documento({ estado: "anulado" }) }))).toBe("Anulado");
    expect(resolverEstadoMovimiento(linea({ documento: documento({ estado: "anulada" }) }))).toBe("Anulado");
    expect(resolverEstadoMovimiento(linea({ documento: documento({ estado: "activo" }) }))).toBeNull();
  });
});
