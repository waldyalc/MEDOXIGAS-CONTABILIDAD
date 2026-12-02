import { describe, expect, it } from "vitest";

import { readFileSync, statSync } from "node:fs";
import { join } from "node:path";

const ARCHIVOS_UI_MARCA = [
  "src/config/app-config.ts",
  "src/app/layout.tsx",
  "src/app/manifest.ts",
  "src/components/login-form.tsx",
  "src/app/(main)/dashboard/layout.tsx",
  "src/app/(main)/dashboard/_components/sidebar/app-sidebar.tsx",
  "src/app/(main)/dashboard/_components/busqueda/ventana-busqueda.tsx",
  "src/app/(main)/dashboard/perfil/_components/perfil-seguridad-cliente.tsx",
  "src/components/preferencias/panel-preferencias.tsx",
  "src/app/(main)/dashboard/bancos/[id]/page.tsx",
  "src/app/(main)/dashboard/bancos/[id]/_components/seccion-asiento.tsx",
  "src/app/(main)/dashboard/compras/_components/formulario-factura.tsx",
  "src/app/(main)/dashboard/notas-debito/nueva/_components/nota-debito-form.tsx",
  "src/app/(main)/dashboard/facturas-recurrentes/nueva/_components/factura-recurrente-form.tsx",
  "src/app/(main)/dashboard/configuracion/empresa/_components/empresa-form.tsx",
  "src/app/(main)/dashboard/contabilidad/nomina/recibos/[id]/colilla/_components/colilla-papel.tsx",
  "src/app/(main)/dashboard/contabilidad/nomina/reportes/_components/impresion-reporte.tsx",
  "src/app/(main)/dashboard/reportes/_components/reportes-explorador.tsx",
  "src/app/(main)/dashboard/reportes/cartas-retencion/page.tsx",
  "src/lib/reportes/exportar/pdf.tsx",
  "src/lib/reportes/exportar/excel.ts",
  "src/components/documento-venta/documento-papel.tsx",
  "src/components/documento-venta/documento-venta-form.tsx",
  "src/components/documento-venta/vista-documento-venta.tsx",
  "src/components/documento/documento-detalle.tsx",
  "src/components/impresion/hoja-impresion.tsx",
  "src/components/pagos/pago-form.tsx",
  "src/app/(pos)/pos/_components/barra-superior-pos.tsx",
  "src/app/(pos)/pos/_components/menu-pos.tsx",
] as const;

const TEXTOS_PROHIBIDOS = [
  "logo-medoxigas.png",
  "Medoxigas Contabilidad",
  "Saldo en Medoxigas",
  "MEDOXIGAS ALC, SRL",
  "Medoxigas",
  "MEDOXIGAS",
] as const;

function leer(ruta: string): string {
  return readFileSync(join(process.cwd(), ruta), "utf8");
}

describe("marca OXYMAT en UI, documentos y exportaciones", () => {
  it("el logo local de OXYMAT existe y es un PNG válido", () => {
    const ruta = join(process.cwd(), "public/marca/logo-oxymat.png");
    const contenido = readFileSync(ruta);

    expect(statSync(ruta).size).toBeGreaterThan(0);
    expect([...contenido.subarray(0, 8)]).toEqual([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  });

  it("ninguna pantalla, documento ni exportación clave conserva la marca anterior", () => {
    const infractores: string[] = [];

    for (const archivo of ARCHIVOS_UI_MARCA) {
      const contenido = leer(archivo);
      for (const texto of TEXTOS_PROHIBIDOS) {
        if (contenido.includes(texto)) infractores.push(`${archivo}: ${texto}`);
      }
    }

    expect(
      infractores,
      `Usa empresa.logo_url con fallback /marca/logo-oxymat.png y la marca OXYMAT: ${infractores.join("; ")}`,
    ).toEqual([]);
  });

  it("el layout carga la empresa y el sidebar ERP usa su logo configurable", () => {
    const layout = leer("src/app/(main)/dashboard/layout.tsx");
    const sidebar = leer("src/app/(main)/dashboard/_components/sidebar/app-sidebar.tsx");

    expect(layout).toContain("Promise.all([getPerfil(), getEmpresa()])");
    expect(layout).toContain("empresa={{ nombre: empresa?.nombre ?? null, logo_url: empresa?.logo_url ?? null }}");
    expect(sidebar).toContain('src={empresa?.logo_url?.trim() || "/marca/logo-oxymat.png"}');
    expect(sidebar).toContain('aria-label={empresa?.nombre?.trim() || "OXYMAT Ferretería"}');
    expect(sidebar).not.toContain("dark:invert");
  });

  it("login, POS y exportaciones tienen fallback explícito de OXYMAT", () => {
    const login = leer("src/components/login-form.tsx");
    const menuPos = leer("src/app/(pos)/pos/_components/menu-pos.tsx");
    const pdf = leer("src/lib/reportes/exportar/pdf.tsx");
    const excel = leer("src/lib/reportes/exportar/excel.ts");
    const config = leer("src/config/app-config.ts");

    expect(login).toContain('src="/marca/logo-oxymat.png"');
    expect(menuPos).toContain('empresa.logo_url?.trim() || "/marca/logo-oxymat.png"');
    expect(menuPos).toContain('"OXYMAT, SRL"');
    expect(pdf).toContain('src="/marca/logo-oxymat.png"');
    expect(pdf).toContain('"OXYMAT, SRL"');
    expect(excel).toContain('"OXYMAT, SRL"');
    expect(config).toContain('"OXYMAT Ferretería ERP"');
  });
});
