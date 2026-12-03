"use client";

import { type ReactNode, useEffect, useRef, useState } from "react";

import { createPortal } from "react-dom";

import { TicketPos } from "@/components/pos/ticket-pos";
import { toast } from "@/components/ui/toast";
import type { TicketPOSPayload } from "@/lib/pos/impresion";
import {
  type CopiasImpresionDirecta,
  imprimirTicketDirecto,
  type ResultadoImpresionDirecta,
} from "@/lib/pos/impresion-directa";

/**
 * Portal único de impresión del POS. Monta el papel dentro de
 * `[data-print-root][data-print-paper]`, ajusta el título del archivo y llama
 * `window.print()`. El CSS de impresión ya oculta el resto de la aplicación.
 */
export function ImpresionPos({
  titulo,
  ancho,
  children,
  onCerrar,
}: {
  /** Título del archivo: `factura-B0200000015`, `cotizacion-12`, etc. */
  titulo: string;
  /** Ancho del ticket térmico; se omite en Carta. */
  ancho?: 80 | 57;
  children: ReactNode;
  onCerrar: () => void;
}) {
  const [montado, setMontado] = useState(false);
  const cerrar = useRef(onCerrar);
  cerrar.current = onCerrar;

  useEffect(() => {
    setMontado(true);
  }, []);

  useEffect(() => {
    if (!montado) return;

    const anterior = document.title;
    document.title = titulo;
    let cancelado = false;

    const frame = requestAnimationFrame(() => {
      if (cancelado) return;

      try {
        window.print();
      } catch {
        toast.add({
          type: "error",
          title: "No se pudo imprimir",
          description: "No se pudo imprimir. Inténtalo de nuevo.",
        });
        document.title = anterior;
        cerrar.current();
        return;
      }

      window.setTimeout(() => {
        if (cancelado) return;
        document.title = anterior;
        cerrar.current();
      }, 900);
    });

    return () => {
      cancelado = true;
      cancelAnimationFrame(frame);
      document.title = anterior;
    };
  }, [montado, titulo]);

  if (!montado) return null;

  return createPortal(
    <div data-print-root data-print-pos={ancho ? `ticket-${ancho}` : undefined}>
      <div data-print-paper>{children}</div>
    </div>,
    document.body,
  );
}

/** Trabajo de impresión directa QZ ya decidido por el flujo rápido (Enter = 1 copia, F9 = 2). */
export interface TrabajoImpresionDirectaPOS {
  id: string;
  titulo: string;
  copias: CopiasImpresionDirecta;
  anchoMm: 80 | 57;
  payload: TicketPOSPayload;
}

/**
 * Host persistente de impresión directa.
 *
 * Vive en la raíz del POS (no dentro del checkout ni de la confirmación), así
 * «Nueva venta»/cerrar nunca desmonta el ticket antes de que QZ lo serialice.
 * Cada trabajo monta su propio elemento fuera de pantalla —nunca
 * `display:none` ni `visibility:hidden`, porque la serialización copia los
 * estilos computados— y se retira solo cuando su promesa de impresión
 * resuelve. En impresión manual no contamina el papel: el CSS global oculta en
 * print todo `body > *` que no sea `[data-print-root]`.
 */
export function HostImpresionDirectaPos({
  trabajos,
  onResultado,
}: {
  trabajos: readonly TrabajoImpresionDirectaPOS[];
  onResultado: (id: string, resultado: ResultadoImpresionDirecta) => void;
}) {
  const [montado, setMontado] = useState(false);

  useEffect(() => {
    setMontado(true);
  }, []);

  if (!montado || trabajos.length === 0) return null;

  return createPortal(
    <div
      aria-hidden="true"
      data-pos-host-impresion-directa
      style={{ position: "fixed", left: "-10000px", top: 0, zIndex: -1 }}
    >
      {trabajos.map((trabajo) => (
        <ElementoTrabajoImpresionDirecta key={trabajo.id} trabajo={trabajo} onResultado={onResultado} />
      ))}
    </div>,
    document.body,
  );
}

function ElementoTrabajoImpresionDirecta({
  trabajo,
  onResultado,
}: {
  trabajo: TrabajoImpresionDirectaPOS;
  onResultado: (id: string, resultado: ResultadoImpresionDirecta) => void;
}) {
  const ref = useRef<HTMLDivElement | null>(null);
  const onResultadoRef = useRef(onResultado);
  onResultadoRef.current = onResultado;

  useEffect(() => {
    const elemento = ref.current;
    if (!elemento) return;

    let vigente = true;
    // La promesa de QZ resuelve al encolar el trabajo, no al terminar el papel;
    // nunca bloquea la venta y el elemento se mantiene montado hasta aquí.
    void imprimirTicketDirecto({
      elemento,
      copias: trabajo.copias,
      titulo: trabajo.titulo,
      anchoMm: trabajo.anchoMm,
    }).then((resultado) => {
      if (vigente) onResultadoRef.current(trabajo.id, resultado);
    });

    return () => {
      vigente = false;
    };
    // Cada trabajo se imprime una sola vez al montarse con su payload fijo.
  }, [trabajo]);

  return (
    <div ref={ref} style={{ width: `${trabajo.anchoMm}mm` }}>
      <TicketPos payload={trabajo.payload} />
    </div>
  );
}
