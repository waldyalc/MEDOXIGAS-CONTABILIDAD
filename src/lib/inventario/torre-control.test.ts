import { describe, expect, test } from "vitest";

import {
  type CompraTorreEntrada,
  calcularDiasHistoriaTorre,
  calcularTorreControl,
  type DatosTorreControl,
  type ExistenciaTorreEntrada,
  type ProductoTorreEntrada,
  restarDias,
  type VentaTorreEntrada,
} from "./torre-control";

const CORTE = "2026-12-01";

function producto(id: string, overrides: Partial<ProductoTorreEntrada> = {}): ProductoTorreEntrada {
  return {
    id,
    nombre: `Producto ${id}`,
    referencia: null,
    categoriaId: null,
    activo: true,
    inventariable: true,
    cantidad: 0,
    precioCentavos: 10_000,
    costoCentavos: 5_000,
    unidadMedida: "Unidad",
    creadoEn: "2026-01-01T00:00:00.000Z",
    ...overrides,
  };
}

function existencia(productoId: string, overrides: Partial<ExistenciaTorreEntrada> = {}): ExistenciaTorreEntrada {
  return { productoId, cantidad: 0, minimo: 0, maximo: null, ...overrides };
}

function venta(
  productoId: string,
  fecha: string,
  cantidad: number,
  overrides: Partial<VentaTorreEntrada> = {},
): VentaTorreEntrada {
  return {
    productoId,
    fecha,
    cantidad,
    factorBase: 1,
    subtotalCentavos: 0,
    costoUnitarioCentavos: 0,
    ...overrides,
  };
}

function compra(
  productoId: string,
  fecha: string,
  costoUnitarioCentavos: number,
  overrides: Partial<CompraTorreEntrada> = {},
): CompraTorreEntrada {
  return { productoId, fecha, cantidad: 1, factorBase: 1, costoUnitarioCentavos, ...overrides };
}

function datos(overrides: Partial<DatosTorreControl> = {}): DatosTorreControl {
  return {
    fechaCorte: CORTE,
    productos: [],
    existencias: [],
    categorias: [],
    ventas: [],
    compras: [],
    ...overrides,
  };
}

function ids(filas: readonly { productoId: string }[]): string[] {
  return filas.map((fila) => fila.productoId);
}

describe("resumen general", () => {
  test("valora solo stock positivo de SKU activos inventariables y cuenta negativos", () => {
    const resultado = calcularTorreControl(
      datos({
        productos: [
          producto("p1", { cantidad: 10, costoCentavos: 1_234 }),
          producto("p2", { cantidad: -3, costoCentavos: 500 }),
          producto("p3", { cantidad: 5, costoCentavos: 0 }),
          producto("inactivo", { cantidad: 100, costoCentavos: 900, activo: false }),
          producto("servicio", { cantidad: 100, costoCentavos: 900, inventariable: false }),
        ],
      }),
    );

    expect(resultado.resumen).toEqual({ valorTotalCentavos: 12_340, totalSkusActivos: 3, totalNegativos: 1 });
  });
});

describe("ventanas de velocidad", () => {
  test("usa unidades base de la ventana inclusiva divididas entre sus días calendario", () => {
    const resultado = calcularTorreControl(
      datos({
        productos: [producto("p1", { cantidad: 10 })],
        existencias: [existencia("p1", { minimo: 5 })],
        ventas: [
          venta("p1", "2026-11-18", 7, { subtotalCentavos: 7_000 }),
          venta("p1", "2026-11-17", 3.5, { subtotalCentavos: 3_500 }),
        ],
      }),
    );

    const metricas14 = resultado.ventanas.find((ventana) => ventana.dias === 14)?.topVendidos[0];
    expect(metricas14?.unidadesVendidas).toBe(7);
    expect(metricas14?.velocidadDiaria).toBe(0.5);
    expect(metricas14?.valorMovidoCentavos).toBe(7_000);
    expect(metricas14?.diasHastaMinimo).toBe(10);
    expect(metricas14?.diasHastaCero).toBe(20);
    expect(metricas14?.tendenciaPct).toBe(100);

    const metricas30 = resultado.ventanas.find((ventana) => ventana.dias === 30)?.topVendidos[0];
    expect(metricas30?.unidadesVendidas).toBe(10.5);
  });

  test("convierte presentaciones con factor_base a unidad base antes de medir el ritmo", () => {
    const resultado = calcularTorreControl(
      datos({
        productos: [producto("p1", { cantidad: 100 })],
        ventas: [venta("p1", "2026-11-25", 2, { factorBase: 12, subtotalCentavos: 24_000 })],
      }),
    );

    const metricas = resultado.ventanas.find((ventana) => ventana.dias === 14)?.topVendidos[0];
    expect(metricas?.unidadesVendidas).toBe(24);
    expect(metricas?.velocidadDiaria).toBe(1.7143);
  });

  test("devuelve días hasta mínimo y cero nulos cuando no hay ritmo o no hay mínimo", () => {
    const resultado = calcularTorreControl(
      datos({
        productos: [producto("p1", { cantidad: 10 }), producto("p2", { cantidad: 10 })],
        ventas: [venta("p2", "2026-11-25", 1, { subtotalCentavos: 100 })],
      }),
    );

    const metricas = resultado.ventanas.find((ventana) => ventana.dias === 14)?.topVendidos[0];
    expect(metricas?.productoId).toBe("p2");
    expect(metricas?.diasHastaMinimo).toBeNull();
    expect(metricas?.diasHastaCero).toBe(140);
    expect(resultado.kpis.criticos.cantidadSkus).toBe(0);
  });

  test("la tendencia es nula si el periodo anterior equivalente no tuvo ventas", () => {
    const resultado = calcularTorreControl(
      datos({
        productos: [producto("p1", { cantidad: 10 })],
        ventas: [venta("p1", "2026-11-25", 7, { subtotalCentavos: 700 })],
      }),
    );

    const metricas = resultado.ventanas.find((ventana) => ventana.dias === 14)?.topVendidos[0];
    expect(metricas?.tendenciaPct).toBeNull();
  });
});

describe("KPI de críticos", () => {
  test("incluye stock cero o negativo y proyecciones de tres días o menos con ritmo", () => {
    const resultado = calcularTorreControl(
      datos({
        productos: [
          producto("negativo", { cantidad: -2 }),
          producto("cero", { cantidad: 0 }),
          producto("cerca", { cantidad: 8 }),
          producto("sin-ritmo", { cantidad: 5 }),
          producto("seguro", { cantidad: 20 }),
        ],
        existencias: [
          existencia("cerca", { minimo: 5 }),
          existencia("sin-ritmo", { minimo: 5 }),
          existencia("seguro", { minimo: 5 }),
        ],
        ventas: [
          venta("cerca", "2026-11-20", 30, { subtotalCentavos: 30_000 }),
          venta("seguro", "2026-11-20", 30, { subtotalCentavos: 30_000 }),
        ],
      }),
    );

    expect(ids(resultado.kpis.criticos.productos)).toEqual(["negativo", "cero", "cerca"]);
    expect(resultado.kpis.criticos.negativos).toBe(1);
    expect(resultado.kpis.criticos.tieneNegativos).toBe(true);
    expect(resultado.kpis.criticos.productos.find((item) => item.productoId === "cerca")?.diasHastaMinimo).toBe(3);
  });
});

describe("KPI de bajo mínimo", () => {
  test("estima el costo para reponer hasta el máximo y excluye negativos", () => {
    const resultado = calcularTorreControl(
      datos({
        productos: [
          producto("p1", { cantidad: 4, costoCentavos: 1_000 }),
          producto("p2", { cantidad: 5, costoCentavos: 1_000 }),
          producto("p3", { cantidad: -1, costoCentavos: 1_000 }),
        ],
        existencias: [
          existencia("p1", { minimo: 5, maximo: 12 }),
          existencia("p2", { minimo: 5 }),
          existencia("p3", { minimo: 5 }),
        ],
      }),
    );

    expect(ids(resultado.kpis.bajoMinimo.productos)).toEqual(["p1", "p2"]);
    const p1 = resultado.kpis.bajoMinimo.productos.find((item) => item.productoId === "p1");
    expect(p1?.cantidadSugerida).toBe(8);
    expect(p1?.costoReposicionCentavos).toBe(8_000);
    expect(resultado.kpis.bajoMinimo.productos.find((item) => item.productoId === "p2")?.costoReposicionCentavos).toBe(
      0,
    );
    expect(resultado.kpis.bajoMinimo.costoReposicionCentavos).toBe(8_000);
  });

  test("suma mínimos y máximos por almacén; un máximo incompleto vuelve al mínimo global", () => {
    const resultado = calcularTorreControl(
      datos({
        productos: [
          producto("completo", { cantidad: 7, costoCentavos: 1_000 }),
          producto("incompleto", { cantidad: 7, costoCentavos: 1_000 }),
        ],
        existencias: [
          existencia("completo", { minimo: 5, maximo: 10 }),
          existencia("completo", { minimo: 3, maximo: 5 }),
          existencia("incompleto", { minimo: 5, maximo: 10 }),
          existencia("incompleto", { minimo: 3, maximo: null }),
        ],
      }),
    );

    const completo = resultado.kpis.bajoMinimo.productos.find((item) => item.productoId === "completo");
    const incompleto = resultado.kpis.bajoMinimo.productos.find((item) => item.productoId === "incompleto");
    expect(completo?.minimo).toBe(8);
    expect(completo?.maximo).toBe(15);
    expect(completo?.cantidadSugerida).toBe(8);
    expect(incompleto?.maximo).toBeNull();
    expect(incompleto?.cantidadSugerida).toBe(1);
  });
});

describe("alertas de margen", () => {
  test("detecta margen bajo o negativo, respeta el umbral estricto y usa la última compra en unidad base", () => {
    const resultado = calcularTorreControl(
      datos({
        productos: [
          producto("bajo", { costoCentavos: 9_000 }),
          producto("negativo", { costoCentavos: 11_000 }),
          producto("exacto", { costoCentavos: 8_500 }),
          producto("subida", { costoCentavos: 5_000 }),
        ],
        compras: [compra("subida", "2026-10-01", 4_000), compra("subida", "2026-11-01", 18_000, { factorBase: 2 })],
      }),
    );

    expect(ids(resultado.kpis.alertasMargen.productos)).toContain("bajo");
    expect(ids(resultado.kpis.alertasMargen.productos)).toContain("negativo");
    expect(ids(resultado.kpis.alertasMargen.productos)).toContain("subida");
    expect(ids(resultado.kpis.alertasMargen.productos)).not.toContain("exacto");

    const subida = resultado.kpis.alertasMargen.productos.find((item) => item.productoId === "subida");
    expect(subida?.ultimoCostoCompraCentavos).toBe(9_000);
    expect(subida?.margenConUltimoCostoPct).toBe(10);
    expect(subida?.costoCompraSubio).toBe(true);
  });

  test("una subida de costo que aún deja margen sano no alerta", () => {
    const resultado = calcularTorreControl(
      datos({
        productos: [producto("p1", { costoCentavos: 5_000 })],
        compras: [compra("p1", "2026-10-01", 4_000), compra("p1", "2026-11-01", 5_000)],
      }),
    );

    expect(resultado.kpis.alertasMargen.cantidadSkus).toBe(0);
  });

  test("una única compra por encima del costo promedio también alerta si rompe el umbral", () => {
    const resultado = calcularTorreControl(
      datos({
        productos: [producto("p1", { costoCentavos: 5_000 })],
        compras: [compra("p1", "2026-11-01", 9_000)],
      }),
    );

    const alerta = resultado.kpis.alertasMargen.productos.find((item) => item.productoId === "p1");
    expect(alerta?.costoCompraSubio).toBe(true);
    expect(alerta?.margenPct).toBe(50);
    expect(alerta?.margenConUltimoCostoPct).toBe(10);
  });

  test("precio o costo en cero no producen alerta de margen", () => {
    const resultado = calcularTorreControl(
      datos({
        productos: [
          producto("sin-precio", { precioCentavos: 0, costoCentavos: 100 }),
          producto("sin-costo", { precioCentavos: 100, costoCentavos: 0 }),
        ],
      }),
    );

    expect(resultado.kpis.alertasMargen.cantidadSkus).toBe(0);
  });
});

describe("capital dormido", () => {
  test("marca ventas de 90 días o más y creados sin ventas con la misma antigüedad", () => {
    const resultado = calcularTorreControl(
      datos({
        productos: [
          producto("venta-vieja", { cantidad: 5, costoCentavos: 1_000 }),
          producto("venta-reciente", { cantidad: 5, costoCentavos: 1_000 }),
          producto("nunca-viejo", { cantidad: 2, costoCentavos: 500, creadoEn: "2026-09-02T00:00:00.000Z" }),
          producto("nunca-nuevo", { cantidad: 3, costoCentavos: 500, creadoEn: "2026-10-01T00:00:00.000Z" }),
          producto("sin-stock", { cantidad: 0, costoCentavos: 500 }),
        ],
        ventas: [
          venta("venta-vieja", "2026-09-02", 1, { subtotalCentavos: 100 }),
          venta("venta-reciente", "2026-09-03", 1, { subtotalCentavos: 100 }),
          venta("sin-stock", "2026-09-02", 1, { subtotalCentavos: 100 }),
        ],
      }),
    );

    expect(ids(resultado.kpis.capitalDormido.productos)).toEqual(["venta-vieja", "nunca-viejo"]);
    const ventaVieja = resultado.kpis.capitalDormido.productos.find((item) => item.productoId === "venta-vieja");
    expect(ventaVieja?.diasSinVenta).toBe(90);
    expect(ventaVieja?.fechaUltimaVenta).toBe("2026-09-02");
    expect(ventaVieja?.valorDormidoCentavos).toBe(5_000);
    expect(resultado.kpis.capitalDormido.valorDormidoCentavos).toBe(6_000);
    expect(resultado.kpis.capitalDormido.porcentajeInventario).toBe(48);
  });
});

describe("clasificación ABC", () => {
  test("ordena por costo consumido y aplica cortes acumulados de 80 y 95 por ciento", () => {
    const resultado = calcularTorreControl(
      datos({
        productos: [producto("p1"), producto("p2"), producto("p3"), producto("p4")],
        ventas: [
          venta("p1", "2026-11-20", 1, { costoUnitarioCentavos: 8_000, subtotalCentavos: 10_000 }),
          venta("p2", "2026-11-20", 1, { costoUnitarioCentavos: 1_500, subtotalCentavos: 2_000 }),
          venta("p3", "2026-11-20", 1, { costoUnitarioCentavos: 500, subtotalCentavos: 1_000 }),
        ],
      }),
    );

    const clases = new Map(resultado.abc.items.map((item) => [item.productoId, item]));
    expect(clases.get("p1")?.clase).toBe("A");
    expect(clases.get("p1")?.porcentajeAcumulado).toBe(80);
    expect(clases.get("p2")?.clase).toBe("B");
    expect(clases.get("p2")?.porcentajeAcumulado).toBe(95);
    expect(clases.get("p3")?.clase).toBe("C");
    expect(clases.get("p4")?.clase).toBe("C");
  });

  test("el producto que cruza el primer tramo pertenece a A y los sin ventas quedan en C", () => {
    const resultado = calcularTorreControl(
      datos({
        productos: [producto("p1"), producto("p2"), producto("sin-ventas")],
        ventas: [
          venta("p1", "2026-11-20", 1, { costoUnitarioCentavos: 9_000 }),
          venta("p2", "2026-11-20", 1, { costoUnitarioCentavos: 1_000 }),
        ],
      }),
    );

    const clases = new Map(resultado.abc.items.map((item) => [item.productoId, item.clase]));
    expect(clases.get("p1")).toBe("A");
    expect(clases.get("p2")).toBe("B");
    expect(clases.get("sin-ventas")).toBe("C");
  });
});

describe("top de más vendidos", () => {
  test("limita a cinco, ordena por valor movido y excluye no inventariables", () => {
    const productos = ["p1", "p2", "p3", "p4", "p5", "p6"].map((id) => producto(id, { cantidad: 100 }));
    const ventas = [
      venta("p1", "2026-11-25", 1, { subtotalCentavos: 1_000 }),
      venta("p2", "2026-11-25", 5, { subtotalCentavos: 900 }),
      venta("p3", "2026-11-25", 10, { subtotalCentavos: 800 }),
      venta("p4", "2026-11-25", 20, { subtotalCentavos: 700 }),
      venta("p5", "2026-11-25", 50, { subtotalCentavos: 600 }),
      venta("p6", "2026-11-25", 100, { subtotalCentavos: 100 }),
      venta("servicio", "2026-11-25", 1, { subtotalCentavos: 99_000 }),
    ];

    const resultado = calcularTorreControl(
      datos({
        productos: [...productos, producto("servicio", { inventariable: false })],
        ventas,
      }),
    );

    const top = resultado.ventanas.find((ventana) => ventana.dias === 14)?.topVendidos ?? [];
    expect(ids(top)).toEqual(["p1", "p2", "p3", "p4", "p5"]);
    expect(top).toHaveLength(5);
  });
});

describe("salud del capital por categoría", () => {
  test("separa capital activo y dormido con piezas dormidas y críticas por categoría", () => {
    const resultado = calcularTorreControl(
      datos({
        categorias: [
          { id: "cat1", nombre: "Ferretería" },
          { id: "cat2", nombre: "Pintura" },
        ],
        productos: [
          producto("dormido", { categoriaId: "cat1", cantidad: 10, costoCentavos: 1_000 }),
          producto("critico", { categoriaId: "cat1", cantidad: 1, costoCentavos: 1_000 }),
          producto("activo", { categoriaId: "cat2", cantidad: 5, costoCentavos: 2_000 }),
        ],
        existencias: [existencia("critico", { minimo: 5 })],
        ventas: [
          venta("critico", "2026-11-20", 30, { subtotalCentavos: 30_000 }),
          venta("activo", "2026-11-25", 1, { subtotalCentavos: 2_000 }),
        ],
      }),
    );

    expect(resultado.saludCapitalCategorias.valorInvertidoCentavos).toBe(21_000);
    expect(resultado.saludCapitalCategorias.capitalDormidoCentavos).toBe(10_000);
    expect(resultado.saludCapitalCategorias.capitalActivoCentavos).toBe(11_000);
    expect(resultado.saludCapitalCategorias.porcentajeDormido).toBe(47.62);

    const cat1 = resultado.saludCapitalCategorias.topCategorias.find((categoria) => categoria.categoriaId === "cat1");
    expect(cat1).toMatchObject({
      valorInvertidoCentavos: 11_000,
      capitalActivoCentavos: 1_000,
      capitalDormidoCentavos: 10_000,
      piezasDormidas: 10,
      skusDormidos: 1,
      piezasCriticas: 1,
      skusCriticos: 1,
    });
  });
});

describe("lista de atención inmediata", () => {
  test("prioriza negativos y combina etiquetas con acción sugerida y métricas operativas", () => {
    const resultado = calcularTorreControl(
      datos({
        productos: [
          producto("negativo", { cantidad: -1 }),
          producto("bajo-margen", {
            cantidad: 2,
            costoCentavos: 9_000,
            creadoEn: "2026-11-25T00:00:00.000Z",
          }),
          producto("dormido", { cantidad: 4, costoCentavos: 1_000 }),
        ],
        existencias: [existencia("bajo-margen", { minimo: 5 })],
      }),
    );

    expect(ids(resultado.atencionInmediata)).toEqual(["negativo", "bajo-margen", "dormido"]);
    const negativo = resultado.atencionInmediata.find((fila) => fila.productoId === "negativo");
    expect(negativo?.etiquetas).toEqual(["negativo", "critico"]);
    expect(negativo?.accionSugerida).toBe("Regularizar el stock negativo y revisar movimientos");

    const bajoMargen = resultado.atencionInmediata.find((fila) => fila.productoId === "bajo-margen");
    expect(bajoMargen?.etiquetas).toEqual(["bajo-minimo", "margen"]);
    expect(bajoMargen?.margenPct).toBe(10);
    expect(bajoMargen?.diasHastaMinimo).toBe(0);

    const dormido = resultado.atencionInmediata.find((fila) => fila.productoId === "dormido");
    expect(dormido?.etiquetas).toEqual(["dormido"]);
    expect(dormido?.valorInventarioCentavos).toBe(4_000);
    expect(dormido?.claseAbc).toBe("C");
  });

  test("incluye alertas de margen de productos activos no inventariables sin valorarlas como inventario", () => {
    const resultado = calcularTorreControl(
      datos({
        productos: [producto("servicio", { inventariable: false, cantidad: 0, costoCentavos: 9_000 })],
      }),
    );

    expect(resultado.resumen.totalSkusActivos).toBe(0);
    expect(resultado.kpis.alertasMargen.cantidadSkus).toBe(1);
    const fila = resultado.atencionInmediata.find((item) => item.productoId === "servicio");
    expect(fila?.etiquetas).toEqual(["margen"]);
    expect(fila?.valorInventarioCentavos).toBe(0);
  });
});

describe("fechas y cronología determinística", () => {
  test("restarDias calcula el inicio del histórico de 120 días de forma inclusiva", () => {
    expect(restarDias(CORTE, 119)).toBe("2026-08-04");
  });

  test("calcularDiasHistoriaTorre extiende el histórico cuando diasAbc o diasCapitalDormido superan 120d", () => {
    expect(calcularDiasHistoriaTorre()).toBe(120);
    expect(calcularDiasHistoriaTorre({ diasAbc: 90, diasCapitalDormido: 90 })).toBe(120);
    expect(calcularDiasHistoriaTorre({ diasAbc: 365 })).toBe(365);
    expect(calcularDiasHistoriaTorre({ diasCapitalDormido: 180 })).toBe(180);
    expect(calcularDiasHistoriaTorre({ diasAbc: -10, diasCapitalDormido: 0 })).toBe(120);
  });

  test("desempata compras del mismo día usando creadoEn y ordenLinea aunque lleguen en orden inverso", () => {
    const resultado = calcularTorreControl(
      datos({
        productos: [producto("mismo-dia", { cantidad: 10, precioCentavos: 10_000, costoCentavos: 7_500 })],
        compras: [
          // Llega primero en el arreglo (p.ej. UUID menor), pero se creó después con costo más alto que rompe el margen (<15%).
          {
            productoId: "mismo-dia",
            fecha: "2026-11-30",
            creadoEn: "2026-11-30T15:00:00.000Z",
            ordenLinea: 2,
            cantidad: 5,
            factorBase: 1,
            costoUnitarioCentavos: 9_000,
          },
          {
            productoId: "mismo-dia",
            fecha: "2026-11-30",
            creadoEn: "2026-11-30T09:00:00.000Z",
            ordenLinea: 1,
            cantidad: 5,
            factorBase: 1,
            costoUnitarioCentavos: 7_500,
          },
        ],
      }),
    );

    expect(resultado.kpis.alertasMargen.cantidadSkus).toBe(1);
    const alerta = resultado.kpis.alertasMargen.productos[0];
    expect(alerta?.ultimoCostoCompraCentavos).toBe(9_000);
    expect(alerta?.costoCompraSubio).toBe(true);
    expect(alerta?.margenConUltimoCostoPct).toBe(10);
  });
});
