"use client";

import { Bar, BarChart, CartesianGrid, XAxis, YAxis } from "recharts";

import { ChartLine, Clock, Coins, TrendingUp } from "@/components/icons";
import { type ChartConfig, ChartContainer, ChartTooltip, ChartTooltipContent } from "@/components/ui/chart";
import { formatoCantidad, formatoMoneda } from "@/lib/facturacion/formato";
import { formatoDia } from "@/lib/formato";
import { type AnaliticaProducto, dineroDesdeCentavos } from "@/lib/productos/analitica-producto";

const CONFIG: ChartConfig = {
  cantidad: { label: "Unidades vendidas", color: "var(--chart-1)" },
};

function Metrica({
  icono,
  etiqueta,
  valor,
  detalle,
}: {
  readonly icono: React.ReactNode;
  readonly etiqueta: string;
  readonly valor: string;
  readonly detalle: string;
}) {
  return (
    <div className="ring-foreground/10 bg-muted/20 flex items-start gap-3 rounded-lg px-3.5 py-3 ring-1">
      <span className="text-muted-foreground mt-0.5">{icono}</span>
      <span className="flex min-w-0 flex-col gap-0.5">
        <span className="text-muted-foreground text-xs">{etiqueta}</span>
        <span className="text-sm font-semibold tabular-nums">{valor}</span>
        <span className="text-muted-foreground text-xs">{detalle}</span>
      </span>
    </div>
  );
}

function textoUltimaVenta(fecha: string | null, dias: number | null): string {
  if (!fecha || dias === null) return "Sin ventas";
  if (dias === 0) return "Hoy";
  if (dias === 1) return "Ayer";
  return `Hace ${dias.toLocaleString("es-DO")} días`;
}

function GraficoRendimiento({ analisis }: { readonly analisis: AnaliticaProducto }) {
  const datos = analisis.rendimiento.meses.map((mes) => ({ ...mes }));

  return (
    <div className="flex min-w-0 flex-col gap-2">
      <div className="flex items-center justify-between gap-3">
        <h3 className="text-sm font-medium">Unidades vendidas por mes</h3>
        <span className="text-muted-foreground text-xs">Últimos 6 meses</span>
      </div>
      <ChartContainer config={CONFIG} className="aspect-auto h-60 w-full">
        <BarChart data={datos} margin={{ top: 8, right: 8, left: 0, bottom: 4 }}>
          <CartesianGrid vertical={false} strokeDasharray="3 3" />
          <XAxis dataKey="etiqueta" tickLine={false} axisLine={false} tickMargin={8} />
          <YAxis
            tickLine={false}
            axisLine={false}
            tickMargin={8}
            width={48}
            tickFormatter={(valor: number) => formatoCantidad(valor)}
          />
          <ChartTooltip
            cursor={{ fill: "var(--muted)", opacity: 0.35 }}
            content={
              <ChartTooltipContent
                formatter={(valor) => (
                  <span className="flex w-full items-center justify-between gap-4">
                    <span className="text-muted-foreground">Unidades</span>
                    <span className="font-mono font-medium tabular-nums">{formatoCantidad(Number(valor ?? 0))}</span>
                  </span>
                )}
              />
            }
          />
          <Bar dataKey="cantidad" fill="var(--color-cantidad)" radius={[5, 5, 0, 0]} maxBarSize={44} />
        </BarChart>
      </ChartContainer>
    </div>
  );
}

function MetricasRendimiento({
  analisis,
  inventariable,
}: {
  readonly analisis: AnaliticaProducto;
  readonly inventariable: boolean;
}) {
  const { rendimiento } = analisis;

  return (
    <div className="grid content-start gap-3 sm:grid-cols-2 xl:grid-cols-1">
      <Metrica
        icono={<TrendingUp className="size-4" />}
        etiqueta="Facturado últimos 30 días"
        valor={formatoMoneda(dineroDesdeCentavos(rendimiento.facturado30Centavos))}
        detalle={`${formatoCantidad(rendimiento.unidades30)} unid. estimadas al precio actual sin ITBIS`}
      />
      <Metrica
        icono={<Coins className="size-4" />}
        etiqueta="Ganancia bruta estimada 30 días"
        valor={formatoMoneda(dineroDesdeCentavos(rendimiento.ganancia30Centavos))}
        detalle="Precio actual menos costo registrado en cada venta"
      />
      <Metrica
        icono={<Clock className="size-4" />}
        etiqueta="Última venta"
        valor={textoUltimaVenta(rendimiento.ultimaVenta, rendimiento.diasUltimaVenta)}
        detalle={rendimiento.ultimaVenta ? formatoDia(rendimiento.ultimaVenta) : "Todavía no hay salidas"}
      />
      <Metrica
        icono={<ChartLine className="size-4" />}
        etiqueta="Valor actual en inventario"
        valor={inventariable ? formatoMoneda(dineroDesdeCentavos(rendimiento.valorInventarioCentavos)) : "—"}
        detalle={inventariable ? "Cantidad actual multiplicada por el costo" : "Este producto no lleva inventario"}
      />
    </div>
  );
}

function EstadoSinVentas() {
  return (
    <div className="border-border bg-muted/30 flex min-h-60 flex-col items-start justify-center gap-2 rounded-lg border border-dashed px-4 py-5">
      <TrendingUp className="text-muted-foreground size-5" />
      <div className="flex flex-col gap-1">
        <p className="text-sm font-medium">Sin ventas en los últimos 6 meses</p>
        <p className="text-muted-foreground text-sm">
          El gráfico aparecerá cuando el producto tenga salidas reales en facturas de venta.
        </p>
      </div>
    </div>
  );
}

export function RendimientoProducto({
  analisis,
  inventariable,
}: {
  readonly analisis: AnaliticaProducto;
  readonly inventariable: boolean;
}) {
  const tieneVentas = analisis.rendimiento.meses.some((mes) => mes.cantidad > 0);

  return (
    <section className="ring-foreground/10 bg-card flex flex-col gap-4 rounded-xl p-4 ring-1 sm:p-5">
      <div className="flex flex-col gap-1">
        <h2 className="text-sm font-semibold">Rendimiento comercial</h2>
        <p className="text-muted-foreground text-sm">
          Salida del producto en los últimos 6 meses y resultado estimado de los últimos 30 días.
        </p>
      </div>

      <div className="grid gap-5 xl:grid-cols-[minmax(0,1.35fr)_minmax(18rem,0.65fr)]">
        {tieneVentas ? <GraficoRendimiento analisis={analisis} /> : <EstadoSinVentas />}
        <MetricasRendimiento analisis={analisis} inventariable={inventariable} />
      </div>
    </section>
  );
}
