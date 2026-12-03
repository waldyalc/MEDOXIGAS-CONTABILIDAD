"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { useRouter } from "next/navigation";

import type { ContactoCreado } from "@/components/contactos/dialogo-nuevo-contacto";
import { Loader2, ReceiptText } from "@/components/icons";
import { HostImpresionDirectaPos, ImpresionPos, type TrabajoImpresionDirectaPOS } from "@/components/pos/impresion-pos";
import { TicketPos } from "@/components/pos/ticket-pos";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";
import { toast } from "@/components/ui/toast";
import type { ContactoResumen, Empresa } from "@/lib/facturacion/tipos";
import type { Impuesto } from "@/lib/impuestos/tipos";
import type { Numeracion } from "@/lib/numeraciones/tipos";
import { completarVenta, crearCotizacionPOS, obtenerContactosClientesPOS } from "@/lib/pos/acciones";
import { conBloqueoOffline, guardarOffline, leerOffline } from "@/lib/pos/almacen-offline";
import { cargarCatalogoCompletoOffline } from "@/lib/pos/cache-catalogo-offline";
import {
  aplicarDescuentoStockLocal,
  buscarCodigoLocal,
  filtrarCatalogoLocal,
  ordenarCatalogoAlfabeticamente,
} from "@/lib/pos/catalogo-local";
import { type DatosContactoRapidoOffline, guardarContactoOffline } from "@/lib/pos/contactos-offline";
import { fusionarContactosPOS } from "@/lib/pos/contactos-sync";
import { enlaceCotizacionPOS, payloadCotizacionPOS } from "@/lib/pos/cotizaciones";
import { filtrarFavoritosPOS } from "@/lib/pos/favoritos";
import {
  conTimeoutConsultaPOS,
  ejecutarCobroPOS,
  esObjetoBloqueadoParaEnterPOS,
  motivoFallbackImpresionDirecta,
  type OrigenCheckoutPOS,
  pagosEfectivoExactoPOS,
  resolverAceptarCatalogoPOS,
  resolverEnterCatalogoPOS,
  resolverEnterScannerPOS,
  TIMEOUT_BUSQUEDA_CODIGO_POS_MS,
} from "@/lib/pos/flujo-rapido";
import { armarTicketFactura, type TicketPOSPayload } from "@/lib/pos/impresion";
import type { CopiasImpresionDirecta, ResultadoImpresionDirecta } from "@/lib/pos/impresion-directa";
import { actualizarPisoNcfLocal } from "@/lib/pos/ncf-local";
import type {
  CotizacionPOSResultado,
  PlantillaTicket,
  ProductoPOS,
  ProductoPOSCodigo,
  VentaPOSResultado,
} from "@/lib/pos/tipos";

import {
  buscarCatalogoPOS,
  buscarCodigoPOS,
  alternarFavoritoProductoPOS as guardarFavoritoProductoPOS,
} from "../acciones-pos";
import { useCarritoPOS } from "../carrito-pos-provider";
import { capitalizar, formatoMonedaPOS, hoyRD, sumarDias } from "../formato-pos";
import { useOfflinePOS } from "../offline-pos-provider";
import { DialogoAbrirTurno } from "../turnos/dialogo-abrir-turno";
import { BarraInferiorPos } from "./barra-inferior-pos";
import { CatalogoPos } from "./catalogo-pos";
import { CheckoutPos } from "./checkout-pos";
import { ConfirmacionVenta } from "./confirmacion-venta";
import { DialogoCargarCotizacion } from "./dialogo-cargar-cotizacion";
import { PanelFactura } from "./panel-factura";
import { useFavoritosPOS } from "./use-favoritos-pos";

const TAMANO_LOTE = 50;
const CLAVE_FAVORITOS_SNAPSHOT = "pos:favoritos-snapshots:v2";

function claveSnapshotsFavoritos(claveCatalogo: string): string {
  return `${CLAVE_FAVORITOS_SNAPSHOT}:${claveCatalogo}`;
}

function leerSnapshotsFavoritos(claveCatalogo: string): Map<string, ProductoPOS> {
  const mapa = new Map<string, ProductoPOS>();
  try {
    const crudo = window.localStorage.getItem(claveSnapshotsFavoritos(claveCatalogo));
    if (!crudo) return mapa;
    const datos: unknown = JSON.parse(crudo);
    if (!Array.isArray(datos)) return mapa;
    for (const item of datos) {
      if (item && typeof item === "object" && typeof (item as ProductoPOS).producto_id === "string") {
        mapa.set((item as ProductoPOS).producto_id, item as ProductoPOS);
      }
    }
  } catch {
    // Modo privado o almacenamiento no disponible.
  }
  return mapa;
}

function guardarSnapshotsFavoritos(claveCatalogo: string, mapa: Map<string, ProductoPOS>): void {
  try {
    window.localStorage.setItem(claveSnapshotsFavoritos(claveCatalogo), JSON.stringify([...mapa.values()]));
  } catch {
    // Cuota llena o modo privado.
  }
}

function desdeCodigo(producto: ProductoPOSCodigo): ProductoPOS {
  return {
    producto_id: producto.producto_id,
    nombre: producto.nombre,
    referencia: producto.referencia,
    marca: producto.marca,
    tipo: producto.tipo,
    categoria_id: null,
    favorito_pos: producto.favorito_pos,
    imagen_path: producto.imagen_path,
    unidad_medida: producto.unidad_nombre,
    precio: producto.precio,
    itbis_tasa: producto.itbis_tasa,
    stock: producto.stock,
    disponible: producto.disponible,
    unidades: [],
  };
}

async function descargarContactosActivosPOS(): Promise<ContactoResumen[]> {
  const resultado = await obtenerContactosClientesPOS();
  if (!resultado.ok) throw new Error(resultado.error);
  return resultado.data;
}

export function VenderPos({
  terminal,
  turno,
  empresa,
  productos,
  categorias,
  impuestos,
  numeraciones,
  listas,
  contactos,
  consumidorFinalId,
  cuentas,
  timeoutBusquedaCodigoMs = TIMEOUT_BUSQUEDA_CODIGO_POS_MS,
}: {
  terminal: {
    id: string;
    nombre: string;
    cuenta_efectivo_id: string;
    cuenta_tarjeta_debito_id: string | null;
    cuenta_tarjeta_credito_id: string | null;
    cuenta_transferencia_id: string | null;
    contacto_defecto_id: string;
    plantilla_ticket: PlantillaTicket;
  };
  turno: { id: string; numero: number } | null;
  empresa: Empresa | null;
  productos: ProductoPOS[];
  categorias: { id: string; nombre: string }[];
  impuestos: Impuesto[];
  numeraciones: Numeracion[];
  listas: { id: string; nombre: string }[];
  contactos: ContactoResumen[];
  consumidorFinalId: string | null;
  cuentas: { id: string; nombre: string; es_caja_banco?: boolean; tipo_banco?: string | null }[];
  /** Inyección de pruebas; producción usa el mismo límite de 8 s del catálogo POS. */
  timeoutBusquedaCodigoMs?: number;
}) {
  const router = useRouter();
  const carrito = useCarritoPOS();
  const {
    ambito,
    estado: estadoConexion,
    marcarCacheProductos,
    marcarCacheClientes,
    tokenRecargaCache,
    operaciones,
    encolar,
  } = useOfflinePOS();
  const marcarProductosRef = useRef(marcarCacheProductos);
  marcarProductosRef.current = marcarCacheProductos;
  const marcarClientesRef = useRef(marcarCacheClientes);
  marcarClientesRef.current = marcarCacheClientes;
  const [catalogoServidor, setCatalogoServidor] = useState<ProductoPOS[]>(productos);
  const [catalogoLocal, setCatalogoLocal] = useState<ProductoPOS[] | null>(null);
  const [limiteLocal, setLimiteLocal] = useState<{ clave: string; valor: number }>({ clave: "", valor: TAMANO_LOTE });
  const [cargando, setCargando] = useState(false);
  const [cargandoMas, setCargandoMas] = useState(false);
  const [hayMas, setHayMas] = useState(productos.length === TAMANO_LOTE);
  const [errorCatalogo, setErrorCatalogo] = useState<string | null>(null);
  const [avisoCatalogo, setAvisoCatalogo] = useState<string | null>(null);
  const [busqueda, setBusqueda] = useState("");
  const [favoritos, setFavoritos] = useState(false);
  const { favoritos: favoritosLocales, esFavorito, alternar: alternarFavorito } = useFavoritosPOS();
  const [categoria, setCategoria] = useState("");
  const [resaltado, setResaltado] = useState(-1);
  const [tokenLimpiar, setTokenLimpiar] = useState(0);
  const [anuncio, setAnuncio] = useState("");
  const [checkoutAbierto, setCheckoutAbierto] = useState(false);
  /** Cómo se abrió el cobro actual: «+» (flujo rápido, autoimprime 1 copia exacta) o manual (nunca autoimprime). */
  const [origenCheckout, setOrigenCheckout] = useState<OrigenCheckoutPOS>("manual");
  /** F9 en curso: bloquea Enter/F8/F9 y el scanner hasta que la venta rápida termina. */
  const [cobroRapido, setCobroRapido] = useState(false);
  /** Consulta remota de código en curso: mientras exista, Enter/checkout/F9 no pueden cruzarse con su resultado. */
  const [buscandoCodigo, setBuscandoCodigo] = useState(false);
  const [trabajosDirectos, setTrabajosDirectos] = useState<TrabajoImpresionDirectaPOS[]>([]);
  const resolvedoresImpresionRef = useRef(new Map<string, (resultado: ResultadoImpresionDirecta) => void>());
  const [cargarCotizacionAbierto, setCargarCotizacionAbierto] = useState(false);
  const [abrirTurnoAbierto, setAbrirTurnoAbierto] = useState(false);
  const [sheetAbierto, setSheetAbierto] = useState(false);
  const [guardandoCotizacion, setGuardandoCotizacion] = useState(false);
  const [errorCotizacion, setErrorCotizacion] = useState<string | null>(null);
  const [confirmacionCotizacion, setConfirmacionCotizacion] = useState<CotizacionPOSResultado | null>(null);
  /**
   * Documento de presentación (prefactura/cotización) a imprimir. Vive aquí
   * y no en `PanelFactura`: al imprimir, Chromium evalúa el medio «print»
   * con el ancho del papel (80 mm) y `esEscritorio` pasa a falso, lo que
   * desmontaría el panel y su portal a mitad de la impresión.
   */
  const [impresionDoc, setImpresionDoc] = useState<{ titulo: string; payload: TicketPOSPayload } | null>(null);
  const [esEscritorio, setEsEscritorio] = useState(false);
  const [turnoActual, setTurnoActual] = useState(turno);
  const [listaContactos, setListaContactos] = useState<ContactoResumen[]>(contactos);
  const [contactosHidratados, setContactosHidratados] = useState(false);

  useEffect(() => {
    setTurnoActual(turno);
  }, [turno]);

  useEffect(() => {
    const consulta = window.matchMedia("(min-width: 1024px)");
    const actualizar = () => setEsEscritorio(consulta.matches);
    actualizar();
    consulta.addEventListener("change", actualizar);
    return () => consulta.removeEventListener("change", actualizar);
  }, []);

  const inputRef = useRef<HTMLInputElement | null>(null);
  const solicitud = useRef(0);
  const primeraCarga = useRef(false);
  const ultimoAgregado = useRef<string | null>(null);
  const bufferCodigo = useRef("");
  const ultimaTecla = useRef(0);
  const listaPrecioId = carrito.activa.listaPrecioId;
  const claveCatalogo = `${ambito}/${listaPrecioId}`;
  const claveCatalogoRef = useRef(claveCatalogo);
  claveCatalogoRef.current = claveCatalogo;
  const carritoRef = useRef(carrito);
  carritoRef.current = carrito;
  const catalogoRef = useRef(catalogoServidor);
  catalogoRef.current = catalogoServidor;
  const catalogoLocalRef = useRef<ProductoPOS[] | null>(null);
  catalogoLocalRef.current = catalogoLocal;
  const favoritosSesionRef = useRef(new Map<string, ProductoPOS>());
  const [versionSnapshotsFavoritos, setVersionSnapshotsFavoritos] = useState(0);
  const contactosRef = useRef(listaContactos);

  useEffect(() => {
    favoritosSesionRef.current = leerSnapshotsFavoritos(claveCatalogo);
    setVersionSnapshotsFavoritos((actual) => actual + 1);
  }, [claveCatalogo]);
  const estadoConexionRef = useRef(estadoConexion);
  estadoConexionRef.current = estadoConexion;
  const generacionCatalogo = useRef(0);
  const generacionContactos = useRef(0);
  const estadoSyncContactosRef = useRef<"inactiva" | "sincronizando" | "fallida" | "al-dia">("inactiva");
  const conexionPrevia = useRef(estadoConexion);

  const actualizarFavoritoEnCatalogos = useCallback((productoId: string, valor: boolean) => {
    const actualizar = (items: ProductoPOS[]) =>
      items.map((item) => (item.producto_id === productoId ? { ...item, favorito_pos: valor } : item));

    setCatalogoServidor((actual) => actualizar(actual));
    setCatalogoLocal((actual) => (actual === null ? actual : actualizar(actual)));
    catalogoRef.current = actualizar(catalogoRef.current);
    if (catalogoLocalRef.current) catalogoLocalRef.current = actualizar(catalogoLocalRef.current);
  }, []);

  const numeracionValida = numeraciones.some((numeracion) => numeracion.id === carrito.activa.numeracionId);
  const sinCaja = !cuentas.some((cuenta) => cuenta.id === terminal.cuenta_efectivo_id);
  const puedeCobrar =
    carrito.activa.lineas.length > 0 &&
    turnoActual !== null &&
    numeracionValida &&
    !sinCaja &&
    !(estadoConexion === "offline" && errorCatalogo !== null);
  const hayModal =
    checkoutAbierto || cargarCotizacionAbierto || abrirTurnoAbierto || sheetAbierto || confirmacionCotizacion !== null;
  const hayModalRef = useRef(hayModal);
  hayModalRef.current = hayModal;
  const cobroRapidoRef = useRef(cobroRapido);
  cobroRapidoRef.current = cobroRapido;
  /** Candado síncrono de F9: se activa antes del primer await y se suelta en el finally. */
  const candadoF9Ref = useRef<boolean>(false);
  /** Versión síncrona de `buscandoCodigo`: dos Enter en el mismo tic no pueden abrir cobro antes del render. */
  const buscandoCodigoRef = useRef(false);
  /** Generación de la consulta de código: una búsqueda nueva cancela cualquier respuesta anterior. */
  const solicitudCodigoRef = useRef(0);
  /** Controla la espera local del timeout; abortarla limpia el temporizador aunque la Server Action siga viva. */
  const controladorConsultaCodigoRef = useRef<AbortController | null>(null);

  // Los contactos del servidor mandan; lo creado en este dispositivo y aún
  // sin refrescar se conserva.
  useEffect(() => {
    const fusionados = fusionarContactosPOS(contactos, contactosRef.current);
    contactosRef.current = fusionados;
    setListaContactos(fusionados);
  }, [contactos]);

  // Los clientes guardados en IndexedDB se leen siempre antes de habilitar
  // escrituras locales: el SSR ya trae solo los contactos iniciales.
  useEffect(() => {
    let vigente = true;
    void (async () => {
      const guardados = await leerOffline<ContactoResumen[]>("contactos", ambito).catch(() => undefined);
      if (!vigente) return;
      if (guardados?.length) {
        const fusionados = fusionarContactosPOS(contactosRef.current, guardados);
        contactosRef.current = fusionados;
        setListaContactos(fusionados);
      }
      setContactosHidratados(true);
    })();
    return () => {
      vigente = false;
    };
  }, [ambito]);

  const sincronizarContactos = useCallback(() => {
    if (estadoConexionRef.current === "offline" || !navigator.onLine) return;

    const generacion = generacionContactos.current + 1;
    generacionContactos.current = generacion;
    estadoSyncContactosRef.current = "sincronizando";
    marcarClientesRef.current("sincronizando");
    const vigente = () => generacionContactos.current === generacion;

    void descargarContactosActivosPOS()
      .then((contactosServidor) => {
        if (!vigente()) return;
        const fusionados = fusionarContactosPOS(contactosServidor, contactosRef.current);
        contactosRef.current = fusionados;
        setListaContactos(fusionados);
        estadoSyncContactosRef.current = "al-dia";
        marcarClientesRef.current("al-dia");
      })
      .catch(() => {
        if (!vigente()) return;
        estadoSyncContactosRef.current = "fallida";
        marcarClientesRef.current(navigator.onLine ? "error" : "pendiente");
      });
  }, []);

  useEffect(() => {
    sincronizarContactos();
    return () => {
      generacionContactos.current += 1;
    };
  }, [sincronizarContactos]);

  useEffect(() => {
    if (tokenRecargaCache === 0) return;
    sincronizarContactos();
  }, [tokenRecargaCache, sincronizarContactos]);

  // Escrituras locales baratas: no paginan el catálogo ni dependen del refresco.
  useEffect(() => {
    if (!contactosHidratados) return;
    void guardarOffline("contactos", ambito, listaContactos)
      .then(() => {
        if (estadoSyncContactosRef.current === "inactiva" || estadoSyncContactosRef.current === "al-dia") {
          marcarClientesRef.current("al-dia");
        }
      })
      .catch(() => marcarClientesRef.current("error"));
  }, [ambito, contactosHidratados, listaContactos]);

  useEffect(() => {
    void guardarOffline("config", `${ambito}/venta`, {
      terminal,
      turno,
      empresa,
      numeraciones,
      listas,
      cuentas,
    }).catch(() => undefined);
    void conBloqueoOffline(ambito, () => actualizarPisoNcfLocal(ambito, numeraciones)).catch(() => undefined);
  }, [ambito, terminal, turno, empresa, numeraciones, listas, cuentas]);

  /**
   * Catálogo completo en memoria para buscar y escanear sin red. Se lee del
   * caché de IndexedDB al entrar y cada vez que `prepararCatalogo` termina de
   * descargar; si el almacén no responde, la pantalla sigue con el servidor.
   */
  const fijarCatalogoLocal = useCallback(async () => {
    const guardado = await leerOffline<{ productos: ProductoPOS[] }>("catalogo", claveCatalogo).catch(() => undefined);
    if (!guardado?.productos.length || claveCatalogoRef.current !== claveCatalogo) return;

    setCatalogoLocal(guardado.productos);
    solicitud.current += 1;
    setCargando(false);
    setCargandoMas(false);
    setErrorCatalogo(null);

    carritoRef.current.aplicarPreciosDeLista(guardado.productos);
  }, [claveCatalogo]);

  useEffect(() => {
    setCatalogoLocal(null);
    void fijarCatalogoLocal();
  }, [fijarCatalogoLocal]);

  const fijarCatalogoLocalRef = useRef(fijarCatalogoLocal);
  fijarCatalogoLocalRef.current = fijarCatalogoLocal;

  /**
   * Descarga el catálogo completo y lo guarda una sola vez, al final: si la red
   * cae a mitad, el catálogo offline anterior queda intacto. Solo depende de
   * ámbito, terminal y lista, así que `router.refresh()` tras cada venta no la
   * reinicia.
   */
  const prepararCatalogo = useCallback(async () => {
    if (estadoConexionRef.current === "offline" || !navigator.onLine) return;

    const generacion = generacionCatalogo.current + 1;
    generacionCatalogo.current = generacion;
    marcarProductosRef.current("sincronizando");
    const completo = await cargarCatalogoCompletoOffline({
      obtenerLote: (offset, limit) =>
        buscarCatalogoPOS({
          terminal_id: terminal.id,
          ...(listaPrecioId ? { lista_precio_id: listaPrecioId } : {}),
          limit,
          offset,
        }),
      guardar: (valor) =>
        conBloqueoOffline(`${ambito}/catalogo`, () => guardarOffline("catalogo", `${ambito}/${listaPrecioId}`, valor)),
      sigueVigente: () => generacionCatalogo.current === generacion && navigator.onLine,
    }).catch(() => false);

    if (generacionCatalogo.current !== generacion) return;
    if (completo) {
      marcarProductosRef.current("al-dia");
      await fijarCatalogoLocalRef.current();
      return;
    }
    // Si la red cayó a mitad, conservamos el caché previo en IndexedDB sin
    // bloquear el cobro offline si ya había catálogo guardado.
    const previo = await leerOffline<{ productos: ProductoPOS[] }>("catalogo", `${ambito}/${listaPrecioId}`).catch(
      () => undefined,
    );
    if (previo?.productos.length) {
      marcarProductosRef.current("al-dia");
      await fijarCatalogoLocalRef.current();
      return;
    }
    marcarProductosRef.current(navigator.onLine ? "error" : "pendiente");
    setAvisoCatalogo("No se pudo preparar el catálogo offline. Mantén la conexión hasta completar la preparación.");
  }, [ambito, terminal.id, listaPrecioId]);

  useEffect(() => {
    void prepararCatalogo();
    return () => {
      generacionCatalogo.current += 1;
    };
  }, [prepararCatalogo]);

  // Al recuperar la conexión se completan el catálogo y los clientes pendientes.
  useEffect(() => {
    const anterior = conexionPrevia.current;
    conexionPrevia.current = estadoConexion;
    if (anterior !== "offline" || estadoConexion === "offline") return;
    void prepararCatalogo();
    sincronizarContactos();
  }, [estadoConexion, prepararCatalogo, sincronizarContactos]);

  // Botón manual «Sincronizar ahora» del popover superior: refresca el catálogo.
  useEffect(() => {
    if (tokenRecargaCache === 0) return;
    void prepararCatalogo();
  }, [tokenRecargaCache, prepararCatalogo]);

  function onContactoCreado(contacto: ContactoCreado) {
    const resumen: ContactoResumen = {
      id: contacto.id,
      nombre: contacto.nombre,
      rnc_cedula: contacto.rnc_cedula,
      direccion: contacto.direccion ?? null,
      telefono: contacto.telefono ?? null,
    };
    const actualizados = [...contactosRef.current.filter((actual) => actual.id !== resumen.id), resumen];
    contactosRef.current = actualizados;
    setListaContactos(actualizados);
    void guardarOffline("contactos", ambito, actualizados).catch(() =>
      setAvisoCatalogo("El cliente se creó, pero no se pudo guardar en este dispositivo."),
    );
  }

  // El cliente nuevo se guarda en el dispositivo y se selecciona al instante;
  // su `tempId` se reescribe por el UUID del servidor antes de subir la venta.
  const onGuardarClienteOffline = useCallback(
    (datos: DatosContactoRapidoOffline) => guardarContactoOffline(ambito, datos),
    [ambito],
  );

  // El carrito siempre tiene un cliente (el de la terminal o el que se elija):
  // «Cargar cotización» muestra solo las suyas, como Alegra.
  const contactoDelCarrito = carrito.activa.contactoId;
  const filtroCotizacionId = contactoDelCarrito === "" ? undefined : contactoDelCarrito;
  const filtroCotizacionNombre = filtroCotizacionId
    ? (listaContactos.find((contacto) => contacto.id === filtroCotizacionId)?.nombre ?? null)
    : null;

  const cargarCatalogo = useCallback(
    async (reiniciar: boolean) => {
      const numero = solicitud.current + 1;
      solicitud.current = numero;

      if (reiniciar) {
        setCargando(true);
        setErrorCatalogo(null);
      } else {
        setCargandoMas(true);
      }

      try {
        if (!navigator.onLine || estadoConexion === "offline") {
          const guardado = await leerOffline<{ productos: ProductoPOS[]; actualizado: string; completo: boolean }>(
            "catalogo",
            `${ambito}/${listaPrecioId}`,
          );
          if (solicitud.current !== numero) return;
          if (!guardado) {
            setCatalogoServidor([]);
            setHayMas(false);
            setErrorCatalogo("Esta lista de precios todavía no está guardada para trabajar sin conexión.");
            return;
          }
          const datos = filtrarCatalogoLocal(guardado.productos, { busqueda, categoria });
          carritoRef.current.aplicarPreciosDeLista(guardado.productos);
          setCatalogoServidor(datos);
          setHayMas(false);
          setErrorCatalogo(null);
          setAvisoCatalogo(
            `Catálogo ${guardado.completo ? "guardado" : "parcial"} del ${guardado.actualizado}. Existencias sin actualizar.`,
          );
          return;
        }
        const resultado = await buscarCatalogoPOS({
          terminal_id: terminal.id,
          ...(listaPrecioId ? { lista_precio_id: listaPrecioId } : {}),
          ...(busqueda ? { busqueda } : {}),
          ...(categoria ? { categoria_id: categoria } : {}),
          solo_favoritos: favoritos,
          limit: TAMANO_LOTE,
          offset: reiniciar ? 0 : catalogoRef.current.length,
        });

        if (solicitud.current !== numero) return;

        if (!resultado.ok) {
          setErrorCatalogo(resultado.error);
          return;
        }

        const datos = resultado.data;
        const siguiente = reiniciar ? datos : [...catalogoRef.current, ...datos];
        setCatalogoServidor(siguiente);
        setHayMas(datos.length === TAMANO_LOTE);
        setResaltado(datos.length === 1 ? 0 : -1);
        setErrorCatalogo(null);

        if (datos.length > 0) {
          carritoRef.current.aplicarPreciosDeLista(datos);
        }
      } catch {
        if (solicitud.current === numero) {
          setErrorCatalogo("No se pudo cargar el catálogo. Revisa tu conexión e inténtalo de nuevo.");
        }
      } finally {
        if (solicitud.current === numero) {
          setCargando(false);
          setCargandoMas(false);
        }
      }
    },
    [busqueda, categoria, favoritos, listaPrecioId, terminal.id, ambito, estadoConexion],
  );

  useEffect(() => {
    if (!primeraCarga.current) {
      primeraCarga.current = true;
      return;
    }
    // Con el catálogo completo en memoria el filtro es local: nunca se le pide
    // la búsqueda al servidor ni se queda girando si la red tambalea.
    if (catalogoLocal !== null) return;
    void cargarCatalogo(true);
  }, [cargarCatalogo, catalogoLocal]);

  /**
   * Con el caché completo, «Favoritos» se filtra en memoria; sin ese caché la
   * consulta paginada pide `solo_favoritos` al servidor y se combina con las
   * estrellas marcadas en esta sesión. «Ver más» sigue trayendo el resto.
   */
  const claveLimite = `${busqueda}\u0000${categoria}\u0000${favoritos ? "1" : "0"}\u0000${listaPrecioId}`;
  const limiteVisible = limiteLocal.clave === claveLimite ? limiteLocal.valor : TAMANO_LOTE;

  // Con el catálogo completo en memoria todo se resuelve aquí (0 ms); solo sin
  // caché local se pinta la página que trajo el servidor.
  const catalogo = useMemo(() => {
    if (catalogoLocal === null) return ordenarCatalogoAlfabeticamente(catalogoServidor);
    return filtrarCatalogoLocal(aplicarDescuentoStockLocal(catalogoLocal, operaciones), { busqueda, categoria });
  }, [catalogoLocal, operaciones, catalogoServidor, busqueda, categoria]);

  const catalogoFavorito = useMemo(() => {
    if (!favoritos) return catalogo;
    void versionSnapshotsFavoritos;

    let fuente = catalogo;
    if (catalogoLocal === null) {
      const porId = new Map(catalogo.map((producto) => [producto.producto_id, producto]));
      const snapshotsFiltrados = filtrarCatalogoLocal([...favoritosSesionRef.current.values()], {
        busqueda,
        categoria,
      });
      for (const producto of snapshotsFiltrados) {
        if ((favoritosLocales[producto.producto_id] ?? producto.favorito_pos) && !porId.has(producto.producto_id)) {
          porId.set(producto.producto_id, producto);
        }
      }
      fuente = [...porId.values()];
    }

    return ordenarCatalogoAlfabeticamente(filtrarFavoritosPOS(fuente, favoritosLocales));
  }, [busqueda, catalogo, catalogoLocal, categoria, favoritos, favoritosLocales, versionSnapshotsFavoritos]);

  const catalogoVisible = useMemo(
    () => (catalogoLocal ? catalogoFavorito.slice(0, limiteVisible) : catalogoFavorito),
    [catalogoLocal, catalogoFavorito, limiteVisible],
  );

  const hayMasVisible = catalogoLocal ? catalogoFavorito.length > limiteVisible : hayMas;

  const marcarConsultaCodigo = useCallback((activa: boolean) => {
    buscandoCodigoRef.current = activa;
    setBuscandoCodigo(activa);
  }, []);

  /**
   * Invalidación síncrona segura incluso durante el desmontaje: no toca estado,
   * solo sube la generación, apaga el candado y limpia el timeout pendiente.
   */
  const invalidarConsultaCodigo = useCallback(() => {
    solicitudCodigoRef.current += 1;
    buscandoCodigoRef.current = false;
    controladorConsultaCodigoRef.current?.abort();
    controladorConsultaCodigoRef.current = null;
  }, []);

  /** Toda consulta nueva invalida la anterior: jamás se aplican dos respuestas de scanner fuera de orden. */
  const prepararConsultaCodigo = useCallback(() => {
    invalidarConsultaCodigo();
    marcarConsultaCodigo(false);
    return solicitudCodigoRef.current;
  }, [invalidarConsultaCodigo, marcarConsultaCodigo]);

  const terminarConsultaCodigo = useCallback(
    (numero: number) => {
      if (solicitudCodigoRef.current === numero) marcarConsultaCodigo(false);
    },
    [marcarConsultaCodigo],
  );

  const cancelarConsultaCodigo = useCallback(() => {
    invalidarConsultaCodigo();
    marcarConsultaCodigo(false);
  }, [invalidarConsultaCodigo, marcarConsultaCodigo]);

  // Si el cajero sale del POS con una consulta viva, el desmontaje invalida la
  // generación y aborta la espera local: no quedan toast, foco ni setState tardíos.
  useEffect(() => {
    return () => invalidarConsultaCodigo();
  }, [invalidarConsultaCodigo]);

  // Defensa en profundidad: si cualquier modal o F9 llega a abrirse mientras
  // una consulta remota sigue viva, esa respuesta queda cancelada y no puede
  // agregar una línea detrás del cambio de flujo.
  useEffect(() => {
    if ((hayModal || cobroRapido) && buscandoCodigoRef.current) cancelarConsultaCodigo();
  }, [hayModal, cobroRapido, cancelarConsultaCodigo]);

  const buscarCodigo = useCallback(
    async (codigo: string) => {
      const numero = prepararConsultaCodigo();
      const local = buscarCodigoLocal(catalogoLocalRef.current ?? catalogoRef.current, codigo);
      if (local) {
        carritoRef.current.agregarProducto(local);
        ultimoAgregado.current = local.nombre;
        setBusqueda("");
        setTokenLimpiar((actual) => actual + 1);
        return;
      }

      if (!navigator.onLine) {
        setAnuncio(`No encontramos un producto con el código «${codigo}».`);
        return;
      }

      const controlador = new AbortController();
      controladorConsultaCodigoRef.current = controlador;
      marcarConsultaCodigo(true);
      try {
        const respuesta = await conTimeoutConsultaPOS(
          buscarCodigoPOS({
            codigo,
            terminal_id: terminal.id,
            ...(listaPrecioId ? { lista_precio_id: listaPrecioId } : {}),
          }),
          timeoutBusquedaCodigoMs,
          controlador.signal,
        );

        if (respuesta.tipo === "cancelada") return;

        if (respuesta.tipo === "timeout") {
          if (solicitudCodigoRef.current === numero) {
            cancelarConsultaCodigo();
            if (!hayModalRef.current && !cobroRapidoRef.current && !candadoF9Ref.current) {
              setAnuncio("La búsqueda del código tardó demasiado. Intenta de nuevo.");
              toast.add({
                type: "warning",
                title: "La búsqueda del código tardó demasiado.",
                description: "No se pudo confirmar el producto a tiempo; intenta de nuevo.",
              });
            }
          }
          return;
        }

        const resultado = respuesta.valor;
        const sigueVigente =
          solicitudCodigoRef.current === numero &&
          !hayModalRef.current &&
          !cobroRapidoRef.current &&
          !candadoF9Ref.current;
        if (!sigueVigente) return;

        if (!resultado.ok) {
          setAnuncio("No se pudo leer el código de barra. Inténtalo de nuevo.");
          return;
        }
        if (!resultado.data) {
          setAnuncio(`No encontramos un producto con el código «${codigo}».`);
          return;
        }

        const producto = desdeCodigo(resultado.data);
        carritoRef.current.agregarProducto(producto);
        ultimoAgregado.current = producto.nombre;
        setBusqueda("");
        setTokenLimpiar((actual) => actual + 1);
      } catch {
        if (solicitudCodigoRef.current === numero && !hayModalRef.current && !cobroRapidoRef.current) {
          setAnuncio("No se pudo leer el código de barra. Inténtalo de nuevo.");
        }
      } finally {
        if (controladorConsultaCodigoRef.current === controlador) controladorConsultaCodigoRef.current = null;
        terminarConsultaCodigo(numero);
      }
    },
    [
      terminal.id,
      listaPrecioId,
      timeoutBusquedaCodigoMs,
      prepararConsultaCodigo,
      marcarConsultaCodigo,
      cancelarConsultaCodigo,
      terminarConsultaCodigo,
    ],
  );

  function agregar(producto: ProductoPOS) {
    carrito.agregarProducto(producto);
    ultimoAgregado.current = producto.nombre;
    setAnuncio(`${producto.nombre} agregado.`);
  }

  function agregarDesdeClick(producto: ProductoPOS) {
    agregar(producto);
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
  }

  /** La estrella marca/desmarca sin agregar al carrito (el clic no burbujea). */
  function alternarFavoritoProducto(producto: ProductoPOS) {
    const estabaMarcado = esFavorito(producto);
    const nuevoValor = !estabaMarcado;
    alternarFavorito(producto);
    actualizarFavoritoEnCatalogos(producto.producto_id, nuevoValor);

    if (nuevoValor) favoritosSesionRef.current.set(producto.producto_id, { ...producto, favorito_pos: true });
    else favoritosSesionRef.current.delete(producto.producto_id);
    guardarSnapshotsFavoritos(claveCatalogo, favoritosSesionRef.current);
    setVersionSnapshotsFavoritos((actual) => actual + 1);

    if (navigator.onLine && estadoConexion !== "offline") {
      void guardarFavoritoProductoPOS(producto.producto_id, nuevoValor).catch(() => undefined);
    }

    setAnuncio(estabaMarcado ? `${producto.nombre} quitado de favoritos.` : `${producto.nombre} agregado a favoritos.`);
  }

  useEffect(() => {
    if (!ultimoAgregado.current) return;
    setAnuncio(
      `${ultimoAgregado.current} agregado. ${carrito.activa.lineas.length} ${
        carrito.activa.lineas.length === 1 ? "artículo" : "artículos"
      }. Total ${formatoMonedaPOS(carrito.totales.total)}.`,
    );
    ultimoAgregado.current = null;
  }, [carrito.activa.lineas.length, carrito.totales.total]);

  /**
   * Host persistente de impresión directa: la promesa resuelve cuando QZ
   * termina de encolar el trabajo (o falla). El ticket queda montado fuera de
   * pantalla hasta entonces, aunque el cajero cierre el checkout o empiece la
   * venta siguiente. Nunca bloquea la venta.
   */
  function imprimirDirectaVenta(
    venta: VentaPOSResultado,
    copias: CopiasImpresionDirecta,
  ): Promise<ResultadoImpresionDirecta> {
    return new Promise((resolver) => {
      const id =
        typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
          ? crypto.randomUUID()
          : `${Date.now()}-${Math.random()}`;
      resolvedoresImpresionRef.current.set(id, resolver);
      setTrabajosDirectos((actuales) => [
        ...actuales,
        {
          id,
          titulo: `factura-${venta.factura.ncf ?? venta.factura.numero}`,
          copias,
          anchoMm: terminal.plantilla_ticket.ancho_mm,
          payload: armarTicketFactura(venta, terminal.plantilla_ticket),
        },
      ]);
    });
  }

  function resolverTrabajoDirecto(id: string, resultado: ResultadoImpresionDirecta) {
    setTrabajosDirectos((actuales) => actuales.filter((trabajo) => trabajo.id !== id));
    const resolver = resolvedoresImpresionRef.current.get(id);
    resolvedoresImpresionRef.current.delete(id);
    resolver?.(resultado);
  }

  function abrirCheckout(origen: OrigenCheckoutPOS) {
    if (!puedeCobrar || cobroRapido || buscandoCodigoRef.current) return;
    setOrigenCheckout(origen);
    setCheckoutAbierto(true);
  }

  /** Avisa sin tragar el error: la venta ya se guardó y el cajero reimprime por el canal manual. */
  function avisarFalloImpresionDirecta(resultado: Promise<ResultadoImpresionDirecta>) {
    void resultado.then((res) => {
      const motivo = motivoFallbackImpresionDirecta(res);
      if (!motivo) return;
      toast.add({
        type: "warning",
        title: "La venta se guardó, pero la impresión automática no se envió.",
        description: `Reimprime el ticket desde el Historial. ${motivo}`,
      });
    });
  }

  /**
   * F9 — flujo rápido: cobra en efectivo por el total exacto sin abrir el
   * checkout, por exactamente la misma trayectoria de venta (`ejecutarCobroPOS`)
   * y con las mismas condiciones de bloqueo. Cotización cargada, venta sin
   * líneas, sin turno, sin numeración o sin caja: F9 no hace nada. Al guardarse
   * envía 2 copias por impresión directa QZ; si el cliente paga de otra forma,
   * el caso no es F9 y se cobra con «+»/F8 manual.
   */
  async function cobrarRapidoF9() {
    // Candado síncrono: dos F9 seguidos (o auto-repetición de tecla) no pueden
    // cruzarse antes de que React re-renderice con `cobroRapido` en true.
    if (candadoF9Ref.current || cobroRapido || hayModal || !puedeCobrar || buscandoCodigoRef.current) return;
    const activa = carrito.activa;
    if (activa.cotizacion) return;

    candadoF9Ref.current = true;
    setCobroRapido(true);
    try {
      const totalVenta = carrito.totales.total;
      const pagos = pagosEfectivoExactoPOS(totalVenta);
      const resultado = await ejecutarCobroPOS({
        terminal,
        turno: turnoActual,
        empresa,
        numeraciones,
        cuentas,
        contactos: listaContactos,
        consumidorFinalId,
        activa,
        totales: carrito.totales,
        pagos,
        notas: "",
        fecha: hoyRD(),
        enLinea: navigator.onLine,
        estadoConexion,
        encolar,
        completarVenta,
      });

      if (resultado.tipo === "guardada") {
        carrito.reiniciarTrasVenta();
        toast.add({ type: "success", title: "Venta registrada." });
        setAnuncio(`Venta registrada por ${formatoMonedaPOS(totalVenta)}.`);
        if (resultado.origen === "servidor") router.refresh();
        avisarFalloImpresionDirecta(imprimirDirectaVenta(resultado.venta, 2));
        return;
      }

      if (resultado.tipo === "perdido") {
        toast.add({
          type: "warning",
          title: "No sabemos si la venta se registró.",
          description: "Revisa el Historial antes de volver a cobrar.",
        });
        return;
      }

      toast.add({
        type: "error",
        title: "No se pudo cobrar la venta.",
        description: capitalizar(resultado.mensaje),
      });
    } finally {
      candadoF9Ref.current = false;
      setCobroRapido(false);
    }
  }

  const abrirCheckoutRef = useRef(abrirCheckout);
  abrirCheckoutRef.current = abrirCheckout;
  const cobrarRapidoF9Ref = useRef(cobrarRapidoF9);
  cobrarRapidoF9Ref.current = cobrarRapidoF9;
  const aceptarCatalogoRef = useRef<(texto: string) => boolean>(() => false);

  useEffect(() => {
    function alTeclear(evento: KeyboardEvent) {
      const objetivo = evento.target as HTMLElement | null;
      const editable =
        objetivo &&
        (objetivo.tagName === "INPUT" ||
          objetivo.tagName === "TEXTAREA" ||
          objetivo.tagName === "SELECT" ||
          objetivo.isContentEditable);
      if (editable) return;

      // El lector rápido no opera dentro de modales, durante F9 ni mientras
      // otra consulta de código sigue viva: agregaría líneas fuera de orden o
      // a mitad de una venta que ya se está registrando.
      if (hayModalRef.current || cobroRapidoRef.current || buscandoCodigoRef.current) {
        bufferCodigo.current = "";
        return;
      }

      if (evento.key === "Enter") {
        const resultado = resolverEnterScannerPOS(bufferCodigo.current);
        bufferCodigo.current = "";
        if (resultado.tipo === "codigo") {
          evento.preventDefault();
          void buscarCodigo(resultado.codigo);
        }
        return;
      }

      if (evento.key === "+") {
        bufferCodigo.current = "";
        return;
      }

      if (evento.key.length !== 1) return;
      const ahora = Date.now();
      if (ahora - ultimaTecla.current > 100) bufferCodigo.current = "";
      ultimaTecla.current = ahora;
      if (bufferCodigo.current.length < 64) bufferCodigo.current += evento.key;
    }

    window.addEventListener("keydown", alTeclear);
    return () => window.removeEventListener("keydown", alTeclear);
  }, [buscarCodigo]);

  useEffect(() => {
    function alPresionar(evento: KeyboardEvent) {
      if (evento.key === "F2") {
        if (hayModal) return;
        evento.preventDefault();
        inputRef.current?.focus();
        inputRef.current?.select();
        return;
      }
      if (hayModal) return;

      if (evento.key === "+") {
        if (evento.defaultPrevented || esObjetoBloqueadoParaEnterPOS(evento.target)) return;
        if (aceptarCatalogoRef.current(inputRef.current?.value ?? "")) evento.preventDefault();
        return;
      }

      if (evento.key === "F8") {
        evento.preventDefault();
        // F8 abre el cobro manual de siempre: nunca autoimprime.
        abrirCheckoutRef.current("manual");
      }

      if (evento.key === "F9") {
        evento.preventDefault();
        // F9 cobra en efectivo exacto sin abrir checkout y envía 2 copias QZ.
        void cobrarRapidoF9Ref.current();
      }

      if (evento.key === "Escape") {
        const input = inputRef.current;
        if (!input) return;
        if (input.value !== "") {
          setBusqueda("");
          setTokenLimpiar((actual) => actual + 1);
        }
        if (document.activeElement === input) input.blur();
      }
    }

    window.addEventListener("keydown", alPresionar);
    return () => window.removeEventListener("keydown", alPresionar);
  }, [hayModal]);

  /** Enter en el buscador solo termina lecturas del scanner y busca coincidencia exacta. */
  function onEnter(texto: string): boolean {
    const accion = resolverEnterCatalogoPOS({ texto });
    if (accion.tipo !== "buscar-codigo") return false;

    setBusqueda("");
    setTokenLimpiar((actual) => actual + 1);
    void buscarCodigo(accion.codigo);
    return true;
  }

  /**
   * «+» es la tecla de aceptar del catálogo: primero el producto resaltado, el
   * resultado único o el código de barras; solo con el buscador vacío abre el
   * cobro en modo flujo rápido.
   */
  function aceptarCatalogo(texto: string): boolean {
    const accion = resolverAceptarCatalogoPOS({
      texto,
      cantidadResultados: catalogoVisible.length,
      resaltado,
      puedeCobrar: puedeCobrar && !hayModal && !cobroRapido && !(buscandoCodigo || buscandoCodigoRef.current),
    });

    if (accion.tipo === "agregar-resaltado" || accion.tipo === "agregar-unico") {
      const producto = catalogoVisible[accion.indice];
      if (!producto) return false;
      agregar(producto);
      setBusqueda("");
      setTokenLimpiar((actual) => actual + 1);
      return true;
    }

    if (accion.tipo === "buscar-codigo") {
      setBusqueda("");
      setTokenLimpiar((actual) => actual + 1);
      void buscarCodigo(accion.codigo);
      return true;
    }

    if (accion.tipo === "abrir-checkout") {
      abrirCheckout("rapido");
      return true;
    }

    return false;
  }

  aceptarCatalogoRef.current = aceptarCatalogo;

  function onMover(delta: number) {
    if (catalogoVisible.length === 0) {
      setResaltado(-1);
      return;
    }
    setResaltado((actual) => {
      if (actual < 0) return delta > 0 ? 0 : catalogoVisible.length - 1;
      const siguiente = actual + delta;
      return Math.min(Math.max(siguiente, 0), catalogoVisible.length - 1);
    });
  }

  function limpiar() {
    setBusqueda("");
    setCategoria("");
    setFavoritos(false);
    setResaltado(-1);
  }

  function verHistorial(ncf: string | null) {
    setCheckoutAbierto(false);
    router.push(ncf ? `/pos/historial?q=${encodeURIComponent(ncf)}` : "/pos/historial");
  }

  async function guardarCotizacion() {
    const activa = carrito.activa;
    if (activa.lineas.length === 0 || activa.cotizacion) return;

    setGuardandoCotizacion(true);
    setErrorCotizacion(null);
    const hoy = hoyRD();

    try {
      const resultado = await crearCotizacionPOS(
        payloadCotizacionPOS({
          terminalId: terminal.id,
          fecha: hoy,
          vencimiento: sumarDias(hoy, 30),
          pestana: { ...activa, vendedorId: "" },
        }),
      );

      if (!resultado.ok) {
        setErrorCotizacion(capitalizar(resultado.error));
        return;
      }

      const cotizacion = resultado.data.cotizacion;
      setConfirmacionCotizacion(resultado.data);
      toast.add({
        type: "success",
        title: `Cotización No ${cotizacion.numero} guardada.`,
        description: (
          <a
            href={enlaceCotizacionPOS(cotizacion.id)}
            target="_blank"
            rel="noreferrer"
            className="text-pos-primario font-medium hover:underline"
          >
            Ver cotización
          </a>
        ),
      });
    } catch {
      setErrorCotizacion("No sabemos si la cotización se guardó. Revisa Cotizaciones antes de volver a guardarla.");
    } finally {
      setGuardandoCotizacion(false);
    }
  }

  const cantidades = useMemo(() => {
    const mapa = new Map<string, number>();
    for (const linea of carrito.activa.lineas) {
      if (!linea.productoId) continue;
      mapa.set(linea.productoId, (mapa.get(linea.productoId) ?? 0) + (Number(linea.cantidad) || 0));
    }
    return mapa;
  }, [carrito.activa.lineas]);

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
      <a
        href="#catalogo-pos"
        className="focus:bg-card focus:text-foreground sr-only focus:not-sr-only focus:absolute focus:top-2 focus:left-2 focus:z-50 focus:rounded focus:px-2 focus:py-1"
      >
        Ir al catálogo
      </a>
      <a
        href="#panel-factura-pos"
        className="focus:bg-card focus:text-foreground sr-only focus:not-sr-only focus:absolute focus:top-2 focus:left-32 focus:z-50 focus:rounded focus:px-2 focus:py-1"
      >
        Ir a la factura
      </a>
      <div className="sr-only" aria-live="polite">
        {anuncio}
      </div>

      {sinCaja ? (
        <div className="px-3 pt-2 sm:px-4">
          <Alert variant="destructive">
            <AlertDescription className="flex flex-wrap items-center gap-2">
              {`La terminal ${terminal.nombre} no tiene una cuenta de efectivo activa.`}
              <span className="text-xs">Corrige la configuración en Contabilidad.</span>
              <Button
                variant="outline"
                size="sm"
                render={<a href="/dashboard/configuracion/pos" target="_blank" rel="noreferrer" />}
              >
                Abrir configuración
              </Button>
            </AlertDescription>
          </Alert>
        </div>
      ) : null}

      <div className="flex min-h-0 flex-1 bg-slate-100 dark:bg-background">
        <div className="flex min-h-0 min-w-0 flex-1 flex-col">
          {avisoCatalogo ? (
            <p role="status" className="text-pos-texto-suave px-4 py-1 text-xs">
              {avisoCatalogo}
            </p>
          ) : null}
          {buscandoCodigo ? (
            <p
              role="status"
              className="text-pos-primario flex items-center gap-1.5 px-4 py-1 text-xs font-medium sm:px-6"
            >
              <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />
              Buscando código…
            </p>
          ) : null}
          <CatalogoPos
            inputRef={inputRef}
            productos={catalogoVisible}
            categorias={categorias}
            categoria={categoria}
            favoritos={favoritos}
            busqueda={busqueda}
            cargando={cargando}
            cargandoMas={cargandoMas}
            hayMas={hayMasVisible}
            error={errorCatalogo}
            resultados={catalogoVisible.length}
            resaltado={resaltado}
            cantidades={cantidades}
            onBuscar={setBusqueda}
            onEnter={onEnter}
            onAceptar={aceptarCatalogo}
            onMover={onMover}
            onFavoritos={() => {
              setFavoritos((actual) => !actual);
              setResaltado(-1);
            }}
            onCategoria={setCategoria}
            onLimpiar={limpiar}
            onReintentar={() => void cargarCatalogo(true)}
            onVerMas={() => {
              if (catalogoLocal) setLimiteLocal({ clave: claveLimite, valor: limiteVisible + TAMANO_LOTE });
              else void cargarCatalogo(false);
            }}
            onAgregar={agregarDesdeClick}
            onFavorito={alternarFavoritoProducto}
            esFavorito={esFavorito}
            limpiarToken={tokenLimpiar}
          />
        </div>

        {esEscritorio ? (
          <div className="flex min-h-0 w-[40%] max-w-[550px] shrink-0">
            <PanelFactura
              terminal={terminal}
              turno={turnoActual}
              empresa={empresa}
              plantillaTicket={terminal.plantilla_ticket}
              numeraciones={numeraciones}
              listas={listas}
              contactos={listaContactos}
              consumidorFinalId={consumidorFinalId}
              impuestos={impuestos}
              puedeEscribir
              sinCaja={sinCaja}
              onCobrar={() => abrirCheckout("manual")}
              onCargarCotizacion={() => setCargarCotizacionAbierto(true)}
              onGuardarCotizacion={() => void guardarCotizacion()}
              onCancelarVenta={() => undefined}
              onAnunciar={setAnuncio}
              onImprimir={setImpresionDoc}
              onContactoCreado={onContactoCreado}
              onGuardarClienteOffline={onGuardarClienteOffline}
              guardandoCotizacion={guardandoCotizacion}
              errorCotizacion={errorCotizacion}
            />
          </div>
        ) : null}
      </div>

      {!esEscritorio ? (
        <>
          <div className="border-border bg-card flex h-16 shrink-0 items-center justify-between gap-3 border-t px-3">
            <div className="flex min-w-0 flex-col">
              <span className="text-muted-foreground text-xs">
                {carrito.activa.lineas.length === 1 ? "1 artículo" : `${carrito.activa.lineas.length} artículos`}
              </span>
              <span className="text-lg font-semibold tabular-nums">{formatoMonedaPOS(carrito.totales.total)}</span>
            </div>
            <Button
              className="bg-pos-primario hover:bg-pos-primario-hover h-11 gap-1.5 text-white"
              onClick={() => setSheetAbierto(true)}
            >
              <ReceiptText aria-hidden="true" />
              Ver factura
            </Button>
          </div>

          <Sheet open={sheetAbierto} onOpenChange={setSheetAbierto}>
            {/* `w-full!` vence al `data-[side=right]:w-3/4` de sheet.tsx: la factura ocupa todo el móvil. */}
            <SheetContent
              side="right"
              className="w-full! gap-0 p-0 sm:max-w-[420px]!"
              overlayStyle={{ bottom: "2.75rem" }}
              style={{ bottom: "2.75rem", height: "calc(100dvh - 2.75rem)" }}
            >
              <SheetTitle className="sr-only">Factura de venta</SheetTitle>
              <PanelFactura
                terminal={terminal}
                turno={turnoActual}
                empresa={empresa}
                plantillaTicket={terminal.plantilla_ticket}
                numeraciones={numeraciones}
                listas={listas}
                contactos={listaContactos}
                consumidorFinalId={consumidorFinalId}
                impuestos={impuestos}
                puedeEscribir
                sinCaja={sinCaja}
                idPanel="panel-factura-pos-movil"
                onCobrar={() => {
                  setSheetAbierto(false);
                  abrirCheckout("manual");
                }}
                onCargarCotizacion={() => {
                  setSheetAbierto(false);
                  setCargarCotizacionAbierto(true);
                }}
                onGuardarCotizacion={() => void guardarCotizacion()}
                onCancelarVenta={() => {
                  setSheetAbierto(false);
                }}
                onAnunciar={setAnuncio}
                onImprimir={setImpresionDoc}
                onContactoCreado={onContactoCreado}
                onGuardarClienteOffline={onGuardarClienteOffline}
                guardandoCotizacion={guardandoCotizacion}
                errorCotizacion={errorCotizacion}
              />
            </SheetContent>
          </Sheet>
        </>
      ) : null}

      <BarraInferiorPos turno={turnoActual} onAbrirTurno={() => setAbrirTurnoAbierto(true)} />

      <CheckoutPos
        key={`${checkoutAbierto ? "abierto" : "cerrado"}-${origenCheckout}`}
        abierto={checkoutAbierto}
        onCerrar={() => {
          setCheckoutAbierto(false);
        }}
        terminal={terminal}
        turno={turnoActual}
        empresa={empresa}
        numeraciones={numeraciones}
        cuentas={cuentas}
        contactos={listaContactos}
        consumidorFinalId={consumidorFinalId}
        plantillaTicket={terminal.plantilla_ticket}
        onVerHistorial={verHistorial}
        origenApertura={origenCheckout}
        onImprimirDirecta={imprimirDirectaVenta}
      />

      <HostImpresionDirectaPos trabajos={trabajosDirectos} onResultado={resolverTrabajoDirecto} />

      <DialogoCargarCotizacion
        abierto={cargarCotizacionAbierto}
        contactoId={filtroCotizacionId}
        contactoNombre={filtroCotizacionNombre}
        onCerrar={() => {
          setCargarCotizacionAbierto(false);
        }}
      />

      <DialogoAbrirTurno
        abierto={abrirTurnoAbierto}
        onCerrar={() => setAbrirTurnoAbierto(false)}
        terminal={{ id: terminal.id, nombre: terminal.nombre }}
        turnoActual={turnoActual?.numero ?? null}
        onAbierto={(datos) => {
          setTurnoActual({ id: datos.turno.id, numero: datos.turno.numero });
          setAbrirTurnoAbierto(false);
          router.refresh();
        }}
      />

      {impresionDoc ? (
        <ImpresionPos
          titulo={impresionDoc.titulo}
          ancho={impresionDoc.payload.diseno.ancho_mm}
          onCerrar={() => setImpresionDoc(null)}
        >
          <TicketPos payload={impresionDoc.payload} />
        </ImpresionPos>
      ) : null}

      <Dialog
        open={confirmacionCotizacion !== null}
        onOpenChange={(nuevo) => (nuevo ? null : setConfirmacionCotizacion(null))}
      >
        <DialogContent className="max-h-[92dvh] overflow-y-auto sm:max-w-[560px]">
          <DialogHeader>
            <DialogTitle className="sr-only">Cotización guardada</DialogTitle>
            <DialogDescription className="sr-only">La cotización se guardó correctamente.</DialogDescription>
          </DialogHeader>
          {confirmacionCotizacion ? (
            <ConfirmacionVenta
              cotizacion={confirmacionCotizacion}
              plantillaTicket={terminal.plantilla_ticket}
              onNuevaVenta={() => {
                carrito.vaciarPestana();
                setConfirmacionCotizacion(null);
              }}
              onVerHistorial={() => undefined}
              onCerrar={() => setConfirmacionCotizacion(null)}
            />
          ) : null}
        </DialogContent>
      </Dialog>
    </div>
  );
}
