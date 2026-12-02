import { describe, expect, it } from "vitest";

import { parsearDatosWidgets, parsearTopVentas } from "./consultas";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const FUENTE = readFileSync(join(process.cwd(), "src", "lib", "inicio", "consultas.ts"), "utf8");

describe("widgets del inicio por RPC", () => {
  it("invoca directamente las dos RPC predeclaradas", () => {
    expect(FUENTE).toContain('supabase.rpc("dashboard_widgets_flujo_gastos"');
    expect(FUENTE).toContain('supabase.rpc("dashboard_top_ventas"');
  });

  it("no vuelve a traer estas consultas por lotes HTTP", () => {
    expect(FUENTE).not.toContain("paginarConsulta");
    expect(FUENTE).not.toContain("consultarEnLotes");
    expect(FUENTE).not.toContain('from("asientos")');
    expect(FUENTE).not.toContain('from("asiento_lineas")');
    expect(FUENTE).not.toContain('from("facturas")');
    expect(FUENTE).not.toContain('from("factura_lineas")');
  });
});

describe("parsearDatosWidgets", () => {
  it("conserva el contrato camelCase consumido por la UI tras serializar", () => {
    const entrada = {
      flujo: {
        puntos: [{ fecha: "2099-01-10", ingresos: 100000, egresos: 20000 }],
        totalIngresos: 100000,
        totalEgresos: 20000,
        variacionIngresos: 126,
        variacionEgresos: null,
      },
      gastos: {
        items: [{ nombre: "Gastos generales", valor: 25000, participacion: 39.68 }],
        total: 25000,
      },
    };

    const serializado = JSON.parse(JSON.stringify(entrada));

    expect(parsearDatosWidgets(serializado)).toEqual(entrada);
  });

  it("rechaza una respuesta malformada en vez de fabricar datos", () => {
    expect(parsearDatosWidgets(null)).toBeNull();
    expect(parsearDatosWidgets({ flujo: {}, gastos: { items: [], total: 0 } })).toBeNull();
    expect(
      parsearDatosWidgets({
        flujo: {
          puntos: [{ fecha: "2099-01-10", ingresos: "100000", egresos: 0 }],
          totalIngresos: 100000,
          totalEgresos: 0,
          variacionIngresos: null,
          variacionEgresos: null,
        },
        gastos: { items: [], total: 0 },
      }),
    ).toBeNull();
  });
});

describe("parsearTopVentas", () => {
  it("conserva productos y clientes con referencias nulas y decimales", () => {
    const entrada = {
      productos: [
        { nombre: "Widgets Producto Alfa", referencia: "WID-A", items: 2.5, total: 236000 },
        { nombre: "Servicio sin producto", referencia: null, items: 1, total: 177000 },
      ],
      clientes: [{ nombre: "Widgets Cliente Uno", documentos: 2, total: 330400 }],
    };

    const serializado = JSON.parse(JSON.stringify(entrada));

    expect(parsearTopVentas(serializado)).toEqual(entrada);
  });

  it("rechaza una respuesta malformada en vez de fabricar datos", () => {
    expect(parsearTopVentas(null)).toBeNull();
    expect(parsearTopVentas({ productos: [] })).toBeNull();
    expect(
      parsearTopVentas({
        productos: [{ nombre: "Producto", referencia: null, items: 1, total: "100" }],
        clientes: [],
      }),
    ).toBeNull();
  });
});
