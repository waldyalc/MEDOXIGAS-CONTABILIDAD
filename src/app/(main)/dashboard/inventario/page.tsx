import { redirect } from "next/navigation";

import { getRol } from "@/lib/auth/rol";
import type { TorreControl } from "@/lib/inventario/torre-control";
import { obtenerTorreControl } from "@/lib/inventario/torre-control-consultas";

import { TorreControlCliente } from "./_components/torre-control-cliente";

export default async function Page() {
  const rol = await getRol();
  if (rol === null) redirect("/unauthorized");

  let torre: TorreControl | null = null;
  let error: string | null = null;

  try {
    torre = await obtenerTorreControl();
  } catch (fallo) {
    error = fallo instanceof Error ? fallo.message : "No se pudo consultar la torre de control de inventario.";
  }

  return <TorreControlCliente torre={torre} error={error} puedeEditar={rol !== "lector"} />;
}
