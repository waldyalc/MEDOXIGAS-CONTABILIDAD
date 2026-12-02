import { notFound, redirect } from "next/navigation";

import { EditarCuenta } from "@/components/contabilidad/cuenta-formulario";
import { Pencil } from "@/components/icons";
import { ContenedorLista, PillEstado } from "@/components/listas/tabla-lista";
import { EncabezadoPagina } from "@/components/pagina/encabezado-pagina";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { getRol } from "@/lib/auth/rol";
import {
  getCuentasCajaBanco,
  getDetalleCuentaBanco,
  normalizarFecha,
  resolverAsientoCuenta,
} from "@/lib/bancos/consultas";
import { numeroEnmascarado, tipoCuenta } from "@/lib/bancos/formato";
import { listarOpcionesCuenta } from "@/lib/contabilidad/consultas";
import type { CuentaEditable } from "@/lib/contabilidad/validacion";
import { getEmpresa } from "@/lib/facturacion/consultas";
import { hoyRD } from "@/lib/facturacion/formato";
import {
  leerPagina,
  leerTamanoConDefecto,
  leerTexto,
  type ParametrosLista,
  resumirPagina,
} from "@/lib/listas/parametros";
import { formatearRd } from "@/lib/reportes/dinero";

import { AccionesCuenta } from "./_components/acciones-cuenta";
import { PanelMovimientos } from "./_components/panel-movimientos";
import { SeccionAsiento } from "./_components/seccion-asiento";

function textoOpcional(texto: string): string | undefined {
  if (texto === "") return undefined;
  return texto;
}

export default async function Page({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<ParametrosLista>;
}) {
  const { id } = await params;
  const busqueda = await searchParams;

  const rol = await getRol();
  if (rol == null) redirect("/unauthorized");

  const textoDesde = leerTexto(busqueda, "desde");
  const textoHasta = leerTexto(busqueda, "hasta");
  const textoAsiento = leerTexto(busqueda, "asiento");
  const desde = normalizarFecha(textoOpcional(textoDesde));
  const hasta = normalizarFecha(textoOpcional(textoHasta));
  const pagina = leerPagina(busqueda);
  const tamano = leerTamanoConDefecto(busqueda, 10);
  const [detalle, empresa, opciones, cuentasCajaBanco] = await Promise.all([
    getDetalleCuentaBanco(id, { desde, hasta, pagina, tamano }),
    getEmpresa(),
    listarOpcionesCuenta(),
    getCuentasCajaBanco(),
  ]);
  if (!detalle) notFound();

  const { cuenta } = detalle;
  const puedeEscribir = rol !== "lector";
  const resumenMovimientos = resumirPagina(detalle.pagina, detalle.tamano, detalle.totalFilas);

  // Asiento del movimiento elegido en la tabla (?asiento=) o del primero visible en la página.
  const reciente = detalle.movimientos[0] ?? null;
  const asiento = await resolverAsientoCuenta(detalle.movimientos, cuenta.id, textoOpcional(textoAsiento));
  const movimientoAsiento = detalle.movimientos.find((movimiento) => movimiento.asientoId === asiento?.id) ?? reciente;

  const editable: CuentaEditable = {
    id: cuenta.id,
    codigo: cuenta.codigo,
    nombre: cuenta.nombre,
    tipo: cuenta.tipo,
    naturaleza: cuenta.naturaleza,
    padre_id: cuenta.padreId,
    acepta_movimientos: cuenta.aceptaMovimientos,
    es_caja_banco: true,
    activa: cuenta.activa,
  };
  const numero = numeroEnmascarado(cuenta.numeroCuenta);

  return (
    <ContenedorLista>
      <EncabezadoPagina
        titulo={
          <span className="flex flex-wrap items-center gap-2">
            {cuenta.nombre}
            {cuenta.activa ? null : <PillEstado tono="neutro">Inactiva</PillEstado>}
          </span>
        }
        subtitulo="Conoce y administra toda la información de tu cuenta bancaria"
        migas={[
          { etiqueta: "Inicio", href: "/dashboard" },
          { etiqueta: "Bancos", href: "/dashboard/bancos" },
          { etiqueta: cuenta.nombre },
        ]}
        acciones={
          <AccionesCuenta
            cuenta={editable}
            cuentasCajaBanco={cuentasCajaBanco}
            puedeEscribir={puedeEscribir}
            fechaHoy={hoyRD()}
          />
        }
      />

      <div className="grid gap-4 md:grid-cols-3">
        <Card className="rounded-2xl">
          <CardContent className="flex flex-col gap-1.5">
            <div className="flex items-start justify-between gap-2">
              <span className="font-medium">{cuenta.nombre}</span>
              {puedeEscribir ? (
                <EditarCuenta
                  cuenta={editable}
                  cuentas={opciones}
                  bloquearCodigoTipoNaturaleza={detalle.tieneMovimientos}
                  trigger={
                    <Button variant="ghost" size="icon-xs" aria-label="Editar cuenta">
                      <Pencil />
                    </Button>
                  }
                />
              ) : null}
            </div>
            <span className="text-muted-foreground text-sm">
              Tipo de cuenta: {tipoCuenta(cuenta.nombre, cuenta.tipoBanco)}
            </span>
            <span className="text-muted-foreground text-sm tabular-nums">{numero ?? "Sin número"}</span>
          </CardContent>
        </Card>
        <Card className="rounded-2xl">
          <CardContent className="flex h-full flex-col items-center justify-center gap-1 text-center">
            <span className="text-muted-foreground text-xs">Saldo en OXYMAT</span>
            <span
              className={`text-2xl font-semibold tabular-nums ${
                detalle.saldoActualCentavos < 0 ? "text-destructive" : "text-primary"
              }`}
            >
              {formatearRd(detalle.saldoActualCentavos)}
            </span>
          </CardContent>
        </Card>
        <Card className="rounded-2xl">
          <CardContent className="flex flex-col gap-1.5">
            <span className="text-muted-foreground text-xs">Descripción</span>
            <p className="text-sm whitespace-pre-line">{cuenta.descripcion ?? "—"}</p>
          </CardContent>
        </Card>
      </div>

      <PanelMovimientos
        cuentaId={cuenta.id}
        movimientos={detalle.movimientos}
        desde={desde ?? ""}
        hasta={hasta ?? ""}
        params={busqueda}
        resumen={resumenMovimientos}
        tamano={detalle.tamano}
        puedeEscribir={puedeEscribir}
      />

      {asiento ? (
        <SeccionAsiento
          asiento={asiento}
          empresa={empresa}
          origenEtiqueta={movimientoAsiento?.documento.etiqueta ?? "Movimiento"}
        />
      ) : null}
    </ContenedorLista>
  );
}
