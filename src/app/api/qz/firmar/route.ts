import { type NextRequest, NextResponse } from "next/server";

import { firmarMensajeQz, obtenerClavePrivadaQz } from "@/lib/pos/qz-firma";
import { createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

const LARGO_MAXIMO_SOLICITUD = 10_000;
const HEADERS_NO_STORE = { "Cache-Control": "no-store" } as const;

function responderError(status: number, error: string): NextResponse {
  return NextResponse.json({ ok: false, error }, { status, headers: HEADERS_NO_STORE });
}

/**
 * Firma mensajes del cliente local de QZ Tray con la llave privada del ERP.
 *
 * El texto `solicitud` lo genera el propio cliente JS de QZ (timestamp +
 * payload de la llamada) y debe firmarse byte a byte. Exigir sesión limita el
 * abuso: una firma válida solo tiene valor en PCs donde se provisionó el
 * certificado OXYMAT, pero no hay razón para regalarla a anónimos. La llave
 * privada jamás sale del servidor ni aparece en respuestas.
 */
export async function POST(solicitudHttp: NextRequest) {
  const clavePrivada = obtenerClavePrivadaQz();
  if (!clavePrivada) {
    return responderError(503, "La firma de impresión QZ no está configurada en este servidor.");
  }

  let cuerpo: unknown;
  try {
    cuerpo = await solicitudHttp.json();
  } catch {
    return responderError(400, "El cuerpo de la solicitud debe ser JSON válido.");
  }

  const textoPorFirmar =
    typeof cuerpo === "object" && cuerpo !== null && "solicitud" in cuerpo
      ? (cuerpo as { solicitud: unknown }).solicitud
      : null;
  if (typeof textoPorFirmar !== "string" || textoPorFirmar.trim() === "") {
    return responderError(400, "Falta el texto «solicitud» a firmar.");
  }
  if (textoPorFirmar.length > LARGO_MAXIMO_SOLICITUD) {
    return responderError(400, "El texto a firmar excede el largo máximo permitido.");
  }

  const supabase = await createClient();
  const {
    data: { user },
    error: errorAuth,
  } = await supabase.auth.getUser();
  if (errorAuth || !user) {
    return responderError(401, "Debes iniciar sesión para firmar peticiones de impresión.");
  }

  let firma: string;
  try {
    firma = firmarMensajeQz(textoPorFirmar, clavePrivada);
  } catch {
    return responderError(500, "La llave de firma QZ del servidor es inválida.");
  }

  return new NextResponse(firma, {
    headers: { ...HEADERS_NO_STORE, "Content-Type": "text/plain; charset=utf-8" },
  });
}
