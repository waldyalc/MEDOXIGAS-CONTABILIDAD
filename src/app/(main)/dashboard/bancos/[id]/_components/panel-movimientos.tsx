"use client";

import { type FormEvent, useState } from "react";

import Link from "next/link";
import { useRouter } from "next/navigation";

import { DatePicker } from "@/components/date-picker";
import { Enlace } from "@/components/enlace";
import { ChevronDown, Eye, Landmark, ListFilter, MoreVertical, Printer, RefreshCw } from "@/components/icons";
import { BarraPaginacionAlegra } from "@/components/listas/barra-paginacion";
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
import { type ParametrosLista, type ResumenPagina, TAMANOS_PAGINA, urlLista } from "@/lib/listas/parametros";
import { formatearRd } from "@/lib/reportes/dinero";

interface Props {
  cuentaId: string;
  movimientos: MovimientoBanco[];
  desde: string;
  hasta: string;
  params: ParametrosLista;
  resumen: ResumenPagina;
  tamano: number;
  puedeEscribir: boolean;
}

/** Tabla de movimientos de la ficha con barra Filtrar/Actualizar y paginación en servidor. */
export function PanelMovimientos({
  cuentaId,
  movimientos,
  desde,
  hasta,
  params,
  resumen,
  tamano,
  puedeEscribir,
}: Props) {
  const router = useRouter();
  const [fechaDesde, setFechaDesde] = useState(desde);
  const [fechaHasta, setFechaHasta] = useState(hasta);
  const hayFiltro = desde !== "" || hasta !== "";
  const base = `/dashboard/bancos/${cuentaId}`;

  function enlaceAsiento(asientoId: string): string {
    return `${urlLista(base, params, { asiento: asientoId })}#seccion-asiento`;
  }

  function hrefPagina(destino: number): string {
    return urlLista(base, params, { pagina: String(destino) });
  }

  function irPagina(destino: number) {
    if (destino === resumen.pagina) return;
    router.push(hrefPagina(destino), { scroll: false });
  }

  function cambiarTamano(nuevoTamano: number) {
    if (nuevoTamano === tamano) return;
    router.push(urlLista(base, params, { tamano: String(nuevoTamano), pagina: null }), { scroll: false });
  }

  function aplicar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    router.push(
      urlLista(base, params, {
        desde: fechaDesde || null,
        hasta: fechaHasta || null,
        pagina: null,
        asiento: null,
      }),
    );
  }

  function limpiar() {
    setFechaDesde("");
    setFechaHasta("");
    router.push(urlLista(base, params, { desde: null, hasta: null, pagina: null, asiento: null }));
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
        filas={movimientos}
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

      {resumen.total > 0 ? (
        <BarraPaginacionAlegra
          pagina={resumen.pagina}
          totalPaginas={resumen.totalPaginas}
          inicio={resumen.inicio}
          fin={resumen.fin}
          total={resumen.total}
          tamano={tamano}
          opciones={TAMANOS_PAGINA}
          onCambiarTamano={cambiarTamano}
          onIrPagina={irPagina}
          hrefPagina={hrefPagina}
          sufijoRango="movimientos"
        />
      ) : null}
    </TarjetaLista>
  );
}
