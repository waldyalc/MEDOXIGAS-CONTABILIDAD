"use server";

import { revalidatePath } from "next/cache";

import { z } from "zod";

import { getRol } from "@/lib/auth/rol";
import { mensajeErrorRpc } from "@/lib/facturacion/errores";
import { parsearMonto } from "@/lib/productos/productos";
import { createClient } from "@/lib/supabase/server";

export type ResultadoMinimosExistencia = { ok: true; id: string } | { ok: false; error: string };

const DECIMAL_2 = /^\d+(?:\.\d{1,2})?$/;

function textoDecimal(valor: unknown): string {
  if (typeof valor === "number") return Number.isFinite(valor) ? String(valor) : "";
  if (typeof valor !== "string") return "";

  const numero = parsearMonto(valor);
  return numero === null ? valor.trim() : String(numero);
}

function decimalNoNegativo(mensaje: string) {
  return z.preprocess(textoDecimal, z.string().regex(DECIMAL_2, { message: mensaje }));
}

const minimoSchema = decimalNoNegativo("El mínimo debe ser un número de hasta 2 decimales.");
const maximoSchema = z.preprocess(
  (valor) => (valor === "" || valor === null || valor === undefined ? null : textoDecimal(valor)),
  z.union([z.string().regex(DECIMAL_2, "El máximo debe ser un número de hasta 2 decimales."), z.null()]),
);

const entradaSchema = z
  .object({
    almacen_id: z.uuid("Selecciona un almacén válido."),
    minimo: minimoSchema,
    maximo: maximoSchema,
  })
  .superRefine((datos, ctx) => {
    if (datos.maximo !== null && Number(datos.maximo) < Number(datos.minimo)) {
      ctx.addIssue({ code: "custom", message: "El máximo no puede ser menor que el mínimo.", path: ["maximo"] });
    }
  });

function puedeEscribir(rol: string | null) {
  return rol === "admin" || rol === "contador";
}

function mensajeValidacion(error: z.ZodError): string {
  return error.issues[0]?.message ?? "Revisa los datos del mínimo y máximo.";
}

/** Actualiza el mínimo/máximo de una existencia por almacén sin tocar cantidades. */
export async function actualizarMinimosExistencia(
  productoId: string,
  entrada: unknown,
): Promise<ResultadoMinimosExistencia> {
  if (!puedeEscribir(await getRol())) {
    return { ok: false, error: "No tienes permiso para editar mínimos de inventario." };
  }

  if (!z.uuid().safeParse(productoId).success) return { ok: false, error: "El producto no es válido." };

  const resultado = entradaSchema.safeParse(entrada);
  if (!resultado.success) return { ok: false, error: mensajeValidacion(resultado.error) };

  const supabase = await createClient();
  const { error } = await supabase.rpc("actualizar_producto", {
    p_id: productoId,
    p: {
      existencias: [
        {
          almacen_id: resultado.data.almacen_id,
          minimo: resultado.data.minimo,
          maximo: resultado.data.maximo,
        },
      ],
    },
  });

  if (error) return { ok: false, error: mensajeErrorRpc(error) };

  revalidatePath("/dashboard/productos");
  revalidatePath(`/dashboard/productos/${productoId}`);
  return { ok: true, id: productoId };
}
