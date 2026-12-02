"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { useRouter } from "next/navigation";

import type { ContactoCreado } from "@/components/contactos/dialogo-nuevo-contacto";
import { ReceiptText } from "@/components/icons";
import { ImpresionPos } from "@/components/pos/impresion-pos";
import { TicketPos } from "@/components/pos/ticket-pos";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";
import { toast } from "@/components/ui/toast";
import type { ContactoResumen, Empresa } from "@/lib/facturacion/tipos";
import type { Impuesto } from "@/lib/impuestos/tipos";
import type { Numeracion } from "@/lib/numeraciones/tipos";
import { crearCotizacionPOS, obtenerContactosClientesPOS } from "@/lib/pos/acciones";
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
import type { TicketPOSPayload } from "@/lib/pos/impresion";
import { actualizarPisoNcfLocal } from "@/lib/pos/ncf-local";
import type { CotizacionPOSResultado, PlantillaTicket, ProductoPOS, ProductoPOSCodigo } from "@/lib/pos/tipos";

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
  vendedores,
  contactos,
  consumidorFinalId,
  cuentas,
  plantillaFactura,
  plantillaCotizacion,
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
  vendedores: { id: string; nombre: string }[];
  contactos: ContactoResumen[];
  consumidorFinalId: string | null;
  cuentas: { id: string; nombre: string; es_caja_banco?: boolean; tipo_banco?: string | null }[];
  plantillaFactura: { mostrarLogo: boolean; notas: string; terminos: string };
  plantillaCotizacion: { mostrarLogo: boolean; notas: string; terminos: string };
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
      vendedores,
    }).catch(() => undefined);
    void conBloqueoOffline(ambito, () => actualizarPisoNcfLocal(ambito, numeraciones)).catch(() => undefined);
  }, [ambito, terminal, turno, empresa, numeraciones, listas, cuentas, vendedores]);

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

  const buscarCodigo = useCallback(
    async (codigo: string) => {
      const local = buscarCodigoLocal(catalogoLocalRef.current ?? catalogoRef.current, codigo);
      if (local) {
        carritoRef.current.agregarProducto(local);
        ultimoAgregado.current = local.nombre;
        inputRef.current?.focus();
        setBusqueda("");
        setTokenLimpiar((actual) => actual + 1);
        return;
      }

      if (!navigator.onLine) {
        setAnuncio(`No encontramos un producto con el código «${codigo}».`);
        return;
      }

      try {
        const resultado = await buscarCodigoPOS({
          codigo,
          terminal_id: terminal.id,
          ...(listaPrecioId ? { lista_precio_id: listaPrecioId } : {}),
        });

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
        inputRef.current?.focus();
        setBusqueda("");
        setTokenLimpiar((actual) => actual + 1);
      } catch {
        setAnuncio("No se pudo leer el código de barra. Inténtalo de nuevo.");
      }
    },
    [terminal.id, listaPrecioId],
  );

  function agregar(producto: ProductoPOS) {
    carrito.agregarProducto(producto);
    ultimoAgregado.current = producto.nombre;
    setAnuncio(`${producto.nombre} agregado.`);
    inputRef.current?.focus();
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

      if (evento.key === "Enter") {
        const codigo = bufferCodigo.current;
        bufferCodigo.current = "";
        if (codigo.length >= 2) {
          evento.preventDefault();
          void buscarCodigo(codigo);
        }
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

      if (evento.key === "F8") {
        evento.preventDefault();
        if (puedeCobrar) setCheckoutAbierto(true);
      }

      if (evento.key === "Escape") {
        const input = inputRef.current;
        if (!input) return;
        if (input.value !== "") {
          setBusqueda("");
          setTokenLimpiar((actual) => actual + 1);
        }
        input.focus();
      }
    }

    window.addEventListener("keydown", alPresionar);
    return () => window.removeEventListener("keydown", alPresionar);
  }, [hayModal, puedeCobrar]);

  function onEnter(texto: string): boolean {
    const resaltadoActual = resaltado >= 0 ? catalogoVisible[resaltado] : undefined;
    if (resaltadoActual) {
      agregar(resaltadoActual);
      setBusqueda("");
      setTokenLimpiar((actual) => actual + 1);
      return true;
    }
    if (catalogoVisible.length === 1 && busqueda.trim() !== "") {
      const unico = catalogoVisible[0];
      if (unico) {
        agregar(unico);
        setBusqueda("");
        setTokenLimpiar((actual) => actual + 1);
        return true;
      }
    }
    if (/^\d{4,}$/.test(texto)) {
      setBusqueda("");
      setTokenLimpiar((actual) => actual + 1);
      void buscarCodigo(texto);
      return true;
    }
    return false;
  }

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
          pestana: activa,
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
            onAgregar={agregar}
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
              vendedores={vendedores}
              contactos={listaContactos}
              consumidorFinalId={consumidorFinalId}
              impuestos={impuestos}
              puedeEscribir
              sinCaja={sinCaja}
              onCobrar={() => setCheckoutAbierto(true)}
              onCargarCotizacion={() => setCargarCotizacionAbierto(true)}
              onGuardarCotizacion={() => void guardarCotizacion()}
              onCancelarVenta={() => inputRef.current?.focus()}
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
                vendedores={vendedores}
                contactos={listaContactos}
                consumidorFinalId={consumidorFinalId}
                impuestos={impuestos}
                puedeEscribir
                sinCaja={sinCaja}
                idPanel="panel-factura-pos-movil"
                onCobrar={() => {
                  setSheetAbierto(false);
                  setCheckoutAbierto(true);
                }}
                onCargarCotizacion={() => {
                  setSheetAbierto(false);
                  setCargarCotizacionAbierto(true);
                }}
                onGuardarCotizacion={() => void guardarCotizacion()}
                onCancelarVenta={() => {
                  setSheetAbierto(false);
                  inputRef.current?.focus();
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
        abierto={checkoutAbierto}
        onCerrar={() => {
          setCheckoutAbierto(false);
          inputRef.current?.focus();
        }}
        terminal={terminal}
        turno={turnoActual}
        empresa={empresa}
        numeraciones={numeraciones}
        vendedoresIniciales={vendedores}
        cuentas={cuentas}
        contactos={listaContactos}
        consumidorFinalId={consumidorFinalId}
        plantillaTicket={terminal.plantilla_ticket}
        plantillaFactura={plantillaFactura}
        plantillaCotizacion={plantillaCotizacion}
        onVerHistorial={verHistorial}
      />

      <DialogoCargarCotizacion
        abierto={cargarCotizacionAbierto}
        contactoId={filtroCotizacionId}
        contactoNombre={filtroCotizacionNombre}
        onCerrar={() => {
          setCargarCotizacionAbierto(false);
          inputRef.current?.focus();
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
              empresa={empresa}
              plantillaTicket={terminal.plantilla_ticket}
              plantillaFactura={plantillaFactura}
              plantillaCotizacion={plantillaCotizacion}
              onNuevaVenta={() => {
                carrito.vaciarPestana();
                setConfirmacionCotizacion(null);
                inputRef.current?.focus();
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
