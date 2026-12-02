import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";

import {
  rutaAsiento,
  rutaCompra,
  rutaConciliacion,
  rutaFactura,
  rutaGasto,
  rutaNotaCreditoCompra,
  rutaNotaCreditoVenta,
  rutaNotaDebitoVenta,
  rutaPagoProveedor,
  rutaPagoRecibido,
  rutaTransferencia,
} from "@/lib/enlaces";
import { hoyRD } from "@/lib/facturacion/formato";
import { obtenerSaldosCajaBanco } from "@/lib/reportes/saldos";
import { paginarConsulta } from "@/lib/supabase/paginar";
import { createClient } from "@/lib/supabase/server";
import type { Database } from "@/lib/supabase/types";

import {
  type ContrapartidaBanco,
  type CuentaLineaBanco,
  type DocumentoVinculado,
  type LineaBanco,
  type MovimientoBanco,
  resolverCuentaContable,
  resolverEstadoMovimiento,
  resolverTerceroMovimiento,
  type TerceroVinculado,
} from "./movimientos";
import type { ConciliacionResumen, CuentaBanco, CuentaSeleccion } from "./tipos";

type Cliente = Awaited<ReturnType<typeof createClient>>;

type Embed<T> = T | T[] | null;

function primero<T>(valor: Embed<T>): T | null {
  if (Array.isArray(valor)) return valor[0] ?? null;
  return valor;
}

interface CuentaFila {
  id: string;
  codigo: string;
  nombre: string;
  activa: boolean;
  acepta_movimientos: boolean;
  es_caja_banco: boolean;
  tipo_banco: string | null;
  numero_cuenta: string | null;
  descripcion: string | null;
}

interface AsientoFila {
  id: string;
  numero: number;
  fecha: string;
  descripcion: string;
  origen_tipo: string;
  origen_id: string | null;
}

interface ContactoFila {
  id: string;
  nombre: string;
  rnc_cedula: string | null;
}

interface CuentaJoinFila {
  id?: string;
  codigo: string;
  nombre: string;
}

interface LineaBaseFila {
  id: string;
  asiento_id: string;
  cuenta_id: string;
  contacto_id: string | null;
  descripcion: string | null;
  debito: number;
  credito: number;
}

interface ContrapartidaJoin {
  id: string;
  asiento_id: string;
  cuenta_id: string;
  contacto_id: string | null;
  descripcion: string | null;
  debito: number;
  credito: number;
  cuentas: Embed<CuentaJoinFila>;
  contactos: Embed<ContactoFila>;
}

interface ConciliacionMovimientoFila {
  asiento_linea_id: string;
}

interface ConciliacionFila {
  id: string;
  cuenta_id: string;
  estado: string;
  fecha_hasta: string;
  creado_en: string;
}

const ETIQUETAS_DOCUMENTO: Record<string, string> = {
  factura: "Factura",
  pago_recibido: "Pago recibido",
  factura_proveedor: "Compra",
  pago_proveedor: "Pago a proveedor",
  gasto_menor: "Gasto",
  nota_credito_venta: "Nota de crédito",
  nota_credito_compra: "Nota de crédito de compra",
  nota_debito: "Nota de débito",
  transferencia: "Transferencia",
  deposito: "Depósito",
  conciliacion: "Conciliación",
  manual: "Asiento manual",
  anulacion: "Anulación",
  ajuste_inventario: "Ajuste de inventario",
  saldo_inicial: "Saldo inicial",
  inventario_inicial: "Inventario inicial",
  pos_movimiento: "Movimiento POS",
  pos_diferencia: "Diferencia POS",
  nomina: "Nómina",
  pago_nomina: "Pago de nómina",
};

async function getCuentas(): Promise<CuentaFila[]> {
  const supabase = (await createClient()) as unknown as SupabaseClient;
  const { data, error } = await supabase
    .from("cuentas")
    .select("id, codigo, nombre, activa, acepta_movimientos, es_caja_banco, tipo_banco, numero_cuenta, descripcion")
    .order("codigo")
    .returns<CuentaFila[]>();

  if (error) throw new Error(error.message);
  return data;
}

function resumirCuenta(cuenta: CuentaFila): CuentaSeleccion {
  return { id: cuenta.id, codigo: cuenta.codigo, nombre: cuenta.nombre };
}

export interface DatosBancos {
  cuentas: CuentaBanco[];
  cuentasCajaBanco: CuentaSeleccion[];
  cuentasMovimiento: CuentaSeleccion[];
}

function elegirConciliacion(actual: ConciliacionResumen | null, siguiente: ConciliacionResumen): ConciliacionResumen {
  if (actual == null) return siguiente;
  if (actual.estado !== "borrador" && siguiente.estado === "borrador") return siguiente;
  return actual;
}

export async function getDatosBancos(): Promise<DatosBancos> {
  const supabase = (await createClient()) as unknown as SupabaseClient;
  const [saldos, cuentas, conciliaciones] = await Promise.all([
    obtenerSaldosCajaBanco(),
    getCuentas(),
    supabase
      .from("conciliaciones")
      .select("id, cuenta_id, estado, fecha_hasta, creado_en")
      .order("creado_en", { ascending: false })
      .returns<ConciliacionFila[]>(),
  ]);

  if (saldos.error) throw new Error(saldos.error);
  if (conciliaciones.error) throw new Error(conciliaciones.error.message);

  const detalle = new Map(cuentas.map((cuenta) => [cuenta.id, cuenta]));
  const resumenPorCuenta = new Map<string, ConciliacionResumen>();

  for (const conciliacion of conciliaciones.data ?? []) {
    const actual = resumenPorCuenta.get(conciliacion.cuenta_id) ?? null;
    resumenPorCuenta.set(
      conciliacion.cuenta_id,
      elegirConciliacion(actual, {
        id: conciliacion.id,
        estado: conciliacion.estado,
        fechaHasta: conciliacion.fecha_hasta,
      }),
    );
  }

  return {
    cuentas: saldos.filas
      .filter((fila) => detalle.get(fila.cuenta_id)?.activa === true)
      .map((fila) => {
        const cuenta = detalle.get(fila.cuenta_id);
        return {
          id: fila.cuenta_id,
          codigo: fila.codigo,
          nombre: fila.nombre,
          saldo: fila.saldo,
          tipoBanco: cuenta?.tipo_banco ?? null,
          numeroCuenta: cuenta?.numero_cuenta ?? null,
          conciliacion: resumenPorCuenta.get(fila.cuenta_id) ?? null,
        };
      }),
    cuentasCajaBanco: cuentas
      .filter((cuenta) => cuenta.es_caja_banco && cuenta.activa && cuenta.acepta_movimientos)
      .map(resumirCuenta),
    cuentasMovimiento: cuentas.filter((cuenta) => cuenta.activa && cuenta.acepta_movimientos).map(resumirCuenta),
  };
}

export async function getCuentasCajaBanco(): Promise<CuentaSeleccion[]> {
  const cuentas = await getCuentas();
  return cuentas
    .filter((cuenta) => cuenta.es_caja_banco && cuenta.activa && cuenta.acepta_movimientos)
    .map(resumirCuenta);
}

const RUTAS_DOCUMENTO: Record<string, (id: string) => string> = {
  factura: rutaFactura,
  factura_proveedor: rutaCompra,
  pago_recibido: rutaPagoRecibido,
  pago_proveedor: rutaPagoProveedor,
  gasto_menor: rutaGasto,
  nota_credito_venta: rutaNotaCreditoVenta,
  nota_credito_compra: rutaNotaCreditoCompra,
  nota_debito: rutaNotaDebitoVenta,
  conciliacion: rutaConciliacion,
};

function rutaDocumento(tipo: string, origenId: string | null, asientoId: string): string | null {
  if (tipo === "transferencia" || tipo === "deposito") return rutaTransferencia(asientoId);
  if (tipo === "manual" || tipo === "anulacion") return rutaAsiento(asientoId);
  if (origenId == null) return null;

  return RUTAS_DOCUMENTO[tipo]?.(origenId) ?? null;
}

function contactoDesdeFila(fila: Embed<ContactoFila>): ContactoFila | null {
  return primero(fila);
}

function contactoVinculado(fila: Embed<ContactoFila> | ContactoFila | null): TerceroVinculado | null {
  const contacto = Array.isArray(fila) || fila == null ? contactoDesdeFila(fila) : fila;
  if (!contacto) return null;
  return { id: contacto.id, nombre: contacto.nombre, rncCedula: contacto.rnc_cedula ?? null };
}

export function referenciaDocumento(ncf: string | null | undefined, numero: number | null | undefined): string | null {
  const comprobante = ncf?.trim();
  if (comprobante) return comprobante;
  return numero == null ? null : `#${numero}`;
}

interface RespuestaConsulta<Fila> {
  data: Fila[] | null;
  error: { message: string } | null;
}

const CONCURRENCIA_LOTES = 8;

/** Lotes de 200 como `consultarEnLotes`, pero con concurrencia acotada para cuentas con miles de movimientos. */
async function consultarEnLotesParalelo<Fila>(
  ids: readonly string[],
  consulta: (lote: string[]) => PromiseLike<RespuestaConsulta<Fila>>,
): Promise<RespuestaConsulta<Fila>> {
  const lotes: string[][] = [];
  for (let inicio = 0; inicio < ids.length; inicio += 200) lotes.push(ids.slice(inicio, inicio + 200));

  const respuestas: (RespuestaConsulta<Fila> | undefined)[] = Array.from({ length: lotes.length });
  let siguiente = 0;
  let fallo: { message: string } | null = null;

  async function trabajador(): Promise<void> {
    while (fallo == null) {
      const indice = siguiente;
      siguiente += 1;
      if (indice >= lotes.length) return;
      const respuesta = await consulta(lotes[indice] ?? []);
      if (respuesta.error) {
        fallo = respuesta.error;
        return;
      }
      respuestas[indice] = respuesta;
    }
  }

  await Promise.all(Array.from({ length: Math.min(CONCURRENCIA_LOTES, lotes.length) }, () => trabajador()));
  if (fallo != null) return { data: null, error: fallo };
  return { data: respuestas.flatMap((respuesta) => respuesta?.data ?? []), error: null };
}

/** Paginación de 1,000 con concurrencia acotada: descubre el final cuando una página llega corta. */
async function paginarConsultaParalela<Fila>(
  consulta: (desde: number, hasta: number) => PromiseLike<RespuestaConsulta<Fila>>,
): Promise<RespuestaConsulta<Fila>> {
  const primera = await consulta(0, 999);
  if (primera.error) return { data: null, error: primera.error };
  const filas = [...(primera.data ?? [])];
  if ((primera.data ?? []).length < 1000) return { data: filas, error: null };

  let inicio = 1000;
  for (;;) {
    const rangos = Array.from({ length: CONCURRENCIA_LOTES }, (_, indice) => {
      const desde = inicio + indice * 1000;
      return [desde, desde + 999] as const;
    });
    const respuestas = await Promise.all(rangos.map(([desde, hasta]) => consulta(desde, hasta)));
    const error = respuestas.find((respuesta) => respuesta.error)?.error;
    if (error) return { data: null, error };

    let llegoCorta = false;
    for (const respuesta of respuestas) {
      const lote = respuesta.data ?? [];
      filas.push(...lote);
      if (lote.length < 1000) llegoCorta = true;
    }
    if (llegoCorta) return { data: filas, error: null };
    inicio += CONCURRENCIA_LOTES * 1000;
  }
}

interface InfoDocumento {
  numero: number | null;
  ncf: string | null;
  contacto: TerceroVinculado | null;
  estado: string | null;
  descripcion: string | null;
  referencias: string[];
}

interface DocumentoConContactoFila {
  id: string;
  numero: number;
  ncf: string | null;
  estado: string;
  notas: string | null;
  contactos: Embed<ContactoFila>;
}

interface GastoDocumentoFila {
  id: string;
  numero: number;
  ncf: string | null;
  estado: string;
  descripcion: string;
  contactos: Embed<ContactoFila>;
}

interface FacturaReferenciaFila {
  numero: number;
  ncf: string | null;
}

interface PagoRecibidoDocumentoFila {
  id: string;
  numero: number;
  estado: string;
  notas: string | null;
  contactos: Embed<ContactoFila>;
  facturas: Embed<FacturaReferenciaFila>;
  pago_recibido_aplicaciones: { facturas: Embed<FacturaReferenciaFila> }[] | null;
}

interface PagoProveedorDocumentoFila {
  id: string;
  numero: number;
  estado: string;
  notas: string | null;
  contactos: Embed<ContactoFila>;
  facturas_proveedor: Embed<FacturaReferenciaFila>;
  pago_proveedor_aplicaciones: { facturas_proveedor: Embed<FacturaReferenciaFila> }[] | null;
}

function infoDocumentoBase(fila: DocumentoConContactoFila): InfoDocumento {
  const referencia = referenciaDocumento(fila.ncf, fila.numero);
  return {
    numero: fila.numero,
    ncf: fila.ncf,
    contacto: contactoVinculado(fila.contactos),
    estado: fila.estado,
    descripcion: fila.notas,
    referencias: referencia ? [referencia] : [],
  };
}

function referenciasUnicas(facturas: readonly (FacturaReferenciaFila | null)[]): string[] {
  const referencias = new Set<string>();
  for (const factura of facturas) {
    const referencia = referenciaDocumento(factura?.ncf, factura?.numero);
    if (referencia) referencias.add(referencia);
  }
  return [...referencias].sort((a, b) => a.localeCompare(b, "es"));
}

function infoPagoRecibido(fila: PagoRecibidoDocumentoFila): InfoDocumento {
  const facturas = [primero(fila.facturas)];
  for (const aplicacion of fila.pago_recibido_aplicaciones ?? []) {
    facturas.push(primero(aplicacion.facturas));
  }

  return {
    numero: fila.numero,
    ncf: null,
    contacto: contactoVinculado(fila.contactos),
    estado: fila.estado,
    descripcion: fila.notas,
    referencias: referenciasUnicas(facturas),
  };
}

function infoPagoProveedor(fila: PagoProveedorDocumentoFila): InfoDocumento {
  const facturas = [primero(fila.facturas_proveedor)];
  for (const aplicacion of fila.pago_proveedor_aplicaciones ?? []) {
    facturas.push(primero(aplicacion.facturas_proveedor));
  }

  return {
    numero: fila.numero,
    ncf: null,
    contacto: contactoVinculado(fila.contactos),
    estado: fila.estado,
    descripcion: fila.notas,
    referencias: referenciasUnicas(facturas),
  };
}

async function cargarDocumentosConContacto(
  cliente: Cliente,
  tabla: "facturas" | "facturas_proveedor" | "notas_credito_venta" | "notas_credito_compra" | "notas_debito_venta",
  ids: string[],
): Promise<Map<string, InfoDocumento>> {
  const { data, error } = await consultarEnLotesParalelo(ids, (lote) =>
    cliente
      .from(tabla)
      .select("id, numero, ncf, estado, notas, contactos(id, nombre, rnc_cedula)")
      .in("id", lote)
      .returns<DocumentoConContactoFila[]>(),
  );
  if (error) throw new Error(error.message);

  return new Map((data ?? []).map((fila) => [fila.id, infoDocumentoBase(fila)]));
}

async function cargarGastosMenores(cliente: Cliente, ids: string[]): Promise<Map<string, InfoDocumento>> {
  const { data, error } = await consultarEnLotesParalelo(ids, (lote) =>
    cliente
      .from("gastos_menores")
      .select("id, numero, ncf, estado, descripcion, contactos(id, nombre, rnc_cedula)")
      .in("id", lote)
      .returns<GastoDocumentoFila[]>(),
  );
  if (error) throw new Error(error.message);

  return new Map(
    (data ?? []).map((fila) => {
      const referencia = referenciaDocumento(fila.ncf, fila.numero);
      return [
        fila.id,
        {
          numero: fila.numero,
          ncf: fila.ncf,
          contacto: contactoVinculado(fila.contactos),
          estado: fila.estado,
          descripcion: fila.descripcion,
          referencias: referencia ? [referencia] : [],
        },
      ];
    }),
  );
}

async function cargarPagosRecibidos(cliente: Cliente, ids: string[]): Promise<Map<string, InfoDocumento>> {
  const { data, error } = await consultarEnLotesParalelo(ids, (lote) =>
    cliente
      .from("pagos_recibidos")
      .select(
        "id, numero, estado, notas, contactos(id, nombre, rnc_cedula), facturas(numero, ncf), pago_recibido_aplicaciones(facturas(numero, ncf))",
      )
      .in("id", lote)
      .returns<PagoRecibidoDocumentoFila[]>(),
  );
  if (error) throw new Error(error.message);

  return new Map((data ?? []).map((fila) => [fila.id, infoPagoRecibido(fila)]));
}

async function cargarPagosProveedor(cliente: Cliente, ids: string[]): Promise<Map<string, InfoDocumento>> {
  const { data, error } = await consultarEnLotesParalelo(ids, (lote) =>
    cliente
      .from("pagos_proveedor")
      .select(
        "id, numero, estado, notas, contactos(id, nombre, rnc_cedula), facturas_proveedor(numero, ncf), pago_proveedor_aplicaciones(facturas_proveedor(numero, ncf))",
      )
      .in("id", lote)
      .returns<PagoProveedorDocumentoFila[]>(),
  );
  if (error) throw new Error(error.message);

  return new Map((data ?? []).map((fila) => [fila.id, infoPagoProveedor(fila)]));
}

async function datosDocumento(cliente: Cliente, tipo: string, ids: string[]): Promise<Map<string, InfoDocumento>> {
  if (ids.length === 0) return new Map();

  switch (tipo) {
    case "factura":
      return cargarDocumentosConContacto(cliente, "facturas", ids);
    case "factura_proveedor":
      return cargarDocumentosConContacto(cliente, "facturas_proveedor", ids);
    case "gasto_menor":
      return cargarGastosMenores(cliente, ids);
    case "pago_recibido":
      return cargarPagosRecibidos(cliente, ids);
    case "pago_proveedor":
      return cargarPagosProveedor(cliente, ids);
    case "nota_credito_venta":
      return cargarDocumentosConContacto(cliente, "notas_credito_venta", ids);
    case "nota_credito_compra":
      return cargarDocumentosConContacto(cliente, "notas_credito_compra", ids);
    case "nota_debito":
      return cargarDocumentosConContacto(cliente, "notas_debito_venta", ids);
    default:
      return new Map();
  }
}

function referenciasDelDocumento(info: InfoDocumento | undefined): { directa: string | null; todas: string[] } {
  const directa = info ? referenciaDocumento(info.ncf, info.numero) : null;
  if (info != null && info.referencias.length > 0) return { directa, todas: [...info.referencias] };
  return { directa, todas: directa ? [directa] : [] };
}

function construirDocumentoVinculado(asiento: AsientoFila, info: InfoDocumento | undefined): DocumentoVinculado {
  const base = ETIQUETAS_DOCUMENTO[asiento.origen_tipo] ?? "Documento";
  const { directa, todas } = referenciasDelDocumento(info);

  return {
    etiqueta: info?.numero != null ? `${base} #${info.numero}` : base,
    href: rutaDocumento(asiento.origen_tipo, asiento.origen_id, asiento.id),
    contacto: info?.contacto ?? null,
    referencia: directa ?? todas[0] ?? null,
    referencias: todas,
    estado: info?.estado ?? null,
    descripcion: info?.descripcion ?? null,
  };
}

async function cargarDocumentos(cliente: Cliente, asientos: AsientoFila[]): Promise<Map<string, DocumentoVinculado>> {
  const idsPorTipo = new Map<string, Set<string>>();

  for (const asiento of asientos) {
    if (asiento.origen_id == null) continue;
    const ids = idsPorTipo.get(asiento.origen_tipo) ?? new Set<string>();
    ids.add(asiento.origen_id);
    idsPorTipo.set(asiento.origen_tipo, ids);
  }

  const infosPorTipo = new Map<string, Map<string, InfoDocumento>>();
  await Promise.all(
    [...idsPorTipo.entries()].map(async ([tipo, ids]) => {
      infosPorTipo.set(tipo, await datosDocumento(cliente, tipo, [...ids]));
    }),
  );

  return new Map(
    asientos.map((asiento) => {
      const info = asiento.origen_id ? infosPorTipo.get(asiento.origen_tipo)?.get(asiento.origen_id) : undefined;
      return [asiento.id, construirDocumentoVinculado(asiento, info)];
    }),
  );
}

function convertirContrapartida(fila: ContrapartidaJoin): ContrapartidaBanco {
  const cuenta = primero(fila.cuentas);
  return {
    id: fila.id,
    cuentaId: fila.cuenta_id,
    cuentaCodigo: cuenta?.codigo ?? null,
    cuentaNombre: cuenta?.nombre ?? null,
    contacto: contactoVinculado(fila.contactos),
    descripcion: fila.descripcion,
    debito: fila.debito,
    credito: fila.credito,
  };
}

async function cargarContrapartidas(
  cliente: Cliente,
  asientoIds: readonly string[],
): Promise<Map<string, ContrapartidaBanco[]>> {
  const { data, error } = await consultarEnLotesParalelo(asientoIds, (lote) =>
    paginarConsulta((inicio, fin) =>
      cliente
        .from("asiento_lineas")
        .select(
          "id, asiento_id, cuenta_id, contacto_id, descripcion, debito, credito, cuentas(codigo, nombre), contactos(id, nombre, rnc_cedula)",
        )
        .in("asiento_id", lote)
        .order("id")
        .range(inicio, fin)
        .returns<ContrapartidaJoin[]>(),
    ),
  );

  if (error) throw new Error(error.message);

  const mapa = new Map<string, ContrapartidaBanco[]>();
  for (const fila of data ?? []) {
    const contrapartidas = mapa.get(fila.asiento_id) ?? [];
    contrapartidas.push(convertirContrapartida(fila));
    mapa.set(fila.asiento_id, contrapartidas);
  }
  return mapa;
}

async function cargarLineasConciliadas(
  cliente: Cliente,
  cuentaId: string,
  lineaIds: readonly string[],
): Promise<Set<string>> {
  const { data: conciliaciones, error: errorConciliaciones } = await cliente
    .from("conciliaciones")
    .select("id")
    .eq("cuenta_id", cuentaId)
    .returns<{ id: string }[]>();

  if (errorConciliaciones) throw new Error(errorConciliaciones.message);
  const conciliacionIds = (conciliaciones ?? []).map((conciliacion) => conciliacion.id);
  if (conciliacionIds.length === 0) return new Set();

  const { data, error } = await consultarEnLotesParalelo(conciliacionIds, (lote) =>
    paginarConsulta((inicio, fin) =>
      cliente
        .from("conciliacion_movimientos")
        .select("asiento_linea_id")
        .in("conciliacion_id", lote)
        .order("asiento_linea_id")
        .range(inicio, fin)
        .returns<ConciliacionMovimientoFila[]>(),
    ),
  );

  if (error) throw new Error(error.message);
  const propias = new Set(lineaIds);
  return new Set((data ?? []).map((fila) => fila.asiento_linea_id).filter((id) => propias.has(id)));
}

async function cargarLineasConciliadasVisibles(cliente: Cliente, lineaIds: readonly string[]): Promise<Set<string>> {
  if (lineaIds.length === 0) return new Set();

  const { data, error } = await cliente
    .from("conciliacion_movimientos")
    .select("asiento_linea_id")
    .in("asiento_linea_id", [...lineaIds])
    .returns<ConciliacionMovimientoFila[]>();

  if (error) throw new Error(error.message);
  return new Set((data ?? []).map((fila) => fila.asiento_linea_id));
}

async function cargarAsientosPorIds(cliente: Cliente, ids: readonly string[]): Promise<Map<string, AsientoFila>> {
  const { data, error } = await consultarEnLotesParalelo(ids, (lote) =>
    cliente
      .from("asientos")
      .select("id, numero, fecha, descripcion, origen_tipo, origen_id")
      .in("id", lote)
      .returns<AsientoFila[]>(),
  );

  if (error) throw new Error(error.message);
  return new Map((data ?? []).map((asiento) => [asiento.id, asiento]));
}

async function cargarContactosPorIds(cliente: Cliente, ids: readonly string[]): Promise<Map<string, ContactoFila>> {
  if (ids.length === 0) return new Map();
  const { data, error } = await consultarEnLotesParalelo(ids, (lote) =>
    cliente.from("contactos").select("id, nombre, rnc_cedula").in("id", lote).returns<ContactoFila[]>(),
  );

  if (error) throw new Error(error.message);
  return new Map((data ?? []).map((contacto) => [contacto.id, contacto]));
}

async function cargarCuentaLinea(cliente: Cliente, cuentaId: string): Promise<CuentaLineaBanco | null> {
  const { data, error } = await cliente
    .from("cuentas")
    .select("id, codigo, nombre")
    .eq("id", cuentaId)
    .returns<CuentaLineaBanco[]>();

  if (error) throw new Error(error.message);
  return data?.[0] ?? null;
}

/**
 * Lee las líneas de la cuenta sin join gigante y luego resuelve asientos,
 * contactos y cuenta por lotes indexados. El join `asientos!inner` sobre
 * miles de movimientos agota el statement_timeout de producción.
 */
export async function cargarLineasCuenta(cliente: Cliente, cuentaId: string, hasta?: string): Promise<LineaBanco[]> {
  const consulta = (inicio: number, fin: number) =>
    cliente
      .from("asiento_lineas")
      .select("id, asiento_id, cuenta_id, contacto_id, descripcion, debito, credito")
      .eq("cuenta_id", cuentaId)
      .order("id")
      .range(inicio, fin)
      .returns<LineaBaseFila[]>();

  const { data: filas, error } = await paginarConsultaParalela(consulta);

  if (error) throw new Error(error.message);
  if (filas == null || filas.length === 0) return [];

  const asientoIds = [...new Set(filas.map((linea) => linea.asiento_id))];
  const contactoIds = [...new Set(filas.flatMap((linea) => (linea.contacto_id ? [linea.contacto_id] : [])))];
  const [asientosPorId, contactosPorId, cuenta] = await Promise.all([
    cargarAsientosPorIds(cliente, asientoIds),
    cargarContactosPorIds(cliente, contactoIds),
    cargarCuentaLinea(cliente, cuentaId),
  ]);

  const lineasBase = filas.flatMap((fila) => {
    const asiento = asientosPorId.get(fila.asiento_id);
    if (!asiento || (hasta != null && asiento.fecha > hasta)) return [];
    const contacto = fila.contacto_id ? (contactosPorId.get(fila.contacto_id) ?? null) : null;

    return [
      {
        id: fila.id,
        asientoId: asiento.id,
        asientoNumero: asiento.numero,
        asientoDescripcion: asiento.descripcion,
        origenTipo: asiento.origen_tipo,
        fecha: asiento.fecha,
        descripcion: fila.descripcion,
        debito: fila.debito,
        credito: fila.credito,
        cuenta,
        documento: { etiqueta: "Documento", href: null } as DocumentoVinculado,
        contactoLinea: contactoVinculado(contacto),
        contrapartidas: [] as ContrapartidaBanco[],
        conciliado: false,
      },
    ];
  });

  if (lineasBase.length === 0) return [];

  const asientos = [
    ...new Map(lineasBase.map((linea) => [linea.asientoId, asientosPorId.get(linea.asientoId) ?? null])).values(),
  ].flatMap((asiento) => (asiento ? [asiento] : []));
  const lineaIds = lineasBase.map((linea) => linea.id);

  const [documentos, contrapartidasPorAsiento, lineasConciliadas] = await Promise.all([
    cargarDocumentos(cliente, asientos),
    cargarContrapartidas(
      cliente,
      asientos.map((asiento) => asiento.id),
    ),
    cargarLineasConciliadas(cliente, cuentaId, lineaIds),
  ]);

  return lineasBase
    .map((linea) => {
      const contrapartidas = contrapartidasPorAsiento.get(linea.asientoId) ?? [];
      return {
        ...linea,
        documento: documentos.get(linea.asientoId) ?? linea.documento,
        contrapartidas: contrapartidas.filter((contrapartida) => contrapartida.id !== linea.id),
        conciliado: lineasConciliadas.has(linea.id),
      };
    })
    .sort((a, b) => a.fecha.localeCompare(b.fecha) || a.asientoNumero - b.asientoNumero || a.id.localeCompare(b.id));
}

type FilaMovimientoPagina = Database["public"]["Functions"]["bancos_movimientos_pagina"]["Returns"][number];

interface CuentaDetalleFila {
  id: string;
  codigo: string;
  nombre: string;
  tipo_banco: string | null;
  numero_cuenta: string | null;
  descripcion: string | null;
  es_caja_banco: boolean;
  tipo: string;
  naturaleza: string;
  padre_id: string | null;
  acepta_movimientos: boolean;
  activa: boolean;
}

export interface OpcionesDetalleCuentaBanco {
  desde?: string;
  hasta?: string;
  pagina?: number;
  tamano?: number;
}

export interface DetalleCuentaBanco {
  cuenta: {
    id: string;
    codigo: string;
    nombre: string;
    tipoBanco: string | null;
    numeroCuenta: string | null;
    descripcion: string | null;
    tipo: string;
    naturaleza: string;
    padreId: string | null;
    aceptaMovimientos: boolean;
    activa: boolean;
  };
  saldoActualCentavos: number;
  saldoCorteCentavos: number;
  movimientos: MovimientoBanco[];
  saldoCentavos: number;
  totalEntradasCentavos: number;
  totalSalidasCentavos: number;
  tieneMovimientos: boolean;
  totalFilas: number;
  pagina: number;
  tamano: number;
}

function centavosSaldo(valor: number | string | null | undefined): number {
  if (valor == null) return 0;
  const numero = typeof valor === "number" ? valor : Number(valor);
  return Number.isFinite(numero) ? Math.round(numero * 100) : 0;
}

function enteroPositivo(valor: number | undefined, defecto: number): number {
  if (valor == null || !Number.isSafeInteger(valor) || valor < 1) return defecto;
  return valor;
}

function enteroNoNegativo(valor: number | string | null | undefined): number {
  const numero = Number(valor ?? 0);
  return Number.isFinite(numero) ? Math.max(0, Math.trunc(numero)) : 0;
}

async function enriquecerMovimientosPagina(
  cliente: Cliente,
  cuenta: CuentaLineaBanco,
  filas: readonly FilaMovimientoPagina[],
): Promise<MovimientoBanco[]> {
  if (filas.length === 0) return [];

  const asientosPorId = new Map<string, AsientoFila>();
  for (const fila of filas) {
    if (asientosPorId.has(fila.asiento_id)) continue;
    asientosPorId.set(fila.asiento_id, {
      id: fila.asiento_id,
      numero: fila.asiento_numero,
      fecha: fila.fecha,
      descripcion: fila.asiento_descripcion,
      origen_tipo: fila.origen_tipo,
      origen_id: fila.origen_id,
    });
  }

  const asientos = [...asientosPorId.values()];
  const lineaIds = filas.map((fila) => fila.linea_id);
  const contactoIds = [...new Set(filas.flatMap((fila) => (fila.contacto_id ? [fila.contacto_id] : [])))];

  const [documentos, contrapartidasPorAsiento, lineasConciliadas, contactosPorId] = await Promise.all([
    cargarDocumentos(cliente, asientos),
    cargarContrapartidas(
      cliente,
      asientos.map((asiento) => asiento.id),
    ),
    cargarLineasConciliadasVisibles(cliente, lineaIds),
    cargarContactosPorIds(cliente, contactoIds),
  ]);

  return filas.map((fila) => {
    const contacto = fila.contacto_id ? (contactosPorId.get(fila.contacto_id) ?? null) : null;
    const linea: LineaBanco = {
      id: fila.linea_id,
      asientoId: fila.asiento_id,
      asientoNumero: fila.asiento_numero,
      asientoDescripcion: fila.asiento_descripcion,
      origenTipo: fila.origen_tipo,
      fecha: fila.fecha,
      descripcion: fila.descripcion,
      debito: fila.debito,
      credito: fila.credito,
      cuenta,
      documento: documentos.get(fila.asiento_id) ?? { etiqueta: "Documento", href: null },
      contactoLinea: contactoVinculado(contacto),
      contrapartidas: (contrapartidasPorAsiento.get(fila.asiento_id) ?? []).filter(
        (contrapartida) => contrapartida.id !== fila.linea_id,
      ),
      conciliado: lineasConciliadas.has(fila.linea_id),
    };
    const cuentaContable = resolverCuentaContable(linea);

    return {
      id: linea.id,
      asientoId: linea.asientoId,
      asientoNumero: linea.asientoNumero,
      fecha: linea.fecha,
      descripcion: linea.descripcion,
      documento: linea.documento,
      tercero: resolverTerceroMovimiento(linea),
      conciliado: linea.conciliado,
      cuentaContableResumen: cuentaContable.resumen,
      cuentaContableDetalle: cuentaContable.detalle,
      estado: resolverEstadoMovimiento(linea),
      entradaCentavos: centavosSaldo(fila.debito),
      salidaCentavos: centavosSaldo(fila.credito),
      saldoCentavos: centavosSaldo(fila.saldo_posterior),
    };
  });
}

interface ParametrosMovimientosRpc {
  cliente: Cliente;
  cuentaId: string;
  desde?: string;
  hasta?: string;
  limite: number;
  desplazamiento: number;
}

async function consultarMovimientosRpc({
  cliente,
  cuentaId,
  desde,
  hasta,
  limite,
  desplazamiento,
}: ParametrosMovimientosRpc): Promise<FilaMovimientoPagina[]> {
  const { data, error } = await cliente.rpc("bancos_movimientos_pagina", {
    p_cuenta_id: cuentaId,
    p_desde: desde,
    p_hasta: hasta,
    p_limit: limite,
    p_offset: desplazamiento,
  });

  if (error) throw new Error(error.message);
  return data ?? [];
}

interface PaginaMovimientosRpc {
  filas: FilaMovimientoPagina[];
  pagina: number;
  filaFiltrada: FilaMovimientoPagina | undefined;
}

async function consultarPaginaMovimientos(
  cliente: Cliente,
  cuentaId: string,
  desde: string | undefined,
  hasta: string | undefined,
  paginaPedida: number,
  tamano: number,
): Promise<PaginaMovimientosRpc> {
  const filas = await consultarMovimientosRpc({
    cliente,
    cuentaId,
    desde,
    hasta,
    limite: tamano,
    desplazamiento: (paginaPedida - 1) * tamano,
  });
  if (filas.length > 0) return { filas, pagina: paginaPedida, filaFiltrada: filas[0] };
  if (paginaPedida === 1) return { filas, pagina: paginaPedida, filaFiltrada: undefined };

  const primeras = await consultarMovimientosRpc({ cliente, cuentaId, desde, hasta, limite: 1, desplazamiento: 0 });
  const filaPrimera = primeras[0];
  const totalFilas = enteroNoNegativo(filaPrimera?.total_filas);
  const ultimaPagina = Math.max(1, Math.ceil(totalFilas / tamano));
  if (totalFilas === 0 || paginaPedida <= ultimaPagina) {
    return { filas, pagina: paginaPedida, filaFiltrada: filaPrimera };
  }

  const corregidas = await consultarMovimientosRpc({
    cliente,
    cuentaId,
    desde,
    hasta,
    limite: tamano,
    desplazamiento: (ultimaPagina - 1) * tamano,
  });
  return { filas: corregidas, pagina: ultimaPagina, filaFiltrada: corregidas[0] ?? filaPrimera };
}

interface MetadatosMovimientosRpc {
  filaCorte: FilaMovimientoPagina | undefined;
  filaCuenta: FilaMovimientoPagina | undefined;
}

async function completarMetadatosMovimientos(
  cliente: Cliente,
  cuentaId: string,
  hasta: string | undefined,
  filas: readonly FilaMovimientoPagina[],
  filaFiltrada: FilaMovimientoPagina | undefined,
): Promise<MetadatosMovimientosRpc> {
  if (filas.length > 0 || filaFiltrada != null) return { filaCorte: filaFiltrada, filaCuenta: filaFiltrada };

  const corte = await consultarMovimientosRpc({ cliente, cuentaId, hasta, limite: 1, desplazamiento: 0 });
  const filaCorte = corte[0];
  if (filaCorte != null) return { filaCorte, filaCuenta: filaCorte };

  const cuentaMovimientos = await consultarMovimientosRpc({ cliente, cuentaId, limite: 1, desplazamiento: 0 });
  return { filaCorte: undefined, filaCuenta: cuentaMovimientos[0] };
}

export async function getDetalleCuentaBanco(
  id: string,
  opciones: OpcionesDetalleCuentaBanco = {},
): Promise<DetalleCuentaBanco | null> {
  if (!z.uuid().safeParse(id).success) return null;

  const desde = opciones.desde;
  const hasta = opciones.hasta;
  const tamano = enteroPositivo(opciones.tamano, 10);
  const paginaPedida = enteroPositivo(opciones.pagina, 1);
  const cliente = await createClient();
  const { data: cuenta, error } = await cliente
    .from("cuentas")
    .select(
      "id, codigo, nombre, tipo_banco, numero_cuenta, descripcion, es_caja_banco, tipo, naturaleza, padre_id, acepta_movimientos, activa",
    )
    .eq("id", id)
    .maybeSingle()
    .returns<CuentaDetalleFila | null>();

  if (error) throw new Error(error.message);
  if (!cuenta?.es_caja_banco) return null;

  const resultado = await consultarPaginaMovimientos(cliente, id, desde, hasta, paginaPedida, tamano);
  const { filaCorte, filaCuenta } = await completarMetadatosMovimientos(
    cliente,
    id,
    hasta,
    resultado.filas,
    resultado.filaFiltrada,
  );
  const cuentaLinea = { id: cuenta.id, codigo: cuenta.codigo, nombre: cuenta.nombre };
  const movimientos = await enriquecerMovimientosPagina(cliente, cuentaLinea, resultado.filas);
  const saldoCorteCentavos = filaCorte ? centavosSaldo(filaCorte.saldo_corte) : 0;
  const filaFiltrada = resultado.filaFiltrada;

  return {
    cuenta: {
      id: cuenta.id,
      codigo: cuenta.codigo,
      nombre: cuenta.nombre,
      tipoBanco: cuenta.tipo_banco,
      numeroCuenta: cuenta.numero_cuenta,
      descripcion: cuenta.descripcion,
      tipo: cuenta.tipo,
      naturaleza: cuenta.naturaleza,
      padreId: cuenta.padre_id,
      aceptaMovimientos: cuenta.acepta_movimientos,
      activa: cuenta.activa,
    },
    saldoActualCentavos: centavosSaldo(
      filaFiltrada?.saldo_actual ?? filaCorte?.saldo_actual ?? filaCuenta?.saldo_actual,
    ),
    saldoCorteCentavos,
    movimientos,
    saldoCentavos: saldoCorteCentavos,
    totalEntradasCentavos: centavosSaldo(filaFiltrada?.total_entradas),
    totalSalidasCentavos: centavosSaldo(filaFiltrada?.total_salidas),
    tieneMovimientos:
      filaFiltrada?.tiene_movimientos ?? filaCorte?.tiene_movimientos ?? filaCuenta?.tiene_movimientos ?? false,
    totalFilas: enteroNoNegativo(filaFiltrada?.total_filas),
    pagina: resultado.pagina,
    tamano,
  };
}

export function normalizarFecha(valor: string | undefined): string | undefined {
  if (valor == null || !/^\d{4}-\d{2}-\d{2}$/.test(valor)) return undefined;
  return valor;
}

interface LineaAsientoFila {
  id: string;
  descripcion: string | null;
  debito: number;
  credito: number;
  cuentas: { id: string; codigo: string; nombre: string } | null;
  contactos: { id: string; nombre: string } | null;
  centros_costo: { nombre: string } | null;
}

export interface LineaAsientoBanco {
  id: string;
  descripcion: string | null;
  debito: number;
  credito: number;
  cuenta: { id: string; codigo: string; nombre: string } | null;
  contacto: { id: string; nombre: string } | null;
  centroCosto: string | null;
}

export interface AsientoBanco {
  id: string;
  numero: number;
  fecha: string;
  descripcion: string;
  lineas: LineaAsientoBanco[];
}

/** Asiento completo de un movimiento de la cuenta, para la sección de la ficha. */
export async function getAsientoBanco(asientoId: string): Promise<AsientoBanco | null> {
  if (!z.uuid().safeParse(asientoId).success) return null;

  const cliente = await createClient();
  const { data: asiento, error } = await cliente
    .from("asientos")
    .select("id, numero, fecha, descripcion")
    .eq("id", asientoId)
    .maybeSingle()
    .returns<{ id: string; numero: number; fecha: string; descripcion: string } | null>();

  if (error) throw new Error(error.message);
  if (!asiento) return null;

  const { data: lineas, error: errorLineas } = await cliente
    .from("asiento_lineas")
    .select(
      "id, descripcion, debito, credito, cuentas(id, codigo, nombre), contactos(id, nombre), centros_costo(nombre)",
    )
    .eq("asiento_id", asientoId)
    .order("id")
    .returns<LineaAsientoFila[]>();

  if (errorLineas) throw new Error(errorLineas.message);

  return {
    id: asiento.id,
    numero: asiento.numero,
    fecha: asiento.fecha,
    descripcion: asiento.descripcion,
    lineas: (lineas ?? []).map((linea) => ({
      id: linea.id,
      descripcion: linea.descripcion,
      debito: linea.debito,
      credito: linea.credito,
      cuenta: linea.cuentas,
      contacto: linea.contactos,
      centroCosto: linea.centros_costo?.nombre ?? null,
    })),
  };
}

/**
 * Asiento que muestra la ficha: el del movimiento elegido (?asiento=) si toca
 * la cuenta, si no el del movimiento más reciente del período.
 */
export async function resolverAsientoCuenta(
  movimientos: MovimientoBanco[],
  cuentaId: string,
  asientoParam: string | undefined,
): Promise<AsientoBanco | null> {
  const reciente = movimientos[0] ?? null;
  const elegido = asientoParam != null && z.uuid().safeParse(asientoParam).success ? asientoParam : reciente?.asientoId;
  if (!elegido) return null;

  const asiento = await getAsientoBanco(elegido);
  if (asiento?.lineas.some((linea) => linea.cuenta?.id === cuentaId)) return asiento;
  if (reciente && elegido !== reciente.asientoId) return getAsientoBanco(reciente.asientoId);
  return null;
}

export interface PuntoIngresosGastos {
  /** "2026-11" */
  clave: string;
  /** "Noviembre" */
  mes: string;
  ingresosCentavos: number;
  gastosCentavos: number;
}

const NOMBRES_MES = [
  "Enero",
  "Febrero",
  "Marzo",
  "Abril",
  "Mayo",
  "Junio",
  "Julio",
  "Agosto",
  "Septiembre",
  "Octubre",
  "Noviembre",
  "Diciembre",
];

/**
 * Entradas y salidas de las cuentas de caja/banco por mes, últimos 6 meses
 * (gráfica de la lista de bancos). Las transferencias entre cuentas propias
 * se excluyen en la agregación precalculada de Postgres.
 */
export async function getIngresosGastosMensual(): Promise<PuntoIngresosGastos[]> {
  const hoy = hoyRD();
  const anio = Number(hoy.slice(0, 4));
  const mes = Number(hoy.slice(5, 7));

  const puntos: PuntoIngresosGastos[] = [];
  for (let atras = 5; atras >= 0; atras--) {
    const indice = anio * 12 + (mes - 1) - atras;
    const anioMes = Math.floor(indice / 12);
    const numeroMes = (indice % 12) + 1;
    puntos.push({
      clave: `${anioMes}-${String(numeroMes).padStart(2, "0")}`,
      mes: NOMBRES_MES[numeroMes - 1] ?? "",
      ingresosCentavos: 0,
      gastosCentavos: 0,
    });
  }

  const cliente = await createClient();
  const { data, error } = await cliente.rpc("bancos_ingresos_gastos_mensual", { p_meses: 6, p_hasta: hoy });

  if (error) throw new Error(error.message);

  const porClave = new Map((data ?? []).map((fila) => [fila.clave, fila]));
  return puntos.map((punto) => {
    const fila = porClave.get(punto.clave);
    if (!fila) return punto;
    return {
      ...punto,
      ingresosCentavos: centavosSaldo(fila.ingresos),
      gastosCentavos: centavosSaldo(fila.gastos),
    };
  });
}
