import { describe, expect, it } from "vitest";

import { CERTIFICADO_QZ_PEM } from "./qz-certificado";
import { readFileSync } from "node:fs";
import { join } from "node:path";

function normalizarPem(texto: string): string {
  return texto.replaceAll("\r\n", "\n").trim();
}

describe("sincronía del certificado público QZ con los artefactos de caja", () => {
  it("public/qz-caja/override.crt es exactamente el mismo PEM que sirve el ERP", () => {
    const override = readFileSync(join(process.cwd(), "public/qz-caja/override.crt"), "utf8");
    expect(normalizarPem(override)).toBe(normalizarPem(CERTIFICADO_QZ_PEM));
  });

  it("public/qz-caja/instalar-certificado-qz.bat existe, es ASCII CRLF y copia a la ruta real de QZ", () => {
    const bat = readFileSync(join(process.cwd(), "public/qz-caja/instalar-certificado-qz.bat"));
    // cmd.exe de Windows espera ASCII/CP1252: cualquier byte >= 128 indicaría UTF-8 con acentos rotos.
    expect(Math.max(...bat)).toBeLessThan(128);
    const texto = bat.toString("utf8");
    expect(texto).toContain("\r\n");
    expect(texto).toContain("C:\\Program Files\\QZ Tray\\override.crt");
    expect(texto).toContain("qz-tray.exe");
    expect(texto).toContain("Remember this decision");
  });
});
