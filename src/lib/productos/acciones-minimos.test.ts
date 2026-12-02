import { beforeEach, describe, expect, test, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  getRol: vi.fn(),
  createClient: vi.fn(),
  revalidatePath: vi.fn(),
}));

vi.mock("@/lib/auth/rol", () => ({ getRol: mocks.getRol }));
vi.mock("@/lib/supabase/server", () => ({ createClient: mocks.createClient }));
vi.mock("next/cache", () => ({ revalidatePath: mocks.revalidatePath }));

const { actualizarMinimosExistencia } = await import("./acciones-minimos");

const PRODUCTO = "11111111-1111-4111-8111-111111111111";
const ALMACEN = "22222222-2222-4222-8222-222222222222";

function conRpc(resultado: { data?: unknown; error?: unknown }) {
  const rpc = vi.fn().mockResolvedValue(resultado);
  mocks.createClient.mockResolvedValue({ rpc });
  return rpc;
}

beforeEach(() => {
  vi.clearAllMocks();
  mocks.getRol.mockResolvedValue("admin");
});

describe("actualizarMinimosExistencia", () => {
  test("guarda mínimo y máximo por almacén sin cambiar el almacén principal", async () => {
    const rpc = conRpc({ error: null });

    await expect(
      actualizarMinimosExistencia(PRODUCTO, { almacen_id: ALMACEN, minimo: "10", maximo: "120.50" }),
    ).resolves.toEqual({ ok: true, id: PRODUCTO });

    expect(rpc).toHaveBeenCalledWith("actualizar_producto", {
      p_id: PRODUCTO,
      p: { existencias: [{ almacen_id: ALMACEN, minimo: "10", maximo: "120.5" }] },
    });
    expect(mocks.revalidatePath).toHaveBeenCalledWith("/dashboard/productos");
    expect(mocks.revalidatePath).toHaveBeenCalledWith(`/dashboard/productos/${PRODUCTO}`);
  });

  test("acepta máximo vacío como nulo y normaliza separadores locales", async () => {
    const rpc = conRpc({ error: null });

    await actualizarMinimosExistencia(PRODUCTO, { almacen_id: ALMACEN, minimo: "1,5", maximo: "" });

    expect(rpc).toHaveBeenCalledWith("actualizar_producto", {
      p_id: PRODUCTO,
      p: { existencias: [{ almacen_id: ALMACEN, minimo: "1.5", maximo: null }] },
    });
  });

  test("rechaza máximo menor que mínimo sin tocar la RPC", async () => {
    await expect(
      actualizarMinimosExistencia(PRODUCTO, { almacen_id: ALMACEN, minimo: "20", maximo: "10" }),
    ).resolves.toEqual({ ok: false, error: "El máximo no puede ser menor que el mínimo." });

    expect(mocks.createClient).not.toHaveBeenCalled();
  });

  test("rechaza cantidades inválidas y producto inválido", async () => {
    await expect(
      actualizarMinimosExistencia(PRODUCTO, { almacen_id: ALMACEN, minimo: "-1", maximo: "" }),
    ).resolves.toEqual({ ok: false, error: "El mínimo debe ser un número de hasta 2 decimales." });

    await expect(
      actualizarMinimosExistencia("producto", { almacen_id: ALMACEN, minimo: "1", maximo: "" }),
    ).resolves.toEqual({ ok: false, error: "El producto no es válido." });

    expect(mocks.createClient).not.toHaveBeenCalled();
  });

  test("un lector no puede editar mínimos", async () => {
    mocks.getRol.mockResolvedValue("lector");

    await expect(
      actualizarMinimosExistencia(PRODUCTO, { almacen_id: ALMACEN, minimo: "1", maximo: "" }),
    ).resolves.toEqual({ ok: false, error: "No tienes permiso para editar mínimos de inventario." });

    expect(mocks.createClient).not.toHaveBeenCalled();
  });

  test("traduce el error de la RPC", async () => {
    conRpc({ error: { message: "el máximo no puede ser menor que el mínimo", code: "22023" } });

    await expect(
      actualizarMinimosExistencia(PRODUCTO, { almacen_id: ALMACEN, minimo: "10", maximo: "20" }),
    ).resolves.toEqual({ ok: false, error: "El máximo no puede ser menor que el mínimo" });
  });
});
