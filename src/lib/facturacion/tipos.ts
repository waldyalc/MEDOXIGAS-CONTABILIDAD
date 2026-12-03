import type { AdjuntoItem } from "@/lib/adjuntos/adjuntos";
import type { Impuesto } from "@/lib/impuestos/tipos";

import type { EnvioEcfFactura } from "./emision-ecf";

export type EstadoFactura = "abierta" | "pagada" | "anulada";
export type EstadoDocumento = "activo" | "anulado";

export const TIPOS_COMPROBANTE = ["01", "02", "14", "15", "16"] as const;
export type TipoComprobante = (typeof TIPOS_COMPROBANTE)[number];

export interface Empresa {
  id: number;
  nombre: string;
  rnc: string | null;
  direccion: string | null;
  telefono: string | null;
  correo: string | null;
  logo_url: string | null;
  /** Pendiente: la tabla empresa aún no tiene sucursal ni régimen. */
  sucursal?: string | null;
  regimen?: string | null;
}

export interface ContactoResumen {
  id: string;
  nombre: string;
  rnc_cedula: string | null;
  direccion: string | null;
  telefono?: string | null;
  tipo_identificacion?: string | null;
  lista_precio_id?: string | null;
}

export interface ProductoResumen {
  id: string;
  nombre: string;
  referencia: string | null;
  precio: number;
  itbis_tasa: number;
  impuesto_id: string | null;
  precios: { lista_id: string; precio: number }[];
}

export interface ListaPrecioResumen {
  id: string;
  nombre: string;
  es_principal: boolean;
  tipo: "fijo" | "porcentaje";
}

export interface CuentaCajaBanco {
  id: string;
  codigo: string;
  nombre: string;
}

export interface FacturaLista {
  id: string;
  numero: number;
  ncf: string | null;
  tipo_comprobante: string;
  contacto_id: string;
  fecha: string;
  vencimiento: string;
  total: number;
  pagado: number;
  credito: number;
  retenido: number;
  estado: EstadoFactura;
}

export interface FacturaDetalle extends FacturaLista {
  subtotal: number;
  descuento: number;
  itbis: number;
  otros_impuestos: number;
  propina: number;
  notas: string | null;
  terminos: string | null;
  pie: string | null;
  asiento_id: string | null;
  vendedor_id: string | null;
  centro_costo_id: string | null;
  creado_en?: string | null;
  origen?: string | null;
  turno_id?: string | null;
  almacen_id?: string | null;
  monto_recibido?: number | null;
  cambio?: number | null;
}

export interface FacturaLinea {
  id: string;
  producto_id: string | null;
  descripcion: string;
  cantidad: number;
  precio: number;
  descuento_pct: number;
  itbis_tasa: number;
  impuesto_id: string | null;
  unidad_id?: string | null;
  unidad_nombre?: string | null;
  factor_base?: number | null;
  subtotal: number;
  itbis: number;
  total: number;
}

export interface AsientoResumen {
  id: string;
  numero: number;
  fecha: string;
  descripcion: string;
}

export interface AsientoLineaVista {
  id: string;
  cuenta_id: string;
  codigo: string;
  nombre: string;
  descripcion: string;
  debito: number;
  credito: number;
}

export interface AsientoVista {
  asiento: AsientoResumen | null;
  lineas: AsientoLineaVista[];
}

export type MetodoPagoVista = "efectivo" | "transferencia" | "tarjeta" | "cheque";

export interface PagoFacturaVista {
  id: string;
  numero: number;
  fecha: string;
  metodo: MetodoPagoVista;
  monto: number;
  estado: EstadoDocumento;
}

export interface NotaVentaResumen {
  id: string;
  numero: number;
  ncf: string;
  fecha: string;
  total: number;
  estado: string;
}

/** Cotización de origen de una factura creada desde el POS (relación cotizaciones.factura_id). */
export interface CotizacionOrigenVista {
  id: string;
  numero: number;
  fecha: string;
  total: number;
  estado: string;
}

export interface FacturaVista {
  factura: FacturaDetalle;
  lineas: FacturaLinea[];
  impuestos: Impuesto[];
  contacto: ContactoResumen;
  empresa: Empresa | null;
  asiento: AsientoVista;
  ncfVence: string | null;
  pagos: PagoFacturaVista[];
  notasCredito: NotaVentaResumen[];
  notasDebito: NotaVentaResumen[];
  adjuntos: AdjuntoItem[];
  cotizacionOrigen: CotizacionOrigenVista | null;
  envio: EnvioEcfFactura | null;
}
