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
