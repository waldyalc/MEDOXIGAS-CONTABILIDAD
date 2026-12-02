"use client";

import { type FormEvent, useState } from "react";

import Link from "next/link";
import { useRouter } from "next/navigation";

import { DatePicker } from "@/components/date-picker";
import { Enlace } from "@/components/enlace";
import { usePagina } from "@/components/ficha/ficha-ui";
import { ChevronDown, Eye, Landmark, ListFilter, MoreVertical, Printer, RefreshCw } from "@/components/icons";
import { PaginadorLocal } from "@/components/listas/paginador-local";
import { type ColumnaLista, PillEstado, TablaLista, TarjetaLista } from "@/components/listas/tabla-lista";
import { Button } from "@/components/ui/button";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Label } from "@/components/ui/label";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import type { MovimientoBanco } from "@/lib/bancos/movimientos";
import { rutaContacto } from "@/lib/enlaces";
import { formatoDia } from "@/lib/formato";
import { TAMANOS_PAGINA } from "@/lib/listas/parametros";
import { formatearRd } from "@/lib/reportes/dinero";

interface Props {
  cuentaId: string;
  movimientos: MovimientoBanco[];
  desde: string;
  hasta: string;
  puedeEscribir: boolean;
}

/** Tabla de movimientos de la ficha con barra Filtrar/Actualizar y paginación local. */
export function PanelMovimientos({ cuentaId, movimientos, desde, hasta, puedeEscribir }: Props) {
  const router = useRouter();
  const [fechaDesde, setFechaDesde] = useState(desde);
  const [fechaHasta, setFechaHasta] = useState(hasta);
  const { pagina, setPagina, porPagina, setPorPagina } = usePagina(movimientos.length, 10);
  const visibles = movimientos.slice(pagina * porPagina, (pagina + 1) * porPagina);
  const hayFiltro = desde !== "" || hasta !== "";

  function enlaceAsiento(asientoId: string): string {
    const parametros = new URLSearchParams();
    if (desde) parametros.set("desde", desde);
    if (hasta) parametros.set("hasta", hasta);
    parametros.set("asiento", asientoId);
    return `?${parametros.toString()}#seccion-asiento`;
  }

  function aplicar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    const parametros = new URLSearchParams();
    if (fechaDesde) parametros.set("desde", fechaDesde);
    if (fechaHasta) parametros.set("hasta", fechaHasta);
    const consulta = parametros.toString();
    router.push(consulta ? `?${consulta}` : "?");
  }

  function limpiar() {
    setFechaDesde("");
    setFechaHasta("");
    router.push("?");
  }

  function acciones(movimiento: MovimientoBanco) {
    const destinoAsiento = enlaceAsiento(movimiento.asientoId);
    const destinoDocumento = movimiento.documento.href ?? destinoAsiento;

    return (
      <div className="flex justify-end gap-0.5" data-no-row-click>
        <Button
          variant="ghost"
          size="icon-xs"
          nativeButton={false}
          render={<Link href={destinoDocumento} prefetch={false} aria-label="Ver documento" />}
        >
          <Eye />
        </Button>
        <Button
          variant="ghost"
          size="icon-xs"
          nativeButton={false}
          render={<Link href={destinoAsiento} prefetch={false} aria-label="Imprimir asiento" />}
        >
          <Printer />
        </Button>
        <DropdownMenu>
          <DropdownMenuTrigger
            render={<Button variant="ghost" size="icon-xs" aria-label="Más acciones del movimiento" />}
          >
            <MoreVertical />
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-48">
            {movimiento.documento.href ? (
              <DropdownMenuItem render={<Link href={movimiento.documento.href} prefetch={false} />}>
                Ver documento
              </DropdownMenuItem>
            ) : null}
            <DropdownMenuItem render={<Link href={destinoAsiento} prefetch={false} />}>
              Ver asiento #{movimiento.asientoNumero}
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    );
  }

  const columnas: readonly ColumnaLista<MovimientoBanco>[] = [
    {
      clave: "fecha",
      encabezado: "Fecha",
      truncar: false,
      celda: (movimiento) => <span className="whitespace-nowrap tabular-nums">{formatoDia(movimiento.fecha)}</span>,
    },
    {
      clave: "tercero",
      encabezado: "Tercero",
      truncar: false,
      celda: (movimiento) => {
        if (!movimiento.tercero) return null;
        return (
          <span className="flex flex-col gap-0.5 whitespace-normal">
            <Enlace href={rutaContacto(movimiento.tercero.id)}>{movimiento.tercero.nombre}</Enlace>
            {movimiento.tercero.rncCedula ? (
              <span className="text-muted-foreground text-xs tabular-nums">{movimiento.tercero.rncCedula}</span>
            ) : null}
          </span>
        );
      },
    },
    {
      clave: "conciliado",
      encabezado: "Conciliado",
      truncar: false,
      celda: (movimiento) => (movimiento.conciliado ? "Sí" : "No"),
    },
    {
      clave: "cuenta-contable",
      encabezado: "Cuenta contable",
      truncar: false,
      celda: (movimiento) => (
        <Tooltip>
          <TooltipTrigger
            render={<span className="line-clamp-2 block max-w-[340px] cursor-default whitespace-normal" />}
          >
            {movimiento.cuentaContableResumen}
          </TooltipTrigger>
          <TooltipContent className="max-w-sm whitespace-pre-line">{movimiento.cuentaContableDetalle}</TooltipContent>
        </Tooltip>
      ),
    },
    {
      clave: "estado",
      encabezado: "Estado",
      truncar: false,
      celda: (movimiento) => (movimiento.estado === "Anulado" ? <PillEstado tono="peligro">Anulado</PillEstado> : "-"),
    },
    {
      clave: "valor",
      encabezado: "Valor",
      alineacion: "derecha",
      truncar: false,
      celda: (movimiento) => {
        if (movimiento.entradaCentavos > 0) {
          return (
            <span className="font-medium text-emerald-600 tabular-nums dark:text-emerald-400">
              {formatearRd(movimiento.entradaCentavos)}
            </span>
          );
        }
        if (movimiento.salidaCentavos > 0) {
          return (
            <span className="text-destructive font-medium tabular-nums">{formatearRd(movimiento.salidaCentavos)}</span>
          );
        }
        return "—";
      },
    },
    {
      clave: "acciones",
      encabezado: "Acciones",
      alineacion: "derecha",
      className: "w-[116px]",
      truncar: false,
      celda: acciones,
    },
  ];

  return (
    <TarjetaLista data-lista="banco-movimientos">
      <Collapsible defaultOpen={hayFiltro}>
        <div className="border-border flex h-14 items-center justify-between gap-2 border-b px-4">
          <CollapsibleTrigger
            render={
              <Button variant="ghost" size="sm" className="-ml-2 gap-1.5">
                <ListFilter />
                Filtrar
                <ChevronDown className="size-3.5" />
              </Button>
            }
          />
          <Button variant="ghost" size="sm" onClick={() => router.refresh()}>
            <RefreshCw />
            Actualizar datos
          </Button>
        </div>
        <CollapsibleContent className="border-border border-b px-4 py-3">
          <form onSubmit={aplicar} className="flex flex-wrap items-end gap-3">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="banco-desde">Desde</Label>
              <DatePicker id="banco-desde" value={fechaDesde} onChange={setFechaDesde} className="w-44" />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="banco-hasta">Hasta</Label>
              <DatePicker id="banco-hasta" value={fechaHasta} onChange={setFechaHasta} className="w-44" />
            </div>
            <Button type="submit" variant="secondary">
              Filtrar
            </Button>
            <Button type="button" variant="ghost" onClick={limpiar}>
              Limpiar
            </Button>
          </form>
        </CollapsibleContent>
      </Collapsible>

      <TablaLista
        columnas={columnas}
        filas={visibles}
        claveFila={(movimiento) => movimiento.id}
        filaHref={(movimiento) => movimiento.documento.href ?? enlaceAsiento(movimiento.asientoId)}
        vacio={{
          filtrada: hayFiltro,
          icono: <Landmark className="size-14" />,
          titulo: hayFiltro ? "Sin movimientos" : "¡Crea tu primer movimiento!",
          descripcion: hayFiltro
            ? "La cuenta no tiene movimientos en el período seleccionado."
            : "Registra un pago o un ingreso para empezar a mover esta cuenta.",
          accion: puedeEscribir ? (
            <div className="flex flex-wrap justify-center gap-2">
              <Button
                variant="outline"
                render={<Link href={`/dashboard/compras/pagos/nuevo?cuenta=${cuentaId}`} prefetch={false} />}
              >
                Crear nuevo pago
              </Button>
              <Button
                variant="outline"
                render={<Link href={`/dashboard/pagos-recibidos/nuevo?cuenta=${cuentaId}`} prefetch={false} />}
              >
                Crear pago recibido
              </Button>
            </div>
          ) : undefined,
        }}
      />

      <PaginadorLocal
        total={movimientos.length}
        pagina={pagina}
        setPagina={setPagina}
        porPagina={porPagina}
        onCambiarPorPagina={setPorPagina}
        opciones={TAMANOS_PAGINA}
        etiqueta="movimientos"
      />
    </TarjetaLista>
  );
}
