import { redirect } from "next/navigation";

import { getRol } from "@/lib/auth/rol";
import { listarCategorias } from "@/lib/inventario/consultas";
import { leerOpcionesLista, leerTexto, type ParametrosLista } from "@/lib/listas/parametros";
import { listarCatalogoProductos } from "@/lib/productos/catalogo-inventario";

import { ProductosCliente } from "./_components/productos-cliente";

export default async function Page({ searchParams }: { searchParams: Promise<ParametrosLista> }) {
  const params = await searchParams;
  const opciones = leerOpcionesLista(params);

  const [rol, catalogo, categorias] = await Promise.all([
    getRol(),
    listarCatalogoProductos(opciones, leerTexto(params, "filtro"), leerTexto(params, "categoria")),
    listarCategorias(),
  ]);
  if (rol === null) redirect("/unauthorized");

  return (
    <ProductosCliente
      productos={catalogo.filas}
      resumen={catalogo.resumen}
      params={params}
      opciones={opciones}
      categorias={categorias}
      contadores={catalogo.contadores}
      filtro={catalogo.filtro}
      categoria={catalogo.categoria}
      puedeEditar={rol !== "lector"}
    />
  );
}
