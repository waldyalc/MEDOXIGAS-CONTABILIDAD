import { describe, expect, it } from "vitest";

import type { ContactoResumen } from "@/lib/facturacion/tipos";

import { fusionarContactosPOS } from "./contactos-sync";
import { readFileSync } from "node:fs";
import { join } from "node:path";

function contacto(id: string, nombre: string): ContactoResumen {
  return {
    id,
    nombre,
    rnc_cedula: null,
    direccion: null,
    telefono: null,
    lista_precio_id: null,
  };
}

describe("fusión de contactos del POS", () => {
  it("arranca con los contactos iniciales y agrega los guardados en IndexedDB sin pisarlos", () => {
    const consumidorInicial = contacto("consumidor", "Consumidor Final");
    const porDefecto = contacto("defecto", "Cliente mostrador");
    const consumidorViejo = contacto("consumidor", "Consumidor viejo");
    const offline = contacto("offline-1", "Cliente guardado");

    const fusionados = fusionarContactosPOS([consumidorInicial, porDefecto], [consumidorViejo, offline]);

    expect(fusionados).toEqual([consumidorInicial, porDefecto, offline]);
  });

  it("la sincronización en segundo plano manda en ids conocidos y preserva el offline pendiente", () => {
    const conocidoActualizado = contacto("conocido", "Cliente actualizado");
    const activoNuevo = contacto("activo", "Cliente activo");
    const conocidoViejo = contacto("conocido", "Cliente viejo");
    const pendienteOffline = contacto("temp-offline", "Cliente pendiente de subir");

    const fusionados = fusionarContactosPOS([conocidoActualizado, activoNuevo], [conocidoViejo, pendienteOffline]);

    expect(fusionados).toEqual([conocidoActualizado, activoNuevo, pendienteOffline]);
  });

  it("vender-pos hidrata IndexedDB de inmediato y dispara la acción liviana de sincronización", () => {
    const fuente = readFileSync(
      join(process.cwd(), "src", "app", "(pos)", "pos", "_components", "vender", "vender-pos.tsx"),
      "utf8",
    );

    expect(fuente).toContain('leerOffline<ContactoResumen[]>("contactos", ambito)');
    expect(fuente).toContain("obtenerContactosClientesPOS");
    expect(fuente).toContain("fusionarContactosPOS(contactosServidor, contactosRef.current)");
    expect(fuente).not.toContain('if (estadoConexion !== "offline" && navigator.onLine)');
  });
});
