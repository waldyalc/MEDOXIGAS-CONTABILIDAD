import { describe, expect, test } from "vitest";

import { readFileSync } from "node:fs";
import { join } from "node:path";

const PAGE = join(process.cwd(), "src", "app", "(pos)", "pos", "page.tsx");
const VENDER = join(process.cwd(), "src", "app", "(pos)", "pos", "_components", "vender", "vender-pos.tsx");
const PANEL = join(process.cwd(), "src", "app", "(pos)", "pos", "_components", "vender", "panel-factura.tsx");
const CHECKOUT = join(process.cwd(), "src", "app", "(pos)", "pos", "_components", "vender", "checkout-pos.tsx");
const FLUJO = join(process.cwd(), "src", "lib", "pos", "flujo-rapido.ts");

const page = readFileSync(PAGE, "utf8");
const vender = readFileSync(VENDER, "utf8");
const panel = readFileSync(PANEL, "utf8");
const checkout = readFileSync(CHECKOUT, "utf8");
const flujo = readFileSync(FLUJO, "utf8");

/**
 * Candado de la decisión de Waldy: el POS ya no carga ni ofrece vendedor.
 * La tabla, los documentos históricos y los selectores fuera del POS siguen
 * intactos; aquí solo se bloquea la cadena POS nuevo → `vendedor_id`.
 */
describe("POS sin selector ni carga de vendedor", () => {
  test("/pos no importa ni llama getVendedoresActivos ni pasa vendedores a VenderPos", () => {
    expect(page, "La página del POS no debe importar la consulta de vendedores").not.toContain(
      "@/lib/vendedores/consultas",
    );
    expect(page, "La página del POS no debe llamar getVendedoresActivos").not.toContain("getVendedoresActivos");
    expect(page, "VenderPos ya no recibe la prop vendedores").not.toMatch(/vendedores=\{/);
  });

  test("el panel y el cobro no muestran selector de vendedor y conservan Observaciones", () => {
    for (const [nombre, codigo] of [
      ["panel-factura", panel],
      ["checkout", checkout],
    ] as const) {
      expect(codigo, `${nombre} no debe conservar el id vendedor-pos`).not.toContain("vendedor-pos");
      expect(codigo, `${nombre} no debe conservar el id cobro-vendedor`).not.toContain("cobro-vendedor");
      expect(codigo, `${nombre} no debe conservar el label visible Vendedor`).not.toMatch(
        /<Label[^>]*>\s*Vendedor\s*<\/Label>/,
      );
      expect(codigo, `${nombre} no debe conservar la acción del selector`).not.toContain("setVendedor");
      expect(codigo, `${nombre} no debe conservar props del selector`).not.toContain("onVendedor");
    }

    expect(panel, "El panel no debe ofrecer «Sin vendedor»").not.toContain("Sin vendedor");
    expect(checkout, "El cobro debe conservar Observaciones").toContain("Observaciones");
    expect(checkout, "El textarea de Observaciones sigue igual").toContain('id="cobro-observaciones"');
    expect(checkout, "El textarea de Observaciones sigue conectado").toContain("onNotas(evento.target.value)");
  });

  test("checkout no consulta la tabla vendedores y siempre construye la venta con vendedor_id null", () => {
    expect(checkout, "No debe quedar el refresco cliente de la tabla vendedores").not.toContain('.from("vendedores")');
    expect(checkout, "Checkout ya no recibe vendedores iniciales").not.toContain("vendedoresIniciales");
    expect(flujo, "La trayectoria compartida tampoco consulta la tabla vendedores").not.toContain(
      '.from("vendedores")',
    );
    expect(flujo, "El payload de venta POS debe forzar null aunque la pestaña restaurada tenga vendedorId").toContain(
      "vendedor_id: null",
    );
    expect(checkout, "No debe volver la lectura activa.vendedorId para cobrar").not.toContain(
      "activa.vendedorId || null",
    );
    expect(flujo, "La trayectoria compartida tampoco lee activa.vendedorId para cobrar").not.toContain(
      "activa.vendedorId || null",
    );
  });

  test("la venta local, el ticket soporte y la prefactura nueva no inventan vendedor", () => {
    expect(
      checkout.match(/vendedor: null/g) ?? [],
      "Checkout conserva vendedor null en el ticket soporte de la venta pendiente",
    ).toHaveLength(1);
    expect(
      flujo.match(/vendedor: null/g) ?? [],
      "La trayectoria compartida pasa vendedor null al resultado local-first",
    ).toHaveLength(1);
    expect(flujo, "El snapshot offline reencolado no debe revivir un vendedor viejo").toContain(
      'pestana: { ...input.activa, vendedorId: "" }',
    );
    expect(panel, "La prefactura/cotización nueva del panel se imprime sin vendedor").toContain("vendedor: null");
    expect(panel, "El panel no debe resolver vendedores por activa.vendedorId").not.toContain("vendedorActual");
  });

  test("la cache offline de configuración de venta no guarda la clave vendedores", () => {
    const inicio = vender.indexOf('guardarOffline("config"');
    expect(inicio, "No se encontró la escritura de config de venta del POS").toBeGreaterThanOrEqual(0);
    expect(vender.slice(inicio, inicio + 80), "La clave de la cache sigue siendo la venta del ámbito").toContain(
      "/venta`",
    );
    const fin = vender.indexOf("}).catch(() => undefined)", inicio);
    expect(fin, "No se encontró el cierre de la escritura de config de venta").toBeGreaterThan(inicio);

    const escritura = vender.slice(inicio, fin);
    expect(escritura, "La cache de configuración de venta no debe incluir vendedores").not.toContain("vendedores");
    expect(vender, "La cotización creada desde POS tampoco arrastra un vendedor viejo de la pestaña").toContain(
      'pestana: { ...activa, vendedorId: "" }',
    );
  });
});
