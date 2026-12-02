import { beforeEach, describe, expect, test, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  redirect: vi.fn(),
  getContextoPOS: vi.fn(),
  getCuentasPOS: vi.fn(),
  getEmpresa: vi.fn(),
  getListasPrecios: vi.fn(),
  getContactosClientes: vi.fn(),
  getImpuestosActivos: vi.fn(),
  listarCategorias: vi.fn(),
  getNumeraciones: vi.fn(),
  getPlantillaImpresion: vi.fn(),
  getConsumidorFinalId: vi.fn(),
  getContactosClientesPOSPorIds: vi.fn(),
  getProductosPOS: vi.fn(),
  getVendedoresActivos: vi.fn(),
}));

vi.mock("next/navigation", () => ({ redirect: mocks.redirect }));
vi.mock("@/lib/facturacion/consultas", () => ({
  getEmpresa: mocks.getEmpresa,
  getListasPrecios: mocks.getListasPrecios,
  getContactosClientes: mocks.getContactosClientes,
}));
vi.mock("@/lib/impuestos/consultas", () => ({ getImpuestosActivos: mocks.getImpuestosActivos }));
vi.mock("@/lib/inventario/consultas", () => ({ listarCategorias: mocks.listarCategorias }));
vi.mock("@/lib/numeraciones/consultas", () => ({ getNumeraciones: mocks.getNumeraciones }));
vi.mock("@/lib/plantillas-impresion/consultas", () => ({ getPlantillaImpresion: mocks.getPlantillaImpresion }));
vi.mock("@/lib/pos/consultas", () => ({
  getConsumidorFinalId: mocks.getConsumidorFinalId,
  getContactosClientesPOSPorIds: mocks.getContactosClientesPOSPorIds,
  getProductosPOS: mocks.getProductosPOS,
}));
vi.mock("@/lib/vendedores/consultas", () => ({ getVendedoresActivos: mocks.getVendedoresActivos }));
vi.mock("@/app/(pos)/pos/_components/servidor", () => ({
  getContextoPOS: mocks.getContextoPOS,
  getCuentasPOS: mocks.getCuentasPOS,
}));
vi.mock("@/app/(pos)/pos/_components/vender/vender-pos", () => ({ VenderPos: () => null }));

const { default: Page } = await import("@/app/(pos)/pos/page");

const ALMACEN = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const LISTA = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const TERMINAL = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";
const CONTACTO_DEFECTO = "dddddddd-dddd-4ddd-8ddd-dddddddddddd";
const CONSUMIDOR_FINAL = "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee";

const contactosIniciales = [
  {
    id: CONSUMIDOR_FINAL,
    nombre: "Consumidor Final",
    rnc_cedula: "00000000000",
    direccion: null,
    telefono: null,
    lista_precio_id: null,
  },
  {
    id: CONTACTO_DEFECTO,
    nombre: "Cliente mostrador",
    rnc_cedula: null,
    direccion: null,
    telefono: null,
    lista_precio_id: null,
  },
];

beforeEach(() => {
  vi.clearAllMocks();
  mocks.getContextoPOS.mockResolvedValue({
    perfil: { rol: "contador", nombre: "Cajero", correo: "cajero@example.com" },
    terminal: {
      id: TERMINAL,
      nombre: "Caja 1",
      almacen_id: ALMACEN,
      cuenta_efectivo_id: "ffffffff-ffff-4fff-8fff-ffffffffffff",
      cuenta_tarjeta_debito_id: null,
      cuenta_tarjeta_credito_id: null,
      cuenta_transferencia_id: null,
      contacto_defecto_id: CONTACTO_DEFECTO,
      plantilla_ticket: { ancho_mm: 80 },
      lista_precio_defecto_id: LISTA,
    },
    turno: null,
  });
  mocks.getEmpresa.mockResolvedValue(null);
  mocks.getProductosPOS.mockResolvedValue([]);
  mocks.listarCategorias.mockResolvedValue([]);
  mocks.getImpuestosActivos.mockResolvedValue([]);
  mocks.getNumeraciones.mockResolvedValue([]);
  mocks.getListasPrecios.mockResolvedValue([]);
  mocks.getVendedoresActivos.mockResolvedValue([]);
  mocks.getCuentasPOS.mockResolvedValue([]);
  mocks.getPlantillaImpresion.mockResolvedValue({ mostrarLogo: false, notas: "", terminos: "" });
  mocks.getConsumidorFinalId.mockResolvedValue(CONSUMIDOR_FINAL);
  mocks.getContactosClientesPOSPorIds.mockResolvedValue(contactosIniciales);
});

describe("carga inicial ligera de /pos", () => {
  test("el SSR no baja todos los clientes ni pide de nuevo la terminal para el catálogo", async () => {
    const resultado = await Page();

    expect(mocks.getProductosPOS).toHaveBeenCalledWith({
      almacen_id: ALMACEN,
      lista_precio_id: LISTA,
      limit: 50,
      offset: 0,
    });
    expect(mocks.getProductosPOS.mock.calls[0]?.[0]).not.toHaveProperty("terminal_id");
    expect(mocks.getContactosClientes).not.toHaveBeenCalled();
    expect(mocks.getContactosClientesPOSPorIds).toHaveBeenCalledWith([CONSUMIDOR_FINAL, CONTACTO_DEFECTO]);
    expect(resultado?.props.contactos).toBe(contactosIniciales);
    expect(resultado?.props.consumidorFinalId).toBe(CONSUMIDOR_FINAL);
  });
});
