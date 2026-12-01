"use client";

import { useMemo, useState } from "react";

import { cn } from "cn";
import { CartesianGrid, Line, LineChart, ReferenceArea, ReferenceLine, XAxis, YAxis } from "recharts";

import { AlertTriangle, CalendarClock, PackageX } from "@/components/icons";
import { Button } from "@/components/ui/button";
import { type ChartConfig, ChartContainer, ChartTooltip, ChartTooltipContent } from "@/components/ui/chart";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { formatoCantidad, formatoMoneda } from "@/lib/facturacion/formato";
import { formatoDia } from "@/lib/formato";
import {
  type AnaliticaProducto,
  cantidadDesdeCentesimas,
  construirSerieProyeccion,
  dineroDesdeCentavos,
  type EscenarioProyeccion,
  formatoDiasDecimas,
  formatoRitmoDiario,
  type HorizonteProyeccion,
} from "@/lib/productos/analitica-producto";
import type { MovimientoInventarioFicha } from "@/lib/productos/ficha";
import type { ResultadoKardex } from "@/lib/productos/kardex";

const CLASE_PANEL = "ring-foreground/10 bg-card rounded-xl ring-1";

const CONFIG: ChartConfig = {
  historial: { label: "Historial", color: "var(--chart-1)" },
  proyeccion: { label: "Proyección", color: "var(--chart-2)" },
  minimo: { label: "Mínimo", color: "var(--destructive)" },
};

const HORIZONTES = [
  { value: "14", label: "14 d" },
  { value: "30", label: "30 d" },
  { value: "60", label: "60 d" },
];

const ESCENARIOS: { valor: EscenarioProyeccion; etiqueta: string }[] = [
  { valor: "sin-pedir", etiqueta: "Sin pedir" },
  { valor: "completar-max", etiqueta: "+ Completar máx." },
  { valor: "medio-max", etiqueta: "+ Medio máx." },
];

function Titulo({ children }: { readonly children: string }) {
  return <h2 className="text-sm font-semibold">{children}</h2>;
}

function EstadoInformativo({
  icono,
  titulo,
  descripcion,
}: {
  readonly icono: React.ReactNode;
  readonly titulo: string;
  readonly descripcion: string;
}) {
  return (
    <div className="border-border bg-muted/30 flex flex-col items-start gap-2 rounded-lg border border-dashed px-4 py-5">
      <div className="text-muted-foreground flex items-center gap-2">{icono}</div>
      <div className="flex flex-col gap-1">
        <p className="text-sm font-medium">{titulo}</p>
        <p className="text-muted-foreground text-sm">{descripcion}</p>
      </div>
    </div>
  );
}

function Hito({
  titulo,
  valor,
  detalle,
  tono = "normal",
}: {
  readonly titulo: string;
  readonly valor: string;
  readonly detalle: string;
  readonly tono?: "normal" | "alerta" | "peligro";
}) {
  return (
    <div className="ring-foreground/10 bg-muted/20 flex flex-col gap-1 rounded-lg px-3.5 py-3 ring-1">
      <span className="text-muted-foreground text-xs">{titulo}</span>
      <span
        className={cn(
          "text-sm font-semibold tabular-nums",
          tono === "alerta" && "text-amber-700 dark:text-amber-400",
          tono === "peligro" && "text-destructive",
        )}
      >
        {valor}
      </span>
      <span className="text-muted-foreground text-xs">{detalle}</span>
    </div>
  );
}

function textoHitoFecha(fecha: string | null, decimas: number | null, yaOcurrio: boolean): string {
  if (yaOcurrio) return "Hoy";
  if (!fecha || decimas === null) return "Sin estimación";
  const dias = formatoDiasDecimas(decimas);
  return `${formatoDia(fecha)} · ${dias} d`;
}

function textoDormido(diasSinVenta: number | null): string {
  if (diasSinVenta === null) return "sin ventas registradas";
  if (diasSinVenta === 0) return "sin ventas desde hoy";
  return `${diasSinVenta.toLocaleString("es-DO")} días sin venta`;
}

function SelectorHorizonte({
  valor,
  onCambiar,
}: {
  readonly valor: HorizonteProyeccion;
  readonly onCambiar: (valor: HorizonteProyeccion) => void;
}) {
  return (
    <Select
      items={HORIZONTES}
      value={String(valor)}
      onValueChange={(nuevo) => {
        if (nuevo === "14" || nuevo === "30" || nuevo === "60") onCambiar(Number(nuevo) as HorizonteProyeccion);
      }}
    >
      <SelectTrigger className="h-8 w-24" aria-label="Horizonte de proyección">
        <SelectValue />
      </SelectTrigger>
      <SelectContent alignItemWithTrigger={false}>
        {HORIZONTES.map((horizonte) => (
          <SelectItem key={horizonte.value} value={horizonte.value}>
            {horizonte.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

function Simulador({
  valor,
  puedeSimular,
  onCambiar,
}: {
  readonly valor: EscenarioProyeccion;
  readonly puedeSimular: boolean;
  readonly onCambiar: (valor: EscenarioProyeccion) => void;
}) {
  return (
    <fieldset className="border-border bg-muted/30 inline-flex rounded-lg border p-0.5">
      <legend className="sr-only">Simulador de reposición</legend>
      {ESCENARIOS.map((escenario) => {
        const activo = valor === escenario.valor;
        const deshabilitado = escenario.valor !== "sin-pedir" && !puedeSimular;
        return (
          <Button
            key={escenario.valor}
            type="button"
            size="sm"
            variant={activo ? "default" : "ghost"}
            disabled={deshabilitado}
            className={cn("h-7 rounded-md px-2.5", !activo && "text-muted-foreground")}
            onClick={() => onCambiar(escenario.valor)}
          >
            {escenario.etiqueta}
          </Button>
        );
      })}
    </fieldset>
  );
}

function formatoEjeFecha(fecha: string): string {
  return `${Number(fecha.slice(8, 10))}/${Number(fecha.slice(5, 7))}`;
}

function GraficoProyeccion({
  datos,
  minimo,
}: {
  readonly datos: ReturnType<typeof construirSerieProyeccion>;
  readonly minimo: number;
}) {
  const primeraFecha = datos[0]?.fecha;
  const ultimaFecha = datos.at(-1)?.fecha;

  return (
    <ChartContainer config={CONFIG} className="aspect-auto h-72 w-full">
      <LineChart data={datos} margin={{ top: 8, right: 8, left: 0, bottom: 4 }}>
        <CartesianGrid vertical={false} strokeDasharray="3 3" />
        <XAxis
          dataKey="fecha"
          tickLine={false}
          axisLine={false}
          tickMargin={8}
          minTickGap={28}
          tickFormatter={formatoEjeFecha}
        />
        <YAxis
          tickLine={false}
          axisLine={false}
          tickMargin={8}
          width={54}
          tickFormatter={(valor: number) => formatoCantidad(valor)}
        />
        <ChartTooltip
          cursor={{ stroke: "var(--border)", strokeDasharray: "3 3" }}
          content={
            <ChartTooltipContent
              indicator="line"
              labelFormatter={(valor) => formatoDia(String(valor))}
              formatter={(valor, nombre) => (
                <span className="flex w-full items-center justify-between gap-4">
                  <span className="text-muted-foreground">{CONFIG[String(nombre)]?.label ?? nombre}</span>
                  <span className="font-mono font-medium tabular-nums">{formatoCantidad(Number(valor ?? 0))}</span>
                </span>
              )}
            />
          }
        />
        {minimo > 0 && primeraFecha && ultimaFecha ? (
          <ReferenceArea
            x1={primeraFecha}
            x2={ultimaFecha}
            y1={0}
            y2={minimo}
            fill="var(--destructive)"
            fillOpacity={0.06}
            strokeOpacity={0}
          />
        ) : null}
        {minimo > 0 ? (
          <ReferenceLine y={minimo} stroke="var(--destructive)" strokeDasharray="5 4" strokeOpacity={0.75} />
        ) : null}
        <Line
          dataKey="historial"
          type="monotone"
          stroke="var(--color-historial)"
          strokeWidth={2}
          dot={false}
          activeDot={{ r: 4, strokeWidth: 2, stroke: "var(--background)" }}
          connectNulls
        />
        <Line
          dataKey="proyeccion"
          type="linear"
          stroke="var(--color-proyeccion)"
          strokeWidth={2}
          strokeDasharray="6 4"
          dot={false}
          activeDot={{ r: 4, strokeWidth: 2, stroke: "var(--background)" }}
          connectNulls
        />
      </LineChart>
    </ChartContainer>
  );
}

function PanelDormido({ analisis }: { readonly analisis: AnaliticaProducto }) {
  return (
    <div className="flex flex-col gap-4">
      <EstadoInformativo
        icono={<PackageX className="size-5" />}
        titulo="Producto dormido"
        descripcion={`Lleva ${textoDormido(analisis.ritmo.diasSinVenta)} y tiene ${formatoMoneda(
          dineroDesdeCentavos(analisis.capitalParadoCentavos),
        )} parados en inventario. No proyectamos un agotamiento que el ritmo actual no respalda.`}
      />
    </div>
  );
}

function EstadoHistoriaInsuficiente({ analisis }: { readonly analisis: AnaliticaProducto }) {
  return (
    <EstadoInformativo
      icono={<AlertTriangle className="size-5" />}
      titulo="Historia insuficiente para proyectar"
      descripcion={`Registramos ${analisis.ritmo.ventasDocumentos.toLocaleString("es-DO")} ventas de este producto. Para no inventar fechas, la proyección aparece cuando haya al menos 3 ventas y un ritmo diario mayor que cero.`}
    />
  );
}

function HitosProyeccion({
  analisis,
  cantidadActual,
}: {
  readonly analisis: AnaliticaProducto;
  readonly cantidadActual: number;
}) {
  const faltanteMaximo = cantidadDesdeCentesimas(analisis.cobertura.faltanteMaximoCentesimas ?? 0);

  return (
    <div className="grid gap-3 md:grid-cols-3">
      <Hito
        titulo="Toca el mínimo"
        valor={textoHitoFecha(
          analisis.cobertura.fechaMinimo,
          analisis.cobertura.diasAlMinimoDecimas,
          analisis.cobertura.enOBajoMinimo,
        )}
        detalle={`Mínimo total: ${formatoCantidad(analisis.cobertura.minimoTotal)}`}
        tono={analisis.cobertura.enOBajoMinimo ? "alerta" : "normal"}
      />
      <Hito
        titulo="Se acaba (0) si no pides"
        valor={textoHitoFecha(
          analisis.cobertura.fechaAgotamiento,
          analisis.cobertura.diasAgotamientoDecimas,
          cantidadActual <= 0,
        )}
        detalle={`Ritmo: ${formatoRitmoDiario(analisis.ritmo.ritmoDiarioCentesimas)} unid./día`}
        tono={cantidadActual <= 0 ? "peligro" : "normal"}
      />
      <Hito
        titulo="Para completar al máx."
        valor={analisis.cobertura.maximoTotal === null ? "Sin máximo" : formatoCantidad(faltanteMaximo)}
        detalle={
          analisis.cobertura.maximoTotal === null
            ? "Define máximos por almacén para simular compras"
            : `Máximo total definido: ${formatoCantidad(analisis.cobertura.maximoTotal)}`
        }
      />
    </div>
  );
}

function PanelProyeccion({
  analisis,
  cantidadActual,
  datos,
  escenario,
  puedeSimular,
  onCambiarEscenario,
}: {
  readonly analisis: AnaliticaProducto;
  readonly cantidadActual: number;
  readonly datos: ReturnType<typeof construirSerieProyeccion>;
  readonly escenario: EscenarioProyeccion;
  readonly puedeSimular: boolean;
  readonly onCambiarEscenario: (valor: EscenarioProyeccion) => void;
}) {
  return (
    <>
      <HitosProyeccion analisis={analisis} cantidadActual={cantidadActual} />
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Simulador valor={escenario} puedeSimular={puedeSimular} onCambiar={onCambiarEscenario} />
        <p className="text-muted-foreground text-xs">
          {analisis.ritmo.diasConStock} días con stock medidos; los días en cero no inflan el ritmo.
        </p>
      </div>
      <GraficoProyeccion datos={datos} minimo={analisis.cobertura.minimoTotal} />
    </>
  );
}

export function ProyeccionStock({
  analisis,
  kardex,
  movimientosInventario,
  cantidadActual,
}: {
  readonly analisis: AnaliticaProducto;
  readonly kardex: ResultadoKardex;
  readonly movimientosInventario?: readonly MovimientoInventarioFicha[];
  readonly cantidadActual: number;
}) {
  const [horizonte, setHorizonte] = useState<HorizonteProyeccion>(30);
  const [escenario, setEscenario] = useState<EscenarioProyeccion>("sin-pedir");
  const puedeSimular =
    analisis.cobertura.maximoTotal !== null &&
    (analisis.cobertura.faltanteMaximoCentesimas ?? 0) > 0 &&
    !analisis.dormido &&
    analisis.ritmo.historiaSuficiente;
  const escenarioEfectivo = puedeSimular ? escenario : "sin-pedir";

  const datos = useMemo(
    () =>
      construirSerieProyeccion({
        kardex,
        movimientosInventario,
        cantidadActual,
        ritmoDiarioCentesimas: analisis.ritmo.ritmoDiarioCentesimas,
        minimoTotal: analisis.cobertura.minimoTotal,
        maximoTotal: analisis.cobertura.maximoTotal,
        diasProyeccion: horizonte,
        escenario: escenarioEfectivo,
      }),
    [
      analisis.cobertura.maximoTotal,
      analisis.cobertura.minimoTotal,
      analisis.ritmo.ritmoDiarioCentesimas,
      cantidadActual,
      escenarioEfectivo,
      horizonte,
      kardex,
      movimientosInventario,
    ],
  );

  let contenido: React.ReactNode = <PanelDormido analisis={analisis} />;
  if (!analisis.dormido && !analisis.ritmo.historiaSuficiente)
    contenido = <EstadoHistoriaInsuficiente analisis={analisis} />;
  if (!analisis.dormido && analisis.ritmo.historiaSuficiente) {
    contenido = (
      <PanelProyeccion
        analisis={analisis}
        cantidadActual={cantidadActual}
        datos={datos}
        escenario={escenarioEfectivo}
        puedeSimular={puedeSimular}
        onCambiarEscenario={setEscenario}
      />
    );
  }

  return (
    <section className={cn(CLASE_PANEL, "flex flex-col gap-4 p-4 sm:p-5")}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex flex-col gap-1">
          <Titulo>Proyección de stock</Titulo>
          <p className="text-muted-foreground text-sm">
            Historial reciente y salida estimada según el ritmo real de ventas.
          </p>
        </div>
        {!analisis.dormido && analisis.ritmo.historiaSuficiente ? (
          <div className="flex items-center gap-2">
            <CalendarClock className="text-muted-foreground size-4" />
            <SelectorHorizonte valor={horizonte} onCambiar={setHorizonte} />
          </div>
        ) : null}
      </div>
      {contenido}
    </section>
  );
}
