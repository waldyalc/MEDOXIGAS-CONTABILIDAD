import { describe, expect, it } from "vitest";

import { readFileSync } from "node:fs";

const fuente = readFileSync(new URL("./grafico-ventas-resumen.tsx", import.meta.url), "utf8");

function atributosXAxis(): string {
  const coincidencia = fuente.match(/<XAxis\s([\s\S]*?)\/>/);
  if (!coincidencia) {
    throw new Error('El gráfico debe declarar <XAxis dataKey="etiqueta"> aunque el eje esté oculto.');
  }
  return coincidencia[1] ?? "";
}

function bloquesLineas(): string[] {
  return [...fuente.matchAll(/<Line\s[\s\S]*?\/>/g)].map((coincidencia) => coincidencia[0]);
}

describe("grafico-ventas-resumen", () => {
  it("declara un eje temporal categórico único aunque esté oculto", () => {
    const atributos = atributosXAxis();

    expect(atributos, "El eje X debe usar la fecha/etiqueta del punto, no el índice del arreglo.").toContain(
      'dataKey="etiqueta"',
    );
    expect(atributos, "El eje X debe ser categórico para una serie diaria/mensual.").toContain('type="category"');
    expect(atributos, "Las etiquetas repetidas deben compartir la misma posición temporal.").toContain(
      "allowDuplicatedCategory={false}",
    );
    expect(atributos, "El eje X debe existir para la escala y el tooltip, pero seguir oculto.").toMatch(/\bhide\b/);
  });

  it("desactiva la animación de las dos líneas para evitar bloques repetidos al cambiar el ancho", () => {
    const lineas = bloquesLineas();

    expect(lineas, "El gráfico debe tener exactamente las series actual y anterior.").toHaveLength(2);
    for (const linea of lineas) {
      expect(
        linea,
        "Recharts reutiliza stroke-dasharray durante la animación; al redimensionar puede repetir la línea en bloques. Usa isAnimationActive={false}.",
      ).toContain("isAnimationActive={false}");
    }
  });

  it("muestra un marcador comprensible cuando el período tiene un solo punto", () => {
    expect(fuente).toContain("const mostrarPuntoUnico = datos.length === 1");
    for (const linea of bloquesLineas()) {
      expect(linea, "Con un solo día la línea no tiene segmento; debe mostrar el punto.").toContain(
        "dot={mostrarPuntoUnico}",
      );
    }
  });
});
