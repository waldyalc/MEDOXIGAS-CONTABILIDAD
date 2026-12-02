import { describe, expect, it } from "vitest";

import {
  analizarProducto,
  calcularCobertura,
  calcularMargenReal,
  calcularRitmoVentas,
  construirEvolucionMargen,
  construirRendimientoComercial,
  construirResumenProveedores,
  construirSerieProyeccion,
} from "./analitica-producto";
import { type MovimientoInventarioFicha, normalizarCantidadBase, normalizarCostoUnitarioBase } from "./ficha";
import type { FilaKardex, ResultadoKardex } from "./kardex";

const HOY = "2026-11-30";

function filaKardex({
  tipo,
  documentoId,
  fecha,
  entrada = 0,
  salida = 0,
  existencia,
  costoUnitario = 390,
  terceroId = "22222222-2222-4222-8222-222222222222",
  terceroNombre = "Proveedor principal",
}: {
  tipo: "venta" | "compra";
  documentoId?: string;
  fecha: string;
  entrada?: number;
  salida?: number;
  existencia: number;
  costoUnitario?: number;
  terceroId?: string;
  terceroNombre?: string;
}): FilaKardex {
  return {
    tipo,
    documentoId: documentoId ?? `${tipo}-${fecha}-${entrada}-${salida}`,
    numero: 1,
    ncf: null,
    fecha,
    terceroId,
    terceroNombre,
    entrada,
    salida,
    costoUnitario,
    existencia,
  };
}

function kardex(filas: FilaKardex[], existenciaInicial = 0): ResultadoKardex {
  return { existenciaInicial, filas };
}

describe("calcularMargenReal", () => {
  it("calcula porcentaje y ganancia por unidad en centavos enteros", () => {
    expect(calcularMargenReal({ precio: 650, costo: 390 })).toEqual({
      precioCentavos: 65000,
      costoCentavos: 39000,
      gananciaCentavos: 26000,
      porcentajeCentesimas: 4000,
    });
  });

  it("conserva margen negativo y devuelve null si no hay precio base", () => {
    expect(calcularMargenReal({ precio: 100, costo: 125 }).porcentajeCentesimas).toBe(-2500);
    expect(calcularMargenReal({ precio: 0, costo: 125 }).porcentajeCentesimas).toBeNull();
  });
});

describe("calcularRitmoVentas", () => {
  it("excluye del denominador los días en que el kardex estuvo en cero", () => {
    const ritmo = calcularRitmoVentas(
      kardex([
        filaKardex({ tipo: "compra", fecha: "2026-09-10", entrada: 100, existencia: 100 }),
        filaKardex({ tipo: "venta", fecha: "2026-09-20", salida: 41, existencia: 59 }),
      ]),
      HOY,
    );

    expect(ritmo.ventasCentesimas).toBe(4100);
    expect(ritmo.diasConStock).toBe(82);
    expect(ritmo.ritmoDiarioCentesimas).toBe(50);
    expect(ritmo.ventasDocumentos).toBe(1);
    expect(ritmo.historiaSuficiente).toBe(false);
  });

  it("usa los noventa días completos cuando nunca estuvo en cero dentro de la ventana", () => {
    const ritmo = calcularRitmoVentas(
      kardex([filaKardex({ tipo: "venta", fecha: "2026-09-20", salida: 41, existencia: 59 })], 100),
      HOY,
    );

    expect(ritmo.diasConStock).toBe(90);
    expect(ritmo.ritmoDiarioCentesimas).toBe(46);
  });

  it("marca historia suficiente solo con al menos tres ventas y ritmo positivo", () => {
    const ritmo = calcularRitmoVentas(
      kardex(
        [
          filaKardex({ tipo: "venta", fecha: "2026-11-01", salida: 1, existencia: 97 }),
          filaKardex({ tipo: "venta", fecha: "2026-11-05", salida: 1, existencia: 96 }),
          filaKardex({ tipo: "venta", fecha: "2026-11-10", salida: 1, existencia: 95 }),
        ],
        98,
      ),
      HOY,
    );

    expect(ritmo.ventasDocumentos).toBe(3);
    expect(ritmo.historiaSuficiente).toBe(true);
  });
});

describe("calcularCobertura", () => {
  it("calcula días al mínimo, días a cero, fechas y faltante al máximo", () => {
    const cobertura = calcularCobertura({
      cantidad: 59,
      existencias: [
        { almacen_id: "a", minimo: 4, maximo: 60 },
        { almacen_id: "b", minimo: 5, maximo: 59 },
      ],
      ritmoDiarioCentesimas: 50,
      hoy: HOY,
    });

    expect(cobertura.minimoTotal).toBe(9);
    expect(cobertura.maximoTotal).toBe(119);
    expect(cobertura.diasAlMinimoDecimas).toBe(1000);
    expect(cobertura.diasAgotamientoDecimas).toBe(1180);
    expect(cobertura.fechaMinimo).toBe("2027-03-10");
    expect(cobertura.fechaAgotamiento).toBe("2027-03-28");
    expect(cobertura.faltanteMaximoCentesimas).toBe(6000);
  });

  it("devuelve cero días cuando ya está en el mínimo o debajo", () => {
    const cobertura = calcularCobertura({
      cantidad: 8,
      existencias: [{ almacen_id: "a", minimo: 8, maximo: 20 }],
      ritmoDiarioCentesimas: 100,
      hoy: HOY,
    });

    expect(cobertura.enOBajoMinimo).toBe(true);
    expect(cobertura.diasAlMinimoDecimas).toBe(0);
    expect(cobertura.fechaMinimo).toBe(HOY);
  });
});

describe("estado dormido e historia insuficiente", () => {
  it("detecta 90+ días sin venta y calcula el capital parado", () => {
    const analisis = analizarProducto({
      producto: { precio: 650, costo: 390, cantidad: 20, inventariable: true },
      kardex: kardex([filaKardex({ tipo: "venta", fecha: "2026-08-15", salida: 1, existencia: 20 })], 21),
      existencias: [{ almacen_id: "a", minimo: 1, maximo: 30 }],
      hoy: HOY,
    });

    expect(analisis.ritmo.diasSinVenta).toBe(107);
    expect(analisis.dormido).toBe(true);
    expect(analisis.capitalParadoCentavos).toBe(780000);
  });

  it("usa la primera carga como cota cuando nunca ha vendido", () => {
    const analisis = analizarProducto({
      producto: { precio: 650, costo: 390, cantidad: 20, inventariable: true },
      kardex: kardex([filaKardex({ tipo: "compra", fecha: "2026-08-01", entrada: 20, existencia: 20 })]),
      existencias: [],
      hoy: HOY,
    });

    expect(analisis.ritmo.ultimaVenta).toBeNull();
    expect(analisis.ritmo.diasSinVenta).toBe(121);
    expect(analisis.dormido).toBe(true);
  });
});

describe("construirSerieProyeccion", () => {
  const entrada = {
    kardex: kardex(
      [
        filaKardex({ tipo: "venta", fecha: "2026-11-20", salida: 2, existencia: 10 }),
        filaKardex({ tipo: "venta", fecha: "2026-11-25", salida: 2, existencia: 8 }),
      ],
      12,
    ),
    cantidadActual: 10,
    ritmoDiarioCentesimas: 100,
    minimoTotal: 2,
    maximoTotal: 20,
    hoy: HOY,
    diasHistorial: 5,
  };

  it("une historial y proyección en la fecha actual sin inventar stock negativo", () => {
    const serie = construirSerieProyeccion({ ...entrada, diasProyeccion: 14, escenario: "sin-pedir" });

    expect(serie).toHaveLength(19);
    const actual = serie.find((punto) => punto.fecha === HOY);
    expect(actual?.historial).toBe(10);
    expect(actual?.proyeccion).toBe(10);
    expect(serie.at(-1)?.fecha).toBe("2026-12-14");
    expect(serie.at(-1)?.proyeccion).toBe(0);
    expect(serie.at(-1)?.minimo).toBe(2);
  });

  it("simula completar el máximo y medio máximo desde la existencia actual", () => {
    const completo = construirSerieProyeccion({ ...entrada, diasProyeccion: 14, escenario: "completar-max" });
    const medio = construirSerieProyeccion({ ...entrada, diasProyeccion: 14, escenario: "medio-max" });

    expect(completo.find((punto) => punto.fecha === HOY)?.proyeccion).toBe(20);
    expect(completo.at(-1)?.proyeccion).toBe(6);
    expect(medio.find((punto) => punto.fecha === HOY)?.proyeccion).toBe(15);
    expect(medio.at(-1)?.proyeccion).toBe(1);
  });
});

describe("margen por compras y proveedores", () => {
  const compras = [
    filaKardex({
      tipo: "compra",
      fecha: "2026-10-01",
      entrada: 10,
      existencia: 10,
      costoUnitario: 400,
      terceroId: "p1",
      terceroNombre: "Ferretería Norte",
    }),
    filaKardex({
      tipo: "compra",
      fecha: "2026-10-15",
      entrada: 10,
      existencia: 20,
      costoUnitario: 390,
      terceroId: "p2",
      terceroNombre: "Importadora Sur",
    }),
    filaKardex({
      tipo: "compra",
      fecha: "2026-11-01",
      entrada: 10,
      existencia: 30,
      costoUnitario: 410,
      terceroId: "p1",
      terceroNombre: "Ferretería Norte",
    }),
  ];

  it("calcula la evolución del margen contra el precio actual sin ITBIS", () => {
    const evolucion = construirEvolucionMargen(compras, 650);

    expect(evolucion).toHaveLength(3);
    expect(evolucion[0]?.costoCentavos).toBe(40000);
    expect(evolucion[0]?.margenCentesimas).toBe(3846);
    expect(evolucion[2]?.margenCentesimas).toBe(3692);
  });

  it("deja la compra más reciente por proveedor y marca el mejor costo vigente", () => {
    const proveedores = construirResumenProveedores(compras, 650);

    expect(proveedores).toHaveLength(2);
    expect(proveedores[0]).toMatchObject({
      terceroNombre: "Importadora Sur",
      costoCentavos: 39000,
      esMejorPrecio: true,
    });
    expect(proveedores[1]).toMatchObject({
      terceroNombre: "Ferretería Norte",
      fecha: "2026-11-01",
      costoCentavos: 41000,
      esMejorPrecio: false,
    });
  });
});

describe("construirRendimientoComercial", () => {
  it("agrupa los últimos seis meses y estima ventas, ganancia y valor de inventario", () => {
    const rendimiento = construirRendimientoComercial({
      producto: { precio: 650, costo: 390, cantidad: 10, inventariable: true },
      filas: [
        filaKardex({ tipo: "venta", fecha: "2026-07-10", salida: 2, existencia: 18, costoUnitario: 390 }),
        filaKardex({ tipo: "venta", fecha: "2026-10-20", salida: 3, existencia: 15, costoUnitario: 390 }),
        filaKardex({ tipo: "venta", fecha: "2026-11-10", salida: 2, existencia: 13, costoUnitario: 390 }),
        filaKardex({ tipo: "venta", fecha: "2026-11-12", salida: 1.5, existencia: 11.5, costoUnitario: 390 }),
      ],
      hoy: HOY,
    });

    expect(rendimiento.meses).toHaveLength(6);
    expect(rendimiento.meses[0]?.clave).toBe("2026-06");
    expect(rendimiento.meses.find((mes) => mes.clave === "2026-07")?.cantidad).toBe(2);
    expect(rendimiento.meses.find((mes) => mes.clave === "2026-11")?.cantidad).toBe(3.5);
    expect(rendimiento.facturado30Centavos).toBe(227500);
    expect(rendimiento.ganancia30Centavos).toBe(91000);
    expect(rendimiento.unidades30).toBe(3.5);
    expect(rendimiento.ultimaVenta).toBe("2026-11-12");
    expect(rendimiento.diasUltimaVenta).toBe(18);
    expect(rendimiento.valorInventarioCentavos).toBe(390000);
  });
});

describe("normalización a unidad base e historial real de movimientos", () => {
  it("convierte cantidades y costos de presentaciones (factor_base != 1) a unidad base", () => {
    // 2 sacos de 50 lb a RD$ 25,000 por saco = 100 lb a RD$ 500 por lb
    expect(normalizarCantidadBase(2, 50)).toBe(100);
    expect(normalizarCostoUnitarioBase(25000, 2, 50)).toBe(500);
    // factor 1 conserva exactitud en centavos
    expect(normalizarCantidadBase(3.5, 1)).toBe(3.5);
    expect(normalizarCostoUnitarioBase(422.4, 3.5, 1)).toBe(422.4);
  });

  it("usa movimientos_inventario reales (ajustes, devoluciones y ventas) en el ritmo y la proyección", () => {
    const movimientos: MovimientoInventarioFicha[] = [
      {
        fecha: "2026-11-20",
        creadoEn: "2026-11-20T08:00:00Z",
        tipo: "entrada",
        origenTipo: "ajuste_inventario",
        cantidad: 100,
        cantidadAntes: 0,
        cantidadDespues: 100,
        costoUnitario: 390,
        esRecosteo: false,
      },
      {
        fecha: "2026-11-21",
        creadoEn: "2026-11-21T10:00:00Z",
        tipo: "salida",
        origenTipo: "factura",
        cantidad: 30,
        cantidadAntes: 100,
        cantidadDespues: 70,
        costoUnitario: 390,
        esRecosteo: false,
      },
      {
        fecha: "2026-11-22",
        creadoEn: "2026-11-22T11:00:00Z",
        tipo: "entrada",
        origenTipo: "nota_credito_venta",
        cantidad: 10,
        cantidadAntes: 70,
        cantidadDespues: 80,
        costoUnitario: 390,
        esRecosteo: false,
      },
      {
        fecha: "2026-11-25",
        creadoEn: "2026-11-25T15:00:00Z",
        tipo: "salida",
        origenTipo: "factura",
        cantidad: 20,
        cantidadAntes: 80,
        cantidadDespues: 60,
        costoUnitario: 390,
        esRecosteo: false,
      },
      {
        fecha: "2026-11-28",
        creadoEn: "2026-11-28T16:00:00Z",
        tipo: "salida",
        origenTipo: "factura",
        cantidad: 10,
        cantidadAntes: 60,
        cantidadDespues: 50,
        costoUnitario: 390,
        esRecosteo: false,
      },
      // Recosteo no altera existencias ni ritmo
      {
        fecha: "2026-11-29",
        creadoEn: "2026-11-29T10:00:00Z",
        tipo: "recosteo",
        origenTipo: "recosteo_inventario",
        cantidad: 0,
        cantidadAntes: 50,
        cantidadDespues: 50,
        costoUnitario: 400,
        esRecosteo: true,
      },
    ];

    const kardexVacio: ResultadoKardex = { existenciaInicial: 0, filas: [] };
    const ritmo = calcularRitmoVentas(kardexVacio, HOY, movimientos);

    // 11 días con stock (del 20 nov al 30 nov inclusive); ventas netas = 30 + 20 + 10 - 10 (nota crédito) = 50
    expect(ritmo.diasConStock).toBe(11);
    expect(ritmo.ventasCentesimas).toBe(5000);
    expect(ritmo.ventasDocumentos).toBe(3);
    expect(ritmo.historiaSuficiente).toBe(true);
    expect(ritmo.ultimaVenta).toBe("2026-11-28");

    const serie = construirSerieProyeccion({
      kardex: kardexVacio,
      movimientosInventario: movimientos,
      cantidadActual: 50,
      ritmoDiarioCentesimas: ritmo.ritmoDiarioCentesimas,
      minimoTotal: 20,
      maximoTotal: 100,
      hoy: HOY,
      diasProyeccion: 14,
      diasHistorial: 11,
      escenario: "sin-pedir",
    });

    const punto22 = serie.find((punto) => punto.fecha === "2026-11-22");
    expect(punto22?.historial).toBe(80);
  });

  it("excluye facturas anuladas y notas de crédito anuladas, y no marca disponible stock negativo tras entrada parcial", () => {
    const movimientos: MovimientoInventarioFicha[] = [
      // Día 15: stock negativo (-100) recibe +50 -> sigue en -50 (NO disponible)
      {
        fecha: "2026-11-15",
        creadoEn: "2026-11-15T09:00:00Z",
        tipo: "entrada",
        origenTipo: "factura_proveedor",
        origenId: "compra-1",
        cantidad: 50,
        cantidadAntes: -100,
        cantidadDespues: -50,
        costoUnitario: 390,
        esRecosteo: false,
      },
      // Día 25: entra ajuste a +100 (disponible del 25 al 30 = 6 días)
      {
        fecha: "2026-11-25",
        creadoEn: "2026-11-25T08:00:00Z",
        tipo: "entrada",
        origenTipo: "ajuste_inventario",
        origenId: "aj-1",
        cantidad: 150,
        cantidadAntes: -50,
        cantidadDespues: 100,
        costoUnitario: 390,
        esRecosteo: false,
      },
      // Día 26: venta de 20 (válida)
      {
        fecha: "2026-11-26",
        creadoEn: "2026-11-26T10:00:00Z",
        tipo: "salida",
        origenTipo: "factura",
        origenId: "fac-ok",
        cantidad: 20,
        cantidadAntes: 100,
        cantidadDespues: 80,
        costoUnitario: 390,
        esRecosteo: false,
      },
      // Día 27: nota de crédito de 5, pero luego ANULADA el día 28 -> no debe restar venta
      {
        fecha: "2026-11-27",
        creadoEn: "2026-11-27T10:00:00Z",
        tipo: "entrada",
        origenTipo: "nota_credito_venta",
        origenId: "nc-anulada",
        cantidad: 5,
        cantidadAntes: 80,
        cantidadDespues: 85,
        costoUnitario: 390,
        esRecosteo: false,
      },
      {
        fecha: "2026-11-28",
        creadoEn: "2026-11-28T10:00:00Z",
        tipo: "salida",
        origenTipo: "anulacion",
        origenId: "nc-anulada",
        cantidad: 5,
        cantidadAntes: 85,
        cantidadDespues: 80,
        costoUnitario: 390,
        esRecosteo: false,
      },
      // Día 29: venta de 30, luego ANULADA el día 30 -> no debe sumar ventas ni contar como última venta
      {
        fecha: "2026-11-29",
        creadoEn: "2026-11-29T10:00:00Z",
        tipo: "salida",
        origenTipo: "factura",
        origenId: "fac-anulada",
        cantidad: 30,
        cantidadAntes: 80,
        cantidadDespues: 50,
        costoUnitario: 390,
        esRecosteo: false,
      },
      {
        fecha: "2026-11-30",
        creadoEn: "2026-11-30T10:00:00Z",
        tipo: "entrada",
        origenTipo: "anulacion",
        origenId: "fac-anulada",
        cantidad: 30,
        cantidadAntes: 50,
        cantidadDespues: 80,
        costoUnitario: 390,
        esRecosteo: false,
      },
    ];

    const kardexVacio: ResultadoKardex = { existenciaInicial: 0, filas: [] };
    const ritmo = calcularRitmoVentas(kardexVacio, HOY, movimientos);

    // Solo del 25 al 30 hubo existencia > 0 (6 días); el día 15 (-100 -> -50) NO cuenta como disponible
    expect(ritmo.diasConStock).toBe(6);
    // Solo la factura válida (20 uds); la factura anulada (30) y la NC anulada (5) se netean
    expect(ritmo.ventasCentesimas).toBe(2000);
    expect(ritmo.ventasDocumentos).toBe(1);
    expect(ritmo.ultimaVenta).toBe("2026-11-26");
  });

  it("fusiona ventas legacy del kardex previas a movimientos_inventario con movimientos reales posteriores sin duplicar", () => {
    const kardexMixto: ResultadoKardex = {
      existenciaInicial: 100,
      filas: [
        // 2 ventas legacy anteriores a la fecha de inicio de movimientos_inventario (26 nov)
        filaKardex({ tipo: "venta", documentoId: "fac-legacy-1", fecha: "2026-11-10", salida: 15, existencia: 85 }),
        filaKardex({ tipo: "venta", documentoId: "fac-legacy-2", fecha: "2026-11-20", salida: 25, existencia: 60 }),
        // 1 venta posterior ya presente también en movimientos_inventario -> NO debe duplicarse
        filaKardex({ tipo: "venta", documentoId: "fac-real-3", fecha: "2026-11-28", salida: 10, existencia: 45 }),
      ],
    };

    const movimientosReales: MovimientoInventarioFicha[] = [
      {
        fecha: "2026-11-26",
        creadoEn: "2026-11-26T09:00:00Z",
        tipo: "salida",
        origenTipo: "ajuste_inventario",
        origenId: "aj-merma",
        cantidad: 5,
        cantidadAntes: 60,
        cantidadDespues: 55,
        costoUnitario: 390,
        esRecosteo: false,
      },
      {
        fecha: "2026-11-28",
        creadoEn: "2026-11-28T11:00:00Z",
        tipo: "salida",
        origenTipo: "factura",
        origenId: "fac-real-3",
        cantidad: 10,
        cantidadAntes: 55,
        cantidadDespues: 45,
        costoUnitario: 390,
        esRecosteo: false,
      },
    ];

    const ritmo = calcularRitmoVentas(kardexMixto, HOY, movimientosReales);

    // 15 + 25 (legacy) + 10 (real) = 50 unidades netas sin duplicar fac-real-3
    expect(ritmo.ventasCentesimas).toBe(5000);
    expect(ritmo.ventasDocumentos).toBe(3);
    expect(ritmo.historiaSuficiente).toBe(true);
    expect(ritmo.ultimaVenta).toBe("2026-11-28");

    const serie = construirSerieProyeccion({
      kardex: kardexMixto,
      movimientosInventario: movimientosReales,
      cantidadActual: 45,
      ritmoDiarioCentesimas: ritmo.ritmoDiarioCentesimas,
      minimoTotal: 20,
      maximoTotal: 100,
      hoy: HOY,
      diasProyeccion: 14,
      diasHistorial: 22,
      escenario: "sin-pedir",
    });

    expect(serie.find((p) => p.fecha === "2026-11-10")?.historial).toBe(85);
    expect(serie.find((p) => p.fecha === "2026-11-26")?.historial).toBe(55);
    expect(serie.find((p) => p.fecha === "2026-11-28")?.historial).toBe(45);
  });
});
