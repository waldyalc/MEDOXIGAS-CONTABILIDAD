import { valorACentavos } from "@/lib/facturacion/calculo";

export interface DocumentoVinculado {
  etiqueta: string;
  href: string | null;
  contacto?: TerceroVinculado | null;
  referencia?: string | null;
  referencias?: readonly string[];
  estado?: string | null;
  descripcion?: string | null;
}

export interface TerceroVinculado {
  id: string;
  nombre: string;
  rncCedula: string | null;
}

export interface CuentaLineaBanco {
  id: string;
  codigo: string;
  nombre: string;
}

export interface ContrapartidaBanco {
  id: string;
  cuentaId: string;
  cuentaCodigo: string | null;
  cuentaNombre: string | null;
  contacto: TerceroVinculado | null;
  descripcion: string | null;
  debito: number;
  credito: number;
}

export interface LineaBanco {
  id: string;
  asientoId: string;
  asientoNumero: number;
  asientoDescripcion: string | null;
  origenTipo: string;
  fecha: string;
  descripcion: string | null;
  debito: number;
  credito: number;
  cuenta: CuentaLineaBanco | null;
  documento: DocumentoVinculado;
  contactoLinea: TerceroVinculado | null;
  contrapartidas: readonly ContrapartidaBanco[];
  conciliado: boolean;
}

export interface MovimientoBanco {
  id: string;
  asientoId: string;
  asientoNumero: number;
  fecha: string;
  descripcion: string | null;
  documento: DocumentoVinculado;
  tercero: TerceroVinculado | null;
  conciliado: boolean;
  cuentaContableResumen: string;
  cuentaContableDetalle: string;
  estado: "Anulado" | null;
  entradaCentavos: number;
  salidaCentavos: number;
  saldoCentavos: number;
}

export interface MovimientosBancoCalculados {
  movimientos: MovimientoBanco[];
  saldoCentavos: number;
  totalEntradasCentavos: number;
  totalSalidasCentavos: number;
}

export interface CuentaContableResuelta {
  resumen: string;
  detalle: string;
}

function limpiarTexto(texto: string | null | undefined): string {
  return texto?.replace(/\s+/g, " ").trim() ?? "";
}

function claveTexto(texto: string): string {
  return texto.toLocaleLowerCase("es");
}

const TEXTOS_GENERICOS = new Set([
  "asiento manual",
  "conciliacion",
  "conciliación",
  "deposito",
  "depósito",
  "pago a proveedor",
  "pago recibido",
  "transferencia",
  "transferencia entre cuentas",
  "transferencias bancarias",
]);

function motivoUtil(texto: string | null | undefined): string | null {
  let limpio = limpiarTexto(texto);
  if (!limpio) return null;

  limpio = limpio.replace(/^(?:pago|egreso|ingreso)\s+alegra\s*#\d+\s*:?\s*/i, "").trim();
  if (!limpio || TEXTOS_GENERICOS.has(claveTexto(limpio))) return null;
  if (/^(?:pago|egreso|ingreso)\s+alegra\s*#?\d*\s*:?$/i.test(limpio)) return null;
  if (/^transferencia\s+(?:recibida\s+de|enviada\s+a)\b/i.test(limpio)) return null;
  if (/^dep[oó]sito\s+en\s+\S/i.test(limpio)) return null;
  if (/^contrapartida de dep[oó]sito$/i.test(limpio)) return null;

  return limpio;
}

function primerMotivoUtil(...textos: readonly (string | null | undefined)[]): string | null {
  for (const texto of textos) {
    const motivo = motivoUtil(texto);
    if (motivo) return motivo;
  }
  return null;
}

function esCuentaPuente(contrapartida: ContrapartidaBanco | undefined): boolean {
  if (!contrapartida) return false;
  const codigo = contrapartida.cuentaCodigo?.trim() ?? "";
  const nombre = claveTexto(contrapartida.cuentaNombre ?? "");
  return codigo === "3301" || codigo === "1199" || nombre.includes("transferencias bancarias");
}

function seleccionarContrapartida(contrapartidas: readonly ContrapartidaBanco[]): ContrapartidaBanco | undefined {
  return contrapartidas.find((contrapartida) => contrapartida.cuentaNombre != null) ?? contrapartidas[0];
}

function combinarCuentaMotivo(cuenta: string, motivo: string): string {
  const cuentaClave = claveTexto(cuenta);
  const motivoClave = claveTexto(motivo);
  if (cuentaClave === motivoClave || cuentaClave.includes(motivoClave)) return cuenta;
  if (motivoClave.includes(cuentaClave)) return motivo;
  return `${cuenta} · ${motivo}`;
}

function referenciasDocumento(documento: DocumentoVinculado): string[] {
  const referencias = new Set<string>();
  for (const referencia of documento.referencias ?? []) {
    const limpia = limpiarTexto(referencia);
    if (limpia) referencias.add(limpia);
  }

  if (referencias.size === 0) {
    const directa = limpiarTexto(documento.referencia);
    if (directa) referencias.add(directa);
  }

  return [...referencias];
}

function descripcionTransferenciaDescriptiva(texto: string | null | undefined): string | null {
  const limpio = limpiarTexto(texto);
  if (!limpio) return null;

  const clave = claveTexto(limpio);
  if (clave.includes("desde la cuenta") && clave.includes("hacia la cuenta")) return limpio;
  if (clave.startsWith("transferencias bancarias") && limpio.length > "transferencias bancarias".length + 1) {
    return limpio;
  }
  if (clave.includes("apertura de turno") || clave.includes("cierre de turno")) return limpio;
  return null;
}

function esMovimientoTransferencia(linea: Pick<LineaBanco, "origenTipo" | "asientoDescripcion">): boolean {
  const descripcion = claveTexto(linea.asientoDescripcion ?? "");
  return (
    linea.origenTipo === "transferencia" ||
    descripcion.startsWith("transferencias bancarias") ||
    descripcion.includes("apertura de turno") ||
    descripcion.includes("cierre de turno")
  );
}

function resumenTransferencia(linea: LineaBanco): string {
  const descriptiva = descripcionTransferenciaDescriptiva(linea.asientoDescripcion);
  if (descriptiva) return descriptiva;

  const contrapartida = seleccionarContrapartida(linea.contrapartidas);
  const nombrePropio = linea.cuenta?.nombre ?? "";
  const nombreContrario = contrapartida?.cuentaNombre ?? "";
  if (!nombrePropio || !nombreContrario) return "Transferencias bancarias";

  const origen = linea.debito > 0 ? nombreContrario : nombrePropio;
  const destino = linea.debito > 0 ? nombrePropio : nombreContrario;
  return `Transferencias bancarias, desde la cuenta ${origen} hacia la cuenta ${destino}`;
}

function agregarDetalle(lineas: string[], texto: string): void {
  const limpio = limpiarTexto(texto);
  if (!limpio) return;
  if (lineas.some((linea) => claveTexto(linea) === claveTexto(limpio))) return;
  lineas.push(limpio);
}

function construirDetalle(
  linea: LineaBanco,
  resumen: string,
  contrapartida: ContrapartidaBanco | undefined,
  motivo: string | null,
): string {
  const lineas = [resumen];

  if (contrapartida?.cuentaNombre) {
    const codigo = contrapartida.cuentaCodigo?.trim();
    agregarDetalle(lineas, `Cuenta: ${codigo ? `${codigo} · ` : ""}${contrapartida.cuentaNombre}`);
  }
  if (motivo) agregarDetalle(lineas, `Motivo: ${motivo}`);

  const yaIncluidos = new Set(lineas.map(claveTexto));
  for (const descripcion of [linea.descripcion, linea.asientoDescripcion, linea.documento.descripcion]) {
    const limpia = limpiarTexto(descripcion);
    if (!limpia || yaIncluidos.has(claveTexto(limpia))) continue;
    lineas.push(`Descripción: ${limpia}`);
    yaIncluidos.add(claveTexto(limpia));
  }

  agregarDetalle(lineas, `Asiento #${linea.asientoNumero}`);
  return lineas.join("\n");
}

export function resolverCuentaContable(linea: LineaBanco): CuentaContableResuelta {
  const contrapartida = seleccionarContrapartida(linea.contrapartidas);
  const motivo = primerMotivoUtil(linea.descripcion, linea.asientoDescripcion, linea.documento.descripcion);
  const referencias = referenciasDocumento(linea.documento);
  const lista = referencias.join(", ");
  let resumen: string;

  if (linea.origenTipo === "pago_proveedor" && lista) {
    resumen = `Facturas de proveedor: ${lista}`;
  } else if (linea.origenTipo === "pago_recibido" && lista) {
    resumen = `Facturas de venta: ${lista}`;
  } else if (linea.origenTipo === "factura" && referencias[0]) {
    resumen = `Factura de venta: ${referencias[0]}`;
  } else if (linea.origenTipo === "factura_proveedor" && referencias[0]) {
    resumen = `Factura de proveedor: ${referencias[0]}`;
  } else if (esMovimientoTransferencia(linea)) {
    resumen = resumenTransferencia(linea);
  } else if (motivo && contrapartida?.cuentaNombre && !esCuentaPuente(contrapartida)) {
    resumen = combinarCuentaMotivo(contrapartida.cuentaNombre, motivo);
  } else if (motivo) {
    resumen = motivo;
  } else if (contrapartida?.cuentaNombre) {
    resumen = contrapartida.cuentaNombre;
  } else {
    resumen = limpiarTexto(linea.documento.etiqueta) || "Movimiento contable";
  }

  return { resumen, detalle: construirDetalle(linea, resumen, contrapartida, motivo) };
}

export function resolverTerceroMovimiento(
  linea: Pick<LineaBanco, "contactoLinea" | "contrapartidas" | "documento">,
): TerceroVinculado | null {
  if (linea.contactoLinea) return linea.contactoLinea;

  for (const contrapartida of linea.contrapartidas) {
    if (contrapartida.contacto) return contrapartida.contacto;
  }

  return linea.documento.contacto ?? null;
}

export function resolverEstadoMovimiento(linea: Pick<LineaBanco, "origenTipo" | "documento">): "Anulado" | null {
  const estado = claveTexto(linea.documento.estado ?? "");
  return linea.origenTipo === "anulacion" || estado === "anulado" || estado === "anulada" ? "Anulado" : null;
}

function compararLineas(a: LineaBanco, b: LineaBanco): number {
  return a.fecha.localeCompare(b.fecha) || a.asientoNumero - b.asientoNumero || a.id.localeCompare(b.id);
}

/**
 * Convierte líneas de una cuenta de caja/banco en movimientos con saldo
 * acumulado. El saldo arrastra los movimientos anteriores a `desde`, igual
 * que el estado de cuenta contable; la salida se ordena del más reciente al
 * más antiguo para la ficha de la cuenta.
 */
export function calcularMovimientosBanco(
  lineas: readonly LineaBanco[],
  desde?: string,
  hasta?: string,
): MovimientosBancoCalculados {
  const movimientos: MovimientoBanco[] = [];
  let saldoCentavos = 0;
  let totalEntradasCentavos = 0;
  let totalSalidasCentavos = 0;

  for (const linea of [...lineas].sort(compararLineas)) {
    if (hasta != null && linea.fecha > hasta) continue;

    const entradaCentavos = valorACentavos(linea.debito);
    const salidaCentavos = valorACentavos(linea.credito);
    saldoCentavos += entradaCentavos - salidaCentavos;

    if (desde != null && linea.fecha < desde) continue;

    totalEntradasCentavos += entradaCentavos;
    totalSalidasCentavos += salidaCentavos;
    const cuentaContable = resolverCuentaContable(linea);
    movimientos.push({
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
      entradaCentavos,
      salidaCentavos,
      saldoCentavos,
    });
  }

  movimientos.reverse();
  return { movimientos, saldoCentavos, totalEntradasCentavos, totalSalidasCentavos };
}
