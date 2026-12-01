export const ENV_ECF_EMISION_HABILITADA = "ECF_EMISION_HABILITADA";
export const VALOR_ECF_EMISION_ACTIVA = "ACTIVA";
export const MENSAJE_ECF_EMISION_DESHABILITADA =
  "La facturación electrónica e-CF está en pausa por candado de servidor (solo consulta UI). Ningún comprobante se enviará a la DGII hasta que Waldy habilite ECF_EMISION_HABILITADA=ACTIVA.";

export function estaEmisionEcfHabilitada(env: Readonly<Record<string, string | undefined>> = process.env): boolean {
  return env[ENV_ECF_EMISION_HABILITADA]?.trim() === VALOR_ECF_EMISION_ACTIVA;
}

export function asegurarEmisionEcfHabilitada(env: Readonly<Record<string, string | undefined>> = process.env): void {
  if (!estaEmisionEcfHabilitada(env)) throw new Error(MENSAJE_ECF_EMISION_DESHABILITADA);
}
