import { beforeEach, describe, expect, test, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  createClient: vi.fn(),
}));

vi.mock("@/lib/supabase/server", () => ({
  createClient: mocks.createClient,
}));

const { getPagosPOS } = await import("./servidor");

function cadena(resultado: unknown) {
  const actual: Record<string, unknown> = {};
  for (const metodo of ["select", "eq", "order"]) {
    actual[metodo] = vi.fn(() => actual);
  }
  actual.returns = vi.fn(() => Promise.resolve(resultado));
  return actual;
}

describe("getPagosPOS (servidor)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  test("en recibos multifactura usa el monto aplicado y no duplica la factura primaria", async () => {
    const ID_PAGO = "10000000-0000-4000-8000-000000000099";
    const ID_CUENTA = "20000000-0000-4000-8000-000000000001";
    const pagoBase = {
      id: ID_PAGO,
      numero: 42,
      fecha: "2026-12-01",
      metodo: "transferencia",
      monto: 500,
      cuenta_id: ID_CUENTA,
      estado: "activo",
      cuentas: { nombre: "JOSE BIJA" },
    };

    const directos = cadena({ data: [pagoBase], error: null });
    const aplicaciones = cadena({
      data: [{ pago_id: ID_PAGO, monto: 200, pagos_recibidos: pagoBase }],
      error: null,
    });
    const from = vi.fn().mockReturnValueOnce(directos).mockReturnValueOnce(aplicaciones);
    mocks.createClient.mockResolvedValue({ from });

    const pagos = await getPagosPOS("30000000-0000-4000-8000-000000000001", null);

    expect(pagos).toHaveLength(1);
    expect(pagos[0]).toMatchObject({ id: ID_PAGO, numero: 42, monto: "200.00", cuenta_nombre: "JOSE BIJA" });
  });

  test("devuelve el pago aplicado a una factura secundaria aunque pagos_recibidos.factura_id apunte a otra", async () => {
    const ID_PAGO = "10000000-0000-4000-8000-000000000099";
    const ID_CUENTA = "20000000-0000-4000-8000-000000000001";
    const pagoBase = {
      id: ID_PAGO,
      numero: 42,
      fecha: "2026-12-01",
      metodo: "efectivo",
      monto: 500,
      cuenta_id: ID_CUENTA,
      estado: "activo",
      cuentas: { nombre: "JOSE BIJA" },
    };

    const directos = cadena({ data: [], error: null });
    const aplicaciones = cadena({
      data: [{ pago_id: ID_PAGO, monto: 300, pagos_recibidos: pagoBase }],
      error: null,
    });
    const from = vi.fn().mockReturnValueOnce(directos).mockReturnValueOnce(aplicaciones);
    mocks.createClient.mockResolvedValue({ from });

    const pagos = await getPagosPOS("30000000-0000-4000-8000-000000000002", null);

    expect(pagos).toHaveLength(1);
    expect(pagos[0]).toMatchObject({ id: ID_PAGO, numero: 42, monto: "300.00", metodo: "efectivo" });
  });
});
