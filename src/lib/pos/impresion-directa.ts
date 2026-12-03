/**
 * Impresión directa del POS mediante QZ Tray.
 *
 * Este módulo prepara y envía HTML/pixel al cliente local de QZ Tray. No
 * imprime por sí mismo en SSR ni instala software en la caja. Si el servidor
 * tiene configurada la llave de firma (`QZ_PRIVATE_KEY_B64`), las peticiones
 * viajan firmadas con el certificado OXYMAT y QZ puede suprimir sus diálogos;
 * si no, cae a modo anónimo con los diálogos visibles. Todo el modelo está
 * documentado en `docs/investigaciones/qz-tray-pos.md`.
 */

export type CopiasImpresionDirecta = 1 | 2;

export type ResultadoImpresionDirecta =
  | { estado: "enviada"; impresora: string; trabajos: number }
  | { estado: "no-disponible"; motivo: string }
  | { estado: "error"; mensaje: string };

export interface EntradaImpresionDirecta {
  elemento: HTMLElement;
  copias: CopiasImpresionDirecta;
  titulo: string;
  anchoMm: 80 | 57;
}

export type ResultadoDiagnosticoImpresionDirecta =
  | { estado: "disponible"; impresora: string }
  | { estado: "no-disponible"; motivo: string };

export interface DependenciasImpresionDirecta {
  /** Inyección para pruebas; en producción usa `await import("qz-tray")`. */
  cargarQz?: () => Promise<unknown>;
  /** Inyección para pruebas; en producción espera con `setTimeout`. */
  esperar?: (milisegundos: number) => Promise<void>;
  /** `undefined` usa `window.localStorage` si existe; `null` desactiva la preferencia. */
  almacen?: Pick<Storage, "getItem"> | null;
  /** Inyección para pruebas; en producción usa el `fetch` global del navegador. */
  fetcher?: typeof fetch;
}

export const CLAVE_IMPRESORA_IMPRESION_DIRECTA = "oxymat-pos:impresion-directa:impresora";
export const ESPERA_ENTRE_COPIAS_MS = 1000;

const ALTURA_INICIAL_PAPEL_MM = 250;

const CONEXIONES_QZ_EN_CURSO = new WeakMap<object, Promise<void> | undefined>();

type QzTray = typeof import("qz-tray");

type ResultadoConexionQz = { estado: "conectado"; qz: QzTray } | { estado: "no-disponible"; motivo: string };

type ResultadoImpresora = { estado: "ok"; impresora: string } | { estado: "no-disponible"; motivo: string };

/** Lee la impresora preferida de esta caja sin romper si el navegador bloquea localStorage. */
export function leerImpresoraImpresionDirecta(almacen: Pick<Storage, "getItem"> | null | undefined): string | null {
  try {
    const valor = almacen?.getItem(CLAVE_IMPRESORA_IMPRESION_DIRECTA)?.trim();
    return valor ? valor : null;
  } catch {
    return null;
  }
}

/** Guarda o limpia la preferencia local. No crea UI ni persistencia servidor. */
export function guardarImpresoraImpresionDirecta(
  almacen: Pick<Storage, "setItem" | "removeItem"> | null | undefined,
  impresora: string,
): void {
  try {
    const limpia = impresora.trim();
    if (limpia) {
      almacen?.setItem(CLAVE_IMPRESORA_IMPRESION_DIRECTA, limpia);
    } else {
      almacen?.removeItem(CLAVE_IMPRESORA_IMPRESION_DIRECTA);
    }
  } catch {
    // Modo privado o cuota llena: se sigue usando la impresora predeterminada.
  }
}

/**
 * Serializa el ticket ya renderizado a un documento HTML autocontenido.
 *
 * QZ renderiza este HTML en su WebKit embebido, fuera del documento actual;
 * por eso se copian los estilos computados relevantes como estilos inline y se
 * convierten las URLs de imágenes a absolutas.
 */
export function serializarTicketImpresionDirecta(input: {
  elemento: HTMLElement;
  titulo: string;
  anchoMm: 80 | 57;
}): string {
  const clon = input.elemento.cloneNode(true) as HTMLElement;
  copiarEstilosComputados(input.elemento, clon);
  expandirDisplayContents(clon);
  limpiarClonParaImpresion(clon);
  convertirImagenesAAbsolutas(clon, input.elemento.ownerDocument.baseURI);

  const css = [
    `@page { size: ${input.anchoMm}mm ${ALTURA_INICIAL_PAPEL_MM}mm; margin: 0; }`,
    `html, body { margin: 0; padding: 0; width: ${input.anchoMm}mm; }`,
    "*, *::before, *::after { box-sizing: border-box; }",
    "img { max-width: 100%; }",
  ].join("\n");

  return [
    "<!doctype html>",
    '<html lang="es">',
    "<head>",
    '<meta charset="utf-8">',
    `<title>${escaparHtml(input.titulo)}</title>`,
    `<style>${css}</style>`,
    "</head>",
    `<body>${clon.outerHTML}</body>`,
    "</html>",
  ].join("");
}

/** Diagnóstico tipificado para que la integración UI pueda mostrar disponibilidad sin imprimir. */
export async function diagnosticarImpresionDirecta(): Promise<ResultadoDiagnosticoImpresionDirecta> {
  return diagnosticarImpresionDirectaConDependencias({});
}

/** Variante inyectable para pruebas; la integración UI debe usar `diagnosticarImpresionDirecta()`. */
export async function diagnosticarImpresionDirectaConDependencias(
  dependencias: DependenciasImpresionDirecta,
): Promise<ResultadoDiagnosticoImpresionDirecta> {
  const conexion = await conectarQz(dependencias);
  if (conexion.estado === "no-disponible") return conexion;

  const impresora = await resolverImpresora(conexion.qz, almacenDe(dependencias));
  if (impresora.estado === "no-disponible") return impresora;

  return { estado: "disponible", impresora: impresora.impresora };
}

/**
 * Envía el ticket renderizado a QZ Tray.
 *
 * La promesa de QZ se cumple cuando el trabajo fue enviado a la cola de
 * impresión, no cuando la térmica terminó físicamente. Nunca bloquea la venta:
 * los fallos se devuelven tipificados para que la UI decida cómo mostrarlos.
 */
export async function imprimirTicketDirecto(input: EntradaImpresionDirecta): Promise<ResultadoImpresionDirecta> {
  return imprimirTicketDirectoConDependencias(input, {});
}

/** Variante inyectable para pruebas; la integración UI debe usar `imprimirTicketDirecto()`. */
export async function imprimirTicketDirectoConDependencias(
  input: EntradaImpresionDirecta,
  dependencias: DependenciasImpresionDirecta,
): Promise<ResultadoImpresionDirecta> {
  try {
    const conexion = await conectarQz(dependencias);
    if (conexion.estado === "no-disponible") return conexion;

    const impresora = await resolverImpresora(conexion.qz, almacenDe(dependencias));
    if (impresora.estado === "no-disponible") return impresora;

    const html = serializarTicketImpresionDirecta(input);
    const config = conexion.qz.configs.create(impresora.impresora, {
      size: { width: input.anchoMm, height: ALTURA_INICIAL_PAPEL_MM },
      units: "mm",
      margins: 0,
      colorType: "grayscale",
      scaleContent: false,
      jobName: input.titulo,
    });
    const datos = [{ type: "pixel" as const, format: "html" as const, flavor: "plain" as const, data: html }];
    const esperar = dependencias.esperar ?? esperarReal;

    let trabajos = 0;
    for (let copia = 1; copia <= input.copias; copia += 1) {
      try {
        await conexion.qz.print(config, datos);
        trabajos += 1;
      } catch (error) {
        const avisoParcial = trabajos > 0 ? `Se enviaron ${trabajos} de ${input.copias} copias antes del fallo. ` : "";
        return {
          estado: "error",
          mensaje: `${avisoParcial}No se pudo enviar «${input.titulo}» a la impresora «${impresora.impresora}»: ${describirError(error)}`,
        };
      }

      if (copia < input.copias) await esperar(ESPERA_ENTRE_COPIAS_MS);
    }

    return { estado: "enviada", impresora: impresora.impresora, trabajos };
  } catch (error) {
    return {
      estado: "error",
      mensaje: `No se pudo preparar la impresión directa del ticket: ${describirError(error)}`,
    };
  }
}

async function cargarQzDinamico(): Promise<unknown> {
  return import("qz-tray");
}

async function conectarQz(dependencias: DependenciasImpresionDirecta): Promise<ResultadoConexionQz> {
  if (typeof window === "undefined" || typeof document === "undefined") {
    return { estado: "no-disponible", motivo: "La impresión directa solo está disponible en el navegador." };
  }

  const cargarQz = dependencias.cargarQz ?? cargarQzDinamico;
  let modulo: unknown;
  try {
    modulo = await cargarQz();
  } catch (error) {
    return {
      estado: "no-disponible",
      motivo: `No se pudo cargar el cliente de QZ Tray: ${describirError(error)}`,
    };
  }

  const qz = extraerQzTray(modulo);
  if (!qz) {
    return {
      estado: "no-disponible",
      motivo: "El cliente de QZ Tray cargó en un formato incompatible con esta versión del POS.",
    };
  }

  await configurarFirmaQzSiDisponible(qz, dependencias.fetcher ?? fetch);

  try {
    await asegurarConexionQz(qz);
    if (!qz.websocket.isActive()) throw new Error("la conexión con QZ Tray no quedó activa");
  } catch (error) {
    const detalle = describirError(error);
    const pistaRedLocal = /unable to establish connection|local network access/i.test(detalle)
      ? " Si QZ Tray ya está abierto, en Chrome/Edge abre Configuración del sitio y permite «Apps en este dispositivo» o «Acceso a la red local» para este origen; luego recarga la página."
      : "";
    return {
      estado: "no-disponible",
      motivo: `QZ Tray no responde en esta PC. Ábrelo e inténtalo de nuevo: ${detalle}.${pistaRedLocal}`,
    };
  }

  return { estado: "conectado", qz };
}

/**
 * Configura la firma digital de QZ si este servidor la tiene habilitada.
 *
 * El certificado se presenta una sola vez por conexión websocket, por eso el
 * cableado solo corre cuando la conexión todavía no existe. Si el endpoint no
 * responde, no está configurado o el cliente de QZ no trae `security`, se sigue
 * en modo anónimo (los diálogos de QZ aparecen, pero la venta jamás se bloquea).
 * Nunca lanza excepciones.
 */
async function configurarFirmaQzSiDisponible(qz: QzTray, fetcher: typeof fetch): Promise<void> {
  if (qz.websocket.isActive()) return;

  try {
    const respuesta = await fetcher("/api/qz/certificado", { cache: "no-store" });
    if (!respuesta.ok) return;

    const certificado = (await respuesta.text()).trim();
    if (!certificado.includes("-----BEGIN CERTIFICATE-----")) return;

    qz.security.setCertificatePromise(() => Promise.resolve(certificado));
    qz.security.setSignatureAlgorithm("SHA512");
    qz.security.setSignaturePromise((textoPorFirmar) => firmarEnServidorQz(fetcher, textoPorFirmar));
  } catch {
    // Firma no disponible: modo anónimo con diálogos de QZ.
  }
}

async function firmarEnServidorQz(fetcher: typeof fetch, textoPorFirmar: string): Promise<string> {
  const respuesta = await fetcher("/api/qz/firmar", {
    method: "POST",
    cache: "no-store",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ solicitud: textoPorFirmar }),
  });
  if (!respuesta.ok) {
    throw new Error(`el servidor no pudo firmar la petición de impresión (HTTP ${respuesta.status})`);
  }
  return respuesta.text();
}

async function asegurarConexionQz(qz: QzTray): Promise<void> {
  if (qz.websocket.isActive()) return;

  const enCurso = CONEXIONES_QZ_EN_CURSO.get(qz);
  if (enCurso !== undefined) {
    await enCurso;
    return;
  }

  const intento = Promise.resolve().then(() => qz.websocket.connect());
  CONEXIONES_QZ_EN_CURSO.set(qz, intento);
  try {
    await intento;
  } finally {
    if (CONEXIONES_QZ_EN_CURSO.get(qz) === intento) CONEXIONES_QZ_EN_CURSO.set(qz, undefined);
  }
}

async function resolverImpresora(qz: QzTray, almacen: Pick<Storage, "getItem"> | null): Promise<ResultadoImpresora> {
  let predeterminada = "";
  try {
    predeterminada = (await qz.printers.getDefault()).trim();
  } catch (error) {
    return {
      estado: "no-disponible",
      motivo: `QZ Tray está conectado, pero no se pudo leer la impresora predeterminada: ${describirError(error)}`,
    };
  }

  if (!predeterminada) {
    return {
      estado: "no-disponible",
      motivo: "QZ Tray está conectado, pero esta PC no tiene una impresora predeterminada.",
    };
  }

  const preferida = leerImpresoraImpresionDirecta(almacen);
  if (!preferida) return { estado: "ok", impresora: predeterminada };

  try {
    const encontrada = normalizarImpresoraEncontrada(await qz.printers.find(preferida), preferida);
    if (encontrada) return { estado: "ok", impresora: encontrada };
  } catch {
    // La preferencia local es opcional: si ya no existe, se cae a la predeterminada.
  }

  return { estado: "ok", impresora: predeterminada };
}

function normalizarImpresoraEncontrada(resultado: string | string[], preferida: string): string | null {
  const candidatas = (Array.isArray(resultado) ? resultado : [resultado])
    .map((nombre) => nombre.trim())
    .filter((nombre) => nombre !== "");
  const exacta = candidatas.find((nombre) => nombre === preferida);
  if (exacta) return exacta;

  const preferidaMinusculas = preferida.toLowerCase();
  const insensible = candidatas.find((nombre) => nombre.toLowerCase() === preferidaMinusculas);
  if (insensible) return insensible;

  return candidatas.length === 1 ? (candidatas[0] ?? null) : null;
}

function almacenDe(dependencias: DependenciasImpresionDirecta): Pick<Storage, "getItem"> | null {
  if (dependencias.almacen !== undefined) return dependencias.almacen;
  if (typeof window === "undefined") return null;

  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

function esperarReal(milisegundos: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, milisegundos);
  });
}

function extraerQzTray(modulo: unknown): QzTray | null {
  if (esQzTray(modulo)) return modulo;
  if (esObjeto(modulo) && esQzTray(modulo.default)) return modulo.default;
  return null;
}

function esQzTray(valor: unknown): valor is QzTray {
  if (!esObjeto(valor)) return false;
  return (
    tieneMetodos(valor.websocket, ["isActive", "connect"]) &&
    tieneMetodos(valor.printers, ["getDefault", "find"]) &&
    tieneMetodos(valor.configs, ["create"]) &&
    typeof valor.print === "function"
  );
}

function tieneMetodos(valor: unknown, metodos: readonly string[]): boolean {
  if (!esObjeto(valor)) return false;
  return metodos.every((metodo) => typeof valor[metodo] === "function");
}

function esObjeto(valor: unknown): valor is Record<string, unknown> {
  return typeof valor === "object" && valor !== null;
}

function describirError(error: unknown): string {
  if (error instanceof Error && error.message.trim() !== "") return error.message;
  if (typeof error === "string" && error.trim() !== "") return error;
  if (esObjeto(error) && typeof error.message === "string" && error.message.trim() !== "") return error.message;
  return "error desconocido";
}

function escaparHtml(texto: string): string {
  return texto
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

const PROPIEDADES_COMPUTADAS_COPIADAS = [
  "display",
  "visibility",
  "position",
  "top",
  "right",
  "bottom",
  "left",
  "z-index",
  "box-sizing",
  "width",
  "min-width",
  "max-width",
  "height",
  "min-height",
  "max-height",
  "margin-top",
  "margin-right",
  "margin-bottom",
  "margin-left",
  "padding-top",
  "padding-right",
  "padding-bottom",
  "padding-left",
  "overflow",
  "overflow-x",
  "overflow-y",
  "flex",
  "flex-direction",
  "flex-wrap",
  "flex-grow",
  "flex-shrink",
  "flex-basis",
  "justify-content",
  "align-items",
  "align-content",
  "align-self",
  "order",
  "gap",
  "row-gap",
  "column-gap",
  "grid-template-columns",
  "grid-template-rows",
  "grid-auto-flow",
  "grid-column",
  "grid-row",
  "grid-column-start",
  "grid-column-end",
  "grid-row-start",
  "grid-row-end",
  "justify-items",
  "justify-self",
  "font-family",
  "font-size",
  "font-weight",
  "font-style",
  "font-variant",
  "font-variant-numeric",
  "font-variant-ligatures",
  "font-variant-caps",
  "font-feature-settings",
  "font-stretch",
  "letter-spacing",
  "line-height",
  "color",
  "text-align",
  "text-decoration",
  "text-decoration-line",
  "text-transform",
  "text-indent",
  "text-shadow",
  "white-space",
  "word-break",
  "overflow-wrap",
  "vertical-align",
  "filter",
  "table-layout",
  "print-color-adjust",
  "-webkit-print-color-adjust",
  "background",
  "background-color",
  "background-image",
  "background-position",
  "background-size",
  "background-repeat",
  "border-top-width",
  "border-right-width",
  "border-bottom-width",
  "border-left-width",
  "border-top-style",
  "border-right-style",
  "border-bottom-style",
  "border-left-style",
  "border-top-color",
  "border-right-color",
  "border-bottom-color",
  "border-left-color",
  "border-top-left-radius",
  "border-top-right-radius",
  "border-bottom-right-radius",
  "border-bottom-left-radius",
  "border-collapse",
  "border-spacing",
  "object-fit",
  "object-position",
  "break-before",
  "break-after",
  "break-inside",
  "page-break-before",
  "page-break-after",
  "page-break-inside",
] as const;

function copiarEstilosComputados(origen: Element, destino: Element): void {
  const vista = origen.ownerDocument.defaultView;
  if (!vista) return;

  if (destino instanceof vista.HTMLElement) {
    const computado = vista.getComputedStyle(origen);
    for (const propiedad of PROPIEDADES_COMPUTADAS_COPIADAS) {
      const valor = computado.getPropertyValue(propiedad);
      if (valor) destino.style.setProperty(propiedad, valor, computado.getPropertyPriority(propiedad));
    }
  }

  const hijosOrigen = origen.children;
  const hijosDestino = destino.children;
  for (let indice = 0; indice < hijosOrigen.length; indice += 1) {
    const hijoOrigen = hijosOrigen.item(indice);
    const hijoDestino = hijosDestino.item(indice);
    if (hijoOrigen && hijoDestino) copiarEstilosComputados(hijoOrigen, hijoDestino);
  }
}

function expandirDisplayContents(clon: HTMLElement): void {
  const vista = clon.ownerDocument.defaultView;
  if (!vista) return;

  for (const elemento of Array.from(clon.querySelectorAll("*"))) {
    if (!(elemento instanceof vista.HTMLElement) || elemento.style.display !== "contents") continue;

    const padre = elemento.parentNode;
    if (!padre) continue;
    while (elemento.firstChild) padre.insertBefore(elemento.firstChild, elemento);
    elemento.remove();
  }
}

function limpiarClonParaImpresion(clon: HTMLElement): void {
  for (const nodo of Array.from(clon.querySelectorAll("script, iframe, object, embed, link, meta, base"))) {
    nodo.remove();
  }

  const elementos = [clon, ...Array.from(clon.querySelectorAll("*"))];
  for (const elemento of elementos) {
    for (const atributo of Array.from(elemento.attributes)) {
      if (atributo.name.toLowerCase().startsWith("on")) elemento.removeAttribute(atributo.name);
    }
  }
}

function convertirImagenesAAbsolutas(clon: HTMLElement, baseUri: string): void {
  const elementos = [clon, ...Array.from(clon.querySelectorAll("img"))];
  for (const elemento of elementos) {
    if (!esImagen(elemento)) continue;

    const src = elemento.getAttribute("src");
    if (src) elemento.setAttribute("src", absolutizarUrl(src, baseUri));

    const srcset = elemento.getAttribute("srcset");
    if (srcset) elemento.setAttribute("srcset", absolutizarSrcset(srcset, baseUri));
  }
}

function esImagen(elemento: Element): elemento is HTMLImageElement {
  return elemento.tagName.toLowerCase() === "img";
}

function absolutizarUrl(url: string, baseUri: string): string {
  try {
    return new URL(url, baseUri).href;
  } catch {
    return url;
  }
}

function absolutizarSrcset(srcset: string, baseUri: string): string {
  const limpio = srcset.trim();
  if (limpio.toLowerCase().startsWith("data:")) return srcset;

  return limpio
    .split(",")
    .map((candidato) => {
      const partes = candidato.trim().split(/\s+/).filter(Boolean);
      const url = partes[0];
      if (!url) return candidato.trim();
      return [absolutizarUrl(url, baseUri), ...partes.slice(1)].join(" ");
    })
    .join(", ");
}
