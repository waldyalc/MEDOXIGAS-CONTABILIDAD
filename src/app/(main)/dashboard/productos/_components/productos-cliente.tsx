"use client";

import { useEffect, useMemo, useState, useTransition } from "react";

import Link from "next/link";
import { useRouter } from "next/navigation";

import { cn } from "cn";

import { Enlace } from "@/components/enlace";
import { Check, Loader2, Package, Pencil, Plus, SlidersHorizontal, Upload, X } from "@/components/icons";
import { BuscadorLista } from "@/components/listas/buscador-lista";
import { PaginadorLista } from "@/components/listas/paginador-lista";
import {
  BarraLista,
  type ColumnaLista,
  ContenedorLista,
  PillEstado,
  TablaLista,
  TarjetaLista,
} from "@/components/listas/tabla-lista";
import { EncabezadoPagina } from "@/components/pagina/encabezado-pagina";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { rutaEditarProducto, rutaNuevoProducto, rutaProducto } from "@/lib/enlaces";
import type { CategoriaProducto } from "@/lib/inventario/tipos";
import {
  type OpcionesLista,
  type ParametrosLista,
  type ResumenPagina,
  TAMANOS_PAGINA,
  urlLista,
} from "@/lib/listas/parametros";
import {
  type CambioMinimoCatalogo,
  type ContadoresCatalogoProductos,
  type FiltroCatalogoProductos,
  guardarMinimosCatalogo,
  type ProductoCatalogo,
} from "@/lib/productos/catalogo-inventario";
import {
  etiquetaTasaItbis,
  formatoCantidad,
  formatoMoneda,
  parsearMonto,
  SIN_CATEGORIA,
} from "@/lib/productos/productos";

import { EditarSeleccionadosDialogo } from "./editar-seleccionados-dialogo";
import { ImportarProductosDialogo } from "./importar-productos-dialogo";

type CampoMinimo = "minimo" | "maximo";

type ValoresMinimosFila = Record<CampoMinimo, string>;
type ValoresMinimos = Record<string, ValoresMinimosFila>;

type ResultadoCambiosMinimos =
  | { cambios: CambioMinimoCatalogo[]; error: null }
  | { cambios: CambioMinimoCatalogo[]; error: string };

interface AvisoMinimos {
  tipo: "exito" | "error";
  texto: string;
}

const TODAS_CATEGORIAS = "__todas__";

const FILTROS_CATALOGO: readonly {
  valor: FiltroCatalogoProductos;
  etiqueta: string;
  contador: keyof ContadoresCatalogoProductos;
}[] = [
  { valor: "todos", etiqueta: "Todos", contador: "todos" },
  { valor: "agotados", etiqueta: "Agotados", contador: "agotados" },
  { valor: "bajo-minimo", etiqueta: "Bajo mínimo", contador: "bajoMinimo" },
  { valor: "alerta-margen", etiqueta: "Alerta margen", contador: "alertaMargen" },
  { valor: "dormidos", etiqueta: "Dormidos", contador: "dormidos" },
  { valor: "clase-a", etiqueta: "Clase A", contador: "claseA" },
];

const formatoPorcentajeNumero = new Intl.NumberFormat("es-DO", {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

function formatoPorcentaje(valor: number) {
  return `${formatoPorcentajeNumero.format(valor)} %`;
}

function muestraInventario(producto: ProductoCatalogo) {
  return producto.tipo === "producto" && producto.inventariable;
}

function textoCantidadEditable(valor: number | null): string {
  if (valor === null) return "";
  if (Number.isInteger(valor)) return String(valor);
  return valor.toFixed(2).replace(/0+$/, "").replace(/\.$/, "");
}

function valoresInicialesMinimos(producto: ProductoCatalogo): ValoresMinimosFila {
  return {
    minimo: textoCantidadEditable(producto.inventario.minimo ?? 0),
    maximo: textoCantidadEditable(producto.inventario.maximo),
  };
}

function centesimasCantidad(valor: number): number {
  return Math.round(valor * 100);
}

function tieneHastaDosDecimales(valor: number): boolean {
  return Number.isFinite(valor) && Math.abs(valor * 100 - centesimasCantidad(valor)) < 0.000001;
}

function mismaCantidad(nuevo: number | null, original: number | null): boolean {
  if (nuevo === null || original === null) return nuevo === original;
  return centesimasCantidad(nuevo) === centesimasCantidad(original);
}

function parsearMinimo(texto: string): number | null {
  const limpio = texto.trim();
  if (limpio === "") return 0;
  const numero = parsearMonto(limpio);
  if (numero === null || !tieneHastaDosDecimales(numero)) return null;
  return numero;
}

function parsearMaximo(texto: string): { valido: true; valor: number | null } | { valido: false } {
  const limpio = texto.trim();
  if (limpio === "") return { valido: true, valor: null };
  const numero = parsearMonto(limpio);
  if (numero === null || !tieneHastaDosDecimales(numero)) return { valido: false };
  return { valido: true, valor: numero };
}

function calcularCambiosMinimos(
  productos: readonly ProductoCatalogo[],
  valores: ValoresMinimos,
): ResultadoCambiosMinimos {
  const cambios: CambioMinimoCatalogo[] = [];

  for (const producto of productos) {
    if (!muestraInventario(producto)) continue;

    const escritos = valores[producto.id] ?? valoresInicialesMinimos(producto);
    const minimo = parsearMinimo(escritos.minimo);
    if (minimo === null) {
      return { cambios: [], error: `El mínimo de ${producto.nombre} debe ser un número de hasta 2 decimales.` };
    }

    const maximoParseado = parsearMaximo(escritos.maximo);
    if (!maximoParseado.valido) {
      return { cambios: [], error: `El máximo de ${producto.nombre} debe ser un número de hasta 2 decimales.` };
    }

    const maximo = maximoParseado.valor;
    if (maximo !== null && centesimasCantidad(maximo) < centesimasCantidad(minimo)) {
      return { cambios: [], error: `El máximo de ${producto.nombre} no puede ser menor que el mínimo.` };
    }

    const cambioMinimo = !mismaCantidad(minimo, producto.inventario.minimo ?? 0);
    const cambioMaximo = !mismaCantidad(maximo, producto.inventario.maximo);
    if (!cambioMinimo && !cambioMaximo) continue;

    if (!producto.inventario.almacenId) {
      return { cambios: [], error: `${producto.nombre} no tiene un almacén principal para guardar sus mínimos.` };
    }

    cambios.push({ productoId: producto.id, almacenId: producto.inventario.almacenId, minimo, maximo });
  }

  return { cambios, error: null };
}

function PillFiltroCatalogo({
  params,
  filtro,
  actual,
  etiqueta,
  conteo,
}: {
  readonly params: ParametrosLista;
  readonly filtro: FiltroCatalogoProductos;
  readonly actual: boolean;
  readonly etiqueta: string;
  readonly conteo: number | null;
}) {
  return (
    <Link
      href={urlLista("/dashboard/productos", params, { filtro: filtro === "todos" ? null : filtro, pagina: null })}
      prefetch={false}
      aria-current={actual ? "page" : undefined}
      className={cn(
        "inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full border px-3 text-xs font-medium transition-colors",
        actual
          ? "border-primary bg-primary text-primary-foreground"
          : "border-border bg-card text-muted-foreground hover:bg-muted hover:text-foreground",
      )}
    >
      {etiqueta}
      {conteo !== null ? (
        <span
          className={cn(
            "rounded-full px-1.5 py-0.5 text-[11px] leading-none tabular-nums",
            actual ? "bg-primary-foreground/20 text-primary-foreground" : "bg-muted text-muted-foreground",
          )}
        >
          {conteo}
        </span>
      ) : null}
    </Link>
  );
}

function BadgeAbc({ clase }: { readonly clase: ProductoCatalogo["inventario"]["claseAbc"] }) {
  if (!clase) return null;
  return <PillEstado tono={clase === "A" ? "info" : "neutro"}>{clase}</PillEstado>;
}

function CeldaMinimos({
  producto,
  editando,
  valores,
  onCambiar,
}: {
  readonly producto: ProductoCatalogo;
  readonly editando: boolean;
  readonly valores: ValoresMinimos;
  readonly onCambiar: (productoId: string, campo: CampoMinimo, valor: string) => void;
}) {
  if (!muestraInventario(producto)) return <span className="text-muted-foreground">—</span>;

  if (!editando) {
    return (
      <span className="tabular-nums">
        {formatoCantidad(producto.inventario.minimo ?? 0)} /{" "}
        {producto.inventario.maximo === null ? "—" : formatoCantidad(producto.inventario.maximo)}
      </span>
    );
  }

  const escritos = valores[producto.id] ?? valoresInicialesMinimos(producto);

  return (
    <div className="flex justify-end gap-1">
      <Input
        value={escritos.minimo}
        onChange={(evento) => onCambiar(producto.id, "minimo", evento.target.value)}
        inputMode="decimal"
        aria-label={`Mínimo de ${producto.nombre}`}
        placeholder="Mín."
        className="h-7 w-[68px] px-1.5 text-right text-xs tabular-nums"
      />
      <Input
        value={escritos.maximo}
        onChange={(evento) => onCambiar(producto.id, "maximo", evento.target.value)}
        inputMode="decimal"
        aria-label={`Máximo de ${producto.nombre}`}
        placeholder="Máx."
        className="h-7 w-[68px] px-1.5 text-right text-xs tabular-nums"
      />
    </div>
  );
}

function CeldaExistencia({ producto }: { readonly producto: ProductoCatalogo }) {
  if (!muestraInventario(producto)) return <span className="text-muted-foreground">—</span>;

  const estado = producto.inventario.estadoStock;
  const cantidad = formatoCantidad(producto.cantidad);
  if (estado === "negativo") {
    return (
      <span className="inline-flex items-center justify-end gap-1.5">
        <span className="font-medium tabular-nums">{cantidad}</span>
        <PillEstado tono="peligro">Negativo</PillEstado>
      </span>
    );
  }
  if (estado === "agotado") {
    return (
      <span className="inline-flex items-center justify-end gap-1.5">
        <span className="font-medium tabular-nums">{cantidad}</span>
        <PillEstado tono="peligro">Agotado</PillEstado>
      </span>
    );
  }
  if (estado === "bajo-minimo") {
    return (
      <span className="inline-flex items-center justify-end gap-1.5">
        <span className="font-medium tabular-nums">{cantidad}</span>
        <PillEstado tono="pendiente">Bajo</PillEstado>
      </span>
    );
  }

  return <span className="tabular-nums">{cantidad}</span>;
}

function CeldaMargen({ producto }: { readonly producto: ProductoCatalogo }) {
  const margen = producto.inventario.margenPct;
  if (margen === null) return <span className="text-muted-foreground">—</span>;

  const texto = formatoPorcentaje(margen);
  if (producto.inventario.alertaMargen) return <PillEstado tono="pendiente">{texto}</PillEstado>;
  return <span className="tabular-nums">{texto}</span>;
}

function columnasProductos({
  editandoMinimos,
  valoresMinimos,
  onCambiarMinimo,
}: {
  readonly editandoMinimos: boolean;
  readonly valoresMinimos: ValoresMinimos;
  readonly onCambiarMinimo: (productoId: string, campo: CampoMinimo, valor: string) => void;
}): readonly ColumnaLista<ProductoCatalogo>[] {
  return [
    {
      clave: "nombre",
      encabezado: "Nombre",
      celda: (producto) => (
        <span className="inline-flex max-w-full items-center gap-1.5">
          <Enlace href={rutaProducto(producto.id)} className="font-medium">
            {producto.nombre}
          </Enlace>
          <BadgeAbc clase={producto.inventario.claseAbc} />
        </span>
      ),
    },
    {
      clave: "referencia",
      encabezado: "Referencia",
      className: "hidden xl:table-cell",
      celda: (producto) => <span className="text-muted-foreground">{producto.referencia?.trim() || "—"}</span>,
    },
    {
      clave: "precio",
      encabezado: "Precio",
      alineacion: "derecha",
      celda: (producto) => formatoMoneda(producto.precio),
    },
    {
      clave: "itbis",
      encabezado: "ITBIS",
      alineacion: "derecha",
      className: "hidden lg:table-cell",
      celda: (producto) => etiquetaTasaItbis(producto.itbis_tasa),
    },
    {
      clave: "existencia",
      encabezado: "Existencia",
      alineacion: "derecha",
      celda: (producto) => <CeldaExistencia producto={producto} />,
    },
    {
      clave: "minimo-maximo",
      encabezado: "Mín / Máx",
      alineacion: "derecha",
      celda: (producto) => (
        <CeldaMinimos
          producto={producto}
          editando={editandoMinimos}
          valores={valoresMinimos}
          onCambiar={onCambiarMinimo}
        />
      ),
    },
    {
      clave: "costo",
      encabezado: "Costo",
      alineacion: "derecha",
      className: "hidden xl:table-cell",
      celda: (producto) => (muestraInventario(producto) ? formatoMoneda(producto.costo) : "—"),
    },
    {
      clave: "margen",
      encabezado: "Margen %",
      alineacion: "derecha",
      celda: (producto) => <CeldaMargen producto={producto} />,
    },
    {
      clave: "estado",
      encabezado: "Estado",
      className: "hidden md:table-cell",
      celda: (producto) => (
        <PillEstado tono={producto.activo ? "exito" : "neutro"}>{producto.activo ? "Activo" : "Inactivo"}</PillEstado>
      ),
    },
  ];
}

export function ProductosCliente({
  productos,
  resumen,
  params,
  opciones,
  categorias,
  contadores,
  filtro,
  categoria,
  puedeEditar,
}: {
  readonly productos: ProductoCatalogo[];
  readonly resumen: ResumenPagina;
  readonly params: ParametrosLista;
  readonly opciones: OpcionesLista;
  readonly categorias: CategoriaProducto[];
  readonly contadores: ContadoresCatalogoProductos;
  readonly filtro: FiltroCatalogoProductos;
  readonly categoria: string;
  readonly puedeEditar: boolean;
}) {
  const router = useRouter();
  const [importarAbierto, setImportarAbierto] = useState(false);
  const [edicionMasivaAbierta, setEdicionMasivaAbierta] = useState(false);
  const [seleccionados, setSeleccionados] = useState<Set<string>>(() => new Set());
  const [productosConocidos, setProductosConocidos] = useState<Record<string, ProductoCatalogo>>(() =>
    Object.fromEntries(productos.map((producto) => [producto.id, producto])),
  );
  const [editandoMinimos, setEditandoMinimos] = useState(false);
  const [valoresMinimos, setValoresMinimos] = useState<ValoresMinimos>({});
  const [avisoMinimos, setAvisoMinimos] = useState<AvisoMinimos | null>(null);
  const [guardandoMinimos, iniciarGuardadoMinimos] = useTransition();

  useEffect(() => {
    setProductosConocidos((actuales) => {
      const siguiente = { ...actuales };
      for (const producto of productos) siguiente[producto.id] = producto;
      return siguiente;
    });
  }, [productos]);

  const productosSeleccionados = [...seleccionados].flatMap((id) =>
    productosConocidos[id] ? [productosConocidos[id]] : [],
  );
  const todosVisiblesSeleccionados =
    productos.length > 0 && productos.every((producto) => seleccionados.has(producto.id));

  const cambiosMinimos = useMemo(() => calcularCambiosMinimos(productos, valoresMinimos), [productos, valoresMinimos]);
  const errorEdicionMinimos = editandoMinimos ? cambiosMinimos.error : null;
  const categoriaSelect = categoria || TODAS_CATEGORIAS;
  const opcionesCategoria = [
    { value: TODAS_CATEGORIAS, label: "Todas las categorías" },
    { value: SIN_CATEGORIA, label: "Sin categoría" },
    ...categorias.map((item) => ({ value: item.id, label: item.nombre })),
  ];

  function alternarSeleccion(id: string, marcado: boolean) {
    setSeleccionados((anterior) => {
      const siguiente = new Set(anterior);
      if (marcado) siguiente.add(id);
      else siguiente.delete(id);
      return siguiente;
    });
  }

  function alternarTodosVisibles(marcado: boolean) {
    setSeleccionados((anterior) => {
      const siguiente = new Set(anterior);
      for (const producto of productos) {
        if (marcado) siguiente.add(producto.id);
        else siguiente.delete(producto.id);
      }
      return siguiente;
    });
  }

  function terminarEdicionMasiva() {
    setEdicionMasivaAbierta(false);
    setSeleccionados(new Set());
    router.refresh();
  }

  function cambiarCategoria(valor: string | null) {
    if (!valor) return;
    router.push(
      urlLista("/dashboard/productos", params, {
        categoria: valor === TODAS_CATEGORIAS ? null : valor,
        pagina: null,
      }),
      { scroll: false },
    );
  }

  function activarEdicionMinimos() {
    setValoresMinimos({});
    setAvisoMinimos(null);
    setEditandoMinimos(true);
  }

  function cancelarEdicionMinimos() {
    setValoresMinimos({});
    setAvisoMinimos(null);
    setEditandoMinimos(false);
  }

  function cambiarMinimo(productoId: string, campo: CampoMinimo, valor: string) {
    const producto = productos.find((item) => item.id === productoId);
    setValoresMinimos((anteriores) => ({
      ...anteriores,
      [productoId]: {
        ...(anteriores[productoId] ?? (producto ? valoresInicialesMinimos(producto) : { minimo: "", maximo: "" })),
        [campo]: valor,
      },
    }));
  }

  function guardarCambiosMinimos() {
    if (cambiosMinimos.error || cambiosMinimos.cambios.length === 0) return;

    setAvisoMinimos(null);
    iniciarGuardadoMinimos(async () => {
      const resultado = await guardarMinimosCatalogo(cambiosMinimos.cambios);
      if (!resultado.ok) {
        setAvisoMinimos({ tipo: "error", texto: resultado.error });
        return;
      }

      setEditandoMinimos(false);
      setValoresMinimos({});
      setAvisoMinimos({
        tipo: "exito",
        texto:
          resultado.actualizados === 1
            ? "1 mínimo de inventario guardado."
            : `${resultado.actualizados} mínimos de inventario guardados.`,
      });
      router.refresh();
    });
  }

  return (
    <ContenedorLista>
      <EncabezadoPagina
        titulo="Productos"
        subtitulo="Administra los productos y servicios que vendes."
        migas={[{ etiqueta: "Productos" }]}
        acciones={
          puedeEditar ? (
            <>
              <Button type="button" variant="outline" onClick={() => setImportarAbierto(true)}>
                <Upload />
                Importar
              </Button>
              <Button nativeButton={false} render={<Link href={rutaNuevoProducto()} prefetch={false} />}>
                <Plus />
                Nuevo producto
              </Button>
            </>
          ) : undefined
        }
      />

      <TarjetaLista data-lista="productos">
        <nav className="border-border flex gap-2 overflow-x-auto border-b px-4 py-2" aria-label="Filtros rápidos">
          {FILTROS_CATALOGO.map((item) => (
            <PillFiltroCatalogo
              key={item.valor}
              params={params}
              filtro={item.valor}
              actual={filtro === item.valor}
              etiqueta={item.etiqueta}
              conteo={contadores[item.contador]}
            />
          ))}
        </nav>

        <BarraLista>
          <BuscadorLista
            base="/dashboard/productos"
            parametros={params}
            valorInicial={opciones.q}
            placeholder="Buscar por nombre o referencia…"
            ariaLabel="Buscar productos"
            className="sm:max-w-[267px] [&_input]:h-8"
          />
          {categorias.length > 0 ? (
            <Select value={categoriaSelect} items={opcionesCategoria} onValueChange={cambiarCategoria}>
              <SelectTrigger className="h-8 w-[178px]" aria-label="Filtrar por categoría">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {opcionesCategoria.map((item) => (
                  <SelectItem key={item.value} value={item.value}>
                    {item.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          ) : null}
          {puedeEditar ? (
            <div className="ml-auto flex shrink-0 items-center gap-2">
              {editandoMinimos ? (
                <>
                  <Button type="button" variant="outline" disabled={guardandoMinimos} onClick={cancelarEdicionMinimos}>
                    <X />
                    Cancelar
                  </Button>
                  <Button
                    type="button"
                    disabled={guardandoMinimos || cambiosMinimos.cambios.length === 0}
                    onClick={guardarCambiosMinimos}
                  >
                    {guardandoMinimos ? <Loader2 className="animate-spin" /> : <Check />}
                    Guardar mínimos{cambiosMinimos.cambios.length > 0 ? ` (${cambiosMinimos.cambios.length})` : ""}
                  </Button>
                </>
              ) : (
                <>
                  <Button type="button" variant="outline" onClick={activarEdicionMinimos}>
                    <SlidersHorizontal />
                    Editar mínimos
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    disabled={seleccionados.size === 0}
                    onClick={() => setEdicionMasivaAbierta(true)}
                  >
                    <Pencil />
                    Editar seleccionados{seleccionados.size > 0 ? ` (${seleccionados.size})` : ""}
                  </Button>
                </>
              )}
            </div>
          ) : null}
        </BarraLista>

        {avisoMinimos || errorEdicionMinimos ? (
          <div className="border-border border-b px-4 py-2">
            <Alert variant={avisoMinimos?.tipo === "error" || errorEdicionMinimos ? "destructive" : "default"}>
              <AlertDescription
                className={avisoMinimos?.tipo === "exito" && !errorEdicionMinimos ? "text-primary" : ""}
              >
                {errorEdicionMinimos ?? avisoMinimos?.texto}
              </AlertDescription>
            </Alert>
          </div>
        ) : null}

        <TablaLista
          columnas={columnasProductos({
            editandoMinimos,
            valoresMinimos,
            onCambiarMinimo: cambiarMinimo,
          })}
          filas={productos}
          claveFila={(producto) => producto.id}
          filaHref={(producto) => rutaProducto(producto.id)}
          densidad="compacta"
          seleccion={
            puedeEditar
              ? {
                  cabecera: (
                    <Checkbox
                      checked={todosVisiblesSeleccionados}
                      onCheckedChange={(valor) => alternarTodosVisibles(valor === true)}
                      aria-label="Seleccionar todos los productos visibles"
                    />
                  ),
                  celda: (producto) => (
                    <Checkbox
                      checked={seleccionados.has(producto.id)}
                      onCheckedChange={(valor) => alternarSeleccion(producto.id, valor === true)}
                      aria-label={`Seleccionar ${producto.nombre}`}
                    />
                  ),
                }
              : undefined
          }
          acciones={
            puedeEditar
              ? (producto) => (
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    nativeButton={false}
                    aria-label={`Editar ${producto.nombre}`}
                    render={<Link href={rutaEditarProducto(producto.id)} prefetch={false} />}
                  >
                    <Pencil />
                  </Button>
                )
              : undefined
          }
          vacio={{
            filtrada: Boolean(opciones.q) || filtro !== "todos" || Boolean(categoria),
            titulo: opciones.q || filtro !== "todos" || categoria ? "Sin resultados" : "¡Aún no tienes productos!",
            descripcion:
              opciones.q || filtro !== "todos" || categoria
                ? "Los filtros no arrojaron productos."
                : "Crea tu primer producto o servicio para empezar.",
            icono: <Package className="size-10" />,
            accion: puedeEditar ? (
              <Button nativeButton={false} render={<Link href={rutaNuevoProducto()} prefetch={false} />}>
                <Plus />
                Nuevo producto
              </Button>
            ) : undefined,
          }}
        />

        <PaginadorLista
          base="/dashboard/productos"
          params={params}
          resumen={resumen}
          etiqueta="Ítems por página"
          tamano={opciones.tamano}
          opciones={TAMANOS_PAGINA}
          mostrarEnVacio
          botonesExtremos={false}
        />
      </TarjetaLista>

      <ImportarProductosDialogo
        abierto={importarAbierto}
        categorias={categorias}
        onCambiarAbierto={setImportarAbierto}
      />

      <EditarSeleccionadosDialogo
        abierto={edicionMasivaAbierta}
        productos={productosSeleccionados}
        categorias={categorias}
        onCambiarAbierto={setEdicionMasivaAbierta}
        onTerminado={terminarEdicionMasiva}
      />
    </ContenedorLista>
  );
}
