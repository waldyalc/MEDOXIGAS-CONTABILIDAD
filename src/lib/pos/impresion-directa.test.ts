// @vitest-environment jsdom

import { beforeEach, describe, expect, it, vi } from "vitest";

import {
  CLAVE_IMPRESORA_IMPRESION_DIRECTA,
  ESPERA_ENTRE_COPIAS_MS,
  guardarImpresoraImpresionDirecta,
  imprimirTicketDirectoConDependencias,
  leerImpresoraImpresionDirecta,
  serializarTicketImpresionDirecta,
} from "./impresion-directa";

function crearQzMock() {
  const websocket = {
    isActive: vi.fn().mockReturnValue(false),
    connect: vi.fn().mockImplementation(async () => {
      websocket.isActive.mockReturnValue(true);
    }),
  };
  return {
    websocket,
    printers: {
      getDefault: vi.fn().mockResolvedValue("Térmica predeterminada"),
      find: vi.fn().mockResolvedValue("Térmica predeterminada"),
    },
    configs: {
      create: vi.fn((impresora: string, opciones: unknown) => ({ impresora, opciones })),
    },
    print: vi.fn().mockResolvedValue(undefined),
  };
}

function dependenciasDe(qz: ReturnType<typeof crearQzMock>, almacen?: Pick<Storage, "getItem"> | null) {
  return {
    cargarQz: vi.fn().mockResolvedValue(qz),
    esperar: vi.fn().mockResolvedValue(undefined),
    almacen: almacen ?? window.localStorage,
  };
}

function crearTicket(): HTMLElement {
  document.body.innerHTML = "";
  const elemento = document.createElement("article");
  elemento.style.width = "80mm";
  elemento.innerHTML = `
    <div style="display: flex; justify-content: space-between; padding-left: 4px; border-top: 1px solid rgb(0, 0, 0); font-weight: 700; white-space: nowrap;">
      <span>Producto de prueba</span>
      <strong>RD$100.00</strong>
    </div>
    <img src="/marca/logo-oxymat.png" alt="OXYMAT" style="object-fit: contain;">
  `;
  document.body.append(elemento);
  return elemento;
}

function entrada(copias: 1 | 2 = 1) {
  return {
    elemento: crearTicket(),
    copias,
    titulo: "Venta POS 0001",
    anchoMm: 80 as const,
  };
}

function almacenLocal(inicial: Record<string, string> = {}) {
  const datos = new Map(Object.entries(inicial));
  return {
    getItem: (clave: string) => datos.get(clave) ?? null,
    setItem: (clave: string, valor: string) => {
      datos.set(clave, valor);
    },
    removeItem: (clave: string) => {
      datos.delete(clave);
    },
    datos,
  };
}

function descansar(): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, 0);
  });
}

function crearFetcherQz(opciones: { certificado?: string; firma?: string; certificadoStatus?: number } = {}) {
  const llamadas: Array<{ url: string; init?: RequestInit }> = [];
  const fetcher = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    llamadas.push({ url, init });
    if (url === "/api/qz/certificado") {
      const status = opciones.certificadoStatus ?? 200;
      const texto =
        status === 200
          ? (opciones.certificado ?? "-----BEGIN CERTIFICATE-----\nabc\n-----END CERTIFICATE-----\n")
          : "no encontrado";
      return new Response(texto, { status });
    }
    if (url === "/api/qz/firmar") {
      return new Response(opciones.firma ?? "firma-mock", { status: 200 });
    }
    return new Response("no encontrado", { status: 404 });
  }) as typeof fetch;
  return { fetcher, llamadas };
}

beforeEach(() => {
  window.localStorage.clear();
  document.body.innerHTML = "";
});

describe("impresión directa POS con QZ Tray", () => {
  it("devuelve no-disponible cuando QZ Tray no se puede conectar y no intenta imprimir", async () => {
    const qz = crearQzMock();
    qz.websocket.connect.mockRejectedValue(new Error("websocket rechazado"));

    const resultado = await imprimirTicketDirectoConDependencias(entrada(), dependenciasDe(qz));

    if (resultado.estado !== "no-disponible") throw new Error(`Resultado inesperado: ${resultado.estado}`);
    expect(resultado.motivo).toContain("QZ Tray no responde en esta PC");
    expect(resultado.motivo).toContain("websocket rechazado");
    expect(qz.print).not.toHaveBeenCalled();
  });

  it("explica el permiso de red local cuando Chrome bloquea la conexión local de QZ", async () => {
    const qz = crearQzMock();
    qz.websocket.connect.mockRejectedValue(new Error("Unable to establish connection with QZ Tray"));

    const resultado = await imprimirTicketDirectoConDependencias(entrada(), dependenciasDe(qz));

    if (resultado.estado !== "no-disponible") throw new Error(`Resultado inesperado: ${resultado.estado}`);
    expect(resultado.motivo).toContain("Apps en este dispositivo");
    expect(resultado.motivo).toContain("red local");
    expect(qz.print).not.toHaveBeenCalled();
  });

  it("devuelve no-disponible cuando no hay impresora predeterminada usable", async () => {
    const qz = crearQzMock();
    qz.printers.getDefault.mockResolvedValue(" ");

    const resultado = await imprimirTicketDirectoConDependencias(entrada(), dependenciasDe(qz));

    if (resultado.estado !== "no-disponible") throw new Error(`Resultado inesperado: ${resultado.estado}`);
    expect(resultado.motivo).toBe("QZ Tray está conectado, pero esta PC no tiene una impresora predeterminada.");
    expect(qz.print).not.toHaveBeenCalled();
  });

  it("el flujo rápido de una copia envía exactamente un trabajo a la impresora predeterminada", async () => {
    const qz = crearQzMock();

    const resultado = await imprimirTicketDirectoConDependencias(entrada(1), dependenciasDe(qz));

    expect(resultado).toEqual({ estado: "enviada", impresora: "Térmica predeterminada", trabajos: 1 });
    expect(qz.websocket.connect).toHaveBeenCalledTimes(1);
    expect(qz.print).toHaveBeenCalledTimes(1);
    expect(qz.print).toHaveBeenCalledWith(expect.anything(), [
      expect.objectContaining({
        type: "pixel",
        format: "html",
        flavor: "plain",
        data: expect.stringContaining("Producto de prueba"),
      }),
    ]);
    expect(qz.configs.create).toHaveBeenCalledWith(
      "Térmica predeterminada",
      expect.objectContaining({
        size: { width: 80, height: 250 },
        units: "mm",
        margins: 0,
        colorType: "grayscale",
        scaleContent: false,
        jobName: "Venta POS 0001",
      }),
    );
  });

  it("acepta la forma default/module.exports del dynamic import real de qz-tray", async () => {
    const qz = crearQzMock();
    const dependencias = {
      ...dependenciasDe(qz),
      cargarQz: vi.fn().mockResolvedValue({ default: qz, "module.exports": qz }),
    };

    const resultado = await imprimirTicketDirectoConDependencias(entrada(), dependencias);

    expect(resultado).toEqual({ estado: "enviada", impresora: "Térmica predeterminada", trabajos: 1 });
    expect(qz.print).toHaveBeenCalledTimes(1);
  });

  it("el flujo F9 de dos copias envía dos trabajos secuenciales con espera intermedia", async () => {
    const qz = crearQzMock();
    const eventos: string[] = [];
    const resolvers: Array<() => void> = [];
    const esperar = vi.fn().mockImplementation(async (milisegundos: number) => {
      eventos.push(`espera-${milisegundos}`);
    });
    qz.print.mockImplementation(
      () =>
        new Promise<void>((resolve) => {
          const numero = resolvers.length + 1;
          eventos.push(`inicio-${numero}`);
          resolvers.push(() => {
            eventos.push(`fin-${numero}`);
            resolve();
          });
        }),
    );

    const operacion = imprimirTicketDirectoConDependencias(entrada(2), {
      ...dependenciasDe(qz),
      esperar,
    });

    await descansar();
    expect(qz.print).toHaveBeenCalledTimes(1);
    expect(eventos).toEqual(["inicio-1"]);

    const primera = resolvers[0];
    if (!primera) throw new Error("La primera copia no quedó pendiente.");
    primera();
    await descansar();

    expect(esperar).toHaveBeenCalledWith(ESPERA_ENTRE_COPIAS_MS);
    expect(qz.print).toHaveBeenCalledTimes(2);
    expect(eventos).toEqual(["inicio-1", "fin-1", `espera-${ESPERA_ENTRE_COPIAS_MS}`, "inicio-2"]);

    const segunda = resolvers[1];
    if (!segunda) throw new Error("La segunda copia no quedó pendiente.");
    segunda();
    await expect(operacion).resolves.toEqual({ estado: "enviada", impresora: "Térmica predeterminada", trabajos: 2 });
  });

  it("comparte una sola conexión cuando dos impresiones arrancan a la vez", async () => {
    const qz = crearQzMock();
    const resolvers: Array<() => void> = [];
    qz.websocket.connect.mockImplementation(
      () =>
        new Promise<void>((resolve) => {
          resolvers.push(() => {
            qz.websocket.isActive.mockReturnValue(true);
            resolve();
          });
        }),
    );

    const primeraOperacion = imprimirTicketDirectoConDependencias(entrada(), dependenciasDe(qz));
    const segundaOperacion = imprimirTicketDirectoConDependencias(entrada(), dependenciasDe(qz));
    await descansar();

    expect(qz.websocket.connect).toHaveBeenCalledTimes(1);
    const resolver = resolvers[0];
    if (!resolver) throw new Error("La conexión compartida no quedó pendiente.");
    resolver();

    expect(await primeraOperacion).toEqual({ estado: "enviada", impresora: "Térmica predeterminada", trabajos: 1 });
    expect(await segundaOperacion).toEqual({ estado: "enviada", impresora: "Térmica predeterminada", trabajos: 1 });
    expect(qz.print).toHaveBeenCalledTimes(2);
  });

  it("usa la impresora preferida local cuando QZ confirma que existe", async () => {
    const qz = crearQzMock();
    qz.printers.find.mockResolvedValue("Térmica Caja 1");
    const almacen = almacenLocal({ [CLAVE_IMPRESORA_IMPRESION_DIRECTA]: "Térmica Caja 1" });

    const resultado = await imprimirTicketDirectoConDependencias(entrada(), dependenciasDe(qz, almacen));

    expect(resultado).toEqual({ estado: "enviada", impresora: "Térmica Caja 1", trabajos: 1 });
    expect(qz.printers.find).toHaveBeenCalledWith("Térmica Caja 1");
    expect(qz.configs.create).toHaveBeenCalledWith("Térmica Caja 1", expect.anything());
  });

  it("cae a la predeterminada cuando la impresora preferida local ya no puede usarse", async () => {
    const qz = crearQzMock();
    qz.printers.find.mockRejectedValue(new Error("impresora desconectada"));
    const almacen = almacenLocal({ [CLAVE_IMPRESORA_IMPRESION_DIRECTA]: "Térmica retirada" });

    const resultado = await imprimirTicketDirectoConDependencias(entrada(), dependenciasDe(qz, almacen));

    expect(resultado).toEqual({ estado: "enviada", impresora: "Térmica predeterminada", trabajos: 1 });
    expect(qz.configs.create).toHaveBeenCalledWith("Térmica predeterminada", expect.anything());
  });

  it("serializa un documento completo de 80 mm con contenido, estilos inline e imagen absoluta", () => {
    const html = serializarTicketImpresionDirecta({ elemento: crearTicket(), titulo: "Venta POS 0001", anchoMm: 80 });

    expect(html).toContain("<!doctype html>");
    expect(html).toContain('<meta charset="utf-8">');
    expect(html).toContain("@page { size: 80mm 250mm; margin: 0; }");
    expect(html).toContain("Producto de prueba");
    expect(html).toContain("RD$100.00");
    expect(html).toContain("display: flex");
    expect(html).toContain("justify-content: space-between");
    expect(html).toContain("font-weight: 700");
    expect(html).toContain("white-space: nowrap");
    expect(html).toContain("border-top-width: 1px");
    expect(html).toContain("object-fit: contain");

    const urlAbsoluta = new URL("/marca/logo-oxymat.png", document.baseURI).href;
    expect(html).toContain(`src="${urlAbsoluta}"`);
  });

  it("expande display:contents para que el WebKit embebido conserve los totales en grid", () => {
    const elemento = document.createElement("div");
    elemento.innerHTML = `
      <section style="display: grid; grid-template-columns: minmax(0, 1fr) auto;">
        <div style="display: contents;"><span style="font-weight: 700;">Total:</span><span>RD$100.00</span></div>
      </section>
    `;
    document.body.append(elemento);

    const html = serializarTicketImpresionDirecta({ elemento, titulo: "Venta POS 0001", anchoMm: 80 });

    expect(html).not.toContain("display: contents");
    expect(html).toContain("grid-template-columns: minmax(0, 1fr) auto");
    expect(html.indexOf("Total:")).toBeLessThan(html.indexOf("RD$100.00"));
  });

  it("un error de qz.print devuelve un resultado error visible y tipificado", async () => {
    const qz = crearQzMock();
    qz.print.mockRejectedValue(new Error("cola de impresión detenida"));

    const resultado = await imprimirTicketDirectoConDependencias(entrada(), dependenciasDe(qz));

    if (resultado.estado !== "error") throw new Error(`Resultado inesperado: ${resultado.estado}`);
    expect(resultado.mensaje).toContain("No se pudo enviar «Venta POS 0001»");
    expect(resultado.mensaje).toContain("Térmica predeterminada");
    expect(resultado.mensaje).toContain("cola de impresión detenida");
  });

  it("guarda, lee y limpia la preferencia local sin romper si el almacenamiento falla", () => {
    const almacen = almacenLocal();
    guardarImpresoraImpresionDirecta(almacen, "  Térmica Caja 2  ");
    expect(leerImpresoraImpresionDirecta(almacen)).toBe("Térmica Caja 2");
    expect(almacen.datos.get(CLAVE_IMPRESORA_IMPRESION_DIRECTA)).toBe("Térmica Caja 2");

    guardarImpresoraImpresionDirecta(almacen, " ");
    expect(leerImpresoraImpresionDirecta(almacen)).toBeNull();

    const bloqueado = {
      getItem: () => {
        throw new Error("bloqueado");
      },
      setItem: () => {
        throw new Error("bloqueado");
      },
      removeItem: () => {
        throw new Error("bloqueado");
      },
    };
    expect(leerImpresoraImpresionDirecta(bloqueado)).toBeNull();
    expect(() => guardarImpresoraImpresionDirecta(bloqueado, "Térmica")).not.toThrow();
  });

  it("cablea certificado y firma del servidor antes de conectar cuando están configurados", async () => {
    const qz = crearQzMock();
    const security = {
      setCertificatePromise: vi.fn(),
      setSignaturePromise: vi.fn(),
      setSignatureAlgorithm: vi.fn(),
    };
    const qzConSeguridad = { ...qz, security };
    const { fetcher, llamadas } = crearFetcherQz();

    const resultado = await imprimirTicketDirectoConDependencias(entrada(), {
      ...dependenciasDe(qzConSeguridad),
      fetcher,
    });

    expect(resultado.estado).toBe("enviada");
    expect(security.setCertificatePromise).toHaveBeenCalledTimes(1);
    expect(security.setSignatureAlgorithm).toHaveBeenCalledWith("SHA512");
    expect(security.setSignaturePromise).toHaveBeenCalledTimes(1);
    const probe = llamadas.find((llamada) => llamada.url === "/api/qz/certificado");
    expect(probe).toBeDefined();
    expect(probe?.init?.cache).toBe("no-store");
    expect(llamadas.findIndex((llamada) => llamada.url === "/api/qz/certificado")).toBeLessThan(
      Number.MAX_SAFE_INTEGER,
    );
  });

  it("el certificado entregado a QZ es exactamente el que sirve el endpoint", async () => {
    const qz = crearQzMock();
    const security = {
      setCertificatePromise: vi.fn(),
      setSignaturePromise: vi.fn(),
      setSignatureAlgorithm: vi.fn(),
    };
    const qzConSeguridad = { ...qz, security };
    const pemServidor = "-----BEGIN CERTIFICATE-----\nMDADMTest\n-----END CERTIFICATE-----\n";
    const { fetcher } = crearFetcherQz({ certificado: pemServidor });

    await imprimirTicketDirectoConDependencias(entrada(), { ...dependenciasDe(qzConSeguridad), fetcher });

    const handler = security.setCertificatePromise.mock.calls[0]?.[0] as (() => Promise<string>) | undefined;
    expect(handler).toBeDefined();
    if (!handler) return;
    expect(await handler()).toBe(pemServidor.trim());
  });

  it("la fábrica de firma postea el texto exacto a /api/qz/firmar y devuelve la firma base64", async () => {
    const qz = crearQzMock();
    const security = {
      setCertificatePromise: vi.fn(),
      setSignaturePromise: vi.fn(),
      setSignatureAlgorithm: vi.fn(),
    };
    const qzConSeguridad = { ...qz, security };
    const { fetcher, llamadas } = crearFetcherQz({ firma: "ZmlybWEtYmFzZTY0" });

    await imprimirTicketDirectoConDependencias(entrada(), { ...dependenciasDe(qzConSeguridad), fetcher });

    const fabrica = security.setSignaturePromise.mock.calls[0]?.[0] as ((texto: string) => Promise<string>) | undefined;
    expect(fabrica).toBeDefined();
    if (!fabrica) return;
    const firma = await fabrica("texto-por-firmar");
    expect(firma).toBe("ZmlybWEtYmFzZTY0");
    const llamada = llamadas.find((item) => item.url === "/api/qz/firmar");
    expect(llamada).toBeDefined();
    expect(llamada?.init?.method).toBe("POST");
    expect(JSON.parse(String(llamada?.init?.body))).toEqual({ solicitud: "texto-por-firmar" });
  });

  it("cae a modo anónimo sin romper la impresión si el certificado responde 404", async () => {
    const qz = crearQzMock();
    const security = {
      setCertificatePromise: vi.fn(),
      setSignaturePromise: vi.fn(),
      setSignatureAlgorithm: vi.fn(),
    };
    const qzConSeguridad = { ...qz, security };
    const { fetcher } = crearFetcherQz({ certificadoStatus: 404 });

    const resultado = await imprimirTicketDirectoConDependencias(entrada(), {
      ...dependenciasDe(qzConSeguridad),
      fetcher,
    });

    expect(resultado.estado).toBe("enviada");
    expect(security.setCertificatePromise).not.toHaveBeenCalled();
    expect(security.setSignaturePromise).not.toHaveBeenCalled();
  });

  it("cae a modo anónimo sin romper la impresión si el probe de certificado revienta", async () => {
    const qz = crearQzMock();
    const security = {
      setCertificatePromise: vi.fn(),
      setSignaturePromise: vi.fn(),
      setSignatureAlgorithm: vi.fn(),
    };
    const qzConSeguridad = { ...qz, security };
    const fetcherRoto = (async () => {
      throw new TypeError("Failed to parse URL");
    }) as typeof fetch;

    const resultado = await imprimirTicketDirectoConDependencias(entrada(), {
      ...dependenciasDe(qzConSeguridad),
      fetcher: fetcherRoto,
    });

    expect(resultado.estado).toBe("enviada");
    expect(security.setCertificatePromise).not.toHaveBeenCalled();
  });

  it("no vuelve a sondear el certificado cuando la conexión websocket ya está activa", async () => {
    const qz = crearQzMock();
    qz.websocket.isActive.mockReturnValue(true);
    const security = {
      setCertificatePromise: vi.fn(),
      setSignaturePromise: vi.fn(),
      setSignatureAlgorithm: vi.fn(),
    };
    const qzConSeguridad = { ...qz, security };
    const { fetcher, llamadas } = crearFetcherQz();

    const resultado = await imprimirTicketDirectoConDependencias(entrada(), {
      ...dependenciasDe(qzConSeguridad),
      fetcher,
    });

    expect(resultado.estado).toBe("enviada");
    expect(llamadas.some((llamada) => llamada.url === "/api/qz/certificado")).toBe(false);
  });
});
