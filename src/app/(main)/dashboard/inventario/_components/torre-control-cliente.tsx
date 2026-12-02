"use client";

import { type ReactNode, useMemo, useState } from "react";

import Link from "next/link";

import { cn } from "cn";

import { Enlace } from "@/components/enlace";
import { usePagina } from "@/components/ficha/ficha-ui";
import {
  ChartPie,
  Coins,
  OctagonAlert,
  PackageCheck,
  Percent,
  Plus,
  TrendingDown,
  TrendingUp,
  TriangleAlert,
} from "@/components/icons";
import { PaginadorLocal } from "@/components/listas/paginador-local";
import {
  BarraLista,
  type ColumnaLista,
  ContenedorLista,
  PillEstado,
  TablaLista,
  TarjetaLista,
  type TonoPill,
} from "@/components/listas/tabla-lista";
import { EncabezadoPagina } from "@/components/pagina/encabezado-pagina";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { rutaEditarProducto, rutaNuevoProducto, rutaProducto } from "@/lib/enlaces";
import { formatoCantidad, formatoMonedaCentavos } from "@/lib/facturacion/formato";
import { formatoPct } from "@/lib/formato";
import {
  type CapitalCategoria,
  type ClaseAbc,
  type EtiquetaAtencion,
  type FilaAtencionInmediata,
  type ProductoMasVendido,
  type TorreControl,
  VENTANA_OPERATIVA_DEFECTO,
  VENTANAS_CONTROL,
  type VentanaControl,
} from "@/lib/inventario/torre-control";

type FiltroAtencion = "todos" | "critico" | "bajo-minimo" | "margen" | "dormido";

const FILTROS_ATENCION: readonly { valor: FiltroAtencion; etiqueta: string }[] = [
  { valor: "todos", etiqueta: "Todos" },
  { valor: "critico", etiqueta: "Críticos" },
  { valor: "bajo-minimo", etiqueta: "Bajo mínimo" },
  { valor: "margen", etiqueta: "Margen" },
  { valor: "dormido", etiqueta: "Dormido" },
];

const ETIQUETAS_ATENCION: Record<EtiquetaAtencion, { texto: string; tono: TonoPill }> = {
  negativo: { texto: "Negativo", tono: "peligro" },
  critico: { texto: "Crítico", tono: "peligro" },
  "bajo-minimo": { texto: "Bajo mínimo", tono: "pendiente" },
  margen: { texto: "Margen", tono: "info" },
  dormido: { texto: "Dormido", tono: "neutro" },
};

const TONO_ABC: Record<ClaseAbc, TonoPill> = {
  A: "info",
  B: "pendiente",
  C: "neutro",
};

const FILAS_VACIAS: readonly FilaAtencionInmediata[] = [];

function porcentajeDe(parte: number, total: number): number {
  if (!Number.isFinite(parte) || !Number.isFinite(total) || total <= 0) return 0;
  return Math.min(100, Math.max(0, (parte / total) * 100));
}

function textoSkus(cantidad: number): string {
  return `${formatoCantidad(cantidad)} ${cantidad === 1 ? "SKU" : "SKUs"}`;
}

function textoSkusActivos(cantidad: number): string {
  return `${formatoCantidad(cantidad)} ${cantidad === 1 ? "SKU activo" : "SKUs activos"}`;
}

function textoSkusEstado(cantidad: number, singular: string, plural: string): string {
  return `${formatoCantidad(cantidad)} ${cantidad === 1 ? `SKU ${singular}` : `SKUs ${plural}`}`;
}

function textoDiasHastaMinimo(valor: number | null): string {
  if (valor === null) return "Sin mínimo";
  if (valor <= 0) return "0 días";
  return `${formatoCantidad(valor)} días`;
}

function coincideFiltro(fila: FilaAtencionInmediata, filtro: FiltroAtencion): boolean {
  if (filtro === "todos") return true;
  if (filtro === "critico") return fila.etiquetas.includes("critico") || fila.etiquetas.includes("negativo");
  return fila.etiquetas.includes(filtro);
}

export function filtrarAtencionInmediata(
  filas: readonly FilaAtencionInmediata[],
  filtro: FiltroAtencion,
): FilaAtencionInmediata[] {
  return filas.filter((fila) => coincideFiltro(fila, filtro));
}

function contarPorFiltro(filas: readonly FilaAtencionInmediata[]): Record<FiltroAtencion, number> {
  return {
    todos: filas.length,
    critico: filas.filter((fila) => coincideFiltro(fila, "critico")).length,
    "bajo-minimo": filas.filter((fila) => coincideFiltro(fila, "bajo-minimo")).length,
    margen: filas.filter((fila) => coincideFiltro(fila, "margen")).length,
    dormido: filas.filter((fila) => coincideFiltro(fila, "dormido")).length,
  };
}

function SelectorVentana({
  ventana,
  alCambiar,
}: {
  ventana: VentanaControl;
  alCambiar: (ventana: VentanaControl) => void;
}) {
  function cambiarVentana(siguientes: string[]) {
    const numero = Number(siguientes[0]);
    const encontrada = VENTANAS_CONTROL.find((candidata) => candidata === numero);
    if (encontrada !== undefined) alCambiar(encontrada);
  }

  return (
    <ToggleGroup
      aria-label="Ventana de análisis"
      value={[String(ventana)]}
      onValueChange={cambiarVentana}
      variant="outline"
      spacing={0}
    >
      {VENTANAS_CONTROL.map((dias) => (
        <ToggleGroupItem key={dias} value={String(dias)} className="min-w-11 px-2.5" aria-label={`${dias} días`}>
          {dias}d
        </ToggleGroupItem>
      ))}
    </ToggleGroup>
  );
}

function TarjetaKpi({
  filtro,
  titulo,
  valor,
  detalle,
  icono,
  activa,
  alSeleccionar,
}: {
  filtro: FiltroAtencion;
  titulo: string;
  valor: string;
  detalle: ReactNode;
  icono: ReactNode;
  activa: boolean;
  alSeleccionar: (filtro: FiltroAtencion) => void;
}) {
  return (
    <button
      type="button"
      data-filtro={filtro}
      aria-pressed={activa}
      aria-label={`Filtrar por ${titulo}`}
      onClick={() => alSeleccionar(filtro)}
      className={cn(
        "bg-card rounded-xl p-4 text-left ring-1 transition-all",
        "hover:ring-primary/60 focus-visible:ring-ring focus-visible:ring-2 focus-visible:outline-none",
        activa ? "ring-primary bg-primary/5 ring-2" : "ring-foreground/10",
      )}
    >
      <span className="flex items-start justify-between gap-3">
        <span className="flex min-w-0 flex-col">
          <span className="text-muted-foreground text-xs font-medium">{titulo}</span>
          <span className="mt-2 text-2xl font-semibold tracking-tight tabular-nums">{valor}</span>
        </span>
        <span
          className={cn(
            "flex size-10 shrink-0 items-center justify-center rounded-lg",
            filtro === "critico" && "bg-destructive/10 text-destructive",
            filtro !== "critico" && "bg-primary/10 text-primary",
          )}
        >
          {icono}
        </span>
      </span>
      <span className="text-muted-foreground mt-3 block text-xs leading-5">{detalle}</span>
    </button>
  );
}

function Tendencia({ valor }: { valor: number | null }) {
  if (valor === null) return <span className="text-muted-foreground">Sin base previa</span>;

  const positiva = valor >= 0;
  const Icono = positiva ? TrendingUp : TrendingDown;

  return (
    <span className={cn("inline-flex items-center gap-1", positiva ? "text-primary" : "text-destructive")}>
      <Icono className="size-3.5" aria-hidden="true" />
      {positiva ? "+" : "−"}
      {formatoPct(Math.abs(valor))}
    </span>
  );
}

function BarraStockMinimo({ producto }: { producto: ProductoMasVendido }) {
  const base = Math.max(producto.maximo ?? 0, producto.minimo * 2, producto.stock, 1);
  const stockPct = porcentajeDe(Math.max(0, producto.stock), base);
  const minimoPct = producto.minimo > 0 ? porcentajeDe(producto.minimo, base) : 0;
  const enRiesgo = producto.stock <= producto.minimo;
  const cercaDelMinimo = producto.diasHastaMinimo !== null && producto.diasHastaMinimo <= 7;
  let colorBarra = "bg-primary";
  if (enRiesgo) colorBarra = "bg-destructive";
  else if (cercaDelMinimo) colorBarra = "bg-muted-foreground";

  return (
    <div
      className="bg-muted relative h-2 overflow-visible rounded-full"
      role="img"
      aria-label={`Stock ${formatoCantidad(producto.stock)} contra mínimo ${formatoCantidad(producto.minimo)}`}
    >
      <div className={cn("h-full rounded-full transition-all", colorBarra)} style={{ width: `${stockPct}%` }} />
      {producto.minimo > 0 ? (
        <div
          className="bg-foreground/70 absolute -top-1 h-4 w-0.5 rounded-full"
          style={{ left: `calc(${minimoPct}% - 1px)` }}
          aria-hidden="true"
        />
      ) : null}
    </div>
  );
}

function ItemTopVendido({ producto }: { producto: ProductoMasVendido }) {
  return (
    <article className="border-border flex flex-col gap-2 border-b pb-4 last:border-b-0 last:pb-0">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <Enlace
            href={rutaProducto(producto.productoId)}
            className="block truncate font-medium no-underline hover:underline"
          >
            {producto.nombre}
          </Enlace>
          <p className="text-muted-foreground mt-0.5 truncate text-xs">
            {producto.referencia ?? `${formatoCantidad(producto.unidadesVendidas)} unidades vendidas`}
          </p>
        </div>
        <div className="shrink-0 text-right">
          <p className="text-sm font-semibold tabular-nums">{textoDiasHastaMinimo(producto.diasHastaMinimo)}</p>
          <p className="text-muted-foreground text-xs">hasta el mínimo</p>
        </div>
      </div>

      <BarraStockMinimo producto={producto} />

      <div className="text-muted-foreground flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
        <span>
          {formatoCantidad(producto.unidadesVendidas)} uds. · {formatoCantidad(producto.velocidadDiaria)}{" "}
          {producto.unidadMedida}/día
        </span>
        <Tendencia valor={producto.tendenciaPct} />
        <span>
          Stock {formatoCantidad(producto.stock)} / mín. {formatoCantidad(producto.minimo)}
        </span>
      </div>
    </article>
  );
}

function PanelTopVendidos({ torre, ventana }: { torre: TorreControl; ventana: VentanaControl }) {
  const datosVentana = torre.ventanas.find((item) => item.dias === ventana);
  const productos = datosVentana?.topVendidos ?? [];

  return (
    <Card className="ring-border h-full rounded-2xl">
      <CardHeader>
        <CardTitle className="text-base">Top 5 Más Vendidos · Días hasta el mínimo</CardTitle>
        <CardDescription>
          Ventana de {ventana} días. La barra compara el stock actual con el mínimo configurado.
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        {productos.length === 0 ? (
          <div className="text-muted-foreground flex flex-col items-center gap-2 py-8 text-center">
            <PackageCheck className="size-9" />
            <p className="text-sm font-medium">Sin ventas en esta ventana</p>
            <p className="max-w-sm text-xs">
              Cuando haya ventas de productos inventariables, aquí verás los cinco principales.
            </p>
          </div>
        ) : (
          productos.map((producto) => <ItemTopVendido key={producto.productoId} producto={producto} />)
        )}
      </CardContent>
    </Card>
  );
}

function FilaCategoria({ categoria, total }: { categoria: CapitalCategoria; total: number }) {
  const participacion = porcentajeDe(categoria.valorInvertidoCentavos, total);

  return (
    <div className="border-border flex flex-col gap-2 border-b pb-3 last:border-b-0 last:pb-0">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="truncate text-sm font-medium">{categoria.nombre}</p>
          <p className="text-muted-foreground text-xs">{formatoPct(participacion)} del capital inventariable</p>
        </div>
        <p className="shrink-0 text-sm font-semibold tabular-nums">
          {formatoMonedaCentavos(categoria.valorInvertidoCentavos)}
        </p>
      </div>
      <div className="bg-muted h-1.5 overflow-hidden rounded-full" aria-hidden="true">
        <div className="bg-primary h-full rounded-full" style={{ width: `${participacion}%` }} />
      </div>
      <div className="text-muted-foreground flex flex-wrap gap-x-3 gap-y-1 text-xs">
        <span>
          Dormido: {formatoMonedaCentavos(categoria.capitalDormidoCentavos)} · {formatoPct(categoria.porcentajeDormido)}
        </span>
        <span>{textoSkusEstado(categoria.skusCriticos, "crítico", "críticos")}</span>
        <span>{textoSkusEstado(categoria.skusDormidos, "dormido", "dormidos")}</span>
      </div>
    </div>
  );
}

function PanelSaludCapital({ torre }: { torre: TorreControl }) {
  const salud = torre.saludCapitalCategorias;
  const total = salud.valorInvertidoCentavos;
  const pctDormido = porcentajeDe(salud.capitalDormidoCentavos, total);
  const pctActivo = porcentajeDe(salud.capitalActivoCentavos, total);

  return (
    <Card className="ring-border h-full rounded-2xl">
      <CardHeader>
        <CardTitle className="text-base">¿Dónde está tu dinero? (Salud del Capital por Categoría)</CardTitle>
        <CardDescription>
          Capital activo contra capital dormido, con las categorías que concentran más valor.
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        <div className="grid grid-cols-3 gap-3">
          <div>
            <p className="text-muted-foreground text-xs">Invertido</p>
            <p className="text-sm font-semibold tabular-nums">{formatoMonedaCentavos(total)}</p>
          </div>
          <div>
            <p className="text-muted-foreground text-xs">Activo</p>
            <p className="text-sm font-semibold tabular-nums">{formatoMonedaCentavos(salud.capitalActivoCentavos)}</p>
          </div>
          <div>
            <p className="text-muted-foreground text-xs">Dormido</p>
            <p className="text-sm font-semibold tabular-nums">{formatoMonedaCentavos(salud.capitalDormidoCentavos)}</p>
          </div>
        </div>

        <div>
          <div className="bg-muted flex h-2.5 overflow-hidden rounded-full" aria-hidden="true">
            {total > 0 ? (
              <>
                <div className="bg-primary h-full" style={{ width: `${pctActivo}%` }} />
                <div className="bg-muted-foreground/50 h-full" style={{ width: `${pctDormido}%` }} />
              </>
            ) : null}
          </div>
          <div className="text-muted-foreground mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs">
            <span className="inline-flex items-center gap-1.5">
              <span className="bg-primary size-2 rounded-full" aria-hidden="true" />
              Capital activo · {formatoPct(pctActivo)}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="bg-muted-foreground/50 size-2 rounded-full" aria-hidden="true" />
              Capital dormido · {formatoPct(pctDormido)}
            </span>
          </div>
        </div>

        <div className="border-border flex flex-col gap-3 border-t pt-4">
          <p className="text-xs font-medium">Top 5 categorías por valor invertido</p>
          {salud.topCategorias.length === 0 ? (
            <div className="text-muted-foreground flex flex-col items-center gap-2 py-5 text-center">
              <ChartPie className="size-8" />
              <p className="text-sm font-medium">Sin valor invertido</p>
              <p className="text-xs">El capital por categoría aparecerá cuando haya existencias con costo.</p>
            </div>
          ) : (
            salud.topCategorias.map((categoria) => (
              <FilaCategoria key={categoria.categoriaId ?? categoria.nombre} categoria={categoria} total={total} />
            ))
          )}
        </div>
      </CardContent>
    </Card>
  );
}

function detalleKpiMargen(torre: TorreControl): ReactNode {
  const productos = torre.kpis.alertasMargen.productos;
  if (productos.length === 0) return `Ningún margen rompe el umbral de ${formatoPct(torre.parametros.umbralMargenPct)}`;

  const conCostoSubido = productos.filter((producto) => producto.costoCompraSubio).length;

  return (
    <>
      Margen más bajo:{" "}
      <span className="text-foreground font-medium">{formatoPct(productos[0]?.margenPct ?? null)}</span>
      {` · umbral ${formatoPct(torre.parametros.umbralMargenPct)} · ${formatoCantidad(conCostoSubido)} con costo subido`}
    </>
  );
}

function detalleSituacion(fila: FilaAtencionInmediata): string {
  const partes: string[] = [];

  if (fila.etiquetas.includes("negativo")) partes.push("stock negativo");
  else if (fila.etiquetas.includes("critico")) {
    partes.push(fila.stock <= 0 ? "agotado" : `${textoDiasHastaMinimo(fila.diasHastaMinimo)} al mínimo`);
  }
  if (fila.etiquetas.includes("margen") && fila.margenPct !== null) partes.push(`margen ${formatoPct(fila.margenPct)}`);
  if (fila.etiquetas.includes("dormido") && fila.diasSinVenta !== null) {
    partes.push(`${formatoCantidad(fila.diasSinVenta)} días sin venta`);
  }

  return partes.join(" · ") || fila.accionSugerida;
}

const COLUMNAS_ATENCION: readonly ColumnaLista<FilaAtencionInmediata>[] = [
  {
    clave: "producto",
    encabezado: "Producto",
    className: "min-w-[210px]",
    celda: (fila) => (
      <div className="flex flex-col gap-0.5">
        <Enlace href={rutaProducto(fila.productoId)} className="font-medium">
          {fila.nombre}
        </Enlace>
        <span className="text-muted-foreground font-mono text-xs">{fila.referencia ?? "Sin referencia"}</span>
      </div>
    ),
  },
  {
    clave: "abc",
    encabezado: "ABC",
    className: "w-14",
    celda: (fila) => <PillEstado tono={TONO_ABC[fila.claseAbc]}>{fila.claseAbc}</PillEstado>,
  },
  {
    clave: "stock",
    encabezado: "Stock vs mínimo",
    alineacion: "derecha",
    celda: (fila) => (
      <div className="flex flex-col gap-0.5">
        <span className={cn("font-medium", fila.stock <= fila.minimo && "text-destructive")}>
          {formatoCantidad(fila.stock)} / {formatoCantidad(fila.minimo)}
        </span>
        <span className="text-muted-foreground text-xs">
          {fila.unidadMedida}
          {fila.maximo !== null ? ` · máx. ${formatoCantidad(fila.maximo)}` : ""}
        </span>
      </div>
    ),
  },
  {
    clave: "descripcion",
    encabezado: "Situación",
    celda: (fila) => (
      <div className="flex min-w-[230px] flex-col gap-1">
        <span className="flex flex-wrap gap-1">
          {fila.etiquetas.map((etiqueta) => (
            <PillEstado key={etiqueta} tono={ETIQUETAS_ATENCION[etiqueta].tono}>
              {ETIQUETAS_ATENCION[etiqueta].texto}
            </PillEstado>
          ))}
        </span>
        <span className="text-xs font-medium">{detalleSituacion(fila)}</span>
        <span className="text-muted-foreground text-xs">{fila.accionSugerida}</span>
      </div>
    ),
  },
  {
    clave: "valor",
    encabezado: "Valor en inventario",
    alineacion: "derecha",
    className: "hidden lg:table-cell",
    celda: (fila) => formatoMonedaCentavos(fila.valorInventarioCentavos),
  },
];

function BotonesFiltro({
  filtro,
  conteos,
  alSeleccionar,
}: {
  filtro: FiltroAtencion;
  conteos: Record<FiltroAtencion, number>;
  alSeleccionar: (filtro: FiltroAtencion) => void;
}) {
  return (
    <div className="flex flex-wrap items-center gap-1">
      {FILTROS_ATENCION.map((opcion) => {
        const activo = filtro === opcion.valor;
        return (
          <button
            key={opcion.valor}
            type="button"
            data-filtro-pill={opcion.valor}
            aria-pressed={activo}
            onClick={() => alSeleccionar(opcion.valor)}
            className={cn(
              "inline-flex h-7 items-center gap-1.5 rounded-full px-2.5 text-xs font-medium transition-colors",
              "focus-visible:ring-ring focus-visible:ring-2 focus-visible:outline-none",
              activo ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground hover:text-foreground",
            )}
          >
            {opcion.etiqueta}
            <span
              className={cn("rounded-full px-1 tabular-nums", activo ? "bg-primary-foreground/20" : "bg-background")}
            >
              {formatoCantidad(conteos[opcion.valor])}
            </span>
          </button>
        );
      })}
    </div>
  );
}

interface TorreControlClienteProps {
  torre: TorreControl | null;
  error: string | null;
  puedeEditar: boolean;
}

export function TorreControlCliente({ torre, error, puedeEditar }: TorreControlClienteProps) {
  const [ventana, setVentana] = useState<VentanaControl>(
    torre?.parametros.ventanaOperativaDias ?? VENTANA_OPERATIVA_DEFECTO,
  );
  const [filtro, setFiltro] = useState<FiltroAtencion>("todos");
  const filasBase = torre?.atencionInmediata ?? FILAS_VACIAS;
  const filasFiltradas = useMemo(() => filtrarAtencionInmediata(filasBase, filtro), [filasBase, filtro]);
  const conteos = useMemo(() => contarPorFiltro(filasBase), [filasBase]);
  const { pagina, setPagina, porPagina, setPorPagina } = usePagina(filasFiltradas.length, 10);
  const filasVisibles = filasFiltradas.slice(pagina * porPagina, (pagina + 1) * porPagina);

  function seleccionarFiltro(nuevoFiltro: FiltroAtencion) {
    setFiltro(nuevoFiltro);
    setPagina(0);
  }

  const subtitulo =
    torre === null ? (
      "No se pudo consolidar la lectura operativa del inventario."
    ) : (
      <>
        Valor total en costo:{" "}
        <span className="text-foreground font-medium">{formatoMonedaCentavos(torre.resumen.valorTotalCentavos)}</span>
        {" · "}
        {textoSkusActivos(torre.resumen.totalSkusActivos)}
      </>
    );

  return (
    <ContenedorLista>
      <EncabezadoPagina
        titulo="Inventario"
        subtitulo={subtitulo}
        migas={[{ etiqueta: "Inicio", href: "/dashboard" }, { etiqueta: "Inventario" }]}
        acciones={
          <>
            <SelectorVentana ventana={ventana} alCambiar={setVentana} />
            <Button
              variant="outline"
              nativeButton={false}
              render={<Link href="/dashboard/inventario/stock-bajo" prefetch={false} />}
            >
              <TrendingDown />
              Stock bajo
            </Button>
            <Button nativeButton={false} render={<Link href={rutaNuevoProducto()} prefetch={false} />}>
              <Plus />
              Nuevo producto
            </Button>
          </>
        }
      />

      {torre === null ? (
        <Alert variant="destructive">
          <TriangleAlert />
          <AlertTitle>No se pudo cargar la torre de control</AlertTitle>
          <AlertDescription>{error ?? "La consulta del inventario no devolvió datos."}</AlertDescription>
        </Alert>
      ) : (
        <>
          <section
            aria-label="Indicadores principales del inventario"
            className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4"
          >
            <TarjetaKpi
              filtro="critico"
              titulo="Críticos / Agotados"
              valor={formatoCantidad(torre.kpis.criticos.cantidadSkus)}
              detalle={
                <>
                  {torre.kpis.criticos.tieneNegativos ? (
                    <span className="text-destructive font-medium">
                      {formatoCantidad(torre.kpis.criticos.negativos)} negativos
                    </span>
                  ) : (
                    "Sin negativos"
                  )}
                  {" · stock ≤ 0 o ≤ 3 días al mínimo"}
                </>
              }
              icono={<OctagonAlert className="size-5" />}
              activa={filtro === "critico"}
              alSeleccionar={seleccionarFiltro}
            />
            <TarjetaKpi
              filtro="bajo-minimo"
              titulo="Bajo mínimo"
              valor={formatoCantidad(torre.kpis.bajoMinimo.cantidadSkus)}
              detalle={
                <>
                  Reposición estimada:{" "}
                  <span className="text-foreground font-medium">
                    {formatoMonedaCentavos(torre.kpis.bajoMinimo.costoReposicionCentavos)}
                  </span>
                </>
              }
              icono={<TrendingDown className="size-5" />}
              activa={filtro === "bajo-minimo"}
              alSeleccionar={seleccionarFiltro}
            />
            <TarjetaKpi
              filtro="margen"
              titulo="Alertas de margen"
              valor={formatoCantidad(torre.kpis.alertasMargen.cantidadSkus)}
              detalle={detalleKpiMargen(torre)}
              icono={<Percent className="size-5" />}
              activa={filtro === "margen"}
              alSeleccionar={seleccionarFiltro}
            />
            <TarjetaKpi
              filtro="dormido"
              titulo="Capital dormido"
              valor={formatoMonedaCentavos(torre.kpis.capitalDormido.valorDormidoCentavos)}
              detalle={
                <>
                  {textoSkus(torre.kpis.capitalDormido.cantidadSkus)} ·{" "}
                  {formatoPct(torre.kpis.capitalDormido.porcentajeInventario)} del inventario ·{" "}
                  {torre.parametros.diasCapitalDormido}+ días sin venta
                </>
              }
              icono={<Coins className="size-5" />}
              activa={filtro === "dormido"}
              alSeleccionar={seleccionarFiltro}
            />
          </section>

          <section className="grid gap-4 xl:grid-cols-2" aria-label="Análisis operativo del inventario">
            <PanelTopVendidos torre={torre} ventana={ventana} />
            <PanelSaludCapital torre={torre} />
          </section>

          <TarjetaLista data-lista="inventario-atencion-inmediata">
            <BarraLista className="h-auto flex-wrap gap-3 py-3">
              <div className="min-w-0">
                <h2 className="text-sm font-semibold">Atención inmediata</h2>
                <p className="text-muted-foreground text-xs">
                  Negativos primero, luego cercanía al mínimo, margen y capital dormido.
                </p>
              </div>
              <div className="ml-auto">
                <BotonesFiltro filtro={filtro} conteos={conteos} alSeleccionar={seleccionarFiltro} />
              </div>
            </BarraLista>

            <TablaLista
              columnas={COLUMNAS_ATENCION}
              filas={filasVisibles}
              claveFila={(fila) => fila.productoId}
              filaHref={(fila) => rutaProducto(fila.productoId)}
              densidad="compacta"
              acciones={(fila) => (
                <div className="flex flex-col items-center gap-1">
                  <Enlace href={rutaProducto(fila.productoId)} className="text-xs whitespace-nowrap">
                    Ver perfil
                  </Enlace>
                  {puedeEditar ? (
                    <Enlace href={rutaEditarProducto(fila.productoId)} className="text-xs whitespace-nowrap">
                      Editar
                    </Enlace>
                  ) : null}
                </div>
              )}
              vacio={{
                titulo: "Inventario bajo control",
                descripcion:
                  filtro === "todos"
                    ? "No hay productos con alertas operativas en este momento."
                    : `No hay productos en el filtro «${FILTROS_ATENCION.find((opcion) => opcion.valor === filtro)?.etiqueta ?? filtro}».`,
                icono: <PackageCheck className="size-10" />,
              }}
            />

            <PaginadorLocal
              total={filasFiltradas.length}
              pagina={pagina}
              setPagina={setPagina}
              porPagina={porPagina}
              onCambiarPorPagina={setPorPagina}
              etiqueta="productos"
              mostrarSelectorTamano={false}
            />
          </TarjetaLista>
        </>
      )}
    </ContenedorLista>
  );
}
