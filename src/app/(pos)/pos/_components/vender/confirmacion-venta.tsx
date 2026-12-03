"use client";

import { useState } from "react";

import { Check, Printer } from "@/components/icons";
import { ImpresionPos } from "@/components/pos/impresion-pos";
import { TicketPos } from "@/components/pos/ticket-pos";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { formatoMoneda } from "@/lib/facturacion/formato";
import { armarTicketCotizacion, armarTicketFactura } from "@/lib/pos/impresion";
import type { CotizacionPOSResultado, PlantillaTicket, VentaPOSResultado } from "@/lib/pos/tipos";

type Trabajo =
  | { tipo: "ticket"; titulo: string; venta: VentaPOSResultado }
  | { tipo: "ticket-cotizacion"; titulo: string; cotizacion: CotizacionPOSResultado };

export function ConfirmacionVenta({
  venta,
  cotizacion,
  plantillaTicket,
  falloImpresionDirecta = null,
  onNuevaVenta,
  onVerHistorial,
  onCerrar,
}: {
  venta?: VentaPOSResultado | null;
  cotizacion?: CotizacionPOSResultado | null;
  plantillaTicket: PlantillaTicket;
  /**
   * Fallback visible del flujo rápido: la impresión directa QZ falló o no está
   * disponible. La venta ya se guardó; el cajero usa «Imprimir ticket» manual.
   */
  falloImpresionDirecta?: string | null;
  onNuevaVenta: () => void;
  onVerHistorial: (ncf: string | null) => void;
  onCerrar: () => void;
}) {
  const [trabajo, setTrabajo] = useState<Trabajo | null>(null);

  if (!venta && !cotizacion) return null;

  const total = venta?.totales.total ?? cotizacion?.totales.total ?? "0";
  const cliente = venta?.contacto.nombre ?? cotizacion?.contacto.nombre ?? "";
  const cambio = venta?.factura.cambio && Number(venta.factura.cambio) > 0 ? venta.factura.cambio : null;
  const credito = venta && Number(venta.factura.credito) > 0 ? venta.factura.credito : null;

  function imprimirTicket() {
    if (venta) {
      setTrabajo({
        tipo: "ticket",
        titulo: `factura-${venta.factura.ncf ?? venta.factura.numero}`,
        venta,
      });
      return;
    }
    if (cotizacion) {
      setTrabajo({
        tipo: "ticket-cotizacion",
        titulo: `cotizacion-${cotizacion.cotizacion.numero}`,
        cotizacion,
      });
    }
  }

  return (
    <div className="flex flex-col items-center gap-4 text-center">
      <div className="border-pos-primario text-pos-primario flex size-16 items-center justify-center rounded-full border-2">
        <Check className="size-8" strokeWidth={2.5} aria-hidden="true" />
      </div>

      <div className="flex flex-col gap-1">
        <h2 className="text-xl font-semibold">{venta ? "¡Venta completada!" : "Cotización guardada"}</h2>
        <p className="text-muted-foreground text-sm">
          {venta ? "Tu venta se guardó con éxito." : "Tu cotización se guardó con éxito."}
        </p>
        {venta ? (
          <p className="text-sm">
            <span className="font-medium">{venta.factura.ncf ?? `Factura No ${venta.factura.numero}`}</span>
            {venta.factura.ncf && venta.factura.numero > 0 ? ` · Factura No ${venta.factura.numero}` : ""}
          </p>
        ) : null}
        {cotizacion ? <p className="text-sm font-medium">{`Cotización No ${cotizacion.cotizacion.numero}`}</p> : null}
        <p className="text-muted-foreground text-sm">{cliente}</p>
      </div>

      {falloImpresionDirecta ? (
        <Alert variant="destructive" className="text-left">
          <AlertDescription>
            La venta se guardó, pero la impresión automática no se envió. Usa «Imprimir ticket». {falloImpresionDirecta}
          </AlertDescription>
        </Alert>
      ) : null}

      <div className="bg-muted/70 flex flex-col items-center gap-0.5 rounded-lg px-8 py-3">
        <span className="text-base">
          Total <span className="font-semibold tabular-nums">{formatoMoneda(total)}</span>
        </span>
        {cambio ? (
          <span className="text-sm">
            Cambio <span className="text-destructive font-semibold tabular-nums">{formatoMoneda(cambio)}</span>
          </span>
        ) : null}
        {credito ? (
          <span className="text-sm">
            Queda a crédito <span className="font-semibold tabular-nums">{formatoMoneda(credito)}</span>
          </span>
        ) : null}
      </div>

      <div className="flex w-full flex-wrap items-center justify-center gap-2">
        <Button variant="outline" className="h-11 gap-1.5" onClick={imprimirTicket}>
          <Printer aria-hidden="true" />
          Imprimir ticket
        </Button>
        <Button className="bg-pos-primario hover:bg-pos-primario-hover h-11 text-white" onClick={onNuevaVenta}>
          Nueva venta
        </Button>
      </div>

      <div className="flex items-center justify-center gap-2">
        {venta ? (
          <Button
            variant="link"
            className="text-pos-primario h-9 px-2"
            onClick={() => onVerHistorial(venta.factura.ncf)}
          >
            Ver en el historial
          </Button>
        ) : (
          <Button
            variant="link"
            className="text-pos-primario h-9 px-2"
            render={<a href="/dashboard/cotizaciones" target="_blank" rel="noreferrer" />}
          >
            Ver en Contabilidad
          </Button>
        )}
        <Button variant="ghost" className="h-9 px-2" onClick={onCerrar}>
          Cerrar
        </Button>
      </div>

      {trabajo ? (
        <ImpresionPos titulo={trabajo.titulo} ancho={plantillaTicket.ancho_mm} onCerrar={() => setTrabajo(null)}>
          {trabajo.tipo === "ticket" ? (
            <TicketPos payload={armarTicketFactura(trabajo.venta, plantillaTicket)} />
          ) : null}
          {trabajo.tipo === "ticket-cotizacion" ? (
            <TicketPos payload={armarTicketCotizacion(trabajo.cotizacion, plantillaTicket)} />
          ) : null}
        </ImpresionPos>
      ) : null}
    </div>
  );
}
