import type { PresentacionCierre } from "@/lib/pos/impresion-cierre";
import type { AnchoTicket } from "@/lib/pos/tipos";

export function TicketCierrePos({ datos, anchoMm = 80 }: { datos: PresentacionCierre; anchoMm?: AnchoTicket }) {
  function fila(etiqueta: string, monto: string) {
    return (
      <div className="cierre-fila cierre-linea">
        <span>{etiqueta}</span>
        <span className="cierre-monto">{monto}</span>
      </div>
    );
  }

  return (
    <article className={`cierre-papel cierre-papel-${anchoMm}`}>
      <style>{`
        @page cierre-pos-80 { size: 80mm 250mm; margin: 0; }
        @page cierre-pos-57 { size: 57mm 250mm; margin: 0; }
        .cierre-papel { box-sizing: border-box; width: 80mm; padding: 40.5pt 15.75pt 0; color: #000; background: #fff; font-family: Arial, "Liberation Sans", sans-serif; font-size: 7.5pt; line-height: 11.25pt; font-variant-numeric: tabular-nums; }
        .cierre-papel-80 { page: cierre-pos-80; width: 80mm; }
        .cierre-papel-57 { page: cierre-pos-57; width: 57mm; }
        .cierre-titulo { margin: 0 0 21pt; color: #6c757d; font-size: 26.25pt; font-weight: 400; line-height: 31.5pt; white-space: nowrap; }
        .cierre-papel-57 .cierre-titulo { margin-right: -4.5pt; margin-left: -4.5pt; }
        .cierre-fecha { display: flex; justify-content: space-between; margin-bottom: 9.75pt; }
        .cierre-fecha > span:last-child { text-align: right; }
        .cierre-ventas { display: flex; align-items: center; justify-content: space-between; min-height: 22.5pt; margin-bottom: 10.5pt; font-weight: 700; }
        .cierre-fila { display: flex; align-items: center; justify-content: space-between; gap: 4pt; min-height: 22.5pt; }
        .cierre-fila > span:first-child, .cierre-contado > span:first-child, .cierre-observaciones > span:last-child { min-width: 0; }
        .cierre-linea { border-bottom: .75pt solid #474747; }
        .cierre-monto { flex-shrink: 0; white-space: nowrap; }
        .cierre-movimientos { display: flex; align-items: center; justify-content: space-between; gap: 4pt; min-height: 22.5pt; font-weight: 700; }
        .cierre-contado { display: flex; align-items: center; justify-content: space-between; gap: 4pt; min-height: 28.5pt; margin-top: 2.25pt; font-size: 9pt; line-height: 13.5pt; }
        .cierre-observaciones { display: flex; align-items: flex-start; justify-content: space-between; gap: 4pt; padding-top: 8.25pt; }
        .cierre-observaciones > span:first-child { flex-shrink: 0; color: #6c757d; }
        .cierre-observaciones > span:last-child { overflow-wrap: anywhere; text-align: right; white-space: pre-wrap; }
        @media print {
          html:has(.cierre-papel), body:has(.cierre-papel) { margin: 0 !important; padding: 0 !important; }
          [data-print-root]:has(.cierre-papel-80) { width: 80mm !important; }
          [data-print-root]:has(.cierre-papel-57) { width: 57mm !important; }
          .cierre-papel { break-inside: avoid; }
        }
      `}</style>
      <h1 className="cierre-titulo">Cierre No {datos.numero}</h1>
      <div className="cierre-fecha">
        <span>Fecha</span>
        <span>
          {datos.inicio} - {datos.fin}
        </span>
      </div>
      <div className="cierre-ventas">
        <span>Total de ventas</span>
        <span className="cierre-monto">{datos.ventas}</span>
      </div>
      {fila("Base inicial", datos.base)}
      {fila("Ventas en efectivo", datos.efectivo)}
      {datos.tarjetas ? (
        <>
          {fila("Ventas por tarjeta de débito", datos.tarjetas.debito)}
          {fila("Ventas por tarjeta de crédito", datos.tarjetas.credito)}
        </>
      ) : (
        fila("Ventas con tarjeta", datos.tarjeta)
      )}
      {fila("Ventas por transferencias", datos.transferencias)}
      {fila("Devolución de dinero", datos.devoluciones)}
      {fila("Retiros en efectivo", datos.retiros)}
      <div className="cierre-movimientos">
        <span>Total de movimientos</span>
        <span className="cierre-monto">{datos.movimientos}</span>
      </div>
      <div className="cierre-contado">
        <span>Dinero en efectivo del cierre</span>
        <span className="cierre-monto">{datos.contado}</span>
      </div>
      <div className="cierre-observaciones">
        <span>Observaciones:</span>
        <span>{datos.observaciones}</span>
      </div>
    </article>
  );
}
