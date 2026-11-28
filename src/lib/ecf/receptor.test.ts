import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { POST as postAprobacionComercial } from "@/app/api/ecf/[rnc]/fe/aprobacioncomercial/api/ecf/route";
import { GET as getSemilla } from "@/app/api/ecf/[rnc]/fe/autenticacion/api/semilla/route";
import { POST as postValidacionCertificado } from "@/app/api/ecf/[rnc]/fe/autenticacion/api/validacioncertificado/route";
import { POST as postRecepcionEcf } from "@/app/api/ecf/[rnc]/fe/recepcion/api/ecf/route";

import { firmarXmlDsig, generarCertificadoPruebaAutocontenido, verificarFirmaXmlDsig } from "./firma";
import {
  emitirSemillaReceptor,
  leerXmlMultipart,
  resolverCredencialesFirmaRnc,
  resolverCredencialesFirmaRncAsync,
  validarRncRuta,
  validarSemillaFirmadaYCrearToken,
  verificarTokenReceptor,
} from "./receptor";
import type { DocumentoEcfInput, ParCertificadoEcf } from "./tipos";
import { generarXmlAcecf, generarXmlEcf } from "./xml";
import { execFileSync } from "node:child_process";
import { createHash, createSign } from "node:crypto";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const RNC_OXYMAT = "131488791";
const RNC_MEDOXIGAS = "130893489";
const RNC_EMISOR = "131999999";
const RNC_COMPRADOR_EXTERNO = "131880681";
const RNC_P12 = "131555555";
const CLAVE_P12 = "ClaveReceptor-P12-solo-vitest";
const CLAVES_ENV = [
  "ECF_TOKEN_SECRET",
  "ECF_ENCRYPTION_KEY",
  "ECF_ALLOW_TEST_SELF_SIGNED",
  `ECF_CERT_PEM_${RNC_OXYMAT}`,
  `ECF_KEY_PEM_${RNC_OXYMAT}`,
  `ECF_CERT_PEM_${RNC_MEDOXIGAS}`,
  `ECF_KEY_PEM_${RNC_MEDOXIGAS}`,
  `ECF_CERT_PEM_${RNC_P12}`,
  `ECF_KEY_PEM_${RNC_P12}`,
  `ECF_P12_BASE64_${RNC_P12}`,
  `ECF_P12_PASS_${RNC_P12}`,
];

const valoresEnv = new Map<string, string | undefined>();
const tokens = new Map<string, string>();
let certificadoOxymat: ParCertificadoEcf;
let certificadoMedoxigas: ParCertificadoEcf;
let certificadoEmisor: ParCertificadoEcf;
let certificadoP12Inicial: ParCertificadoEcf;
let certificadoP12Alterno: ParCertificadoEcf;
let p12InicialBase64 = "";
let p12AlternoBase64 = "";
let carpetaTemporalP12 = "";

function contexto(rnc: string): { params: Promise<{ rnc: string }> } {
  return { params: Promise.resolve({ rnc }) };
}

function documentoE31Exento(rncComprador: string, encf: string): DocumentoEcfInput {
  const doc = documentoE31(rncComprador, encf);
  const [linea] = doc.lineas;
  if (!linea) throw new Error("El documento de prueba debe tener una línea");
  doc.lineas = [{ ...linea, indicadorFacturacion: "4", itbisTasa: 0 }];
  doc.totales = {
    montoGravadoI1: 0,
    montoGravadoI2: 0,
    montoGravadoI3: 0,
    montoExento: 100,
    totalItbis1: 0,
    totalItbis2: 0,
    totalItbis3: 0,
    totalItbis: 0,
    montoTotal: 100,
  };
  return doc;
}

function documentoE31(rncComprador: string, encf = "E310000000001"): DocumentoEcfInput {
  return {
    emisor: {
      rnc: RNC_EMISOR,
      razonSocial: "PROVEEDOR ELECTRONICO DE PRUEBA SRL",
      direccion: "Av. Prueba No. 10",
      municipio: "010100",
      provincia: "010000",
      correo: "proveedor@example.com",
    },
    comprador: { rnc: rncComprador, razonSocial: rncComprador === RNC_OXYMAT ? "OXYMAT SRL" : "MEDOXIGAS ALC, SRL" },
    comprobante: {
      tipo: "31",
      encf,
      fechaEmision: "26-11-2026",
      fechaVencimientoSecuencia: "31-12-2027",
      tipoIngresos: "01",
      tipoPago: "2",
      indicadorMontoGravado: "0",
      fechaHoraFirma: "26-11-2026 10:00:00",
    },
    lineas: [
      {
        numeroLinea: 1,
        indicadorFacturacion: "1",
        nombreItem: "Oxigeno medicinal",
        cantidad: 1,
        unidadMedida: "43",
        precioUnitario: 100,
        descuento: 0,
        itbisTasa: 18,
        montoItem: 100,
        indicadorBienoServicio: "1",
      },
    ],
    totales: {
      montoGravadoI1: 100,
      montoGravadoI2: 0,
      montoGravadoI3: 0,
      montoExento: 0,
      totalItbis1: 18,
      totalItbis2: 0,
      totalItbis3: 0,
      totalItbis: 18,
      montoTotal: 118,
    },
  };
}

function firmarDocumento(xml: string, certificado = certificadoEmisor): string {
  return firmarXmlDsig(xml, certificado.clavePrivadaPem, certificado.certificadoPem).xmlFirmado;
}

function solicitudXml(xml: string, rnc: string, token?: string, campo = "xml", conBom = false): Request {
  const form = new FormData();
  const contenido = conBom ? `\uFEFF${xml}` : xml;
  form.append(campo, new Blob([contenido], { type: "application/xml" }), `${RNC_EMISOR}E310000000001.xml`);
  const headers = new Headers();
  if (token) headers.set("authorization", `Bearer ${token}`);
  return new Request(`https://receptor.local/api/ecf/${rnc}/fe/prueba`, { method: "POST", body: form, headers });
}

async function jsonObjeto(response: Response): Promise<Record<string, unknown>> {
  const valor: unknown = await response.json();
  if (typeof valor !== "object" || valor === null || Array.isArray(valor))
    throw new Error("La respuesta no es JSON objeto");
  return valor as Record<string, unknown>;
}

async function tokenPara(rnc: string): Promise<string> {
  const existente = tokens.get(rnc);
  if (existente) return existente;
  const semillaResponse = await getSemilla(
    new Request(`https://receptor.local/api/ecf/${rnc}/fe/autenticacion/api/semilla`),
    contexto(rnc),
  );
  expect(semillaResponse.status).toBe(200);
  expect(semillaResponse.headers.get("content-type")).toContain("application/xml");
  const semillaXml = await semillaResponse.text();
  expect(semillaXml).toContain("<SemillaModel>");
  const semillaFirmada = firmarDocumento(semillaXml);
  const validacionResponse = await postValidacionCertificado(solicitudXml(semillaFirmada, rnc), contexto(rnc));
  expect(validacionResponse.status).toBe(200);
  const cuerpo = await jsonObjeto(validacionResponse);
  expect(typeof cuerpo.token).toBe("string");
  expect(typeof cuerpo.expira).toBe("string");
  expect(typeof cuerpo.expedido).toBe("string");
  const token = cuerpo.token;
  if (typeof token !== "string") throw new Error("La validación no devolvió token");
  tokens.set(rnc, token);
  return token;
}

function certificadoBase64(pem: string): string {
  return pem
    .replace(/-----BEGIN CERTIFICATE-----/g, "")
    .replace(/-----END CERTIFICATE-----/g, "")
    .replace(/\s/g, "");
}

function documentoCanonicoCompactoPrueba(xml: string): string {
  return xml.replace(/^\uFEFF/, "").replace(/^<\?xml[\s\S]*?\?>\s*/, "");
}

function insertarAntesDeCierreRaizPrueba(xml: string, bloque: string): string {
  const indice = xml.lastIndexOf("</");
  if (indice === -1) throw new Error("El XML de prueba no tiene cierre raíz");
  return `${xml.slice(0, indice)}${bloque}${xml.slice(indice)}`;
}

function firmarXmlConPrefijoDs(xml: string, certificado = certificadoEmisor): string {
  const canonicoDocumento = documentoCanonicoCompactoPrueba(xml);
  const digestValue = createHash("sha256").update(canonicoDocumento, "utf8").digest("base64");
  const hijos = [
    '<ds:CanonicalizationMethod Algorithm="http://www.w3.org/TR/2001/REC-xml-c14n-20010315"></ds:CanonicalizationMethod>',
    '<ds:SignatureMethod Algorithm="http://www.w3.org/2001/04/xmldsig-more#rsa-sha256"></ds:SignatureMethod>',
    '<ds:Reference URI=""><ds:Transforms><ds:Transform Algorithm="http://www.w3.org/2000/09/xmldsig#enveloped-signature"></ds:Transform></ds:Transforms>' +
      '<ds:DigestMethod Algorithm="http://www.w3.org/2001/04/xmlenc#sha256"></ds:DigestMethod>' +
      `<ds:DigestValue>${digestValue}</ds:DigestValue></ds:Reference>`,
  ];
  const signedInfoCanonico = `<ds:SignedInfo xmlns:ds="http://www.w3.org/2000/09/xmldsig#">${hijos.join("")}</ds:SignedInfo>`;
  const firmante = createSign("RSA-SHA256");
  firmante.update(signedInfoCanonico, "utf8");
  firmante.end();
  const signatureValue = firmante.sign(certificado.clavePrivadaPem, "base64");
  const signedInfoSerializado = `<ds:SignedInfo>\n  ${hijos.join("\n  ")}\n</ds:SignedInfo>`;
  const bloqueFirma =
    '<ds:Signature xmlns:ds="http://www.w3.org/2000/09/xmldsig#">' +
    signedInfoSerializado +
    `<ds:SignatureValue Id="signature-value">${signatureValue}</ds:SignatureValue>` +
    `<ds:KeyInfo><ds:X509Data><ds:X509Certificate>${certificadoBase64(certificado.certificadoPem)}</ds:X509Certificate></ds:X509Data></ds:KeyInfo>` +
    "</ds:Signature>";
  return insertarAntesDeCierreRaizPrueba(xml, bloqueFirma);
}

function crearP12DesdePar(carpeta: string, nombre: string, par: ParCertificadoEcf): Buffer {
  const clave = join(carpeta, `${nombre}-key.pem`);
  const certificado = join(carpeta, `${nombre}-cert.pem`);
  const p12 = join(carpeta, `${nombre}.p12`);
  writeFileSync(clave, par.clavePrivadaPem, { mode: 0o600 });
  writeFileSync(certificado, par.certificadoPem, { mode: 0o600 });
  execFileSync(
    "openssl",
    ["pkcs12", "-export", "-out", p12, "-inkey", clave, "-in", certificado, "-passout", "env:P12_TEST_PASS"],
    { env: { ...process.env, P12_TEST_PASS: CLAVE_P12 }, stdio: "pipe" },
  );
  return readFileSync(p12);
}

function fechaHoraDgiiMs(texto: string, zona: "-04:00" | "Z"): number {
  const match = texto.match(/^(\d{2})-(\d{2})-(\d{4}) (\d{2}):(\d{2}):(\d{2})$/);
  const dia = match?.[1];
  const mes = match?.[2];
  const anio = match?.[3];
  const hora = match?.[4];
  const minuto = match?.[5];
  const segundo = match?.[6];
  if (!dia || !mes || !anio || !hora || !minuto || !segundo) throw new Error(`Fecha DGII inválida: ${texto}`);
  return Date.parse(`${anio}-${mes}-${dia}T${hora}:${minuto}:${segundo}${zona}`);
}

function extraerFechaHoraArecf(arecf: string): string {
  const fecha = arecf.match(/<FechaHoraAcuseRecibo>([^<]+)<\/FechaHoraAcuseRecibo>/)?.[1];
  if (!fecha) throw new Error("El ARECF no contiene FechaHoraAcuseRecibo");
  return fecha;
}

beforeAll(() => {
  for (const clave of CLAVES_ENV) valoresEnv.set(clave, process.env[clave]);
  certificadoOxymat = generarCertificadoPruebaAutocontenido(RNC_OXYMAT, "OXYMAT SRL");
  certificadoMedoxigas = generarCertificadoPruebaAutocontenido(RNC_MEDOXIGAS, "MEDOXIGAS ALC, SRL");
  certificadoEmisor = generarCertificadoPruebaAutocontenido(RNC_EMISOR, "PROVEEDOR ELECTRONICO DE PRUEBA SRL");
  process.env.ECF_TOKEN_SECRET = "secreto-receptor-ecf-solo-vitest";
  process.env.ECF_ALLOW_TEST_SELF_SIGNED = "false";
  process.env[`ECF_CERT_PEM_${RNC_OXYMAT}`] = certificadoOxymat.certificadoPem;
  process.env[`ECF_KEY_PEM_${RNC_OXYMAT}`] = certificadoOxymat.clavePrivadaPem;
  process.env[`ECF_CERT_PEM_${RNC_MEDOXIGAS}`] = certificadoMedoxigas.certificadoPem;
  process.env[`ECF_KEY_PEM_${RNC_MEDOXIGAS}`] = certificadoMedoxigas.clavePrivadaPem;
  certificadoP12Inicial = generarCertificadoPruebaAutocontenido(RNC_P12, "RECEPTOR P12 INICIAL SRL");
  certificadoP12Alterno = generarCertificadoPruebaAutocontenido(RNC_P12, "RECEPTOR P12 ALTERNO SRL");
  carpetaTemporalP12 = mkdtempSync(join(tmpdir(), "ecf-receptor-p12-test-"));
  p12InicialBase64 = crearP12DesdePar(carpetaTemporalP12, "inicial", certificadoP12Inicial).toString("base64");
  p12AlternoBase64 = crearP12DesdePar(carpetaTemporalP12, "alterno", certificadoP12Alterno).toString("base64");
  delete process.env[`ECF_CERT_PEM_${RNC_P12}`];
  delete process.env[`ECF_KEY_PEM_${RNC_P12}`];
});

afterAll(() => {
  for (const clave of CLAVES_ENV) {
    const valor = valoresEnv.get(clave);
    if (valor === undefined) delete process.env[clave];
    else process.env[clave] = valor;
  }
  if (carpetaTemporalP12 !== "") rmSync(carpetaTemporalP12, { recursive: true, force: true });
});

describe("receptor e-CF: semilla, token y credenciales multi-RNC", () => {
  it("valida el RNC de ruta de 9 u 11 dígitos", () => {
    expect(validarRncRuta(RNC_OXYMAT)).toBeNull();
    expect(validarRncRuta("12345678901")).toBeNull();
    expect(validarRncRuta("123")).toContain("9 u 11");
    expect(validarRncRuta("13148879A")).toContain("9 u 11");
  });

  it("lee XML multipart por contenido aunque el campo no se llame xml ni tenga extensión", async () => {
    const xml = "<SemillaModel><valor>abc</valor></SemillaModel>";
    const form = new FormData();
    form.append("metadatos", JSON.stringify({ origen: "dotnet" }));
    form.append("archivo", new Blob([`\uFEFF${xml}`], { type: "application/octet-stream" }), "subir");

    await expect(leerXmlMultipart(form)).resolves.toBe(xml);
  });

  it("emite semillas independientes para OXYMAT y MEDOXIGAS", () => {
    const oxymat = emitirSemillaReceptor(RNC_OXYMAT);
    const medoxigas = emitirSemillaReceptor(RNC_MEDOXIGAS);
    expect(oxymat.xml).toContain("<SemillaModel>");
    expect(oxymat.xml).toContain("<valor>");
    expect(oxymat.fecha).toMatch(/T\d{2}:\d{2}:\d{2}-04:00$/);
    expect(oxymat.valor).not.toBe(medoxigas.valor);
  });

  it("resuelve certificados distintos por RNC sin mezclarlos", () => {
    const oxymat = resolverCredencialesFirmaRnc(RNC_OXYMAT);
    const medoxigas = resolverCredencialesFirmaRnc(RNC_MEDOXIGAS);
    expect(oxymat?.certificadoPem).toBe(certificadoOxymat.certificadoPem);
    expect(medoxigas?.certificadoPem).toBe(certificadoMedoxigas.certificadoPem);
    expect(oxymat?.certificadoPem).not.toBe(medoxigas?.certificadoPem);
  });

  it("resuelve credenciales async desde ECF_P12_BASE64/PASS y no reusa cache al cambiar el P12", async () => {
    process.env[`ECF_P12_BASE64_${RNC_P12}`] = p12InicialBase64;
    process.env[`ECF_P12_PASS_${RNC_P12}`] = CLAVE_P12;

    const primero = await resolverCredencialesFirmaRncAsync(RNC_P12);
    expect(primero?.certificadoPem).toBe(certificadoP12Inicial.certificadoPem);
    expect(primero?.clavePrivadaPem).toBe(certificadoP12Inicial.clavePrivadaPem);

    const cacheado = await resolverCredencialesFirmaRncAsync(RNC_P12);
    expect(cacheado).toBe(primero);

    process.env[`ECF_P12_BASE64_${RNC_P12}`] = p12AlternoBase64;
    const actualizado = await resolverCredencialesFirmaRncAsync(RNC_P12);
    expect(actualizado?.certificadoPem).toBe(certificadoP12Alterno.certificadoPem);
    expect(actualizado?.certificadoPem).not.toBe(certificadoP12Inicial.certificadoPem);
  }, 30000);

  it("completa semilla + validación certificado y aísla el token por RNC", async () => {
    for (const rnc of [RNC_OXYMAT, RNC_MEDOXIGAS]) {
      const token = await tokenPara(rnc);
      expect(verificarTokenReceptor(`Bearer ${token}`, rnc)).toBe(true);
      const otro = rnc === RNC_OXYMAT ? RNC_MEDOXIGAS : RNC_OXYMAT;
      expect(verificarTokenReceptor(`Bearer ${token}`, otro)).toBe(false);
    }
  });

  it("rechaza una semilla alterada después de firmarla", async () => {
    const responseSemilla = await getSemilla(
      new Request(`https://receptor.local/api/ecf/${RNC_OXYMAT}/fe/autenticacion/api/semilla`),
      contexto(RNC_OXYMAT),
    );
    const semillaFirmada = firmarDocumento(await responseSemilla.text());
    const alterada = semillaFirmada.replace("</valor>", "A</valor>");
    expect(alterada).not.toBe(semillaFirmada);
    const response = await postValidacionCertificado(solicitudXml(alterada, RNC_OXYMAT), contexto(RNC_OXYMAT));
    expect(response.status).toBe(400);
    const cuerpo = await jsonObjeto(response);
    expect(String(cuerpo.error)).toContain("firma");
  });

  it("la función pura emite token ISO de una hora y rechaza semilla de otro RNC", async () => {
    const semilla = emitirSemillaReceptor(RNC_OXYMAT);
    const firmada = firmarDocumento(semilla.xml);
    const resultado = validarSemillaFirmadaYCrearToken(firmada, RNC_OXYMAT);
    expect(resultado.ok).toBe(true);
    if (resultado.ok) {
      expect(Date.parse(resultado.expira) - Date.parse(resultado.expedido)).toBe(60 * 60 * 1000);
      expect(verificarTokenReceptor(`Bearer ${resultado.token}`, RNC_OXYMAT)).toBe(true);
    }
    const incorrecto = validarSemillaFirmadaYCrearToken(firmada, RNC_MEDOXIGAS);
    expect(incorrecto.ok).toBe(false);
  });
});

describe("POST recepcion/api/ecf", () => {
  it("recibe un E31 firmado para cada RNC y responde ARECF firmado con Estado 0", async () => {
    for (const rnc of [RNC_OXYMAT, RNC_MEDOXIGAS]) {
      const token = await tokenPara(rnc);
      const encf = rnc === RNC_OXYMAT ? "E310000000001" : "E310000000002";
      const xmlFirmado = firmarDocumento(generarXmlEcf(documentoE31(rnc, encf)));
      const response = await postRecepcionEcf(solicitudXml(xmlFirmado, rnc, token), contexto(rnc));
      expect(response.status).toBe(200);
      expect(response.headers.get("content-type")).toContain("application/xml");
      const arecf = await response.text();
      expect(arecf).toContain("<ARECF>");
      expect(arecf).toContain("<Estado>0</Estado>");
      expect(verificarFirmaXmlDsig(arecf).valida).toBe(true);
      const esperado = rnc === RNC_OXYMAT ? certificadoOxymat : certificadoMedoxigas;
      expect(arecf).toContain(certificadoBase64(esperado.certificadoPem));
    }
  });

  it("acepta un E31 exento sin TotalITBIS y firma ARECF con hora RD válida", async () => {
    const token = await tokenPara(RNC_OXYMAT);
    const xmlSinFirma = generarXmlEcf(documentoE31Exento(RNC_OXYMAT, "E310000000101"));
    expect(xmlSinFirma).not.toContain("<TotalITBIS>");
    const xmlFirmado = firmarDocumento(xmlSinFirma);

    const response = await postRecepcionEcf(solicitudXml(xmlFirmado, RNC_OXYMAT, token), contexto(RNC_OXYMAT));
    expect(response.status).toBe(200);
    const ahoraMs = Date.now();
    const arecf = await response.text();
    expect(arecf).toContain("<Estado>0</Estado>");
    expect(verificarFirmaXmlDsig(arecf).valida).toBe(true);

    const fechaHora = extraerFechaHoraArecf(arecf);
    expect(fechaHora).toMatch(/^\d{2}-\d{2}-\d{4} \d{2}:\d{2}:\d{2}$/);
    const fechaRdMs = fechaHoraDgiiMs(fechaHora, "-04:00");
    const fechaUtcMs = fechaHoraDgiiMs(fechaHora, "Z");
    expect(Math.abs(ahoraMs - fechaRdMs)).toBeLessThan(10_000);
    expect(Math.abs(ahoraMs - fechaUtcMs)).toBeGreaterThan(3.5 * 60 * 60 * 1000);
  });

  it("no recibe un E31 gravado al 18% o 16% sin TotalITBIS incluso con espacios legales en cierres XML", async () => {
    const token = await tokenPara(RNC_OXYMAT);
    const xml18 = generarXmlEcf(documentoE31(RNC_OXYMAT, "E310000000104"))
      .replace(/<TotalITBIS>[^<]*<\/TotalITBIS>/, "")
      .replace("</MontoGravadoI1>", "</MontoGravadoI1 >")
      .replace("</TotalITBIS1>", "</TotalITBIS1 >")
      .replace("</IndicadorFacturacion>", "</IndicadorFacturacion >");
    const xml16 = generarXmlEcf(documentoE31(RNC_OXYMAT, "E310000000105"))
      .replace(/<TotalITBIS>[^<]*<\/TotalITBIS>/, "")
      .replace("<MontoGravadoI1>100.00</MontoGravadoI1>", "<MontoGravadoI2>100.00</MontoGravadoI2 >")
      .replace("<TotalITBIS1>18.00</TotalITBIS1>", "<TotalITBIS2>16.00</TotalITBIS2 >")
      .replace("<IndicadorFacturacion>1</IndicadorFacturacion>", "<IndicadorFacturacion>2</IndicadorFacturacion >");

    for (const xmlInvalido of [xml18, xml16]) {
      const response = await postRecepcionEcf(
        solicitudXml(firmarDocumento(xmlInvalido), RNC_OXYMAT, token),
        contexto(RNC_OXYMAT),
      );
      expect(response.status).toBe(200);
      const arecf = await response.text();
      expect(arecf).toContain("<Estado>1</Estado>");
      expect(arecf).toContain("<CodigoMotivoNoRecibido>1</CodigoMotivoNoRecibido>");
    }
  });

  it("ignora señuelos en comentarios XML y decodifica entidades numéricas en IndicadorFacturacion", async () => {
    const token = await tokenPara(RNC_OXYMAT);

    // 1) Comentario señuelo con <TotalITBIS>0.00</TotalITBIS> en E31 gravado sin TotalITBIS real
    const totalItbisEnComentario = generarXmlEcf(documentoE31(RNC_OXYMAT, "E310000000106")).replace(
      /<TotalITBIS>[^<]*<\/TotalITBIS>/,
      "<!--<TotalITBIS>0.00</TotalITBIS>-->",
    );
    const resp1 = await postRecepcionEcf(
      solicitudXml(firmarDocumento(totalItbisEnComentario), RNC_OXYMAT, token),
      contexto(RNC_OXYMAT),
    );
    expect(await resp1.text()).toContain("<CodigoMotivoNoRecibido>1</CodigoMotivoNoRecibido>");

    // 2) Comentario señuelo con <RNCComprador>131488791</RNCComprador> cuando el comprador real es otro RNC
    const rncEnComentario = generarXmlEcf(documentoE31(RNC_MEDOXIGAS, "E310000000107")).replace(
      "<Comprador>",
      `<!--<RNCComprador>${RNC_OXYMAT}</RNCComprador>--><Comprador>`,
    );
    const resp2 = await postRecepcionEcf(
      solicitudXml(firmarDocumento(rncEnComentario), RNC_OXYMAT, token),
      contexto(RNC_OXYMAT),
    );
    expect(await resp2.text()).toContain("<CodigoMotivoNoRecibido>4</CodigoMotivoNoRecibido>");

    // 3) IndicadorFacturacion gravado codificado como entidad numérica &#49; sin TotalITBIS
    const indicadorEntidad = generarXmlEcf(documentoE31Exento(RNC_OXYMAT, "E310000000108")).replace(
      "<IndicadorFacturacion>4</IndicadorFacturacion>",
      "<IndicadorFacturacion>&#49;</IndicadorFacturacion>",
    );
    const resp3 = await postRecepcionEcf(
      solicitudXml(firmarDocumento(indicadorEntidad), RNC_OXYMAT, token),
      contexto(RNC_OXYMAT),
    );
    expect(await resp3.text()).toContain("<CodigoMotivoNoRecibido>1</CodigoMotivoNoRecibido>");

    // 4) Prefijo namespace ajeno (<x:RNCComprador>) o xmlns por defecto ajeno rechazados (motivo 1 / 400)
    const prefijoAjeno = generarXmlEcf(documentoE31(RNC_OXYMAT, "E310000000109")).replace(
      `<RNCComprador>${RNC_OXYMAT}</RNCComprador>`,
      `<x:RNCComprador xmlns:x="http://evil.example/ns">${RNC_OXYMAT}</x:RNCComprador>`,
    );
    const resp4 = await postRecepcionEcf(
      solicitudXml(firmarDocumento(prefijoAjeno), RNC_OXYMAT, token),
      contexto(RNC_OXYMAT),
    );
    expect(resp4.status).toBe(400);

    const xmlnsDefaultAjeno = generarXmlEcf(documentoE31(RNC_OXYMAT, "E310000000110")).replace(
      "<Comprador>",
      `<Comprador xmlns="http://evil.example/ns">`,
    );
    const resp5 = await postRecepcionEcf(
      solicitudXml(firmarDocumento(xmlnsDefaultAjeno), RNC_OXYMAT, token),
      contexto(RNC_OXYMAT),
    );
    expect(resp5.status).toBe(400);

    // 5) Raíz .NET estándar con xmlns:xsi y xmlns:xsd (sin prefijo en elementos fiscales) sí se acepta
    const raizDotNet = generarXmlEcf(documentoE31(RNC_OXYMAT, "E310000000111")).replace(
      "<ECF>",
      `<ECF xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance" xmlns:xsd="http://www.w3.org/2001/XMLSchema">`,
    );
    const resp6 = await postRecepcionEcf(
      solicitudXml(firmarDocumento(raizDotNet), RNC_OXYMAT, token),
      contexto(RNC_OXYMAT),
    );
    expect(resp6.status).toBe(200);
    expect(await resp6.text()).toContain("<Estado>0</Estado>");
  });

  it("no recibe un exento si TotalITBIS aparece con contenido no numérico o vacío", async () => {
    const token = await tokenPara(RNC_OXYMAT);
    for (const etiquetaInvalida of [
      "<TotalITBIS>abc</TotalITBIS>",
      "<TotalITBIS>123abc</TotalITBIS>",
      "<TotalITBIS/>",
    ]) {
      const xmlBase = generarXmlEcf(documentoE31Exento(RNC_OXYMAT, "E310000000103"));
      const xmlInvalido = xmlBase.replace(
        "<MontoTotal>100.00</MontoTotal>",
        `${etiquetaInvalida}<MontoTotal>100.00</MontoTotal>`,
      );
      const response = await postRecepcionEcf(
        solicitudXml(firmarDocumento(xmlInvalido), RNC_OXYMAT, token),
        contexto(RNC_OXYMAT),
      );
      expect(response.status).toBe(200);
      const arecf = await response.text();
      expect(arecf).toContain("<Estado>1</Estado>");
      expect(arecf).toContain("<CodigoMotivoNoRecibido>1</CodigoMotivoNoRecibido>");
    }
  });

  it("acepta campo Xml mayúscula y BOM UTF-8 en semilla y e-CF firmados con prefijo ds", async () => {
    const semillaResponse = await getSemilla(
      new Request(`https://receptor.local/api/ecf/${RNC_OXYMAT}/fe/autenticacion/api/semilla`),
      contexto(RNC_OXYMAT),
    );
    expect(semillaResponse.status).toBe(200);
    const semillaFirmada = firmarXmlConPrefijoDs(await semillaResponse.text());
    const validacionResponse = await postValidacionCertificado(
      solicitudXml(semillaFirmada, RNC_OXYMAT, undefined, "Xml", true),
      contexto(RNC_OXYMAT),
    );
    expect(validacionResponse.status).toBe(200);
    const cuerpo = await jsonObjeto(validacionResponse);
    if (typeof cuerpo.token !== "string") throw new Error("La validación con Xml+BOM no devolvió token");

    const xmlFirmado = firmarXmlConPrefijoDs(generarXmlEcf(documentoE31(RNC_OXYMAT, "E310000000102")));
    const response = await postRecepcionEcf(
      solicitudXml(xmlFirmado, RNC_OXYMAT, cuerpo.token, "Xml", true),
      contexto(RNC_OXYMAT),
    );
    expect(response.status).toBe(200);
    const arecf = await response.text();
    expect(arecf).toContain("<Estado>0</Estado>");
    expect(verificarFirmaXmlDsig(arecf).valida).toBe(true);
  });

  it("responde ARECF firmado Estado 1 motivo 4 cuando RNCComprador no corresponde a la ruta", async () => {
    const token = await tokenPara(RNC_OXYMAT);
    const xmlFirmado = firmarDocumento(generarXmlEcf(documentoE31(RNC_MEDOXIGAS, "E310000000003")));
    const response = await postRecepcionEcf(solicitudXml(xmlFirmado, RNC_OXYMAT, token), contexto(RNC_OXYMAT));
    expect(response.status).toBe(200);
    const arecf = await response.text();
    expect(arecf).toContain("<Estado>1</Estado>");
    expect(arecf).toContain("<CodigoMotivoNoRecibido>4</CodigoMotivoNoRecibido>");
    expect(verificarFirmaXmlDsig(arecf).valida).toBe(true);
  });

  it("responde ARECF firmado Estado 1 motivo 2 cuando el XML fue alterado tras la firma", async () => {
    const token = await tokenPara(RNC_OXYMAT);
    const xmlFirmado = firmarDocumento(generarXmlEcf(documentoE31(RNC_OXYMAT, "E310000000004")));
    const alterado = xmlFirmado.replace("<MontoTotal>118.00</MontoTotal>", "<MontoTotal>119.00</MontoTotal>");
    expect(alterado).not.toBe(xmlFirmado);
    const response = await postRecepcionEcf(solicitudXml(alterado, RNC_OXYMAT, token), contexto(RNC_OXYMAT));
    expect(response.status).toBe(200);
    const arecf = await response.text();
    expect(arecf).toContain("<Estado>1</Estado>");
    expect(arecf).toContain("<CodigoMotivoNoRecibido>2</CodigoMotivoNoRecibido>");
    expect(verificarFirmaXmlDsig(arecf).valida).toBe(true);
  });

  it("rechaza la recepción sin Bearer token válido", async () => {
    const xmlFirmado = firmarDocumento(generarXmlEcf(documentoE31(RNC_OXYMAT, "E310000000005")));
    const response = await postRecepcionEcf(solicitudXml(xmlFirmado, RNC_OXYMAT), contexto(RNC_OXYMAT));
    expect(response.status).toBe(401);
  });
});

describe("POST aprobacioncomercial/api/ecf", () => {
  it("acepta un ACECF firmado válido con 200 OK", async () => {
    const token = await tokenPara(RNC_OXYMAT);
    const acecf = generarXmlAcecf({
      rncEmisor: RNC_EMISOR,
      rncComprador: RNC_OXYMAT,
      encf: "E310000000001",
      fechaEmision: "26-11-2026",
      montoTotal: 118,
      estado: "1",
      fechaHoraAprobacionComercial: "26-11-2026 11:00:00",
    });
    const firmado = firmarDocumento(acecf);
    const response = await postAprobacionComercial(solicitudXml(firmado, RNC_OXYMAT, token), contexto(RNC_OXYMAT));
    expect(response.status).toBe(200);
    const cuerpo = await jsonObjeto(response);
    expect(cuerpo.ok).toBe(true);
    expect(JSON.stringify(cuerpo.datos)).toContain(RNC_OXYMAT);
  });

  it("acepta el ACECF del flujo real Paso 11 cuando RNCEmisor es el RNC de la ruta", async () => {
    const token = await tokenPara(RNC_OXYMAT);
    const acecf = generarXmlAcecf({
      rncEmisor: RNC_OXYMAT,
      rncComprador: RNC_COMPRADOR_EXTERNO,
      encf: "E310000000001",
      fechaEmision: "26-11-2026",
      montoTotal: 118,
      estado: "1",
      fechaHoraAprobacionComercial: "26-11-2026 11:00:00",
    });
    const response = await postAprobacionComercial(
      solicitudXml(firmarDocumento(acecf), RNC_OXYMAT, token),
      contexto(RNC_OXYMAT),
    );
    expect(response.status).toBe(200);
    const cuerpo = await jsonObjeto(response);
    expect(cuerpo.ok).toBe(true);
    expect(JSON.stringify(cuerpo.datos)).toContain(RNC_COMPRADOR_EXTERNO);
  });

  it("rechaza con 400 un ACECF cuyo RNCEmisor y RNCComprador son ajenos a la ruta", async () => {
    const token = await tokenPara(RNC_OXYMAT);
    const acecf = generarXmlAcecf({
      rncEmisor: RNC_EMISOR,
      rncComprador: RNC_COMPRADOR_EXTERNO,
      encf: "E310000000001",
      fechaEmision: "26-11-2026",
      montoTotal: 118,
      estado: "1",
      fechaHoraAprobacionComercial: "26-11-2026 11:00:00",
    });
    const response = await postAprobacionComercial(
      solicitudXml(firmarDocumento(acecf), RNC_OXYMAT, token),
      contexto(RNC_OXYMAT),
    );
    expect(response.status).toBe(400);
    const cuerpo = await jsonObjeto(response);
    expect(cuerpo.ok).toBe(false);
    expect(String(cuerpo.error)).toContain("RNCEmisor o RNCComprador");
  });

  it("rechaza con 400 un ACECF alterado después de firmarse", async () => {
    const token = await tokenPara(RNC_OXYMAT);
    const acecf = generarXmlAcecf({
      rncEmisor: RNC_EMISOR,
      rncComprador: RNC_OXYMAT,
      encf: "E310000000001",
      fechaEmision: "26-11-2026",
      montoTotal: 118,
      estado: "1",
      fechaHoraAprobacionComercial: "26-11-2026 11:00:00",
    });
    const alterado = firmarDocumento(acecf).replace(
      "<MontoTotal>118.00</MontoTotal>",
      "<MontoTotal>119.00</MontoTotal>",
    );
    const response = await postAprobacionComercial(solicitudXml(alterado, RNC_OXYMAT, token), contexto(RNC_OXYMAT));
    expect(response.status).toBe(400);
    const cuerpo = await jsonObjeto(response);
    expect(cuerpo.ok).toBe(false);
    expect(String(cuerpo.error)).toContain("firma");
  });
});
