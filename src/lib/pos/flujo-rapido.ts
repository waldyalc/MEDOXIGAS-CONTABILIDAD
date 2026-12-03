import type { ContactoBuscado } from "@/lib/contactos/seleccion";
import type { Empresa } from "@/lib/facturacion/tipos";
import type { Numeracion } from "@/lib/numeraciones/tipos";

import {
  calcularLineaPOS,
  centavosATexto,
  centavosDeDecimal,
  compararMontos,
  type PagoPOSArmado,
  sumarMontos,
} from "./calculo";
import { esquemaVenta, mensajeValidacion } from "./esquemas";
import type { EntradaTicketOffline } from "./impresion";
import type { CopiasImpresionDirecta, ResultadoImpresionDirecta } from "./impresion-directa";
import type { Decimal, LineaVenta, PlantillaTicket, VentaPOSResultado } from "./tipos";
import { armarVentaLocalResultado } from "./venta-local";

/**
 * Flujo rápido de teclado del POS.
 *
 * La parte de entrada es una máquina explícita y pura: Enter queda reservado
 * para cerrar lecturas del scanner; la tecla «+» acepta el catálogo/código y,
 * solo con el buscador vacío, abre cobro directamente en efectivo. Dentro del
 * cobro, Enter y «+» bajan por métodos → efectivo → cobrar → nueva venta.
 * Nada aquí imprime ni navega: los componentes ejecutan la acción decidida.
 */

export type AccionCatalogoPOS =
  | { tipo: "agregar-resaltado"; indice: number }
  | { tipo: "agregar-unico"; indice: 0 }
  | { tipo: "buscar-codigo"; codigo: string }
  | { tipo: "abrir-checkout" }
  | { tipo: "ignorar" };

export function esCodigoBarrasRapidoPOS(texto: string): boolean {
  return /^\d{4,}$/.test(texto);
}

/**
 * Enter en el buscador es exclusivamente el terminador del scanner. Cualquier
 * código capturado de 2+ caracteres —incluidos códigos alfanuméricos— se busca
 * por coincidencia exacta antes que cualquier resultado visual del catálogo.
 */
export function resolverEnterCatalogoPOS(entrada: { texto: string }): AccionCatalogoPOS {
  const codigo = entrada.texto.trim();
  if (codigo.length >= 2) return { tipo: "buscar-codigo", codigo };
  return { tipo: "ignorar" };
}

/** Prioridad estricta de «+» en catálogo: producto/código siempre gana al cobro. */
export function resolverAceptarCatalogoPOS(entrada: {
  texto: string;
  cantidadResultados: number;
  resaltado: number;
  puedeCobrar: boolean;
}): AccionCatalogoPOS {
  const texto = entrada.texto.trim();

  if (entrada.resaltado >= 0 && entrada.resaltado < entrada.cantidadResultados) {
    return { tipo: "agregar-resaltado", indice: entrada.resaltado };
  }

  if (texto !== "" && entrada.cantidadResultados === 1) {
    return { tipo: "agregar-unico", indice: 0 };
  }

  if (esCodigoBarrasRapidoPOS(texto)) {
    return { tipo: "buscar-codigo", codigo: texto };
  }

  if (texto === "" && entrada.puedeCobrar) {
    return { tipo: "abrir-checkout" };
  }

  return { tipo: "ignorar" };
}

export type VistaCheckoutRapidoPOS = "metodos" | "detalle";
export type ModoCheckoutRapidoPOS = "efectivo" | "tarjeta" | "transferencia" | "combinado" | "credito";

export type AccionEnterCheckoutPOS =
  | { tipo: "nueva-venta" }
  | { tipo: "elegir-efectivo" }
  | { tipo: "cobrar-efectivo" }
  | { tipo: "efectivo-insuficiente" }
  | { tipo: "ignorar" };

/** Máquina de Enter dentro de «Pagar factura» y su confirmación. */
export function resolverEnterCheckoutPOS(entrada: {
  ventaRegistrada: boolean;
  enviando: boolean;
  vista: VistaCheckoutRapidoPOS;
  modo: ModoCheckoutRapidoPOS;
  ctaDeshabilitado: boolean;
  /** Enter es la trayectoria rápida de contado: no puede convertir un faltante en crédito accidental. */
  efectivoInsuficiente?: boolean;
}): AccionEnterCheckoutPOS {
  if (entrada.ventaRegistrada) return { tipo: "nueva-venta" };
  if (entrada.enviando) return { tipo: "ignorar" };
  if (entrada.vista === "metodos") return { tipo: "elegir-efectivo" };
  if (entrada.vista === "detalle" && entrada.modo === "efectivo" && !entrada.ctaDeshabilitado) {
    return entrada.efectivoInsuficiente === true ? { tipo: "efectivo-insuficiente" } : { tipo: "cobrar-efectivo" };
  }
  return { tipo: "ignorar" };
}

const SELECTORES_CONTROLES_COMPUESTOS_POS = [
  '[data-slot="select-trigger"]',
  '[data-slot="select-content"]',
  '[data-slot="dropdown-menu-trigger"]',
  '[data-slot="dropdown-menu-content"]',
  '[data-slot="popover-trigger"]',
  '[data-slot="popover-content"]',
  '[role="combobox"]',
  '[role="listbox"]',
  '[role="menu"]',
].join(",");

function elementoDe(objetivo: EventTarget | null): Element | null {
  return objetivo instanceof Element ? objetivo : null;
}

/**
 * Guarda de objetivo para Enter. En catálogo cualquier control con acción
 * propia queda fuera; en checkout solo se permite el input explícito de cobro
 * y los botones porque la máquina de Enter define la acción primaria.
 */
export function esObjetoBloqueadoParaEnterPOS(
  objetivo: EventTarget | null,
  opciones: { permitirBotones?: boolean; permitirInputCobro?: boolean } = {},
): boolean {
  const elemento = elementoDe(objetivo);
  if (!elemento) return false;

  // «Cancelar»/la X conservan su acción nativa: el flujo rápido se abandona con Escape o ahí.
  if (elemento.closest("[data-pos-enter-ignore]")) return true;
  if (elemento.closest('[data-slot="dialog-close"]')) return true;
  if (elemento.closest("textarea, select, [contenteditable]")) return true;
  if (elemento.closest(SELECTORES_CONTROLES_COMPUESTOS_POS)) return true;

  const input = elemento.closest("input");
  if (input) {
    return !(opciones.permitirInputCobro && input.matches("[data-pos-enter-cobrar]"));
  }

  if (!opciones.permitirBotones && elemento.closest('button, a, [role="button"], [role="link"]')) return true;

  return false;
}

export type ResultadoEnterScannerPOS = { tipo: "sin-codigo" } | { tipo: "codigo"; codigo: string };

/**
 * Un lector rápido termina con Enter. Solo un buffer de 2+ caracteres es un
 * código real; con menos el Enter no hace nada en la capa del scanner y nunca
 * puede convertirse en «abrir cobro» accidental (ese Enter vive en el input).
 */
export function resolverEnterScannerPOS(buffer: string): ResultadoEnterScannerPOS {
  if (buffer.length < 2) return { tipo: "sin-codigo" };
  return { tipo: "codigo", codigo: buffer };
}

/**
 * Mismo límite de las consultas de catálogo/pantallas del POS (8 s): el lector
 * no puede dejar checkout, Enter ni F9 bloqueados si la red queda muda. Las
 * Server Actions no aceptan `AbortSignal`; por eso la cancelación es lógica:
 * se descarta la respuesta tardía por generación en el componente.
 */
export const TIMEOUT_BUSQUEDA_CODIGO_POS_MS = 8_000;

export type ResultadoConsultaTimeoutPOS<T> =
  | { tipo: "respuesta"; valor: T }
  | { tipo: "timeout" }
  | { tipo: "cancelada" };

/**
 * Carrera con timeout que mantiene manejada una eventual excepción tardía de la
 * promesa original. La señal cancela la espera local y limpia el temporizador;
 * no cancela la Server Action ya enviada (su respuesta tardía se descarta).
 */
export function conTimeoutConsultaPOS<T>(
  promesa: PromiseLike<T>,
  ms: number,
  senal?: AbortSignal,
): Promise<ResultadoConsultaTimeoutPOS<T>> {
  return new Promise((resolve, reject) => {
    let terminado = false;

    const limpiar = () => {
      clearTimeout(temporizador);
      senal?.removeEventListener("abort", alCancelar);
    };
    const terminar = (resultado: ResultadoConsultaTimeoutPOS<T>) => {
      if (terminado) return;
      terminado = true;
      limpiar();
      resolve(resultado);
    };
    const alCancelar = () => terminar({ tipo: "cancelada" });
    const temporizador = setTimeout(() => terminar({ tipo: "timeout" }), ms);

    if (senal?.aborted) alCancelar();
    else senal?.addEventListener("abort", alCancelar, { once: true });

    Promise.resolve(promesa).then(
      (valor) => terminar({ tipo: "respuesta", valor }),
      (error) => {
        if (terminado) return;
        terminado = true;
        limpiar();
        reject(error);
      },
    );
  });
}

export function pagosEfectivoExactoPOS(total: Decimal): PagoPOSArmado[] {
  return [{ metodo: "efectivo", monto: total, monto_recibido: total }];
}

function centavos(monto: string | null | undefined): number {
  return centavosDeDecimal(monto) ?? 0;
}

/**
 * La venta quedó cubierta por un único pago en efectivo por el total exacto
 * (`monto = total`). El `monto_recibido` puede superar el total (hay cambio):
 * sigue siendo una venta de contado en efectivo y el flujo rápido imprime.
 * Crédito, combinado, tarjeta/transferencia o cobro parcial no son exactos.
 */
export function esPagoEfectivoExactoPOS(pagos: readonly PagoPOSArmado[], total: Decimal): boolean {
  const pago = pagos.length === 1 ? pagos[0] : undefined;
  if (pago?.metodo !== "efectivo") return false;
  return compararMontos(pago.monto, total) === 0;
}

export type OrigenCheckoutPOS = "manual" | "rapido";

export function vistaInicialCheckoutPOS(origen: OrigenCheckoutPOS): VistaCheckoutRapidoPOS {
  return origen === "rapido" ? "detalle" : "metodos";
}

/** F8/clic manual nunca autoimprime; solo el flujo iniciado con «+» imprime una copia si quedó exacto. */
export function copiasImpresionCheckoutPOS(
  origen: OrigenCheckoutPOS,
  pagos: readonly PagoPOSArmado[],
  total: Decimal,
): CopiasImpresionDirecta | null {
  if (origen !== "rapido") return null;
  return esPagoEfectivoExactoPOS(pagos, total) ? 1 : null;
}

/**
 * Motivo tipificado del fallo de impresión directa, listo para componer el
 * fallback visible. La venta nunca se bloquea: quien llama decide dónde
 * mostrarlo (confirmación con «Imprimir ticket» o aviso hacia el Historial).
 */
export function motivoFallbackImpresionDirecta(resultado: ResultadoImpresionDirecta): string | null {
  if (resultado.estado === "enviada") return null;
  return resultado.estado === "no-disponible" ? resultado.motivo : resultado.mensaje;
}

// ---------------------------------------------------------------------------
// Trayectoria única de cobro (checkout manual, Enter rápido y F9)
// ---------------------------------------------------------------------------

export interface LineaCobroPOS {
  id: string;
  productoId: string | null;
  descripcion: string;
  referencia: string | null;
  cantidad: Decimal;
  unidadId: string | null;
  unidadNombre: string | null;
  factorBase: Decimal | null;
  precio: Decimal;
  precioManual: boolean;
  descuentoPct: Decimal;
  itbisTasa: Decimal;
  impuestoId: string | null;
}

export interface PestanaCobroPOS {
  lineas: LineaCobroPOS[];
  contactoId: string;
  listaPrecioId: string;
  numeracionId: string;
  cotizacion: { id: string } | null;
}

export interface TerminalCobroPOS {
  id: string;
  nombre: string;
  contacto_defecto_id: string;
  cuenta_efectivo_id: string;
  cuenta_tarjeta_debito_id: string | null;
  cuenta_tarjeta_credito_id: string | null;
  cuenta_transferencia_id: string | null;
  plantilla_ticket: PlantillaTicket;
}

export type SnapshotEncolarVentaPOS =
  | Record<string, unknown>
  | ((contexto: { uuid: string; folio: string }) => Record<string, unknown>);

export type EncolarVentaPOS = (
  tipo: "venta",
  payload: unknown,
  snapshot: SnapshotEncolarVentaPOS,
  opciones?: {
    folio?: string;
    numeracion?: Pick<Numeracion, "id" | "prefijo" | "siguiente" | "hasta" | "vence" | "activa">;
    fecha?: string;
  },
) => Promise<unknown>;

export type RespuestaCompletarVentaPOS = { ok: true; data: VentaPOSResultado } | { ok: false; error: string };
export type CompletarVentaPOS = (entrada: unknown) => Promise<RespuestaCompletarVentaPOS>;

export interface EjecutarCobroPOSInput {
  terminal: TerminalCobroPOS;
  turno: { id: string; numero: number } | null;
  empresa: Empresa | null;
  numeraciones: Numeracion[];
  cuentas: readonly { id: string; nombre: string }[];
  contactos: readonly (ContactoBuscado & { direccion?: string | null; telefono?: string | null })[];
  consumidorFinalId: string | null;
  activa: PestanaCobroPOS;
  totales: {
    subtotal: Decimal;
    descuento: Decimal;
    itbis: Decimal;
    total: Decimal;
  };
  pagos: readonly PagoPOSArmado[];
  notas: string;
  fecha: string;
  enLinea: boolean;
  estadoConexion: string;
  encolar: EncolarVentaPOS;
  completarVenta: CompletarVentaPOS;
}

export type ResultadoCobroPOS =
  | { tipo: "guardada"; venta: VentaPOSResultado; origen: "local" | "servidor"; pagos: PagoPOSArmado[] }
  | { tipo: "error"; mensaje: string }
  | { tipo: "pendiente"; mensaje: string }
  | { tipo: "perdido" };

function lineasPayload(activa: PestanaCobroPOS) {
  return activa.lineas.map((linea) => ({
    producto_id: linea.productoId,
    descripcion: linea.descripcion,
    cantidad: linea.cantidad,
    unidad_id: linea.unidadId,
    // Sin precio manual el servidor lo resuelve con `_precio_lista` al cobrar:
    // el catálogo paginado (o una lista que acaban de cambiar) nunca cobra un precio viejo.
    precio: linea.precioManual ? linea.precio : undefined,
    descuento_pct: linea.descuentoPct,
    itbis_tasa: linea.itbisTasa,
    impuesto_id: linea.impuestoId,
  }));
}

function lineasLocales(activa: PestanaCobroPOS): LineaVenta[] {
  return activa.lineas.map((linea) => ({
    id: linea.id,
    producto_id: linea.productoId,
    producto_nombre: linea.descripcion,
    referencia: linea.referencia,
    descripcion: linea.descripcion,
    cantidad: linea.cantidad,
    unidad_id: linea.unidadId,
    unidad_nombre: linea.unidadNombre,
    factor_base: linea.factorBase,
    precio: linea.precio,
    descuento_pct: linea.descuentoPct,
    itbis_tasa: linea.itbisTasa,
    impuesto_id: linea.impuestoId,
    ...calcularLineaPOS({
      cantidad: linea.cantidad,
      precio: linea.precio,
      descuento_pct: linea.descuentoPct,
      itbis_tasa: linea.itbisTasa,
    }),
  }));
}

/**
 * Ejecuta la venta exactamente por la trayectoria del checkout normal:
 * contado sin cotización va local-first; crédito y conversión de cotización
 * exigen conexión y usan la misma acción remota. La UI conserva sus estados,
 * pero no duplica validación, payload ni armado local.
 */
export async function ejecutarCobroPOS(input: EjecutarCobroPOSInput): Promise<ResultadoCobroPOS> {
  const pagos = [...input.pagos];
  const recibidoLocal = sumarMontos(pagos.map((pago) => pago.monto_recibido ?? pago.monto));
  const cotizacion = input.activa.cotizacion;
  const entrada = {
    terminal_id: input.terminal.id,
    contacto_defecto_id: cotizacion ? null : (input.consumidorFinalId ?? input.terminal.contacto_defecto_id),
    contacto_id: cotizacion ? null : input.activa.contactoId || null,
    lista_precio_id: cotizacion ? null : input.activa.listaPrecioId || null,
    numeracion_id: input.activa.numeracionId || null,
    vendedor_id: null,
    ...(input.notas.trim() ? { notas: input.notas.trim() } : {}),
    fecha: input.fecha,
    ...(cotizacion ? { cotizacion_id: cotizacion.id } : { lineas: lineasPayload(input.activa) }),
    pagos,
  };

  const aplicado = sumarMontos(pagos.map((pago) => pago.monto));
  const porCobrarVisible = compararMontos(aplicado, input.totales.total) < 0;
  const requiereConexion = cotizacion !== null || porCobrarVisible;
  let envioRemoto = false;

  try {
    if (!requiereConexion) {
      const turno = input.turno;
      if (!turno) {
        return { tipo: "error", mensaje: "Abre un turno antes de registrar una venta." };
      }
      const cliente = input.contactos.find((contacto) => contacto.id === input.activa.contactoId);
      if (!cliente) {
        return {
          tipo: "error",
          mensaje: "El cliente no está disponible en la caché. Selecciona uno cargado antes de cobrar.",
        };
      }
      const numeracion = input.numeraciones.find((candidata) => candidata.id === input.activa.numeracionId);
      if (!numeracion) {
        return { tipo: "error", mensaje: "Selecciona una numeración válida antes de cobrar." };
      }
      const validada = esquemaVenta.safeParse(entrada);
      if (!validada.success) {
        return { tipo: "error", mensaje: mensajeValidacion(validada.error) };
      }

      const creadoEn = new Date().toISOString();
      const lineas = lineasLocales(input.activa);
      const detalle: Omit<EntradaTicketOffline, "folio"> = {
        empresa: input.empresa,
        cliente,
        plantilla: input.terminal.plantilla_ticket,
        fecha: creadoEn,
        ...input.totales,
        recibido: recibidoLocal,
        cambio: centavosATexto(Math.max(0, centavos(recibidoLocal) - centavos(input.totales.total))),
        lineas,
      };

      let ventaLocalCreada: VentaPOSResultado | null = null;
      await input.encolar(
        "venta",
        validada.data,
        ({ uuid, folio }) => {
          const ventaLocal = armarVentaLocalResultado({
            id: uuid,
            ncf: folio,
            numeracion,
            fecha: input.fecha,
            creadoEn,
            terminal: input.terminal,
            turno,
            empresa: input.empresa,
            cliente,
            vendedor: null,
            cuentas: input.cuentas,
            lineas,
            pagos,
            totales: input.totales,
            notas: input.notas.trim() || null,
          });
          ventaLocalCreada = ventaLocal;
          return {
            pestana: { ...input.activa, vendedorId: "" },
            venta: ventaLocal,
            numeracion: { id: numeracion.id, prefijo: numeracion.prefijo },
            ticket: detalle,
          };
        },
        { numeracion, fecha: input.fecha },
      );

      if (ventaLocalCreada) {
        return { tipo: "guardada", venta: ventaLocalCreada, origen: "local", pagos };
      }
      return { tipo: "error", mensaje: "No se pudo preparar la venta local en este dispositivo." };
    }

    if (!input.enLinea || input.estadoConexion === "offline") {
      return {
        tipo: "error",
        mensaje: cotizacion
          ? "Conéctate para convertir una cotización y evitar facturarla dos veces."
          : "Conéctate para verificar el crédito del cliente antes de vender a crédito.",
      };
    }

    envioRemoto = true;
    const resultado = await input.completarVenta(entrada);
    if (!resultado.ok) {
      // Si la respuesta falla al parsear tras un posible commit en servidor,
      // es resultado incierto: exigir revisar Historial para evitar doble cobro.
      if (resultado.error.toLowerCase().includes("formato esperado")) {
        return { tipo: "perdido" };
      }
      return { tipo: "pendiente", mensaje: resultado.error };
    }
    return { tipo: "guardada", venta: resultado.data, origen: "servidor", pagos };
  } catch (causa) {
    if (!envioRemoto) {
      return {
        tipo: "error",
        mensaje:
          causa instanceof Error
            ? causa.message
            : "No se pudo guardar la venta en este dispositivo. Revisa el almacenamiento del navegador.",
      };
    }
    // Timeout o caída de red en envío online (crédito/cotización): resultado incierto.
    return { tipo: "perdido" };
  }
}
