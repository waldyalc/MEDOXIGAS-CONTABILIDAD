import type { MetadatosCertificado, ParCertificadoEcf } from "./tipos";
import {
  createCipheriv,
  createDecipheriv,
  createHash,
  createSign,
  createVerify,
  generateKeyPairSync,
  randomBytes,
  scryptSync,
  X509Certificate,
} from "node:crypto";

const XMLDSIG_NS = "http://www.w3.org/2000/09/xmldsig#";
const C14N_ALGORITHM = "http://www.w3.org/TR/2001/REC-xml-c14n-20010315";
const RSA_SHA256_ALGORITHM = "http://www.w3.org/2001/04/xmldsig-more#rsa-sha256";
const ENVELOPED_ALGORITHM = "http://www.w3.org/2000/09/xmldsig#enveloped-signature";
const SHA256_ALGORITHM = "http://www.w3.org/2001/04/xmlenc#sha256";
const ALGORITMOS_DIGEST_PERMITIDOS: ReadonlyMap<string, "sha256" | "sha1"> = new Map([
  [SHA256_ALGORITHM, "sha256"],
  ["http://www.w3.org/2000/09/xmldsig#sha1", "sha1"],
]);
const ALGORITMOS_FIRMA_PERMITIDOS: ReadonlyMap<string, "RSA-SHA256" | "RSA-SHA1"> = new Map([
  [RSA_SHA256_ALGORITHM, "RSA-SHA256"],
  ["http://www.w3.org/2000/09/xmldsig#rsa-sha1", "RSA-SHA1"],
]);
const ALGORITMOS_C14N_PERMITIDOS: ReadonlyMap<string, boolean> = new Map([
  [C14N_ALGORITHM, false],
  [`${C14N_ALGORITHM}#WithComments`, false],
  ["http://www.w3.org/2001/10/xml-exc-c14n#", true],
  ["http://www.w3.org/2001/10/xml-exc-c14n#WithComments", true],
]);
const TRANSFORMS_PERMITIDOS: ReadonlySet<string> = new Set([ENVELOPED_ALGORITHM, ...ALGORITMOS_C14N_PERMITIDOS.keys()]);

export interface ResultadoFirmaXmlDsig {
  xmlFirmado: string;
  signatureValue: string;
  codigoSeguridad: string;
  digestValue: string;
}

export interface ResultadoVerificacionXmlDsig {
  valida: boolean;
  motivo?: string;
  codigoSeguridad?: string;
}

interface AtributoXml {
  nombre: string;
  valor: string;
}

interface EtiquetaInicialXml {
  nombre: string;
  atributos: AtributoXml[];
  autoCerrada: boolean;
}

const ENTIDADES_XML: Record<string, string> = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: `"`,
  apos: "'",
};

function decodificarEntidadNumerica(entidad: string, codigo: string): string {
  const esHex = codigo.startsWith("#x");
  const numero = Number.parseInt(codigo.slice(esHex ? 2 : 1), esHex ? 16 : 10);
  if (!Number.isInteger(numero) || numero < 0 || numero > 0x10ffff) return entidad;
  return String.fromCodePoint(numero);
}

function decodificarEntidadesXml(texto: string): string {
  return texto.replace(/&(amp|lt|gt|quot|apos|#\d+|#x[0-9a-fA-F]+);/g, (entidad, codigo: string) => {
    return ENTIDADES_XML[codigo] ?? decodificarEntidadNumerica(entidad, codigo);
  });
}

function escaparTextoCanonico(texto: string): string {
  return texto.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

function escaparAtributoCanonico(texto: string): string {
  return escaparTextoCanonico(texto)
    .replace(/"/g, "&quot;")
    .replace(/\t/g, "&#9;")
    .replace(/\n/g, "&#10;")
    .replace(/\r/g, "&#13;");
}

function normalizarTextoXml(texto: string): string {
  return escaparTextoCanonico(decodificarEntidadesXml(texto.replace(/\r\n/g, "\n").replace(/\r/g, "\n")));
}

function buscarFinEtiqueta(xml: string, inicio: number): number {
  let comilla: string | null = null;
  for (let indice = inicio; indice < xml.length; indice += 1) {
    const caracter = xml[indice];
    if (comilla) {
      if (caracter === comilla) comilla = null;
    } else if (caracter === `"` || caracter === "'") {
      comilla = caracter;
    } else if (caracter === ">") {
      return indice;
    }
  }
  throw new Error("XML mal formado: hay una etiqueta sin cierre");
}

function saltarEspaciosXml(texto: string, indice: number): number {
  let actual = indice;
  while (actual < texto.length && /\s/.test(texto[actual] ?? "")) actual += 1;
  return actual;
}

function leerAtributoXml(texto: string, indiceInicial: number): { atributo: AtributoXml; siguiente: number } | null {
  let indice = saltarEspaciosXml(texto, indiceInicial);
  if (indice >= texto.length) return null;
  const inicioNombre = indice;
  while (indice < texto.length && !/[\s=]/.test(texto[indice] ?? "")) indice += 1;
  const nombre = texto.slice(inicioNombre, indice);
  indice = saltarEspaciosXml(texto, indice);
  if (texto[indice] !== "=") throw new Error(`XML mal formado: el atributo ${nombre} no tiene valor`);
  indice = saltarEspaciosXml(texto, indice + 1);
  const comilla = texto[indice];
  if (comilla !== `"` && comilla !== "'")
    throw new Error(`XML mal formado: el atributo ${nombre} no está entrecomillado`);
  const inicioValor = indice + 1;
  const finValor = texto.indexOf(comilla, inicioValor);
  if (finValor === -1) throw new Error(`XML mal formado: el atributo ${nombre} no cierra su comilla`);
  return { atributo: { nombre, valor: texto.slice(inicioValor, finValor) }, siguiente: finValor + 1 };
}

function parsearEtiquetaInicial(interiorOriginal: string): EtiquetaInicialXml {
  let interior = interiorOriginal.trim();
  const autoCerrada = interior.endsWith("/");
  if (autoCerrada) interior = interior.slice(0, -1).trimEnd();
  const nombreMatch = interior.match(/^[^\s/>]+/);
  if (!nombreMatch?.[0]) throw new Error("XML mal formado: etiqueta inicial sin nombre");
  const nombre = nombreMatch[0];
  const atributos: AtributoXml[] = [];
  let indice = nombre.length;
  while (indice < interior.length) {
    const leido = leerAtributoXml(interior, indice);
    if (!leido) break;
    atributos.push(leido.atributo);
    indice = leido.siguiente;
  }
  return { nombre, atributos, autoCerrada };
}

function compararNombres(izquierda: string, derecha: string): number {
  if (izquierda < derecha) return -1;
  if (izquierda > derecha) return 1;
  return 0;
}

function compararAtributosCanonicos(izquierda: AtributoXml, derecha: AtributoXml): number {
  const izqEsNs = izquierda.nombre === "xmlns" || izquierda.nombre.startsWith("xmlns:");
  const derEsNs = derecha.nombre === "xmlns" || derecha.nombre.startsWith("xmlns:");
  if (izqEsNs !== derEsNs) return izqEsNs ? -1 : 1;
  if (izqEsNs && derEsNs) {
    if (izquierda.nombre === "xmlns") return -1;
    if (derecha.nombre === "xmlns") return 1;
  }
  return compararNombres(izquierda.nombre, derecha.nombre);
}

function canonizarEtiquetaInicial(etiqueta: EtiquetaInicialXml): string {
  const atributos = [...etiqueta.atributos].sort(compararAtributosCanonicos);
  const textoAtributos = atributos
    .map((atributo) => ` ${atributo.nombre}="${escaparAtributoCanonico(decodificarEntidadesXml(atributo.valor))}"`)
    .join("");
  return `<${etiqueta.nombre}${textoAtributos}>`;
}

function extraerNamespacesPrefijadosRaiz(xml: string): AtributoXml[] {
  const limpio = xml.replace(/^\uFEFF/, "");
  let posicion = 0;
  while (posicion < limpio.length) {
    const inicio = limpio.indexOf("<", posicion);
    if (inicio === -1) return [];
    if (limpio.startsWith("<?", inicio)) {
      posicion = saltarHasta(limpio, inicio + 2, "?>", "XML mal formado: declaración sin cierre");
      continue;
    }
    if (limpio.startsWith("<!--", inicio)) {
      posicion = saltarHasta(limpio, inicio + 4, "-->", "XML mal formado: comentario sin cierre");
      continue;
    }
    if (limpio.startsWith("<!", inicio)) {
      posicion = buscarFinEtiqueta(limpio, inicio + 2) + 1;
      continue;
    }
    const fin = buscarFinEtiqueta(limpio, inicio + 1);
    const interior = limpio.slice(inicio + 1, fin);
    if (interior.startsWith("/")) return [];
    const etiqueta = parsearEtiquetaInicial(interior);
    return etiqueta.atributos
      .filter((atributo) => atributo.nombre.startsWith("xmlns:"))
      .sort(compararAtributosCanonicos);
  }
  return [];
}

function esEtiquetaSignature(nombre: string): boolean {
  return nombre === "Signature" || nombre.endsWith(":Signature");
}

interface EstadoCanonizacionXml {
  salida: string;
  posicion: number;
  omitidas: number;
  pila: string[];
}

function agregarTextoCanonico(estado: EstadoCanonizacionXml, texto: string): void {
  if (estado.pila.length === 0 && texto.trim() === "") return;
  if (estado.omitidas === 0) estado.salida += normalizarTextoXml(texto);
}

function saltarHasta(xml: string, inicio: number, terminador: string, mensaje: string): number {
  const fin = xml.indexOf(terminador, inicio);
  if (fin === -1) throw new Error(mensaje);
  return fin + terminador.length;
}

function procesarSeccionEspecial(xml: string, inicio: number, estado: EstadoCanonizacionXml): number | null {
  if (xml.startsWith("<?", inicio))
    return saltarHasta(xml, inicio + 2, "?>", "XML mal formado: declaración sin cierre");
  if (xml.startsWith("<!--", inicio))
    return saltarHasta(xml, inicio + 4, "-->", "XML mal formado: comentario sin cierre");
  if (xml.startsWith("<![CDATA[", inicio)) {
    const fin = xml.indexOf("]]>", inicio + 9);
    if (fin === -1) throw new Error("XML mal formado: CDATA sin cierre");
    agregarTextoCanonico(estado, xml.slice(inicio + 9, fin));
    return fin + 3;
  }
  if (xml.startsWith("<!", inicio)) return buscarFinEtiqueta(xml, inicio + 2) + 1;
  return null;
}

function procesarCierreXml(estado: EstadoCanonizacionXml, interior: string): void {
  const nombre = interior.slice(1).trim().split(/\s/)[0] ?? "";
  if (estado.omitidas > 0) {
    estado.omitidas -= 1;
    return;
  }
  const esperado = estado.pila.pop();
  if (esperado !== nombre) {
    throw new Error(`XML mal formado: se cerró ${nombre} y se esperaba ${esperado ?? "ninguna etiqueta"}`);
  }
  estado.salida += `</${nombre}>`;
}

function procesarInicioXml(estado: EstadoCanonizacionXml, interior: string, omitirFirma: boolean): void {
  const etiqueta = parsearEtiquetaInicial(interior);
  if (estado.omitidas > 0) {
    if (!etiqueta.autoCerrada) estado.omitidas += 1;
    return;
  }
  if (omitirFirma && esEtiquetaSignature(etiqueta.nombre)) {
    if (!etiqueta.autoCerrada) estado.omitidas = 1;
    return;
  }
  estado.salida += canonizarEtiquetaInicial(etiqueta);
  if (etiqueta.autoCerrada) {
    estado.salida += `</${etiqueta.nombre}>`;
  } else {
    estado.pila.push(etiqueta.nombre);
  }
}

export function canonicalizarXmlBasico(xml: string, omitirFirma = false): string {
  const estado: EstadoCanonizacionXml = { salida: "", posicion: 0, omitidas: 0, pila: [] };

  while (estado.posicion < xml.length) {
    const inicioEtiqueta = xml.indexOf("<", estado.posicion);
    if (inicioEtiqueta === -1) {
      agregarTextoCanonico(estado, xml.slice(estado.posicion));
      break;
    }
    agregarTextoCanonico(estado, xml.slice(estado.posicion, inicioEtiqueta));

    const siguienteEspecial = procesarSeccionEspecial(xml, inicioEtiqueta, estado);
    if (siguienteEspecial !== null) {
      estado.posicion = siguienteEspecial;
      continue;
    }

    const finEtiqueta = buscarFinEtiqueta(xml, inicioEtiqueta + 1);
    const interior = xml.slice(inicioEtiqueta + 1, finEtiqueta);
    if (interior.startsWith("/")) {
      procesarCierreXml(estado, interior);
    } else {
      procesarInicioXml(estado, interior, omitirFirma);
    }
    estado.posicion = finEtiqueta + 1;
  }

  if (estado.omitidas !== 0) throw new Error("XML mal formado: la firma no cierra correctamente");
  if (estado.pila.length !== 0) throw new Error("XML mal formado: hay etiquetas sin cerrar");
  return estado.salida;
}

function construirSignedInfo(digestValue: string, namespacesHeredados: readonly AtributoXml[] = []): string {
  const atributosNs = [...namespacesHeredados]
    .sort(compararAtributosCanonicos)
    .map((atributo) => ` ${atributo.nombre}="${escaparAtributoCanonico(decodificarEntidadesXml(atributo.valor))}"`)
    .join("");
  return `<SignedInfo xmlns="${XMLDSIG_NS}"${atributosNs}><CanonicalizationMethod Algorithm="${C14N_ALGORITHM}"></CanonicalizationMethod><SignatureMethod Algorithm="${RSA_SHA256_ALGORITHM}"></SignatureMethod><Reference URI=""><Transforms><Transform Algorithm="${ENVELOPED_ALGORITHM}"></Transform></Transforms><DigestMethod Algorithm="${SHA256_ALGORITHM}"></DigestMethod><DigestValue>${digestValue}</DigestValue></Reference></SignedInfo>`;
}

type AlgoritmoDigestXmlDsig = "sha1" | "sha256";
type AlgoritmoFirmaXmlDsig = "RSA-SHA1" | "RSA-SHA256";

interface ElementoXmlLocal {
  nombre: string;
  atributos: AtributoXml[];
  texto: string;
  contenido: string;
}

interface DatosFirmaXmlDsigExtraidos {
  firma: ElementoXmlLocal;
  signedInfo: ElementoXmlLocal;
  signatureValue: string;
  digestEsperado: string;
  certificadoBase64Xml: string;
  algoritmoDigest: AlgoritmoDigestXmlDsig;
  algoritmoFirma: AlgoritmoFirmaXmlDsig;
  canonizacionExclusiva: boolean;
  codigoSeguridad: string;
}

type ExtraccionFirmaXmlDsig =
  | { ok: true; datos: DatosFirmaXmlDsigExtraidos; codigoSeguridad?: string }
  | { ok: false; motivo: string; codigoSeguridad?: string };

function saltarSeccionEspecialXml(xml: string, inicio: number): number | null {
  if (xml.startsWith("<?", inicio))
    return saltarHasta(xml, inicio + 2, "?>", "XML mal formado: declaración sin cierre");
  if (xml.startsWith("<!--", inicio))
    return saltarHasta(xml, inicio + 4, "-->", "XML mal formado: comentario sin cierre");
  if (xml.startsWith("<![CDATA[", inicio))
    return saltarHasta(xml, inicio + 9, "]]>", "XML mal formado: CDATA sin cierre");
  if (xml.startsWith("<!", inicio)) return buscarFinEtiqueta(xml, inicio + 2) + 1;
  return null;
}

function nombreLocalXml(nombre: string): string {
  const separador = nombre.indexOf(":");
  return separador === -1 ? nombre : nombre.slice(separador + 1);
}

function prefijoXml(nombre: string): string | null {
  const separador = nombre.indexOf(":");
  return separador === -1 ? null : nombre.slice(0, separador);
}

function nombreEtiquetaCierreXml(interior: string): string {
  return interior.slice(1).trim().split(/\s/)[0] ?? "";
}

interface PasoBusquedaCierreXml {
  fin: number;
  deltaProfundidad: number;
  cierraBuscado: boolean;
}

function analizarEtiquetaBusquedaCierre(xml: string, inicio: number, nombreBuscado: string): PasoBusquedaCierreXml {
  const fin = buscarFinEtiqueta(xml, inicio + 1);
  const interior = xml.slice(inicio + 1, fin);
  if (interior.startsWith("/")) {
    const cierraBuscado = nombreEtiquetaCierreXml(interior) === nombreBuscado;
    return { fin, deltaProfundidad: cierraBuscado ? -1 : 0, cierraBuscado };
  }
  const etiqueta = parsearEtiquetaInicial(interior);
  const abreBuscado = etiqueta.nombre === nombreBuscado && !etiqueta.autoCerrada;
  return { fin, deltaProfundidad: abreBuscado ? 1 : 0, cierraBuscado: false };
}

function encontrarCierreElementoXml(
  xml: string,
  posicionInicial: number,
  nombreBuscado: string,
): { inicioCierre: number; fin: number } | null {
  let profundidad = 1;
  let posicion = posicionInicial;
  while (posicion < xml.length) {
    const inicio = xml.indexOf("<", posicion);
    if (inicio === -1) return null;
    const especial = saltarSeccionEspecialXml(xml, inicio);
    if (especial !== null) {
      posicion = especial;
      continue;
    }
    const paso = analizarEtiquetaBusquedaCierre(xml, inicio, nombreBuscado);
    profundidad += paso.deltaProfundidad;
    if (paso.cierraBuscado && profundidad === 0) return { inicioCierre: inicio, fin: paso.fin + 1 };
    posicion = paso.fin + 1;
  }
  return null;
}

function extraerElementosXmlLocal(xml: string, nombreLocalBuscado: string): ElementoXmlLocal[] {
  const encontrados: ElementoXmlLocal[] = [];
  let posicion = 0;
  while (posicion < xml.length) {
    const inicio = xml.indexOf("<", posicion);
    if (inicio === -1) break;
    const especial = saltarSeccionEspecialXml(xml, inicio);
    if (especial !== null) {
      posicion = especial;
      continue;
    }
    const fin = buscarFinEtiqueta(xml, inicio + 1);
    const interior = xml.slice(inicio + 1, fin);
    if (interior.startsWith("/")) {
      posicion = fin + 1;
      continue;
    }
    const etiqueta = parsearEtiquetaInicial(interior);
    if (nombreLocalXml(etiqueta.nombre) !== nombreLocalBuscado) {
      posicion = fin + 1;
      continue;
    }
    if (etiqueta.autoCerrada) {
      encontrados.push({
        nombre: etiqueta.nombre,
        atributos: etiqueta.atributos,
        texto: xml.slice(inicio, fin + 1),
        contenido: "",
      });
      posicion = fin + 1;
      continue;
    }
    const cierre = encontrarCierreElementoXml(xml, fin + 1, etiqueta.nombre);
    if (!cierre) throw new Error(`XML mal formado: la etiqueta ${etiqueta.nombre} no cierra correctamente`);
    encontrados.push({
      nombre: etiqueta.nombre,
      atributos: etiqueta.atributos,
      texto: xml.slice(inicio, cierre.fin),
      contenido: xml.slice(fin + 1, cierre.inicioCierre),
    });
    posicion = cierre.fin;
  }
  return encontrados;
}

function extraerUnicoElementoXmlLocal(xml: string, nombreLocalBuscado: string): ElementoXmlLocal | null {
  const encontrados = extraerElementosXmlLocal(xml, nombreLocalBuscado);
  return encontrados.length === 1 ? (encontrados[0] ?? null) : null;
}

function valorAtributoXml(atributos: readonly AtributoXml[], nombre: string): string | null {
  const valor = atributos.find((atributo) => atributo.nombre === nombre)?.valor;
  return valor === undefined ? null : decodificarEntidadesXml(valor);
}

function base64DesdeElemento(elemento: ElementoXmlLocal | null): string | null {
  const limpio = elemento?.contenido.replace(/\s/g, "") ?? "";
  return limpio === "" ? null : limpio;
}

function algoritmoDigestXmlDsig(referenciaContenido: string): AlgoritmoDigestXmlDsig | null {
  const metodo = extraerUnicoElementoXmlLocal(referenciaContenido, "DigestMethod");
  const uri = valorAtributoXml(metodo?.atributos ?? [], "Algorithm") ?? "";
  return ALGORITMOS_DIGEST_PERMITIDOS.get(uri) ?? null;
}

function algoritmoFirmaXmlDsig(signedInfoContenido: string): AlgoritmoFirmaXmlDsig | null {
  const metodo = extraerUnicoElementoXmlLocal(signedInfoContenido, "SignatureMethod");
  const uri = valorAtributoXml(metodo?.atributos ?? [], "Algorithm") ?? "";
  return ALGORITMOS_FIRMA_PERMITIDOS.get(uri) ?? null;
}

function canonizacionExclusivaXmlDsig(signedInfoContenido: string): boolean | null {
  const metodo = extraerUnicoElementoXmlLocal(signedInfoContenido, "CanonicalizationMethod");
  const uri = valorAtributoXml(metodo?.atributos ?? [], "Algorithm") ?? "";
  return ALGORITMOS_C14N_PERMITIDOS.get(uri) ?? null;
}

function transformsEnvelopedValidos(referenciaContenido: string): boolean {
  const bloqueTransforms = extraerUnicoElementoXmlLocal(referenciaContenido, "Transforms");
  if (!bloqueTransforms) return false;
  const transforms = extraerElementosXmlLocal(bloqueTransforms.contenido, "Transform");
  if (transforms.length === 0) return false;
  let tieneEnveloped = false;
  for (const transform of transforms) {
    const uri = valorAtributoXml(transform.atributos, "Algorithm") ?? "";
    if (!TRANSFORMS_PERMITIDOS.has(uri)) return false;
    if (uri === ENVELOPED_ALGORITHM) tieneEnveloped = true;
  }
  return tieneEnveloped;
}

function extraerReferenciaFirmada(
  signedInfoContenido: string,
  codigoSeguridad: string | undefined,
):
  | { ok: true; digestEsperado: string; algoritmoDigest: AlgoritmoDigestXmlDsig }
  | { ok: false; motivo: string; codigoSeguridad?: string } {
  const referencia = extraerUnicoElementoXmlLocal(signedInfoContenido, "Reference");
  if (!referencia)
    return { ok: false, motivo: "La firma XMLDSig debe contener exactamente una referencia", codigoSeguridad };
  if (valorAtributoXml(referencia.atributos, "URI") !== "") {
    return {
      ok: false,
      motivo: "La referencia XMLDSig debe cubrir el documento completo (URI vacío)",
      codigoSeguridad,
    };
  }
  if (!transformsEnvelopedValidos(referencia.contenido)) {
    return {
      ok: false,
      motivo: "Las transformaciones XMLDSig no son válidas o no incluyen enveloped-signature",
      codigoSeguridad,
    };
  }
  const algoritmoDigest = algoritmoDigestXmlDsig(referencia.contenido);
  if (!algoritmoDigest) {
    return { ok: false, motivo: "Algoritmo de digest XMLDSig no soportado", codigoSeguridad };
  }
  const digestEsperado = base64DesdeElemento(extraerUnicoElementoXmlLocal(referencia.contenido, "DigestValue"));
  if (!digestEsperado) {
    return { ok: false, motivo: "La firma XMLDSig no contiene un DigestValue único en SignedInfo", codigoSeguridad };
  }
  return { ok: true, digestEsperado, algoritmoDigest };
}

function esAtributoNamespace(atributo: AtributoXml): boolean {
  return atributo.nombre === "xmlns" || atributo.nombre.startsWith("xmlns:");
}

function declaracionNamespaceSignedInfo(
  nombreElemento: string,
  namespacesFirma: readonly AtributoXml[],
  namespacesRaiz: readonly AtributoXml[],
): AtributoXml {
  const prefijo = prefijoXml(nombreElemento);
  const nombreAtributo = prefijo ? `xmlns:${prefijo}` : "xmlns";
  const declarada =
    namespacesFirma.find((atributo) => atributo.nombre === nombreAtributo) ??
    namespacesRaiz.find((atributo) => atributo.nombre === nombreAtributo);
  return declarada ?? { nombre: nombreAtributo, valor: XMLDSIG_NS };
}

function atributosSignedInfoConContexto(
  etiqueta: EtiquetaInicialXml,
  namespacesHeredados: readonly AtributoXml[],
  namespacesFirma: readonly AtributoXml[],
  inclusivo: boolean,
): AtributoXml[] {
  const nombresExistentes = new Set(etiqueta.atributos.map((atributo) => atributo.nombre));
  const pendientes = new Map<string, AtributoXml>();
  if (inclusivo) {
    for (const ns of namespacesHeredados) {
      if (esAtributoNamespace(ns)) pendientes.set(ns.nombre, ns);
    }
    for (const ns of namespacesFirma) {
      if (esAtributoNamespace(ns)) pendientes.set(ns.nombre, ns);
    }
  }
  const requerida = declaracionNamespaceSignedInfo(etiqueta.nombre, namespacesFirma, namespacesHeredados);
  pendientes.set(requerida.nombre, requerida);
  const atributosCombinados = [...etiqueta.atributos];
  for (const ns of pendientes.values()) {
    if (!nombresExistentes.has(ns.nombre)) atributosCombinados.push(ns);
  }
  return atributosCombinados;
}

function canonicalizarSignedInfoConContexto(
  signedInfo: string,
  namespacesHeredados: readonly AtributoXml[],
  namespacesFirma: readonly AtributoXml[],
  inclusivo: boolean,
): string {
  const inicio = signedInfo.indexOf("<");
  if (inicio === -1) return canonicalizarXmlBasico(signedInfo, false);
  const fin = buscarFinEtiqueta(signedInfo, inicio + 1);
  const etiqueta = parsearEtiquetaInicial(signedInfo.slice(inicio + 1, fin));
  const atributosCombinados = atributosSignedInfoConContexto(etiqueta, namespacesHeredados, namespacesFirma, inclusivo);
  const inicioConContexto = canonizarEtiquetaInicial({ ...etiqueta, atributos: atributosCombinados });
  return canonicalizarXmlBasico(`${inicioConContexto}${signedInfo.slice(fin + 1)}`, false);
}

function extraerCertificadoKeyInfo(firmaContenido: string): string | null {
  const keyInfo = extraerUnicoElementoXmlLocal(firmaContenido, "KeyInfo");
  if (!keyInfo) return null;
  const certificados = extraerElementosXmlLocal(keyInfo.contenido, "X509Certificate");
  return base64DesdeElemento(certificados[0] ?? null);
}

function extraerDatosFirmaXmlDsig(xml: string): ExtraccionFirmaXmlDsig {
  const firmas = extraerElementosXmlLocal(xml, "Signature");
  if (firmas.length === 0) return { ok: false, motivo: "El XML no contiene una firma XMLDSig" };
  const firma = firmas.length === 1 ? firmas[0] : null;
  if (!firma || extraerElementosXmlLocal(firma.contenido, "Signature").length > 0) {
    return { ok: false, motivo: "El XML contiene múltiples firmas XMLDSig" };
  }
  const signatureValue = base64DesdeElemento(extraerUnicoElementoXmlLocal(firma.contenido, "SignatureValue"));
  const codigoSeguridad = signatureValue?.slice(0, 6);
  const signedInfo = extraerUnicoElementoXmlLocal(firma.contenido, "SignedInfo");
  const certificadoBase64Xml = extraerCertificadoKeyInfo(firma.contenido);
  if (!signatureValue || !certificadoBase64Xml || !signedInfo) {
    return { ok: false, motivo: "La firma XMLDSig está incompleta", codigoSeguridad };
  }
  if (extraerElementosXmlLocal(firma.contenido, "DigestValue").length !== 1) {
    return {
      ok: false,
      motivo: "La firma XMLDSig contiene elementos DigestValue duplicados o fuera de SignedInfo",
      codigoSeguridad,
    };
  }
  const canonizacionExclusiva = canonizacionExclusivaXmlDsig(signedInfo.contenido);
  if (canonizacionExclusiva === null) {
    return { ok: false, motivo: "Algoritmo de canonicalización XMLDSig no soportado", codigoSeguridad };
  }
  const algoritmoFirma = algoritmoFirmaXmlDsig(signedInfo.contenido);
  if (!algoritmoFirma) {
    return { ok: false, motivo: "Algoritmo de firma XMLDSig no soportado", codigoSeguridad };
  }
  const referencia = extraerReferenciaFirmada(signedInfo.contenido, codigoSeguridad);
  if (!referencia.ok) return referencia;
  return {
    ok: true,
    codigoSeguridad,
    datos: {
      firma,
      signedInfo,
      signatureValue,
      digestEsperado: referencia.digestEsperado,
      certificadoBase64Xml,
      algoritmoDigest: referencia.algoritmoDigest,
      algoritmoFirma,
      canonizacionExclusiva,
      codigoSeguridad: codigoSeguridad ?? "",
    },
  };
}

function digestDocumentoCoincide(xml: string, digestEsperado: string, algoritmo: AlgoritmoDigestXmlDsig): boolean {
  const compacto = compactarEspaciosEntreEtiquetas(xml);
  const fuentes = compacto === xml ? [xml] : [xml, compacto];
  for (const fuente of fuentes) {
    const canonico = canonicalizarXmlBasico(fuente, true);
    const digest = createHash(algoritmo).update(canonico, "utf8").digest("base64");
    if (digest === digestEsperado) return true;
  }
  return false;
}

function variantesSignedInfoXml(signedInfo: string): string[] {
  const compacto = compactarEspaciosEntreEtiquetas(signedInfo);
  return compacto === signedInfo ? [signedInfo] : [signedInfo, compacto];
}

function canonicalizacionesSignedInfoPosibles(xml: string, datos: DatosFirmaXmlDsigExtraidos): string[] {
  const namespacesRaiz = extraerNamespacesPrefijadosRaiz(xml);
  const namespacesFirma = datos.firma.atributos.filter(esAtributoNamespace);
  const canonizaciones = new Set<string>();
  for (const fuente of variantesSignedInfoXml(datos.signedInfo.texto)) {
    canonizaciones.add(
      canonicalizarSignedInfoConContexto(fuente, namespacesRaiz, namespacesFirma, !datos.canonizacionExclusiva),
    );
  }
  return [...canonizaciones];
}

function verificarSignatureValueXmlDsig(
  certificado: X509Certificate,
  datos: DatosFirmaXmlDsigExtraidos,
  canonicalizaciones: readonly string[],
): boolean {
  for (const signedInfoCanonico of canonicalizaciones) {
    const verificador = createVerify(datos.algoritmoFirma);
    verificador.update(signedInfoCanonico, "utf8");
    verificador.end();
    if (verificador.verify(certificado.publicKey, datos.signatureValue, "base64")) return true;
  }
  return false;
}

function certificadoBase64(certificadoPem: string): string {
  const contenido = certificadoPem
    .replace(/-----BEGIN CERTIFICATE-----/g, "")
    .replace(/-----END CERTIFICATE-----/g, "")
    .replace(/\s/g, "");
  if (contenido === "") throw new Error("El certificado PEM está vacío");
  return contenido;
}

function primerCertificadoPem(certificadoPem: string): string {
  const match = certificadoPem.match(/-----BEGIN CERTIFICATE-----[\s\S]+?-----END CERTIFICATE-----/);
  return match?.[0] ?? certificadoPem;
}

function insertarAntesDeCierreRaiz(xml: string, bloque: string): string {
  const indice = xml.lastIndexOf("</");
  if (indice === -1) throw new Error("El XML no tiene una etiqueta raíz de cierre");
  return `${xml.slice(0, indice)}${bloque}${xml.slice(indice)}`;
}

function compactarEspaciosEntreEtiquetas(xml: string): string {
  const inicioRaiz = buscarInicioElementoRaiz(xml);
  if (inicioRaiz === -1) return xml;
  const prefijo = xml.slice(0, inicioRaiz);
  const cuerpo = xml.slice(inicioRaiz);
  let salida = "";
  let posicion = 0;
  while (posicion < cuerpo.length) {
    const inicio = cuerpo.indexOf("<", posicion);
    if (inicio === -1) {
      salida += cuerpo.slice(posicion);
      break;
    }
    const texto = cuerpo.slice(posicion, inicio);
    if (texto.trim() !== "") {
      salida += texto;
    }
    if (cuerpo.startsWith("<!--", inicio)) {
      const fin = saltarHasta(cuerpo, inicio + 4, "-->", "XML mal formado: comentario sin cierre");
      posicion = fin;
      continue;
    }
    if (cuerpo.startsWith("<![CDATA[", inicio)) {
      const fin = saltarHasta(cuerpo, inicio + 9, "]]>", "XML mal formado: CDATA sin cierre");
      salida += cuerpo.slice(inicio, fin);
      posicion = fin;
      continue;
    }
    const fin = buscarFinEtiqueta(cuerpo, inicio + 1);
    salida += cuerpo.slice(inicio, fin + 1);
    posicion = fin + 1;
  }
  return `${prefijo}${salida}`;
}

function buscarInicioElementoRaiz(xml: string): number {
  let posicion = 0;
  while (posicion < xml.length) {
    const inicio = xml.indexOf("<", posicion);
    if (inicio === -1) return -1;
    if (xml.startsWith("<?", inicio)) {
      posicion = saltarHasta(xml, inicio + 2, "?>", "XML mal formado: declaración sin cierre");
      continue;
    }
    if (xml.startsWith("<!--", inicio)) {
      posicion = saltarHasta(xml, inicio + 4, "-->", "XML mal formado: comentario sin cierre");
      continue;
    }
    if (xml.startsWith("<!", inicio)) {
      posicion = buscarFinEtiqueta(xml, inicio + 2) + 1;
      continue;
    }
    return inicio;
  }
  return -1;
}

export function firmarXmlDsig(
  xmlSinFirma: string,
  clavePrivadaPem: string,
  certificadoPem: string,
): ResultadoFirmaXmlDsig {
  const xmlOriginal = xmlSinFirma.replace(/^\uFEFF/, "");
  const xmlCompacto = compactarEspaciosEntreEtiquetas(xmlOriginal);
  const canonico = canonicalizarXmlBasico(xmlCompacto, true);
  const digestValue = createHash("sha256").update(canonico, "utf8").digest("base64");
  const namespacesRaiz = extraerNamespacesPrefijadosRaiz(xmlOriginal);
  const signedInfoCanonico = construirSignedInfo(digestValue, namespacesRaiz);
  const signedInfoSerializado = construirSignedInfo(digestValue);
  const firmante = createSign("RSA-SHA256");
  firmante.update(signedInfoCanonico, "utf8");
  firmante.end();
  const signatureValue = firmante.sign(clavePrivadaPem, "base64");
  const certificado = certificadoBase64(certificadoPem);
  const bloqueFirma = `<Signature xmlns="${XMLDSIG_NS}">${signedInfoSerializado}<SignatureValue>${signatureValue}</SignatureValue><KeyInfo><X509Data><X509Certificate>${certificado}</X509Certificate></X509Data></KeyInfo></Signature>`;
  return {
    xmlFirmado: insertarAntesDeCierreRaiz(xmlOriginal, bloqueFirma),
    signatureValue,
    codigoSeguridad: signatureValue.slice(0, 6),
    digestValue,
  };
}

function certificadoEstaVigente(certificado: X509Certificate, ahora: Date): boolean {
  const validoDesde = Date.parse(certificado.validFrom);
  const validoHasta = Date.parse(certificado.validTo);
  const instante = ahora.getTime();
  return (
    Number.isFinite(validoDesde) && Number.isFinite(validoHasta) && instante >= validoDesde && instante <= validoHasta
  );
}

export function verificarFirmaXmlDsig(xmlFirmado: string, ahora = new Date()): ResultadoVerificacionXmlDsig {
  try {
    const xmlLimpio = xmlFirmado.replace(/^\uFEFF/, "");
    const extraccion = extraerDatosFirmaXmlDsig(xmlLimpio);
    if (!extraccion.ok)
      return { valida: false, motivo: extraccion.motivo, codigoSeguridad: extraccion.codigoSeguridad };
    const { datos } = extraccion;
    const codigoSeguridad = datos.codigoSeguridad;

    if (!digestDocumentoCoincide(xmlLimpio, datos.digestEsperado, datos.algoritmoDigest)) {
      return { valida: false, motivo: "El contenido del XML fue alterado después de la firma", codigoSeguridad };
    }

    const certificadoPem = `-----BEGIN CERTIFICATE-----\n${datos.certificadoBase64Xml}\n-----END CERTIFICATE-----`;
    const certificado = new X509Certificate(certificadoPem);
    if (!certificadoEstaVigente(certificado, ahora)) {
      return {
        valida: false,
        motivo: "El certificado digital de la firma está vencido o aún no es vigente",
        codigoSeguridad,
      };
    }
    const canonicalizaciones = canonicalizacionesSignedInfoPosibles(xmlLimpio, datos);
    const valida = verificarSignatureValueXmlDsig(certificado, datos, canonicalizaciones);
    return valida
      ? { valida: true, codigoSeguridad }
      : { valida: false, motivo: "La firma criptográfica no corresponde con el certificado", codigoSeguridad };
  } catch (error) {
    return { valida: false, motivo: error instanceof Error ? error.message : "No se pudo verificar la firma XMLDSig" };
  }
}

function extraerCn(nombre: string): string {
  const match = nombre.match(/(?:^|\n|,)\s*CN=([^\n,]+)/);
  return match?.[1]?.trim() ?? nombre.trim();
}

export function leerMetadatosCertificado(certificadoPem: string, ahora = new Date()): MetadatosCertificado {
  const certificado = new X509Certificate(primerCertificadoPem(certificadoPem));
  const validoDesde = new Date(certificado.validFrom);
  const validoHasta = new Date(certificado.validTo);
  const milisegundosDia = 24 * 60 * 60 * 1000;
  return {
    titular: extraerCn(certificado.subject),
    emisor: extraerCn(certificado.issuer),
    numeroSerie: certificado.serialNumber,
    validoDesde,
    validoHasta,
    vigente: ahora.getTime() >= validoDesde.getTime() && ahora.getTime() <= validoHasta.getTime(),
    diasRestantes: Math.ceil((validoHasta.getTime() - ahora.getTime()) / milisegundosDia),
    huellaSha256: certificado.fingerprint256,
  };
}

function bytesLongitud(longitud: number): Buffer {
  if (longitud < 128) return Buffer.from([longitud]);
  const bytes: number[] = [];
  let restante = longitud;
  while (restante > 0) {
    bytes.unshift(restante & 0xff);
    restante = Math.floor(restante / 256);
  }
  return Buffer.from([0x80 + bytes.length, ...bytes]);
}

function tlv(etiqueta: number, contenido: Buffer): Buffer {
  return Buffer.concat([Buffer.from([etiqueta]), bytesLongitud(contenido.length), contenido]);
}

function secuenciaDer(...partes: Buffer[]): Buffer {
  return tlv(0x30, Buffer.concat(partes));
}

function conjuntoDer(...partes: Buffer[]): Buffer {
  return tlv(0x31, Buffer.concat(partes));
}

function enteroDer(valor: number): Buffer {
  return tlv(0x02, Buffer.from([valor]));
}

function enteroBytesDer(bytes: Buffer): Buffer {
  let contenido = Buffer.from(bytes);
  while (contenido.length > 1 && contenido[0] === 0 && (contenido[1] ?? 0) < 0x80) contenido = contenido.subarray(1);
  if ((contenido[0] ?? 0) >= 0x80) contenido = Buffer.concat([Buffer.from([0]), contenido]);
  return tlv(0x02, contenido);
}

function booleanoDer(valor: boolean): Buffer {
  return tlv(0x01, Buffer.from([valor ? 0xff : 0]));
}

function nuloDer(): Buffer {
  return tlv(0x05, Buffer.alloc(0));
}

function oidDer(valor: string): Buffer {
  const partes = valor.split(".").map((parte) => Number.parseInt(parte, 10));
  const primera = partes[0];
  const segunda = partes[1];
  if (primera === undefined || segunda === undefined) throw new Error(`OID inválido: ${valor}`);
  const bytes = [40 * primera + segunda];
  for (const parte of partes.slice(2)) {
    if (!Number.isInteger(parte) || parte < 0) throw new Error(`OID inválido: ${valor}`);
    const codificado = [parte & 0x7f];
    let restante = Math.floor(parte / 128);
    while (restante > 0) {
      codificado.unshift((restante & 0x7f) | 0x80);
      restante = Math.floor(restante / 128);
    }
    bytes.push(...codificado);
  }
  return tlv(0x06, Buffer.from(bytes));
}

function algoritmoDer(oid: string): Buffer {
  return secuenciaDer(oidDer(oid), nuloDer());
}

function utf8Der(valor: string): Buffer {
  return tlv(0x0c, Buffer.from(valor, "utf8"));
}

function printableDer(valor: string): Buffer {
  return tlv(0x13, Buffer.from(valor, "ascii"));
}

function utcDer(fecha: Date): Buffer {
  const anio = String(fecha.getUTCFullYear() % 100).padStart(2, "0");
  const mes = pad(fecha.getUTCMonth() + 1);
  const dia = pad(fecha.getUTCDate());
  const hora = pad(fecha.getUTCHours());
  const minuto = pad(fecha.getUTCMinutes());
  const segundo = pad(fecha.getUTCSeconds());
  return tlv(0x17, Buffer.from(`${anio}${mes}${dia}${hora}${minuto}${segundo}Z`, "ascii"));
}

function pad(valor: number): string {
  return String(valor).padStart(2, "0");
}

function bitStringDer(contenido: Buffer, bitsSinUso = 0): Buffer {
  return tlv(0x03, Buffer.concat([Buffer.from([bitsSinUso]), contenido]));
}

function octetStringDer(contenido: Buffer): Buffer {
  return tlv(0x04, contenido);
}

function explicitoDer(numero: number, contenido: Buffer): Buffer {
  return tlv(0xa0 + numero, contenido);
}

type CodificadorTextoDer = (valor: string) => Buffer;

function nombreX509Der(entradas: Array<{ oid: string; valor: string; codificador: CodificadorTextoDer }>): Buffer {
  return secuenciaDer(
    ...entradas.map((entrada) => conjuntoDer(secuenciaDer(oidDer(entrada.oid), entrada.codificador(entrada.valor)))),
  );
}

function pemDesdeDer(der: Buffer, etiqueta: string): string {
  const base64 = der.toString("base64");
  const lineas: string[] = [];
  for (let indice = 0; indice < base64.length; indice += 64) lineas.push(base64.slice(indice, indice + 64));
  return `-----BEGIN ${etiqueta}-----\n${lineas.join("\n")}\n-----END ${etiqueta}-----\n`;
}

export function generarCertificadoPruebaAutocontenido(rnc: string, razonSocial: string): ParCertificadoEcf {
  if (!/^\d{9}(\d{2})?$/.test(rnc)) throw new Error("El RNC del certificado de prueba debe tener 9 u 11 dígitos");
  if (razonSocial.trim() === "") throw new Error("La razón social del certificado de prueba es obligatoria");

  const { privateKey, publicKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
  const spkiExportada = publicKey.export({ format: "der", type: "spki" });
  if (!Buffer.isBuffer(spkiExportada)) throw new Error("No se pudo exportar la clave pública de prueba");
  const clavePrivadaExportada = privateKey.export({ format: "pem", type: "pkcs8" });
  if (typeof clavePrivadaExportada !== "string") throw new Error("No se pudo exportar la clave privada de prueba");

  const ahora = new Date();
  const validoDesde = new Date(ahora.getTime() - 5 * 60 * 1000);
  const validoHasta = new Date(ahora.getTime() + 2 * 365 * 24 * 60 * 60 * 1000);
  const nombre = nombreX509Der([
    { oid: "2.5.4.6", valor: "DO", codificador: printableDer },
    { oid: "2.5.4.10", valor: razonSocial, codificador: utf8Der },
    { oid: "2.5.4.3", valor: razonSocial, codificador: utf8Der },
    { oid: "2.5.4.5", valor: rnc, codificador: printableDer },
  ]);
  const validez = secuenciaDer(utcDer(validoDesde), utcDer(validoHasta));
  const extensiones = explicitoDer(
    3,
    secuenciaDer(
      secuenciaDer(oidDer("2.5.29.19"), booleanoDer(true), octetStringDer(secuenciaDer())),
      secuenciaDer(oidDer("2.5.29.15"), booleanoDer(true), octetStringDer(bitStringDer(Buffer.from([0xc0]), 6))),
    ),
  );
  const tbs = secuenciaDer(
    explicitoDer(0, enteroDer(2)),
    enteroBytesDer(randomBytes(16)),
    algoritmoDer("1.2.840.113549.1.1.11"),
    nombre,
    validez,
    nombre,
    spkiExportada,
    extensiones,
  );
  const firmante = createSign("RSA-SHA256");
  firmante.update(tbs);
  firmante.end();
  const firma = firmante.sign(privateKey);
  const certificadoDer = secuenciaDer(tbs, algoritmoDer("1.2.840.113549.1.1.11"), bitStringDer(firma));
  const certificadoPem = pemDesdeDer(certificadoDer, "CERTIFICATE");
  const verificacion = new X509Certificate(certificadoPem);
  if (!verificacion.verify(verificacion.publicKey))
    throw new Error("El certificado de prueba generado no supera su propia verificación");
  return { clavePrivadaPem: clavePrivadaExportada, certificadoPem };
}

function derivarClaveAes(claveMaestra: string): Buffer {
  if (/^[0-9a-fA-F]{64}$/.test(claveMaestra)) return Buffer.from(claveMaestra, "hex");
  return scryptSync(claveMaestra, "medoxigas-ecf-aes-v1", 32);
}

export function cifrarSecretoEcf(textoPlano: string, claveMaestra: string): string {
  const clave = derivarClaveAes(claveMaestra);
  const iv = randomBytes(12);
  const cifrador = createCipheriv("aes-256-gcm", clave, iv);
  const cifrado = Buffer.concat([cifrador.update(textoPlano, "utf8"), cifrador.final()]);
  const tag = cifrador.getAuthTag();
  return `v1:${iv.toString("base64url")}:${tag.toString("base64url")}:${cifrado.toString("base64url")}`;
}

export function descifrarSecretoEcf(paquete: string, claveMaestra: string): string {
  const partes = paquete.split(":");
  if (partes.length !== 4 || partes[0] !== "v1") throw new Error("El paquete cifrado no tiene el formato v1 esperado");
  const [, ivTexto, tagTexto, cifradoTexto] = partes;
  if (!ivTexto || !tagTexto || !cifradoTexto) throw new Error("El paquete cifrado está incompleto");
  try {
    const iv = Buffer.from(ivTexto, "base64url");
    const tag = Buffer.from(tagTexto, "base64url");
    const cifrado = Buffer.from(cifradoTexto, "base64url");
    if (iv.length !== 12 || tag.length !== 16) throw new Error("El paquete cifrado tiene parámetros inválidos");
    const descifrador = createDecipheriv("aes-256-gcm", derivarClaveAes(claveMaestra), iv);
    descifrador.setAuthTag(tag);
    return Buffer.concat([descifrador.update(cifrado), descifrador.final()]).toString("utf8");
  } catch {
    throw new Error("No se pudo descifrar el secreto e-CF: clave incorrecta o paquete alterado");
  }
}
