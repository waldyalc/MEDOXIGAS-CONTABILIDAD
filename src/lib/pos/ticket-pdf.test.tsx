import { chromium } from "@playwright/test";
import tailwind from "@tailwindcss/postcss";
import postcss from "postcss";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, test } from "vitest";

import { TicketCierrePos } from "@/components/pos/ticket-cierre-pos";
import { TicketPos } from "@/components/pos/ticket-pos";

import { armarTicketCotizacion, armarTicketFactura, armarTicketPrefactura } from "./impresion";
import { prepararCierre } from "./impresion-cierre";
import { cierreEjemplo, cotizacionEjemplo, ventaEjemplo } from "./pruebas/ejemplos";
import { PLANTILLA_TICKET_DEFECTO, type VentaPOSResultado } from "./tipos";
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

const FACTOR_CAJA_ARIAL = 1.1171875;

function comprobarPosicion(xml: string, palabra: string, x: number, y: number) {
  const cajas = [
    ...xml.matchAll(/<word xMin="([\d.]+)" yMin="([\d.]+)" xMax="([\d.]+)" yMax="([\d.]+)">([^<]+)<\/word>/g),
  ];
  const candidatas = cajas.filter((caja) => caja[5] === palabra);
  expect(candidatas.length, `Falta ${palabra}: el PDF no puede estar vacío`).toBeGreaterThan(0);
  expect(
    candidatas.some((caja) => Math.abs(Number(caja[1]) - x) <= 0.3 && Math.abs(Number(caja[2]) - y) <= 0.3),
    `${palabra} debe iniciar en x=${x} pt, y=${y} pt ±0.3, la posición medida del cierre Alegra.`,
  ).toBe(true);
}

function comprobarPalabra(xml: string, palabra: string, puntos: number) {
  const cajas = [
    ...xml.matchAll(/<word xMin="([\d.]+)" yMin="([\d.]+)" xMax="([\d.]+)" yMax="([\d.]+)">([^<]+)<\/word>/g),
  ];
  const candidatas = cajas.filter((caja) => caja[5] === palabra);
  expect(candidatas.length, `Falta ${palabra}: el PDF no puede estar vacío`).toBeGreaterThan(0);
  expect(
    candidatas.some((caja) => Math.abs((Number(caja[4]) - Number(caja[2])) / FACTOR_CAJA_ARIAL - puntos) <= 0.3),
    `${palabra} debe medir ${puntos} pt ±0.3. Ajustar la plantilla, nunca el PDF ni el factor métrico de Arial.`,
  ).toBe(true);
}

function comprobarPosicionPx(xml: string, palabra: string, x: number, y: number, tolerancia = 3.5) {
  const cajas = [
    ...xml.matchAll(/<word xMin="([\d.]+)" yMin="([\d.]+)" xMax="([\d.]+)" yMax="([\d.]+)">([^<]+)<\/word>/g),
  ];
  const candidatas = cajas.filter((caja) => caja[5] === palabra);
  expect(candidatas.length, `Falta ${palabra}: el PDF no puede estar vacío`).toBeGreaterThan(0);
  expect(
    candidatas.some(
      (caja) =>
        Math.abs((Number(caja[1]) * 96) / 72 - x) <= tolerancia &&
        Math.abs((Number(caja[2]) * 96) / 72 - y) <= tolerancia,
    ),
    `${palabra} debe iniciar en x=${x} px, y=${y} px ±${tolerancia}, la posición medida de la factura Alegra.`,
  ).toBe(true);
}

const LOGO_PRUEBA =
  'data:image/svg+xml,<svg xmlns="http://www.w3.org/2000/svg" width="698" height="209"><rect width="698" height="209" fill="black"/></svg>';

function ventaReferenciaAlegra(): VentaPOSResultado {
  const venta = ventaEjemplo();
  const base = venta.lineas[0];
  if (!base || !venta.empresa) throw new Error("La venta de ejemplo está incompleta.");
  return {
    ...venta,
    empresa: {
      ...venta.empresa,
      nombre: "OXYMAT, S.R.L",
      rnc: "131488791",
      sucursal: "Principal",
      regimen: "Régimen general",
      direccion: "Carretera Cabral Cachón (Al lado de la Bomba Shell), Cabral, Barahona",
      telefono: "809-604-6949",
      correo: "frangyalcantara22@gmail.com",
      logo_url: LOGO_PRUEBA,
    },
    contacto: {
      ...venta.contacto,
      nombre: "Consumidor final",
      direccion: "Carretera Cabral Cachón (Al lado de la Boma Shell), Cabral, Barahona",
    },
    vendedor: { id: "v", nombre: "SANDY ALCANTARA" },
    factura: {
      ...venta.factura,
      ncf: "B0200018705",
      fecha: "2026-12-03",
      creado_en: "2026-12-03T09:54:00-04:00",
      vencimiento: "2026-12-03",
      subtotal: "80.00",
      descuento: "0.00",
      itbis: "0.00",
      total: "80.00",
      pagado: "80.00",
      saldo: "0.00",
      monto_recibido: "100.00",
      cambio: "20.00",
    },
    totales: { ...venta.totales, subtotal: "80.00", descuento: "0.00", itbis: "0.00", total: "80.00" },
    lineas: [
      {
        ...base,
        descripcion: "CODO DE 3 A 90 DRENAJE",
        cantidad: "1",
        unidad_nombre: null,
        precio: "80.00",
        descuento_pct: "0",
        itbis_tasa: "0",
        subtotal: "80.00",
        itbis: "0.00",
        total: "80.00",
      },
    ],
  };
}

async function cssTicketPos() {
  const css = await postcss([tailwind()]).process('@import "tailwindcss"; @source "./src/components/pos";', {
    from: path.resolve("ticket-test.css"),
  });
  return css.css;
}

async function renderTicketPdf(
  pagina: import("@playwright/test").Page,
  payload: ReturnType<typeof armarTicketFactura>,
  archivo: string,
  css: string,
) {
  await pagina.setContent(
    `<html><head><style>${css}</style></head><body style="margin:0"><div data-print-root data-print-pos="ticket-80">${renderToStaticMarkup(<TicketPos payload={payload} />)}</div></body></html>`,
  );
  await pagina.emulateMedia({ media: "print" });
  await pagina.pdf({ path: archivo, preferCSSPageSize: true, printBackground: true });
}

test("MSG-22: genera cuatro PDFs reales con tipografía exacta y papel térmico", async () => {
  const directorio = mkdtempSync(path.join(tmpdir(), "pos-pdf-"));
  const navegador = await chromium.launch({ args: ["--no-sandbox"] });
  try {
    const css = await postcss([tailwind()]).process('@import "tailwindcss"; @source "./src/components/pos";', {
      from: path.resolve("ticket-test.css"),
    });
    const venta = ventaEjemplo();
    const empresa = {
      ...venta.empresa,
      id: 1,
      nombre: "EMPRESA",
      rnc: "130893489",
      sucursal: "Principal",
      regimen: "General",
      direccion: "DIRECCION",
      telefono: "8090000000",
      correo: "empresa@example.test",
      logo_url:
        'data:image/svg+xml,<svg xmlns="http://www.w3.org/2000/svg" width="698" height="209"><rect width="698" height="209" fill="black"/></svg>',
    };
    const contacto = { ...venta.contacto, nombre: "CLIENTE", direccion: "DOMICILIO" };
    const lineas = venta.lineas.map((linea) => ({ ...linea, descripcion: "PRODUCTO" }));
    const configurada = { ...venta, empresa, contacto, lineas };
    const presentacion = { empresa, contacto, lineas, totales: venta.totales, fecha: "2026-11-23" };
    const cierre = { ...prepararCierre(cierreEjemplo(), []), tarjetas: { debito: "RD$0.00", credito: "RD$0.00" } };
    const plantilla = { ...PLANTILLA_TICKET_DEFECTO, pie_ticket: "PIE" };
    const documentos = [
      { nombre: "factura", ancho: 80, elemento: <TicketPos payload={armarTicketFactura(configurada, plantilla)} /> },
      {
        nombre: "prefactura",
        ancho: 80,
        elemento: <TicketPos payload={armarTicketPrefactura(presentacion, plantilla)} />,
      },
      {
        nombre: "cotizacion",
        ancho: 80,
        elemento: (
          <TicketPos
            payload={armarTicketCotizacion({ ...cotizacionEjemplo(), empresa, contacto, lineas }, plantilla)}
          />
        ),
      },
      { nombre: "cierre", ancho: 80, elemento: <TicketCierrePos datos={cierre} anchoMm={80} /> },
    ];
    const pagina = await navegador.newPage();
    for (const documento of documentos) {
      await pagina.setContent(
        `<html><head><style>${css.css}</style></head><body style="margin:0"><div data-print-root data-print-pos="ticket-${documento.ancho}">${renderToStaticMarkup(documento.elemento)}</div></body></html>`,
      );
      await pagina.emulateMedia({ media: "print" });
      const archivo = path.join(directorio, `${documento.nombre}.pdf`);
      await pagina.pdf({ path: archivo, preferCSSPageSize: true, printBackground: true });
      const fuentes = execFileSync("pdffonts", [archivo], { encoding: "utf8" });
      expect(fuentes).toMatch(/LiberationSans|Arial/);
      expect(fuentes).toMatch(/Bold/);
      expect(fuentes).not.toMatch(/DejaVu|Geist/);
      const bbox = path.join(directorio, `${documento.nombre}.html`);
      execFileSync("pdftotext", ["-bbox", archivo, bbox]);
      const xml = readFileSync(bbox, "utf8");
      const paginas = [...xml.matchAll(/<page width="([\d.]+)" height="([\d.]+)">/g)];
      expect(paginas).toHaveLength(1);
      expect(Math.abs((Number(paginas[0]?.[1]) * 25.4) / 72 - documento.ancho)).toBeLessThan(0.2);
      expect(Math.abs((Number(paginas[0]?.[2]) * 25.4) / 72 - 250)).toBeLessThan(0.2);
      if (documento.nombre === "cierre") {
        comprobarPalabra(xml, "Cierre", 26.25);
        comprobarPalabra(xml, "Base", 7.5);
        comprobarPalabra(xml, "Dinero", 9);
        comprobarPosicion(xml, "Cierre", 15.75, 41.49);
        comprobarPosicion(xml, "Fecha", 15.75, 94.46);
        comprobarPosicion(xml, "Base", 15.75, 153.71);
        const titulo = await pagina.locator(".cierre-titulo").evaluate((elemento) => {
          const rango = document.createRange();
          rango.selectNodeContents(elemento);
          return {
            lineas: rango.getClientRects().length,
            ancho: rango.getBoundingClientRect().width,
            disponible: elemento.getBoundingClientRect().width,
          };
        });
        expect(titulo.lineas).toBe(1);
        expect(titulo.ancho).toBeLessThanOrEqual(titulo.disponible);
      } else {
        comprobarPalabra(xml, "EMPRESA", 13.5);
        comprobarPalabra(xml, "CLIENTE", 13.5);
        comprobarPalabra(xml, "DIRECCION", 9);
        comprobarPalabra(xml, "DOMICILIO", 9);
        comprobarPalabra(xml, "Item", 8.1);
        comprobarPalabra(xml, "PRODUCTO", 7.29);
        comprobarPalabra(xml, "x", 6.55);
        comprobarPalabra(xml, "Subtotal:", 9);
        comprobarPalabra(xml, "Total:", 13.5);
        comprobarPalabra(xml, "236.00", 7.29);
        comprobarPalabra(xml, "productos:", 9);
        comprobarPalabra(xml, "PIE", 9);
        comprobarPalabra(
          xml,
          documento.nombre === "factura" ? "Factura" : documento.nombre === "prefactura" ? "Prefactura" : "Cotización",
          9,
        );
        const imagenes = pagina.locator(".ticket-pos img");
        expect(await imagenes.count(), "El ticket debe llevar el logo cuando la empresa tiene logo").toBe(1);
        const logo = await imagenes.boundingBox();
        expect(Math.abs(((logo?.width ?? 0) * 25.4) / 96 - 69.8)).toBeLessThan(0.1);
        expect(Math.abs(((logo?.height ?? 0) * 25.4) / 96 - 20.9)).toBeLessThan(0.1);
        const nombre = await pagina.locator("header > p:first-of-type").boundingBox();
        expect((logo?.y ?? 0) + (logo?.height ?? 0), "El logo va arriba del nombre").toBeLessThanOrEqual(
          nombre?.y ?? 0,
        );
        expect(
          Math.abs((logo?.x ?? 0) + (logo?.width ?? 0) / 2 - ((nombre?.x ?? 0) + (nombre?.width ?? 0) / 2)),
          "El logo va centrado sobre el nombre de la empresa",
        ).toBeLessThan(0.5);
        for (const selector of [
          "header > p:first-of-type",
          ".bloque-totales > div:last-child > span",
          ".ticket-pos section p:first-child",
        ]) {
          expect(
            await pagina
              .locator(selector)
              .first()
              .evaluate((elemento) => getComputedStyle(elemento).fontWeight),
          ).toBe("700");
        }
      }
    }
  } finally {
    await navegador.close();
    rmSync(directorio, { recursive: true, force: true });
  }
}, 60000);

test("la factura POS copia las coordenadas de Alegra y 20 productos no rompen el PDF", async () => {
  const directorio = mkdtempSync(path.join(tmpdir(), "pos-factura-20-"));
  const navegador = await chromium.launch({ args: ["--no-sandbox"] });
  try {
    const css = await cssTicketPos();
    const plantilla = { ...PLANTILLA_TICKET_DEFECTO, pie_ticket: "Muchas Gracias por su Compra ¡DIOS LO BENDIGA!" };
    const pagina = await navegador.newPage();

    const archivoReferencia = path.join(directorio, "factura-alegra.pdf");
    await renderTicketPdf(pagina, armarTicketFactura(ventaReferenciaAlegra(), plantilla), archivoReferencia, css);
    const bboxReferencia = path.join(directorio, "factura-alegra.html");
    execFileSync("pdftotext", ["-bbox", archivoReferencia, bboxReferencia]);
    const xmlReferencia = readFileSync(bboxReferencia, "utf8");

    for (const [palabra, x, y] of [
      ["OXYMAT,", 86.328, 117.705],
      ["Cliente:", 40.672, 280.705],
      ["Factura", 91.484, 356.137],
      ["Vencimiento:", 80.344, 461.137],
      ["Item", 18.891, 493.223],
      ["CODO", 18.891, 515.201],
      ["Subtotal:", 170.422, 562.137],
      ["recibido:", 49.998, 649.137],
      ["Cambio:", 18.891, 667.137],
      ["líneas:", 67.336, 684.137],
      ["productos:", 67.336, 702.137],
      ["Muchas", 38.469, 747.137],
    ] as const) {
      comprobarPosicionPx(xmlReferencia, palabra, x, y);
    }

    const venta = ventaReferenciaAlegra();
    const base = venta.lineas[0];
    if (!base) throw new Error("La venta de ejemplo no tiene líneas.");
    const lineas = Array.from({ length: 20 }, (_, indice) => ({
      ...base,
      id: `linea-${indice + 1}`,
      descripcion: `PRODUCTO-LARGO-${indice + 1} CON DESCRIPCIÓN DE VARIAS PALABRAS`,
    }));
    const venta20: VentaPOSResultado = {
      ...venta,
      factura: {
        ...venta.factura,
        subtotal: "1600.00",
        total: "1600.00",
        pagado: "1600.00",
        monto_recibido: "1600.00",
        cambio: "0.00",
        notas: "Entregar en la tarde\nSegunda línea",
      },
      totales: { ...venta.totales, subtotal: "1600.00", total: "1600.00" },
      lineas,
    };
    const archivo20 = path.join(directorio, "factura-20.pdf");
    await renderTicketPdf(pagina, armarTicketFactura(venta20, { ...plantilla, pie_ticket: "PIE" }), archivo20, css);
    const bbox20 = path.join(directorio, "factura-20.html");
    execFileSync("pdftotext", ["-bbox", archivo20, bbox20]);
    const xml20 = readFileSync(bbox20, "utf8");

    for (let indice = 1; indice <= 20; indice += 1) {
      expect(xml20).toContain(`PRODUCTO-LARGO-${indice}`);
    }
    expect(xml20).toContain("Entregar");
    expect(xml20).toContain("Segunda");
    expect(xml20).toContain("PIE");

    const paginas = [...xml20.matchAll(/<page width="([\d.]+)" height="([\d.]+)">([\s\S]*?)<\/page>/g)];
    expect(paginas.length).toBeGreaterThan(1);
    for (const pagina20 of paginas) {
      expect(Math.abs((Number(pagina20[1]) * 25.4) / 72 - 80)).toBeLessThan(0.2);
      expect(Math.abs((Number(pagina20[2]) * 25.4) / 72 - 250)).toBeLessThan(0.2);
      const palabras = [
        ...(pagina20[3] ?? "").matchAll(/<word xMin="([\d.]+)" yMin="([\d.]+)" xMax="([\d.]+)" yMax="([\d.]+)">/g),
      ];
      expect(palabras.length).toBeGreaterThan(0);
      expect(Math.min(...palabras.map((palabra) => Number(palabra[2])))).toBeGreaterThanOrEqual(15);
      expect(Math.max(...palabras.map((palabra) => Number(palabra[4])))).toBeLessThanOrEqual(694);
    }
  } finally {
    await navegador.close();
    rmSync(directorio, { recursive: true, force: true });
  }
}, 60000);
