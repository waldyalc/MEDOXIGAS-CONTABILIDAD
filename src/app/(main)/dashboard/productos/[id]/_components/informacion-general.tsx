"use client";

import { type ReactNode, useState, useTransition } from "react";

import { useRouter } from "next/navigation";

import { cn } from "cn";

import { SeccionAdjuntos } from "@/components/adjuntos/seccion-adjuntos";
import { Enlace } from "@/components/enlace";
import { ItemDato } from "@/components/ficha/ficha-ui";
import { Boxes, Loader2, SquarePen, Star, TrendingDown } from "@/components/icons";
import { type ColumnaLista, PillEstado, TablaLista } from "@/components/listas/tabla-lista";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { TableCell, TableRow } from "@/components/ui/table";
import { toast } from "@/components/ui/toast";
import { rutaCuenta } from "@/lib/enlaces";
import { centavosAValor } from "@/lib/facturacion/calculo";
import { formatoCantidad, formatoMoneda } from "@/lib/facturacion/formato";
import type { CodigoBarra, UnidadMedida } from "@/lib/inventario/ferreteria/tipos";
import { precioSugeridoCentavos } from "@/lib/inventario/precios";
import { actualizarMinimosExistencia } from "@/lib/productos/acciones-minimos";
import { type AnaliticaProducto, dineroDesdeCentavos } from "@/lib/productos/analitica-producto";
import type { CuentaFicha, FichaProducto, PrecioListaFicha } from "@/lib/productos/ficha";
import { precioConItbis, sumarCantidades } from "@/lib/productos/ficha";
import { etiquetaTasaItbis, etiquetaTipoProducto } from "@/lib/productos/productos";

import type { DatosFerreteriaProducto, ExistenciaFerreteria } from "../../_components/ferreteria-datos";
import { MargenProveedores } from "./margen-proveedores";
import { ProyeccionStock } from "./proyeccion-stock";
import { RendimientoProducto } from "./rendimiento-producto";
import { TablaCodigos, TablaUnidades } from "./tabs-ferreteria";

const CLASE_SUBPANEL = "ring-foreground/10 rounded-lg ring-1";

type ValoresMinimos = Record<string, { minimo: string; maximo: string }>;

function TituloSeccion({ children, accion }: { readonly children: ReactNode; readonly accion?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-2">
      <h2 className="text-sm font-semibold">{children}</h2>
      {accion}
    </div>
  );
}

function CuentaEnlace({ cuenta }: { readonly cuenta: CuentaFicha | null }) {
  if (!cuenta) return <span className="text-muted-foreground">—</span>;
  return (
    <span className="inline-flex flex-wrap items-baseline gap-1">
      <Enlace href={rutaCuenta(cuenta.cuenta.id)} className="font-medium">
        {cuenta.cuenta.codigo} · {cuenta.cuenta.nombre}
      </Enlace>
      {cuenta.porDefecto ? <span className="text-muted-foreground text-xs font-normal">(por defecto)</span> : null}
    </span>
  );
}

function Opcion({
  icono,
  etiqueta,
  activa,
}: {
  readonly icono: ReactNode;
  readonly etiqueta: string;
  readonly activa: boolean | null;
}) {
  let estado = "—";
  if (activa !== null) estado = activa ? "Activado" : "Desactivado";
  return (
    <div className="flex items-start gap-2">
      <span className="text-muted-foreground mt-0.5">{icono}</span>
      <div className="flex flex-col">
        <span className="text-muted-foreground text-xs">{etiqueta}</span>
        <span className={cn("text-sm font-medium", activa ? "text-primary" : "text-muted-foreground")}>{estado}</span>
      </div>
    </div>
  );
}

function DatosProducto({
  producto,
  datosFerreteria,
}: {
  readonly producto: FichaProducto["producto"];
  readonly datosFerreteria: DatosFerreteriaProducto | null;
}) {
  const esServicio = producto.tipo === "servicio";

  return (
    <section className={cn(CLASE_SUBPANEL, "flex flex-col gap-4 p-4")}>
      <TituloSeccion>Datos del {esServicio ? "servicio" : "producto"}</TituloSeccion>
      <dl className="grid gap-x-8 gap-y-4 sm:grid-cols-2 xl:grid-cols-4">
        <ItemDato etiqueta="Nombre">{producto.nombre}</ItemDato>
        <ItemDato etiqueta="Referencia">{producto.referencia?.trim() || "—"}</ItemDato>
        <ItemDato etiqueta="Categoría">{producto.categoriaNombre ?? "Sin categoría"}</ItemDato>
        <ItemDato etiqueta="Tipo">{etiquetaTipoProducto(producto.tipo)}</ItemDato>
        <ItemDato etiqueta="Unidad de medida">{producto.unidadMedida || "Unidad"}</ItemDato>
        <ItemDato etiqueta="Marca">{datosFerreteria?.marca?.trim() || "—"}</ItemDato>
        <ItemDato etiqueta="Ubicación por defecto">{datosFerreteria?.ubicacion?.trim() || "—"}</ItemDato>
        <ItemDato etiqueta="Estado">{producto.activo ? "Activo" : "Inactivo"}</ItemDato>
        <ItemDato etiqueta="Precio sin ITBIS">
          <span className="tabular-nums">{formatoMoneda(producto.precio)}</span>
        </ItemDato>
        <ItemDato etiqueta="Impuesto">ITBIS ({etiquetaTasaItbis(producto.itbis_tasa)})</ItemDato>
        <ItemDato etiqueta="Precio con ITBIS">
          <span className="tabular-nums">{formatoMoneda(precioConItbis(producto.precio, producto.itbis_tasa))}</span>
        </ItemDato>
        <ItemDato etiqueta="Costo por unidad">
          <span className="tabular-nums">{formatoMoneda(producto.costo)}</span>
        </ItemDato>
        <div className="sm:col-span-2 xl:col-span-4">
          <ItemDato etiqueta="Descripción">
            <span className="whitespace-pre-line">{producto.descripcion?.trim() || "—"}</span>
          </ItemDato>
        </div>
      </dl>
      <div className="flex flex-wrap gap-x-10 gap-y-3 pt-1">
        <Opcion
          icono={<Boxes className="size-4" />}
          etiqueta="Producto inventariable"
          activa={producto.inventariable}
        />
        <Opcion
          icono={<TrendingDown className="size-4" />}
          etiqueta="Venta en negativo"
          activa={producto.vendeNegativo}
        />
        <Opcion
          icono={<Star className="size-4" />}
          etiqueta="Favorito en el POS"
          activa={datosFerreteria?.favorito_pos ?? false}
        />
      </div>
    </section>
  );
}

function valoresIniciales(existencias: readonly ExistenciaFerreteria[]): ValoresMinimos {
  return existencias.reduce<ValoresMinimos>((valores, existencia) => {
    valores[existencia.almacen_id] = {
      minimo: String(existencia.minimo),
      maximo: existencia.maximo === null ? "" : String(existencia.maximo),
    };
    return valores;
  }, {});
}

function valorFila(existencia: ExistenciaFerreteria): { minimo: string; maximo: string } {
  return {
    minimo: String(existencia.minimo),
    maximo: existencia.maximo === null ? "" : String(existencia.maximo),
  };
}

/**
 * Existencias por almacén. En modo edición los mínimos y máximos se guardan
 * fila por fila; las cantidades actuales siguen siendo solo lectura.
 */
export function TablaExistencias({
  existencias,
  productoId,
  editando = false,
}: {
  readonly existencias: readonly ExistenciaFerreteria[];
  readonly productoId: string;
  readonly editando?: boolean;
}) {
  const router = useRouter();
  const [valores, setValores] = useState<ValoresMinimos>(() => valoresIniciales(existencias));
  const [error, setError] = useState<string | null>(null);
  const [guardandoId, setGuardandoId] = useState<string | null>(null);
  const [pendiente, iniciar] = useTransition();

  function cambiarValor(almacenId: string, campo: "minimo" | "maximo", valor: string) {
    setValores((actuales) => {
      const filaActual = actuales[almacenId] ?? { minimo: "", maximo: "" };
      return { ...actuales, [almacenId]: { ...filaActual, [campo]: valor } };
    });
  }

  function guardar(existencia: ExistenciaFerreteria) {
    const fila = valores[existencia.almacen_id] ?? valorFila(existencia);
    setError(null);
    setGuardandoId(existencia.almacen_id);

    iniciar(async () => {
      const resultado = await actualizarMinimosExistencia(productoId, {
        almacen_id: existencia.almacen_id,
        minimo: fila.minimo,
        maximo: fila.maximo,
      });
      setGuardandoId(null);

      if (!resultado.ok) {
        setError(resultado.error);
        return;
      }

      toast.add({ type: "success", title: `Mínimos guardados en ${existencia.almacen_nombre}` });
      router.refresh();
    });
  }

  const columnas: readonly ColumnaLista<ExistenciaFerreteria>[] = [
    {
      clave: "almacen",
      encabezado: "Almacén",
      celda: (existencia) => (
        <span className="inline-flex items-center gap-2 font-medium">
          {existencia.almacen_nombre}
          {existencia.es_principal ? <PillEstado tono="info">Principal</PillEstado> : null}
        </span>
      ),
    },
    {
      clave: "ubicacion",
      encabezado: "Ubicación",
      celda: (existencia) =>
        existencia.ubicacion?.trim() ? (
          <span>{existencia.ubicacion}</span>
        ) : (
          <span className="text-muted-foreground">—</span>
        ),
    },
    {
      clave: "inicial",
      encabezado: "Cant. inicial",
      alineacion: "derecha",
      celda: (existencia) => formatoCantidad(existencia.cantidad_inicial),
    },
    {
      clave: "actual",
      encabezado: "Cant. actual",
      alineacion: "derecha",
      celda: (existencia) => <span className="font-medium">{formatoCantidad(existencia.cantidad)}</span>,
    },
    {
      clave: "minimo",
      encabezado: "Mín.",
      alineacion: "derecha",
      celda: (existencia) => {
        if (!editando) return formatoCantidad(existencia.minimo);
        const fila = valores[existencia.almacen_id] ?? valorFila(existencia);
        return (
          <Input
            value={fila.minimo}
            inputMode="decimal"
            aria-label={`Mínimo en ${existencia.almacen_nombre}`}
            className="ml-auto h-7 w-20 text-right tabular-nums"
            disabled={pendiente}
            onChange={(evento) => cambiarValor(existencia.almacen_id, "minimo", evento.target.value)}
          />
        );
      },
    },
    {
      clave: "maximo",
      encabezado: "Máx.",
      alineacion: "derecha",
      celda: (existencia) => {
        if (!editando) {
          return existencia.maximo === null ? (
            <span className="text-muted-foreground">—</span>
          ) : (
            formatoCantidad(existencia.maximo)
          );
        }
        const fila = valores[existencia.almacen_id] ?? valorFila(existencia);
        return (
          <Input
            value={fila.maximo}
            inputMode="decimal"
            aria-label={`Máximo en ${existencia.almacen_nombre}`}
            className="ml-auto h-7 w-20 text-right tabular-nums"
            disabled={pendiente}
            onChange={(evento) => cambiarValor(existencia.almacen_id, "maximo", evento.target.value)}
          />
        );
      },
    },
  ];

  return (
    <div className="flex flex-col gap-2">
      <div className="ring-foreground/10 overflow-hidden rounded-lg ring-1">
        <TablaLista
          columnas={columnas}
          filas={existencias}
          claveFila={(existencia) => existencia.almacen_id}
          acciones={
            editando
              ? (existencia) => (
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={pendiente}
                    onClick={() => guardar(existencia)}
                  >
                    {guardandoId === existencia.almacen_id ? <Loader2 className="animate-spin" /> : null}
                    Guardar
                  </Button>
                )
              : undefined
          }
          pie={
            existencias.length > 1 ? (
              <TableRow>
                <TableCell className="pl-4 font-semibold">Total</TableCell>
                <TableCell />
                <TableCell />
                <TableCell className="text-right font-semibold tabular-nums">
                  {formatoCantidad(sumarCantidades(existencias.map((existencia) => existencia.cantidad)))}
                </TableCell>
                <TableCell colSpan={editando ? 3 : 2} />
              </TableRow>
            ) : undefined
          }
          vacio={{
            titulo: "Sin existencias registradas por almacén",
            descripcion: "Este producto todavía no tiene una fila de existencia en ningún almacén.",
          }}
        />
      </div>
      {error ? (
        <p role="alert" className="text-destructive text-xs">
          {error}
        </p>
      ) : null}
    </div>
  );
}

function ExistenciasInventario({
  ficha,
  existencias,
  puedeEscribir,
  analisis,
}: {
  readonly ficha: FichaProducto;
  readonly existencias: readonly ExistenciaFerreteria[];
  readonly puedeEscribir: boolean;
  readonly analisis: AnaliticaProducto;
}) {
  const [editando, setEditando] = useState(false);
  const { producto, kardex } = ficha;

  return (
    <section className={cn(CLASE_SUBPANEL, "flex flex-col gap-4 p-4")}>
      <TituloSeccion
        accion={
          puedeEscribir && existencias.length > 0 ? (
            <Button type="button" variant="outline" size="sm" onClick={() => setEditando((valor) => !valor)}>
              <SquarePen data-icon="inline-start" />
              {editando ? "Terminar edición" : "Editar mín / máx"}
            </Button>
          ) : undefined
        }
      >
        Existencias y mínimos por almacén
      </TituloSeccion>
      <div className="-mt-2 flex flex-wrap gap-x-6 gap-y-1 text-sm">
        <span>
          <span className="text-muted-foreground">Total en inventario: </span>
          <span className="text-primary font-medium tabular-nums">{formatoCantidad(producto.cantidad)}</span>
        </span>
        <span>
          <span className="text-muted-foreground">Valor del inventario: </span>
          <span className="font-medium tabular-nums">
            {formatoMoneda(dineroDesdeCentavos(analisis.rendimiento.valorInventarioCentavos))}
          </span>
        </span>
        <span>
          <span className="text-muted-foreground">Existencia inicial: </span>
          <span className="font-medium tabular-nums">{formatoCantidad(kardex.existenciaInicial)}</span>
        </span>
      </div>
      <TablaExistencias
        key={editando ? "edicion" : "lectura"}
        existencias={existencias}
        productoId={producto.id}
        editando={editando}
      />
    </section>
  );
}

function precioDeLista(producto: FichaProducto["producto"], lista: PrecioListaFicha): number {
  const precios = lista.precio === null ? [] : [{ lista_id: lista.listaId, precio: lista.precio }];
  const centavos = precioSugeridoCentavos(
    producto.precio,
    [{ id: lista.listaId, tipo: lista.tipo }],
    precios,
    lista.listaId,
  );
  return centavosAValor(centavos);
}

function ListasPrecios({ producto }: { readonly producto: FichaProducto["producto"] }) {
  return (
    <section className={cn(CLASE_SUBPANEL, "flex flex-col gap-3 p-4")}>
      <TituloSeccion>Listas de precios</TituloSeccion>
      <dl className="divide-border flex flex-col divide-y text-sm">
        {producto.precios.map((lista) => (
          <div key={lista.listaId} className="flex items-center justify-between gap-4 py-2">
            <dt className="inline-flex items-center gap-2">
              {lista.nombre}
              {lista.esPrincipal ? <PillEstado tono="info">Principal</PillEstado> : null}
            </dt>
            <dd className="font-medium tabular-nums">{formatoMoneda(precioDeLista(producto, lista))}</dd>
          </div>
        ))}
        {producto.precios.length === 0 ? (
          <span className="text-muted-foreground text-sm">Sin listas de precios activas.</span>
        ) : null}
      </dl>
    </section>
  );
}

function ArchivosAdjuntos({
  ficha,
  puedeEscribir,
}: {
  readonly ficha: FichaProducto;
  readonly puedeEscribir: boolean;
}) {
  return (
    <section className={cn(CLASE_SUBPANEL, "flex flex-col gap-3 p-4")}>
      <TituloSeccion>Archivos adjuntos</TituloSeccion>
      <SeccionAdjuntos
        adjuntos={ficha.adjuntos}
        entidadTipo="producto"
        entidadId={ficha.producto.id}
        puedeEscribir={puedeEscribir}
      />
    </section>
  );
}

function Contabilidad({ ficha }: { readonly ficha: FichaProducto }) {
  const { producto, cuentas } = ficha;
  return (
    <section className={cn(CLASE_SUBPANEL, "flex flex-col gap-4 p-4")}>
      <TituloSeccion>Contabilidad</TituloSeccion>
      <dl className="grid gap-x-8 gap-y-4 sm:grid-cols-2 lg:grid-cols-3">
        <ItemDato etiqueta="Cuenta de ventas">
          <CuentaEnlace cuenta={cuentas.ingreso} />
        </ItemDato>
        {producto.inventariable ? (
          <ItemDato etiqueta="Cuenta de inventario">
            <CuentaEnlace cuenta={cuentas.inventario} />
          </ItemDato>
        ) : null}
        <ItemDato etiqueta="Cuenta de costo">
          <CuentaEnlace cuenta={cuentas.costo} />
        </ItemDato>
      </dl>
    </section>
  );
}

function CodigosUnidades({
  codigosBarra,
  unidadesMedida,
}: {
  readonly codigosBarra: readonly CodigoBarra[];
  readonly unidadesMedida: readonly UnidadMedida[];
}) {
  return (
    <div className="grid gap-6 xl:grid-cols-2">
      <section className={cn(CLASE_SUBPANEL, "flex min-w-0 flex-col gap-3 p-4")}>
        <TituloSeccion>Códigos de barra</TituloSeccion>
        <div className="ring-foreground/10 overflow-hidden rounded-lg ring-1">
          <TablaCodigos codigos={codigosBarra} unidades={unidadesMedida} />
        </div>
      </section>
      <section className={cn(CLASE_SUBPANEL, "flex min-w-0 flex-col gap-3 p-4")}>
        <TituloSeccion>Unidades de medida</TituloSeccion>
        <div className="ring-foreground/10 overflow-hidden rounded-lg ring-1">
          <TablaUnidades unidades={unidadesMedida} />
        </div>
      </section>
    </div>
  );
}

export function InformacionGeneral({
  ficha,
  puedeEscribir,
  datosFerreteria,
  existencias,
  codigosBarra,
  unidadesMedida,
  analisis,
}: {
  readonly ficha: FichaProducto;
  readonly puedeEscribir: boolean;
  readonly datosFerreteria: DatosFerreteriaProducto | null;
  readonly existencias: readonly ExistenciaFerreteria[];
  readonly codigosBarra: readonly CodigoBarra[];
  readonly unidadesMedida: readonly UnidadMedida[];
  readonly analisis: AnaliticaProducto;
}) {
  const { producto } = ficha;

  return (
    <div className="flex flex-col gap-6">
      {producto.inventariable ? (
        <>
          <ProyeccionStock
            analisis={analisis}
            kardex={ficha.kardex}
            movimientosInventario={ficha.movimientosInventario}
            cantidadActual={producto.cantidad}
          />
          <MargenProveedores analisis={analisis} />
          <RendimientoProducto analisis={analisis} inventariable={producto.inventariable} />
          <ExistenciasInventario
            ficha={ficha}
            existencias={existencias}
            puedeEscribir={puedeEscribir}
            analisis={analisis}
          />
        </>
      ) : null}
      <DatosProducto producto={producto} datosFerreteria={datosFerreteria} />
      <div className="grid gap-6 lg:grid-cols-2">
        <ListasPrecios producto={producto} />
        <ArchivosAdjuntos ficha={ficha} puedeEscribir={puedeEscribir} />
      </div>
      <Contabilidad ficha={ficha} />
      <CodigosUnidades codigosBarra={codigosBarra} unidadesMedida={unidadesMedida} />
    </div>
  );
}
