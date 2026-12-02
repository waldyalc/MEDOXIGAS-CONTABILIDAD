// @vitest-environment jsdom

import { act, type ComponentPropsWithoutRef } from "react";

import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";

import type { ProductoCatalogo } from "@/lib/productos/catalogo-inventario";

const mocks = vi.hoisted(() => ({
  router: { push: vi.fn(), replace: vi.fn(), refresh: vi.fn() },
  guardarMinimosCatalogo: vi.fn(),
}));

vi.mock("next/navigation", () => ({
  useRouter: () => mocks.router,
  usePathname: () => "/dashboard/productos",
}));

vi.mock("next/link", () => ({
  __esModule: true,
  default: ({ prefetch: _prefetch, ...props }: ComponentPropsWithoutRef<"a"> & { prefetch?: boolean }) => (
    <a {...props} />
  ),
}));

vi.mock("@/lib/productos/catalogo-inventario", () => ({
  guardarMinimosCatalogo: mocks.guardarMinimosCatalogo,
}));

vi.mock("./importar-productos-dialogo", () => ({ ImportarProductosDialogo: () => null }));
vi.mock("./editar-seleccionados-dialogo", () => ({ EditarSeleccionadosDialogo: () => null }));

const { ProductosCliente } = await import("./productos-cliente");

(globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const ALMACEN = "33333333-3333-4333-8333-333333333333";
const PRODUCTO = "11111111-1111-4111-8111-111111111111";
const OTRO = "22222222-2222-4222-8222-222222222222";

function producto(id: string, nombre: string): ProductoCatalogo {
  return {
    id,
    nombre,
    tipo: "producto",
    referencia: `REF-${nombre}`,
    descripcion: null,
    precio: 100,
    itbis_tasa: 18,
    impuesto_id: null,
    inventariable: true,
    cantidad: 8,
    costo: 60,
    categoria_id: null,
    precios: [],
    activo: true,
    unidad_medida: "Unidad",
    almacen_id: ALMACEN,
    vende_negativo: false,
    imagen_path: null,
    inventario: {
      almacenId: ALMACEN,
      minimo: 2,
      maximo: 10,
      claseAbc: "A",
      margenPct: 40,
      estadoStock: "normal",
      alertaMargen: false,
      dormido: false,
    },
  };
}

const raices: { root: Root; contenedor: HTMLDivElement }[] = [];

afterEach(async () => {
  for (const { root, contenedor } of raices.splice(0)) {
    await act(async () => root.unmount());
    contenedor.remove();
  }
  document.body.innerHTML = "";
  vi.clearAllMocks();
});

async function renderizar(puedeEditar = true) {
  const contenedor = document.createElement("div");
  document.body.appendChild(contenedor);
  const root = createRoot(contenedor);
  await act(async () => {
    root.render(
      <ProductosCliente
        productos={[producto(PRODUCTO, "Cemento"), producto(OTRO, "Tornillos")]}
        resumen={{ pagina: 1, totalPaginas: 1, inicio: 1, fin: 2, total: 2 }}
        params={{ filtro: "todos" }}
        opciones={{ pagina: 1, tamano: 25, q: "" }}
        categorias={[{ id: ALMACEN, nombre: "Construcción", descripcion: null, activo: true }]}
        contadores={{ todos: 2, agotados: 1, bajoMinimo: 1, alertaMargen: 1, dormidos: 1, claseA: 2 }}
        filtro="todos"
        categoria=""
        puedeEditar={puedeEditar}
      />,
    );
  });
  raices.push({ root, contenedor });
  return contenedor;
}

function botonPorTexto(contenedor: HTMLElement, texto: string): HTMLButtonElement {
  const boton = [...contenedor.querySelectorAll("button")].find((item) => item.textContent?.includes(texto));
  expect(boton).toBeDefined();
  return boton as HTMLButtonElement;
}

async function escribir(input: HTMLInputElement, valor: string) {
  await act(async () => {
    const descriptor = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, "value");
    if (!descriptor?.set) throw new Error("jsdom no expone el setter de value");
    descriptor.set.call(input, valor);
    input.dispatchEvent(new window.Event("input", { bubbles: true }));
  });
}

describe("ProductosCliente", () => {
  it("muestra pills con conteos, columnas operativas y señales ABC/margen", async () => {
    const contenedor = await renderizar();
    const texto = contenedor.textContent ?? "";

    for (const etiqueta of ["Todos", "Agotados", "Bajo mínimo", "Alerta margen", "Dormidos", "Clase A"]) {
      expect(texto).toContain(etiqueta);
    }
    expect(texto).toContain("Mín / Máx");
    expect(texto).toContain("Margen %");
    expect(texto).toContain("40.00 %");
    expect(texto).toContain("2 / 10");
    expect(contenedor.querySelector('a[aria-current="page"]')?.textContent).toContain("Todos");
    expect(contenedor.querySelector('a[aria-current="page"]')?.textContent).toContain("2");
    expect(contenedor.querySelector('input[type="date"]')).toBeNull();
    expect(contenedor.querySelector("select")).toBeNull();
  });

  it("en modo edición guarda por la acción solo la fila modificada", async () => {
    mocks.guardarMinimosCatalogo.mockResolvedValue({ ok: true, actualizados: 1 });
    const contenedor = await renderizar();

    await act(async () => botonPorTexto(contenedor, "Editar mínimos").click());
    const minimo = contenedor.querySelector<HTMLInputElement>('input[aria-label="Mínimo de Cemento"]');
    expect(minimo?.value).toBe("2");
    if (!minimo) throw new Error("No se renderizó el input de mínimo");
    await escribir(minimo, "4");

    await act(async () => botonPorTexto(contenedor, "Guardar mínimos").click());

    expect(mocks.guardarMinimosCatalogo).toHaveBeenCalledWith([
      { productoId: PRODUCTO, almacenId: ALMACEN, minimo: 4, maximo: 10 },
    ]);
    expect(mocks.router.refresh).toHaveBeenCalled();
    expect(contenedor.textContent).toContain("1 mínimo de inventario guardado.");
  });

  it("oculta el badge de conteo en pills aún no calculados", async () => {
    const contenedor = document.createElement("div");
    document.body.appendChild(contenedor);
    const root = createRoot(contenedor);
    await act(async () => {
      root.render(
        <ProductosCliente
          productos={[producto(PRODUCTO, "Cemento")]}
          resumen={{ pagina: 1, totalPaginas: 1, inicio: 1, fin: 1, total: 1 }}
          params={{ filtro: "todos" }}
          opciones={{ pagina: 1, tamano: 25, q: "" }}
          categorias={[]}
          contadores={{ todos: 1, agotados: 0, bajoMinimo: null, alertaMargen: null, dormidos: null, claseA: null }}
          filtro="todos"
          categoria=""
          puedeEditar={true}
        />,
      );
    });
    raices.push({ root, contenedor });

    const pillDormidos = [...contenedor.querySelectorAll("a")].find((a) => a.textContent?.includes("Dormidos"));
    expect(pillDormidos?.textContent?.trim()).toBe("Dormidos");
    expect(pillDormidos?.querySelector("span")).toBeNull();
  });

  it("un lector no ve el modo de edición de mínimos", async () => {
    const contenedor = await renderizar(false);

    expect(contenedor.textContent).not.toContain("Editar mínimos");
    expect(contenedor.textContent).not.toContain("Guardar mínimos");
  });
});
