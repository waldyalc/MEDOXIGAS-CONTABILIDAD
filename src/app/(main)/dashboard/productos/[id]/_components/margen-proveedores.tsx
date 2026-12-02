"use client";

import { CartesianGrid, Line, LineChart, XAxis, YAxis } from "recharts";

import { ChartLine } from "@/components/icons";
import { type ColumnaLista, PillEstado, TablaLista } from "@/components/listas/tabla-lista";
import { type ChartConfig, ChartContainer, ChartTooltip, ChartTooltipContent } from "@/components/ui/chart";
import { formatoMoneda } from "@/lib/facturacion/formato";
import { formatoDia } from "@/lib/formato";
import {
  type AnaliticaProducto,
  dineroDesdeCentavos,
  formatoPorcentajeCentesimas,
  type ProveedorResumenProducto,
} from "@/lib/productos/analitica-producto";

const CONFIG: ChartConfig = {
  margen: { label: "Margen real", color: "var(--chart-1)" },
};

function textoSinCompras() {
  return (
    <div className="border-border bg-muted/30 flex flex-col items-start gap-2 rounded-lg border border-dashed px-4 py-5">
      <ChartLine className="text-muted-foreground size-5" />
      <div className="flex flex-col gap-1">
        <p className="text-sm font-medium">Sin compras registradas</p>
        <p className="text-muted-foreground text-sm">
          Cuando compres este producto, aquí verás cómo cambia el margen y qué proveedor ofrece mejor costo.
        </p>
      </div>
    </div>
  );
}

function formatoEjeFecha(fecha: string): string {
  return `${Number(fecha.slice(8, 10))}/${Number(fecha.slice(5, 7))}`;
}

function GraficoMargen({ analisis }: { readonly analisis: AnaliticaProducto }) {
  const datos = analisis.comprasMargen.slice(-12).map((compra) => ({
    fecha: compra.fecha,
    margen: compra.margenCentesimas === null ? null : compra.margenCentesimas / 100,
    costo: compra.costoCentavos / 100,
    proveedor: compra.terceroNombre,
  }));

  return (
    <div className="flex min-w-0 flex-col gap-2">
      <div className="flex items-center justify-between gap-3">
        <h3 className="text-sm font-medium">Evolución del margen real</h3>
        <span className="text-muted-foreground text-xs">Contra el precio sin ITBIS actual</span>
      </div>
      <ChartContainer config={CONFIG} className="aspect-auto h-60 w-full">
        <LineChart data={datos} margin={{ top: 8, right: 8, left: 0, bottom: 4 }}>
          <CartesianGrid vertical={false} strokeDasharray="3 3" />
          <XAxis
            dataKey="fecha"
            tickLine={false}
            axisLine={false}
            tickMargin={8}
            minTickGap={24}
            tickFormatter={formatoEjeFecha}
          />
          <YAxis
            tickLine={false}
            axisLine={false}
            tickMargin={8}
            width={48}
            tickFormatter={(valor: number) => `${Math.round(valor)}%`}
          />
          <ChartTooltip
            cursor={{ stroke: "var(--border)", strokeDasharray: "3 3" }}
            content={
              <ChartTooltipContent
                indicator="line"
                labelFormatter={(valor, payload) => {
                  const compra = payload?.[0]?.payload as { proveedor?: string; costo?: number } | undefined;
                  return `${formatoDia(String(valor))}${compra?.proveedor ? ` · ${compra.proveedor}` : ""}`;
                }}
                formatter={(valor, nombre, item) => {
                  const costo = (item.payload as { costo?: number } | undefined)?.costo;
                  return (
                    <span className="flex w-full flex-col gap-1">
                      <span className="flex items-center justify-between gap-4">
                        <span className="text-muted-foreground">{CONFIG[String(nombre)]?.label ?? nombre}</span>
                        <span className="font-mono font-medium tabular-nums">
                          {formatoPorcentajeCentesimas(Math.round(Number(valor ?? 0) * 100))}
                        </span>
                      </span>
                      <span className="flex items-center justify-between gap-4">
                        <span className="text-muted-foreground">Costo</span>
                        <span className="font-mono font-medium tabular-nums">{formatoMoneda(costo ?? 0)}</span>
                      </span>
                    </span>
                  );
                }}
              />
            }
          />
          <Line
            dataKey="margen"
            type="monotone"
            stroke="var(--color-margen)"
            strokeWidth={2}
            dot={{ r: 3, strokeWidth: 2, stroke: "var(--background)" }}
            activeDot={{ r: 4, strokeWidth: 2, stroke: "var(--background)" }}
            connectNulls
          />
        </LineChart>
      </ChartContainer>
    </div>
  );
}

function Proveedores({ proveedores }: { readonly proveedores: readonly ProveedorResumenProducto[] }) {
  const columnas: readonly ColumnaLista<ProveedorResumenProducto>[] = [
    {
      clave: "proveedor",
      encabezado: "Proveedor",
      celda: (proveedor) => (
        <span className="inline-flex flex-wrap items-center gap-2 font-medium">
          {proveedor.terceroNombre}
          {proveedor.esMejorPrecio ? <PillEstado tono="exito">Mejor precio</PillEstado> : null}
        </span>
      ),
    },
    {
      clave: "fecha",
      encabezado: "Última compra",
      celda: (proveedor) => formatoDia(proveedor.fecha),
    },
    {
      clave: "costo",
      encabezado: "Costo unit.",
      alineacion: "derecha",
      celda: (proveedor) => formatoMoneda(dineroDesdeCentavos(proveedor.costoCentavos)),
    },
    {
      clave: "margen",
      encabezado: "Margen",
      alineacion: "derecha",
      celda: (proveedor) => (
        <span
          className={
            proveedor.margenCentesimas !== null && proveedor.margenCentesimas < 0 ? "text-destructive" : undefined
          }
        >
          {formatoPorcentajeCentesimas(proveedor.margenCentesimas)}
        </span>
      ),
    },
  ];

  return (
    <div className="flex min-w-0 flex-col gap-2">
      <div className="flex items-center justify-between gap-3">
        <h3 className="text-sm font-medium">Comparativa de proveedores</h3>
        <span className="text-muted-foreground text-xs">Último costo por proveedor</span>
      </div>
      <div className="ring-foreground/10 overflow-hidden rounded-lg ring-1">
        <TablaLista
          columnas={columnas}
          filas={proveedores.slice(0, 5)}
          claveFila={(proveedor) => proveedor.terceroId || proveedor.terceroNombre}
          densidad="compacta"
          vacio={{ titulo: "Sin proveedores", descripcion: "Todavía no hay compras para comparar." }}
        />
      </div>
    </div>
  );
}

export function MargenProveedores({ analisis }: { readonly analisis: AnaliticaProducto }) {
  return (
    <section className="ring-foreground/10 bg-card flex flex-col gap-4 rounded-xl p-4 ring-1 sm:p-5">
      <div className="flex flex-col gap-1">
        <h2 className="text-sm font-semibold">Margen real y proveedores</h2>
        <p className="text-muted-foreground text-sm">
          Cada compra se compara con el precio sin ITBIS vigente para medir si el margen se está cerrando.
        </p>
      </div>
      {analisis.comprasMargen.length === 0 ? (
        textoSinCompras()
      ) : (
        <div className="grid gap-5 xl:grid-cols-[minmax(0,1.35fr)_minmax(22rem,1fr)]">
          <GraficoMargen analisis={analisis} />
          <Proveedores proveedores={analisis.proveedores} />
        </div>
      )}
    </section>
  );
}
