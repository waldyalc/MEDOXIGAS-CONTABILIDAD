import type { ContactoResumen } from "@/lib/facturacion/tipos";

export function fusionarContactosPOS(
  principales: readonly ContactoResumen[],
  adicionales: readonly ContactoResumen[],
): ContactoResumen[] {
  const porId = new Map<string, ContactoResumen>();

  for (const contacto of principales) {
    porId.set(contacto.id, contacto);
  }
  for (const contacto of adicionales) {
    if (!porId.has(contacto.id)) porId.set(contacto.id, contacto);
  }

  return [...porId.values()];
}
