import { describe, expect, test } from "vitest";

import { readFileSync } from "node:fs";
import { join } from "node:path";

const VENDER = join(process.cwd(), "src", "app", "(pos)", "pos", "_components", "vender", "vender-pos.tsx");
const CHECKOUT = join(process.cwd(), "src", "app", "(pos)", "pos", "_components", "vender", "checkout-pos.tsx");
const CONFIRMACION = join(
  process.cwd(),
  "src",
  "app",
  "(pos)",
  "pos",
  "_components",
  "vender",
  "confirmacion-venta.tsx",
);
const IMPRESION = join(process.cwd(), "src", "components", "pos", "impresion-pos.tsx");
const BUSCADOR = join(
  process.cwd(),
  "src",
  "app",
  "(pos)",
  "pos",
  "_components",
  "vender",
  "buscador-catalogo-pos.tsx",
);
const FLUJO = join(process.cwd(), "src", "lib", "pos", "flujo-rapido.ts");

const vender = readFileSync(VENDER, "utf8");
const checkout = readFileSync(CHECKOUT, "utf8");
const confirmacion = readFileSync(CONFIRMACION, "utf8");
const impresion = readFileSync(IMPRESION, "utf8");
const buscador = readFileSync(BUSCADOR, "utf8");
const flujo = readFileSync(FLUJO, "utf8");

/**
 * Candado de cableado del flujo rápido POS: la máquina pura vive en
 * `flujo-rapido.ts` y estos son los puntos exactos donde los componentes la
 * ejecutan. Si alguien desconecta una pieza (Enter en el buscador, Enter en el
 * diálogo, F9, el host persistente o el fallback visible), este test falla.
 */
describe("cableado del flujo rápido de teclado POS", () => {
  test("Enter queda reservado al scanner y la tecla más decide el catálogo/cobro por la máquina pura", () => {
    expect(vender).toContain("resolverEnterCatalogoPOS({ texto })");
    expect(vender).toContain("resolverAceptarCatalogoPOS({");
    expect(vender).toContain('evento.key === "+"');
    expect(vender).toContain('abrirCheckout("rapido")');
    expect(vender, "ya no existe un Enter global de catálogo que compita con el scanner").not.toContain(
      "onEnterCatalogoRef",
    );
    expect(buscador, "Enter en el input solo termina lectura de scanner").toContain("onEnter(texto.trim())");
    expect(buscador, "la tecla más también acepta cuando el buscador tiene foco").toContain("onAceptar(texto.trim())");
  });

  test("F8 abre manual y F9 cobra exacto sin abrir checkout", () => {
    expect(vender).toContain('evento.key === "F8"');
    expect(vender).toContain('abrirCheckoutRef.current("manual")');
    expect(vender).toContain('evento.key === "F9"');
    expect(vender).toContain("void cobrarRapidoF9Ref.current()");
    expect(vender, "F9 usa la trayectoria única con el pago exacto").toContain("pagosEfectivoExactoPOS(totalVenta)");
    expect(vender, "F9 envía 2 copias directas tras guardar").toContain("imprimirDirectaVenta(resultado.venta, 2)");
    expect(vender, "F9 respeta cotización bloqueada").toContain("if (activa.cotizacion) return;");
    expect(vender, "Doble F9 queda bloqueado por el candado síncrono").toContain("candadoF9Ref.current = true");
  });

  test("el scanner conserva prioridad, tiene timeout visible y nunca deja el cobro en softlock", () => {
    expect(vender).toContain("resolverEnterScannerPOS(bufferCodigo.current)");
    expect(vender).toContain("hayModalRef.current || cobroRapidoRef.current");
    expect(flujo, "el límite sigue siendo el mismo de las consultas de catálogo POS").toContain(
      "TIMEOUT_BUSQUEDA_CODIGO_POS_MS = 8_000",
    );
    expect(vender).toContain("conTimeoutConsultaPOS(");
    expect(vender).toContain("cancelarConsultaCodigo();");
    expect(vender).toContain("terminarConsultaCodigo(numero);");
    expect(vender, "el desmontaje invalida la generación sin hacer setState").toContain(
      "return () => invalidarConsultaCodigo();",
    );
    expect(vender, "la invalidación aborta la espera local y limpia el timeout").toContain(
      "controladorConsultaCodigoRef.current?.abort();",
    );
    expect(flujo, "la carrera acepta la señal de cancelación").toContain("senal?: AbortSignal");
    expect(flujo, "la cancelación resuelve un estado explícito").toContain('terminar({ tipo: "cancelada" })');
    expect(vender).toContain("Buscando código…");
    expect(vender).toContain("La búsqueda del código tardó demasiado.");
  });

  test("el checkout ejecuta la máquina de Enter/+ en su contenido y cobra por la trayectoria única", () => {
    expect(checkout).toContain("onKeyDown={alTeclearEnter}");
    expect(checkout).toContain('evento.key !== "Enter" && evento.key !== "+"');
    expect(checkout).toContain("resolverEnterCheckoutPOS({");
    expect(checkout).toContain("ejecutarCobroPOS({");
    expect(checkout, "El input de efectivo es el único input que cobra con Enter").toContain("data-pos-enter-cobrar");
    expect(checkout, "«Cancelar» conserva su acción nativa").toContain("data-pos-enter-ignore");
  });

  test("la tecla más abre directo en efectivo y el origen manual conserva métodos", () => {
    expect(checkout).toContain("vistaInicialCheckoutPOS(origenApertura)");
    expect(checkout).toContain("setVista(vistaInicial)");
    expect(checkout).toContain('initialFocus={vistaInicial === "detalle"');
    expect(checkout).toContain("ref={efectivoRecibidoRef}");
    expect(checkout, "el total exacto queda seleccionado para que escribir el pago lo reemplace").toContain(
      "efectivoRecibidoRef.current?.select();",
    );
    expect(vender, "cada apertura remonta el checkout para arrancar en la vista exacta de su origen").toContain(
      "key={`",
    );
    expect(vender).toContain('checkoutAbierto ? "abierto" : "cerrado"');
    expect(vender).toContain("origenCheckout}`");
  });

  test("la autoimpresión del checkout depende del origen y nunca aplica al manual", () => {
    expect(checkout).toContain("copiasImpresionCheckoutPOS(origenApertura, resultado.pagos, totalCobrado)");
    expect(checkout).toContain("void onImprimirDirecta(resultado.venta, copias)");
    expect(vender).toContain("origenApertura={origenCheckout}");
    expect(vender).toContain("onImprimirDirecta={imprimirDirectaVenta}");
  });

  test("el host persistente vive en la raíz del POS y el fallback visible no se traga", () => {
    expect(vender).toContain(
      "<HostImpresionDirectaPos trabajos={trabajosDirectos} onResultado={resolverTrabajoDirecto}",
    );
    expect(vender, "F9 avisa por toast hacia el Historial cuando QZ falla").toContain(
      "Reimprime el ticket desde el Historial.",
    );
    expect(checkout, "el fallback inline queda ligado a la venta que originó la impresión").toContain(
      "setFalloImpresionDirecta({ ventaId, motivo });",
    );
    expect(checkout, "una venta posterior no puede heredar el fallback inline de otra").toContain(
      "falloImpresionDirecta?.ventaId === venta.factura.id",
    );
    expect(confirmacion, "La confirmación muestra el fallback junto a «Imprimir ticket»").toContain(
      "La venta se guardó, pero la impresión automática no se envió. Usa «Imprimir ticket».",
    );
  });

  test("el host nunca usa display:none ni visibility:hidden (rompería los estilos computados)", () => {
    const inicioHost = impresion.indexOf("export function HostImpresionDirectaPos");
    expect(inicioHost).toBeGreaterThanOrEqual(0);
    const cuerpoHost = impresion.slice(inicioHost);
    expect(cuerpoHost).not.toContain('display: "none"');
    expect(cuerpoHost).not.toContain("display: none");
    expect(cuerpoHost).not.toContain("visibility");
    expect(cuerpoHost).toContain('left: "-10000px"');
  });

  test("el canal manual sigue intacto: ImpresionPos + window.print y armarTicketFactura compartido", () => {
    expect(impresion).toContain("window.print()");
    expect(confirmacion).toContain("setTrabajo({");
    expect(confirmacion).toContain("<ImpresionPos");
    expect(vender, "La copia directa imprime exactamente la misma representación TicketPos").toContain(
      "armarTicketFactura(venta, terminal.plantilla_ticket)",
    );
  });
});
