"use client";

import { Document, Image, Page, pdf, StyleSheet, Text, View } from "@react-pdf/renderer";

import { tituloTipoComprobante } from "@/lib/facturacion/comprobantes";
import { formatoCantidad, formatoMoneda } from "@/lib/facturacion/formato";
import { formatoDia } from "@/lib/formato";
import { COLOR_MARCA_PRIMARIO } from "@/lib/marca";

import type { PagoVenta, VentaPOSResultado } from "./tipos";

export interface PlantillaFacturaPDF {
  mostrarLogo: boolean;
  notas?: string | null;
  terminos?: string | null;
}

const EMPRESA_DEFECTO = "OXYMAT, S.R.L.";
const LOGO_DEFECTO = "/marca/logo-oxymat.png";

const estilos = StyleSheet.create({
  pagina: {
    paddingTop: 34,
    paddingBottom: 44,
    paddingHorizontal: 36,
    fontSize: 8.5,
    fontFamily: "Helvetica",
    color: "#111827",
  },
  encabezado: {
    flexDirection: "row",
    justifyContent: "space-between",
    borderBottomWidth: 1.5,
    borderBottomColor: COLOR_MARCA_PRIMARIO,
    paddingBottom: 12,
    marginBottom: 12,
  },
  empresaBloque: {
    flexDirection: "row",
    flexGrow: 1,
    paddingRight: 18,
  },
  logo: {
    width: 86,
    height: 38,
    marginRight: 10,
    objectFit: "contain",
  },
  empresaNombre: {
    fontSize: 13,
    fontWeight: "bold",
    marginBottom: 3,
  },
  empresaLinea: {
    fontSize: 7.5,
    color: "#4b5563",
    lineHeight: 1.35,
  },
  documentoBloque: {
    width: 176,
    alignItems: "flex-end",
  },
  documentoTitulo: {
    fontSize: 13,
    fontWeight: "bold",
    color: COLOR_MARCA_PRIMARIO,
    textAlign: "right",
  },
  documentoLinea: {
    fontSize: 8,
    marginTop: 3,
    textAlign: "right",
  },
  anulada: {
    marginTop: 8,
    color: "#dc2626",
    fontSize: 12,
    fontWeight: "bold",
  },
  cliente: {
    borderWidth: 0.6,
    borderColor: "#d1d5db",
    borderRadius: 3,
    paddingVertical: 7,
    paddingHorizontal: 9,
    marginBottom: 11,
  },
  seccionTitulo: {
    fontSize: 8,
    fontWeight: "bold",
    color: "#4b5563",
    textTransform: "uppercase",
    marginBottom: 3,
  },
  clienteNombre: {
    fontSize: 10,
    fontWeight: "bold",
    marginBottom: 2,
  },
  textoSuave: {
    color: "#4b5563",
    lineHeight: 1.35,
  },
  tabla: {
    borderWidth: 0.6,
    borderColor: "#9ca3af",
    marginBottom: 12,
  },
  filaEncabezado: {
    flexDirection: "row",
    backgroundColor: "#eaf0fc",
    borderBottomWidth: 0.7,
    borderBottomColor: "#6b7280",
  },
  fila: {
    flexDirection: "row",
    borderBottomWidth: 0.4,
    borderBottomColor: "#d1d5db",
  },
  celda: {
    paddingVertical: 4,
    paddingHorizontal: 4,
    lineHeight: 1.25,
  },
  celdaEncabezado: {
    paddingVertical: 4,
    paddingHorizontal: 4,
    fontSize: 7.5,
    fontWeight: "bold",
  },
  derecha: {
    textAlign: "right",
  },
  centro: {
    textAlign: "center",
  },
  resumen: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
    marginBottom: 12,
  },
  pagos: {
    width: 310,
  },
  totales: {
    width: 210,
    borderWidth: 0.6,
    borderColor: "#d1d5db",
    paddingVertical: 6,
    paddingHorizontal: 8,
  },
  totalFila: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginBottom: 3,
  },
  totalFinal: {
    borderTopWidth: 0.8,
    borderTopColor: "#111827",
    paddingTop: 4,
    marginTop: 3,
    fontSize: 11,
    fontWeight: "bold",
  },
  notas: {
    marginTop: 8,
    paddingTop: 7,
    borderTopWidth: 0.5,
    borderTopColor: "#d1d5db",
  },
  pie: {
    position: "absolute",
    bottom: 16,
    left: 36,
    right: 36,
    flexDirection: "row",
    justifyContent: "space-between",
    fontSize: 7,
    color: "#6b7280",
  },
});

function texto(valor: string | null | undefined): string | null {
  const limpio = valor?.trim();
  return limpio ? limpio : null;
}

function metodoPago(pago: PagoVenta): string {
  if (pago.metodo === "tarjeta") return pago.metodo_pos === "tarjeta_credito" ? "Tarjeta crédito" : "Tarjeta débito";
  if (pago.metodo === "efectivo") return "Efectivo";
  if (pago.metodo === "transferencia") return "Transferencia";
  if (pago.metodo === "cheque") return "Cheque";
  return pago.metodo;
}

function LineaTotales({ etiqueta, valor, negrita = false }: { etiqueta: string; valor: string; negrita?: boolean }) {
  return (
    <View style={estilos.totalFila}>
      <Text style={negrita ? { fontWeight: "bold" } : undefined}>{etiqueta}</Text>
      <Text style={[estilos.derecha, negrita ? { fontWeight: "bold" } : undefined]}>{valor}</Text>
    </View>
  );
}

function resolverLogoPdf(logoUrl: string | null | undefined): string | null {
  const limpio = texto(logoUrl);
  if (limpio) return limpio;
  if (typeof window !== "undefined" && /^https?:\/\//.test(window.location.origin)) {
    return `${window.location.origin}${LOGO_DEFECTO}`;
  }
  return null;
}

function FacturaDocumento({ venta, plantilla }: { venta: VentaPOSResultado; plantilla?: PlantillaFacturaPDF | null }) {
  const empresa = venta.empresa;
  const nombreEmpresa = texto(empresa?.nombre) ?? EMPRESA_DEFECTO;
  const logoSrc = plantilla?.mostrarLogo !== false ? resolverLogoPdf(empresa?.logo_url) : null;
  const notas = texto(venta.factura.notas) ?? texto(plantilla?.notas);
  const terminos = texto(venta.factura.terminos) ?? texto(plantilla?.terminos);
  const pie = texto(venta.factura.pie);
  const titulo = tituloTipoComprobante(venta.factura.tipo_comprobante);

  return (
    <Document
      title={`Factura ${venta.factura.ncf ?? venta.factura.numero}`}
      author={nombreEmpresa}
      creator={EMPRESA_DEFECTO}
    >
      <Page size="LETTER" style={estilos.pagina}>
        <View style={estilos.encabezado}>
          <View style={estilos.empresaBloque}>
            {logoSrc ? <Image src={logoSrc} style={estilos.logo} /> : null}
            <View>
              <Text style={estilos.empresaNombre}>{nombreEmpresa}</Text>
              {texto(empresa?.rnc) ? <Text style={estilos.empresaLinea}>RNC: {empresa?.rnc}</Text> : null}
              {texto(empresa?.direccion) ? <Text style={estilos.empresaLinea}>{empresa?.direccion}</Text> : null}
              {texto(empresa?.telefono) ? <Text style={estilos.empresaLinea}>Tel.: {empresa?.telefono}</Text> : null}
              {texto(empresa?.correo) ? <Text style={estilos.empresaLinea}>{empresa?.correo}</Text> : null}
            </View>
          </View>

          <View style={estilos.documentoBloque}>
            <Text style={estilos.documentoTitulo}>{titulo}</Text>
            <Text style={estilos.documentoLinea}>Factura No {venta.factura.numero}</Text>
            {venta.factura.ncf ? <Text style={estilos.documentoLinea}>NCF: {venta.factura.ncf}</Text> : null}
            <Text style={estilos.documentoLinea}>Fecha: {formatoDia(venta.factura.fecha)}</Text>
            <Text style={estilos.documentoLinea}>Vence: {formatoDia(venta.factura.vencimiento)}</Text>
            {venta.ncf_vence ? (
              <Text style={estilos.documentoLinea}>Vence NCF: {formatoDia(venta.ncf_vence)}</Text>
            ) : null}
            {venta.factura.estado === "anulada" ? <Text style={estilos.anulada}>ANULADA</Text> : null}
          </View>
        </View>

        <View style={estilos.cliente}>
          <Text style={estilos.seccionTitulo}>Cliente</Text>
          <Text style={estilos.clienteNombre}>{venta.contacto.nombre}</Text>
          {texto(venta.contacto.rnc_cedula) ? (
            <Text style={estilos.textoSuave}>RNC/Cédula: {venta.contacto.rnc_cedula}</Text>
          ) : null}
          {texto(venta.contacto.direccion) ? <Text style={estilos.textoSuave}>{venta.contacto.direccion}</Text> : null}
          {texto(venta.contacto.telefono) ? (
            <Text style={estilos.textoSuave}>Tel.: {venta.contacto.telefono}</Text>
          ) : null}
        </View>

        <View style={estilos.tabla}>
          <View style={estilos.filaEncabezado} fixed>
            <Text style={[estilos.celdaEncabezado, { width: 190 }]}>Descripción</Text>
            <Text style={[estilos.celdaEncabezado, estilos.derecha, { width: 52 }]}>Cant.</Text>
            <Text style={[estilos.celdaEncabezado, estilos.derecha, { width: 72 }]}>Precio</Text>
            <Text style={[estilos.celdaEncabezado, estilos.derecha, { width: 55 }]}>Desc.</Text>
            <Text style={[estilos.celdaEncabezado, estilos.derecha, { width: 65 }]}>ITBIS</Text>
            <Text style={[estilos.celdaEncabezado, estilos.derecha, { width: 75 }]}>Total</Text>
          </View>
          {venta.lineas.map((linea) => (
            <View style={estilos.fila} key={linea.id} wrap={false}>
              <Text style={[estilos.celda, { width: 190 }]}>
                {linea.descripcion}
                {linea.referencia ? `\nRef.: ${linea.referencia}` : ""}
              </Text>
              <Text style={[estilos.celda, estilos.derecha, { width: 52 }]}>
                {formatoCantidad(linea.cantidad)}
                {linea.unidad_nombre ? ` ${linea.unidad_nombre}` : ""}
              </Text>
              <Text style={[estilos.celda, estilos.derecha, { width: 72 }]}>{formatoMoneda(linea.precio)}</Text>
              <Text style={[estilos.celda, estilos.derecha, { width: 55 }]}>
                {Number(linea.descuento_pct) > 0 ? `${formatoCantidad(linea.descuento_pct)}%` : "—"}
              </Text>
              <Text style={[estilos.celda, estilos.derecha, { width: 65 }]}>{formatoMoneda(linea.itbis)}</Text>
              <Text style={[estilos.celda, estilos.derecha, { width: 75 }]}>{formatoMoneda(linea.total)}</Text>
            </View>
          ))}
        </View>

        <View style={estilos.resumen} wrap={false}>
          <View style={estilos.pagos}>
            <Text style={estilos.seccionTitulo}>Pagos</Text>
            {venta.pagos.length === 0 ? (
              <Text style={estilos.textoSuave}>Sin pagos registrados.</Text>
            ) : (
              <View style={estilos.tabla}>
                <View style={estilos.filaEncabezado}>
                  <Text style={[estilos.celdaEncabezado, { width: 72 }]}>Fecha</Text>
                  <Text style={[estilos.celdaEncabezado, { width: 100 }]}>Método</Text>
                  <Text style={[estilos.celdaEncabezado, { width: 78 }]}>Cuenta</Text>
                  <Text style={[estilos.celdaEncabezado, estilos.derecha, { width: 60 }]}>Monto</Text>
                </View>
                {venta.pagos.map((pago) => (
                  <View style={estilos.fila} key={pago.id}>
                    <Text style={[estilos.celda, { width: 72 }]}>{formatoDia(pago.fecha)}</Text>
                    <Text style={[estilos.celda, { width: 100 }]}>{metodoPago(pago)}</Text>
                    <Text style={[estilos.celda, { width: 78 }]}>{pago.cuenta_nombre ?? "—"}</Text>
                    <Text style={[estilos.celda, estilos.derecha, { width: 60 }]}>{formatoMoneda(pago.monto)}</Text>
                  </View>
                ))}
              </View>
            )}
          </View>

          <View style={estilos.totales}>
            <LineaTotales etiqueta="Subtotal" valor={formatoMoneda(venta.factura.subtotal)} />
            {Number(venta.factura.descuento) > 0 ? (
              <LineaTotales etiqueta="Descuento" valor={`−${formatoMoneda(venta.factura.descuento)}`} />
            ) : null}
            <LineaTotales etiqueta="ITBIS" valor={formatoMoneda(venta.factura.itbis)} />
            {Number(venta.factura.otros_impuestos) > 0 ? (
              <LineaTotales etiqueta="Otros impuestos" valor={formatoMoneda(venta.factura.otros_impuestos)} />
            ) : null}
            {Number(venta.factura.propina) > 0 ? (
              <LineaTotales etiqueta="Propina" valor={formatoMoneda(venta.factura.propina)} />
            ) : null}
            <View style={estilos.totalFinal}>
              <LineaTotales etiqueta="Total" valor={formatoMoneda(venta.factura.total)} negrita />
            </View>
            <LineaTotales etiqueta="Pagado" valor={formatoMoneda(venta.factura.pagado)} />
            {Number(venta.factura.credito) > 0 ? (
              <LineaTotales etiqueta="Crédito" valor={formatoMoneda(venta.factura.credito)} />
            ) : null}
            <LineaTotales etiqueta="Saldo" valor={formatoMoneda(venta.factura.saldo)} negrita />
          </View>
        </View>

        {notas || terminos || pie ? (
          <View style={estilos.notas}>
            {notas ? <Text style={estilos.textoSuave}>Notas: {notas}</Text> : null}
            {terminos ? <Text style={estilos.textoSuave}>Términos: {terminos}</Text> : null}
            {pie ? <Text style={estilos.textoSuave}>{pie}</Text> : null}
          </View>
        ) : null}

        <View fixed style={estilos.pie}>
          <Text>{nombreEmpresa}</Text>
          <Text render={({ pageNumber, totalPages }) => `Página ${pageNumber} de ${totalPages}`} />
        </View>
      </Page>
    </Document>
  );
}

/** PDF Carta real de una venta del POS; el módulo se carga dinámicamente desde la UI. */
export async function facturaVentaAPdf(
  venta: VentaPOSResultado,
  plantilla?: PlantillaFacturaPDF | null,
): Promise<Blob> {
  return pdf(<FacturaDocumento venta={venta} plantilla={plantilla} />).toBlob();
}

export function nombreArchivoFacturaPdf(venta: Pick<VentaPOSResultado, "factura">): string {
  const identificador = (venta.factura.ncf ?? String(venta.factura.numero)).replace(/[^a-zA-Z0-9-]+/g, "-");
  return `factura-${identificador}.pdf`;
}
