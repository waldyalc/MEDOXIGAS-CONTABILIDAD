import { NextResponse } from "next/server";

import { CERTIFICADO_QZ_PEM } from "@/lib/pos/qz-certificado";
import { firmaQzDisponible } from "@/lib/pos/qz-firma";

export const dynamic = "force-dynamic";

const HEADERS_CERTIFICADO = {
  "Cache-Control": "no-store",
  "Content-Type": "text/plain; charset=utf-8",
} as const;

/**
 * Entrega el certificado digital público que el navegador presenta a QZ Tray.
 *
 * Es información pública por diseño (la documentación de QZ manda servirlo
 * vía AJAX sin protección). La compuerta de seguridad real es la llave
 * privada, que jamás sale del servidor. Si la llave no está configurada en
 * este entorno se responde 404 para que el cliente de impresión caiga a modo
 * anónimo en vez de firmar a medias: un certificado anunciado sin firma
 * válida deja el botón «Allow» de QZ deshabilitado, peor que no firmar.
 */
export function GET() {
  if (!firmaQzDisponible()) {
    return NextResponse.json(
      { ok: false, error: "La firma de impresión QZ no está configurada en este servidor." },
      { status: 404, headers: { "Cache-Control": "no-store" } },
    );
  }

  return new NextResponse(CERTIFICADO_QZ_PEM, { headers: HEADERS_CERTIFICADO });
}
