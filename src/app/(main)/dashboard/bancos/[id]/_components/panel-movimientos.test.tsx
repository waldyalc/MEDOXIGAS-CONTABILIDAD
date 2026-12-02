import { describe, expect, it } from "vitest";

import { readFileSync } from "node:fs";
import { join } from "node:path";

const fuente = readFileSync(
  join(process.cwd(), "src", "app", "(main)", "dashboard", "bancos", "[id]", "_components", "panel-movimientos.tsx"),
  "utf8",
);

describe("tabla de movimientos de banco copia Alegra", () => {
  it("tiene exactamente las 7 columnas de Alegra en orden", () => {
    const encabezados = ["Fecha", "Tercero", "Conciliado", "Cuenta contable", "Estado", "Valor", "Acciones"];
    const posiciones = encabezados.map((encabezado) => fuente.indexOf(`encabezado: "${encabezado}"`));

    expect(posiciones.every((posicion) => posicion >= 0)).toBe(true);
    expect([...posiciones].sort((a, b) => a - b)).toEqual(posiciones);
    expect(fuente).not.toContain('encabezado: "Documento"');
    expect(fuente).not.toContain('encabezado: "Entrada"');
    expect(fuente).not.toContain('encabezado: "Salida"');
    expect(fuente).not.toContain('encabezado: "Saldo"');
  });

  it("muestra tercero con enlace y RNC, conciliación Sí/No y tooltip de cuenta contable", () => {
    expect(fuente).toContain("rutaContacto(movimiento.tercero.id)");
    expect(fuente).toContain("movimiento.tercero.rncCedula");
    expect(fuente).toContain('movimiento.conciliado ? "Sí" : "No"');
    expect(fuente).toContain("<Tooltip>");
    expect(fuente).toContain("movimiento.cuentaContableDetalle");
    expect(fuente).toContain("line-clamp-2");
  });

  it("usa una sola columna Valor verde/rojo y menú de acciones por fila", () => {
    expect(fuente).toContain("text-emerald-600");
    expect(fuente).toContain("text-destructive");
    expect(fuente).toContain("DropdownMenu");
    expect(fuente).toContain("Ver documento");
    expect(fuente).toContain("Ver asiento #");
  });
});

describe("paginación en servidor de movimientos de banco", () => {
  it("la página pide por defecto la página 1 con tamaño 10 y calcula el resumen con total_filas", () => {
    const pagina = readFileSync(
      join(process.cwd(), "src", "app", "(main)", "dashboard", "bancos", "[id]", "page.tsx"),
      "utf8",
    );

    expect(pagina).toContain("leerPagina(busqueda)");
    expect(pagina).toContain("leerTamanoConDefecto(busqueda, 10)");
    expect(pagina).toContain("getDetalleCuentaBanco(id, { desde, hasta, pagina, tamano })");
    expect(pagina).toContain("resumirPagina(detalle.pagina, detalle.tamano, detalle.totalFilas)");
  });

  it("el panel navega por URL en vez de paginar una descarga local", () => {
    expect(fuente).toContain("BarraPaginacionAlegra");
    expect(fuente).toContain("filas={movimientos}");
    expect(fuente).not.toContain("usePagina");
    expect(fuente).not.toContain("PaginadorLocal");
    expect(fuente).not.toContain("movimientos.slice(");
  });

  it("conserva filtros, tamaño y asiento al cambiar de página", () => {
    expect(fuente).toContain("urlLista(base, params, { pagina: String(destino) })");
    expect(fuente).toContain("urlLista(base, params, { asiento: asientoId })");
    expect(fuente).toContain("urlLista(base, params, { tamano: String(nuevoTamano), pagina: null })");
    expect(fuente).toContain('sufijoRango="movimientos"');
  });

  it("reinicia página y asiento al aplicar o limpiar fechas sin tocar el tamaño elegido", () => {
    expect(fuente).toContain("pagina: null");
    expect(fuente).toContain("asiento: null");
    expect(fuente).not.toContain("tamano: null");
  });
});

describe("widget de productos más vendidos", () => {
  it("separa la referencia del nombre y no la usa como prefijo visual pegado", () => {
    const bloques = readFileSync(
      join(process.cwd(), "src", "app", "(main)", "dashboard", "_components", "inicio", "bloques.tsx"),
      "utf8",
    );

    expect(bloques).toMatch(/`\$\{producto\.referencia\} \$\{producto\.nombre\}`/);
    expect(bloques).toContain("avatar: producto.nombre.trim().slice(0, 2).toUpperCase()");
    expect(bloques).not.toContain("producto.referencia?.slice(0, 2)");
  });
});
