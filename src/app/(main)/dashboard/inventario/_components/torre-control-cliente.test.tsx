// @vitest-environment jsdom

import { act, type ComponentPropsWithoutRef } from "react";

import { createRoot, type Root } from "react-dom/client";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";

import {
  type CompraTorreEntrada,
  calcularTorreControl,
  type DatosTorreControl,
  type ExistenciaTorreEntrada,
  type ProductoTorreEntrada,
  type VentaTorreEntrada,
} from "@/lib/inventario/torre-control";

const router = vi.hoisted(() => ({ push: vi.fn(), replace: vi.fn() }));

vi.mock("next/navigation", () => ({
  useRouter: () => router,
}));

vi.mock("next/link", () => ({
  __esModule: true,
  default: ({ prefetch: _prefetch, ...props }: ComponentPropsWithoutRef<"a"> & { prefetch?: boolean }) => (
    <a {...props} />
  ),
}));

const { TorreControlCliente, filtrarAtencionInmediata } = await import("./torre-control-cliente");

(globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const FECHA_CORTE = "2026-12-01";

const productos: ProductoTorreEntrada[] = [
  {
    id: "p-normal",
    nombre: "Rotomartillo industrial",
    referencia: "ROT-001",
    categoriaId: "cat-herramientas",
    activo: true,
    inventariable: true,
    cantidad: 24,
    precioCentavos: 1_200_000,
    costoCentavos: 700_000,
    unidadMedida: "und",
    creadoEn: "2026-01-15",
  },
  {
    id: "p-ventana",
    nombre: "Broca widia 1/2",
    referencia: "BRO-012",
    categoriaId: "cat-consumibles",
    activo: true,
    inventariable: true,
    cantidad: 18,
    precioCentavos: 55_000,
    costoCentavos: 30_000,
    unidadMedida: "und",
    creadoEn: "2026-01-15",
  },
  {
    id: "p-agotado",
    nombre: "Disco de corte 14 pulgadas",
    referencia: "DIS-014",
    categoriaId: "cat-consumibles",
    activo: true,
    inventariable: true,
    cantidad: 0,
    precioCentavos: 38_000,
    costoCentavos: 20_000,
    unidadMedida: "und",
    creadoEn: "2026-01-15",
  },
  {
    id: "p-negativo",
    nombre: "Teflón de media pulgada",
    referencia: "TEF-050",
    categoriaId: "cat-consumibles",
    activo: true,
    inventariable: true,
    cantidad: -3,
    precioCentavos: 9_000,
    costoCentavos: 4_000,
    unidadMedida: "und",
    creadoEn: "2026-01-15",
  },
  {
    id: "p-bajo",
    nombre: "Bomba de agua 1 HP",
    referencia: "BOM-100",
    categoriaId: "cat-herramientas",
    activo: true,
    inventariable: true,
    cantidad: 2,
    precioCentavos: 700_000,
    costoCentavos: 450_000,
    unidadMedida: "und",
    creadoEn: "2026-01-15",
  },
  {
    id: "p-margen",
    nombre: "Llave combinada 17 mm",
    referencia: "LLA-017",
    categoriaId: "cat-herramientas",
    activo: true,
    inventariable: true,
    cantidad: 8,
    precioCentavos: 100_000,
    costoCentavos: 90_000,
    unidadMedida: "und",
    creadoEn: "2026-01-15",
  },
  {
    id: "p-dormido",
    nombre: "Válvula industrial importada",
    referencia: "VAL-900",
    categoriaId: "cat-consumibles",
    activo: true,
    inventariable: true,
    cantidad: 10,
    precioCentavos: 500_000,
    costoCentavos: 250_000,
    unidadMedida: "und",
    creadoEn: "2026-01-15",
  },
];

const existencias: ExistenciaTorreEntrada[] = [
  { productoId: "p-normal", cantidad: 24, minimo: 5, maximo: 40 },
  { productoId: "p-ventana", cantidad: 18, minimo: 5, maximo: 30 },
  { productoId: "p-agotado", cantidad: 0, minimo: 4, maximo: 12 },
  { productoId: "p-negativo", cantidad: -3, minimo: 2, maximo: 8 },
  { productoId: "p-bajo", cantidad: 2, minimo: 5, maximo: 10 },
  { productoId: "p-margen", cantidad: 8, minimo: 0, maximo: null },
  { productoId: "p-dormido", cantidad: 10, minimo: 0, maximo: null },
];

function venta(
  productoId: string,
  fecha: string,
  cantidad: number,
  subtotalCentavos: number,
  costoUnitarioCentavos: number,
): VentaTorreEntrada {
  return { productoId, fecha, cantidad, factorBase: 1, subtotalCentavos, costoUnitarioCentavos };
}

const ventas: VentaTorreEntrada[] = [
  venta("p-normal", "2026-11-25", 20, 24_000_000, 700_000),
  venta("p-normal", "2026-10-20", 10, 12_000_000, 700_000),
  venta("p-ventana", "2026-11-10", 15, 825_000, 30_000),
  venta("p-agotado", "2026-11-28", 5, 190_000, 20_000),
  venta("p-negativo", "2026-11-27", 4, 36_000, 4_000),
  venta("p-bajo", "2026-11-27", 3, 2_100_000, 450_000),
];

const compras: CompraTorreEntrada[] = [
  {
    productoId: "p-margen",
    fecha: "2026-10-15",
    cantidad: 4,
    factorBase: 1,
    costoUnitarioCentavos: 85_000,
  },
  {
    productoId: "p-margen",
    fecha: "2026-11-15",
    cantidad: 4,
    factorBase: 1,
    costoUnitarioCentavos: 92_000,
  },
];

function construirTorre() {
  const datos: DatosTorreControl = {
    fechaCorte: FECHA_CORTE,
    productos,
    existencias,
    categorias: [
      { id: "cat-herramientas", nombre: "Herramientas" },
      { id: "cat-consumibles", nombre: "Consumibles" },
    ],
    ventas,
    compras,
  };

  return calcularTorreControl(datos);
}

const raices: { root: Root; contenedor: HTMLDivElement }[] = [];

afterEach(async () => {
  for (const { root, contenedor } of raices.splice(0)) {
    await act(async () => root.unmount());
    contenedor.remove();
  }
  document.body.innerHTML = "";
  router.push.mockClear();
  router.replace.mockClear();
});

async function renderizar(puedeEditar = true) {
  const contenedor = document.createElement("div");
  document.body.appendChild(contenedor);
  const root = createRoot(contenedor);
  await act(async () => {
    root.render(<TorreControlCliente torre={construirTorre()} error={null} puedeEditar={puedeEditar} />);
  });
  raices.push({ root, contenedor });
  return contenedor;
}

function botonPorTexto(contenedor: ParentNode, texto: string): HTMLButtonElement {
  const boton = [...contenedor.querySelectorAll("button")].find((candidato) => candidato.textContent?.trim() === texto);
  expect(boton, `debe existir el botón ${texto}`).toBeDefined();
  return boton as HTMLButtonElement;
}

describe("TorreControlCliente", () => {
  it("renderiza encabezado, KPIs, salud de capital, top vendidos y acciones sin bloques prohibidos", () => {
    const html = renderToStaticMarkup(<TorreControlCliente torre={construirTorre()} error={null} puedeEditar />);

    expect(html).toContain("Inventario");
    expect(html).toContain("Valor total en costo:");
    expect(html).toContain("SKUs activos");
    expect(html).toContain("14d");
    expect(html).toContain("30d");
    expect(html).toContain("60d");
    expect(html).toContain("/dashboard/productos/nuevo");
    expect(html).toContain("/dashboard/inventario/stock-bajo");
    expect(html).toContain("Críticos / Agotados");
    expect(html).toContain("Bajo mínimo");
    expect(html).toContain("Alertas de margen");
    expect(html).toContain("con costo subido");
    expect(html).toContain("Capital dormido");
    expect(html).toContain("Top 5 Más Vendidos · Días hasta el mínimo");
    expect(html).toContain("¿Dónde está tu dinero? (Salud del Capital por Categoría)");
    expect(html).toContain("Atención inmediata");
    expect(html).toContain("Todos");
    expect(html).toContain("Críticos");
    expect(html).toContain("Margen");
    expect(html).toContain("Dormido");
    expect(html).toContain("Ver perfil");
    expect(html).toContain("Editar");
    expect(html).toContain("/dashboard/productos/p-agotado");
    expect(html).toContain("/dashboard/productos/p-agotado/editar");
    expect(html).not.toContain("En Tránsito");
    expect(html).not.toContain("Entregas Pendientes");
    expect(html).not.toContain("Copiar pedido WhatsApp");
  });

  it("los KPI y los pills quedan sincronizados con el mismo filtro de la tabla", async () => {
    const contenedor = await renderizar();
    const kpiDormido = contenedor.querySelector<HTMLButtonElement>('[data-filtro="dormido"]');
    expect(kpiDormido).not.toBeNull();

    await act(async () => kpiDormido?.click());

    expect(kpiDormido?.getAttribute("aria-pressed")).toBe("true");
    expect(contenedor.querySelector('[data-filtro-pill="dormido"]')?.getAttribute("aria-pressed")).toBe("true");

    const tabla = contenedor.querySelector('[data-lista="inventario-atencion-inmediata"]');
    expect(tabla?.textContent).toContain("Válvula industrial importada");
    expect(tabla?.textContent).not.toContain("Bomba de agua 1 HP");

    const pillCriticos = contenedor.querySelector<HTMLButtonElement>('[data-filtro-pill="critico"]');
    expect(pillCriticos).not.toBeNull();
    await act(async () => pillCriticos?.click());

    expect(pillCriticos?.getAttribute("aria-pressed")).toBe("true");
    expect(contenedor.querySelector('[data-filtro="critico"]')?.getAttribute("aria-pressed")).toBe("true");
    expect(tabla?.textContent).toContain("Disco de corte 14 pulgadas");
    expect(tabla?.textContent).toContain("Teflón de media pulgada");
    expect(tabla?.textContent).not.toContain("Válvula industrial importada");
  });

  it("el selector 14d, 30d y 60d cambia al instante el top de más vendidos", async () => {
    const contenedor = await renderizar();
    expect(contenedor.textContent).toContain("Broca widia 1/2");

    const boton14 = botonPorTexto(contenedor, "14d");
    await act(async () => boton14.click());

    expect(contenedor.textContent).not.toContain("Broca widia 1/2");

    const boton30 = botonPorTexto(contenedor, "30d");
    await act(async () => boton30.click());

    expect(contenedor.textContent).toContain("Broca widia 1/2");
  });

  it("el filtro Margen deja solo productos con alerta de margen", () => {
    const torre = construirTorre();
    const filtradas = filtrarAtencionInmediata(torre.atencionInmediata, "margen");

    expect(filtradas.map((fila) => fila.productoId)).toEqual(["p-margen"]);
  });

  it("oculta la acción Editar al rol lector y muestra el error de carga", async () => {
    const contenedor = await renderizar(false);
    expect(contenedor.textContent).toContain("Ver perfil");
    expect(contenedor.textContent).not.toContain("Editar");

    const htmlError = renderToStaticMarkup(
      <TorreControlCliente torre={null} error="fallo de prueba" puedeEditar={false} />,
    );
    expect(htmlError).toContain("No se pudo cargar la torre de control");
    expect(htmlError).toContain("fallo de prueba");
  });
});
