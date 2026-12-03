import { type NextRequest, NextResponse } from "next/server";

import { createServerClient } from "@supabase/ssr";

import type { Database } from "./types";

function conCookies(desde: NextResponse, hacia: NextResponse) {
  for (const cookie of desde.cookies.getAll()) {
    hacia.cookies.set(cookie);
  }
  return hacia;
}

// La DGII exige que los servicios del receptor e-CF "no sean sensibles a
// mayúsculas o minúsculas" (Descripción Técnica Emisores Electrónicos,
// reglas generales como receptor). Sus propios servicios usan rutas con
// mayúsculas (/fe/Autenticacion/api/ValidacionCertificado), así que el
// arnés de certificación puede llamar con cualquier capitalización.
const PATRON_RECEPTOR_ECF =
  /^(\/api\/ecf\/\d{9}(?:\d{2})?)\/fe\/(autenticacion\/api\/(?:semilla|validacioncertificado)|(?:recepcion|aprobacioncomercial)\/api\/ecf)\/?$/i;

/**
 * Si la ruta es un endpoint del receptor e-CF (sin importar mayúsculas),
 * devuelve su forma canónica en minúsculas; si no, devuelve null.
 */
export function canonizarRutaReceptorEcf(ruta: string): string | null {
  const coincidencia = PATRON_RECEPTOR_ECF.exec(ruta);
  if (!coincidencia) return null;
  const base = coincidencia[1];
  const sufijo = coincidencia[2];
  if (base === undefined || sufijo === undefined) return null;
  return `${base}/fe/${sufijo}`.toLowerCase();
}

export async function updateSession(request: NextRequest) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const ruta = request.nextUrl.pathname;
  const esLogin = ruta.startsWith("/login");
  const esCallback = ruta === "/auth/callback";
  const esIcono = /^\/(?:apple-)?icon(?:-[A-Za-z0-9]+|\/[^/]+)?$/.test(ruta);
  // El certificado digital de QZ es información pública por diseño: el propio
  // QZ Tray espera descargarlo vía AJAX sin sesión. Firmar sí exige sesión.
  // Lo mismo aplica a los artefactos de provisioning de la caja (override.crt
  // y su instalador): se descargan en PCs que aún no tienen sesión del ERP.
  const esQzCertificado = ruta === "/api/qz/certificado";
  const esQzCaja = ruta.startsWith("/qz-caja/");
  const rutaReceptorEcf = canonizarRutaReceptorEcf(ruta);
  const esReceptorEcf = rutaReceptorEcf !== null;
  const esPublica = esLogin || esCallback || esIcono || esReceptorEcf || esQzCertificado || esQzCaja;

  if (esIcono) return NextResponse.next({ request });
  if (esReceptorEcf) {
    if (rutaReceptorEcf === ruta) return NextResponse.next({ request });
    const destino = request.nextUrl.clone();
    destino.pathname = rutaReceptorEcf;
    return NextResponse.rewrite(destino);
  }

  if (!url || !key) {
    if (esPublica) return NextResponse.next({ request });
    const destino = request.nextUrl.clone();
    destino.pathname = "/login";
    destino.searchParams.set("aviso", "config");
    return NextResponse.redirect(destino);
  }

  let supabaseResponse = NextResponse.next({ request });

  const supabase = createServerClient<Database>(url, key, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet) {
        for (const { name, value } of cookiesToSet) {
          request.cookies.set(name, value);
        }
        supabaseResponse = NextResponse.next({ request });
        for (const { name, value, options } of cookiesToSet) {
          supabaseResponse.cookies.set(name, value, options);
        }
      },
    },
  });

  // getClaims verifica la firma del JWT contra el JWKS en caché. Con claves
  // asimétricas no hace red; con HS256 cae a getUser(), igual que antes.
  const { data } = await supabase.auth.getClaims();
  const autenticado = Boolean(data?.claims.sub);

  if (!autenticado && !esPublica) {
    const destino = request.nextUrl.clone();
    destino.pathname = "/login";
    return conCookies(supabaseResponse, NextResponse.redirect(destino));
  }

  if (autenticado && esLogin) {
    const destino = request.nextUrl.clone();
    destino.pathname = "/dashboard";
    destino.search = "";
    return conCookies(supabaseResponse, NextResponse.redirect(destino));
  }

  return supabaseResponse;
}
