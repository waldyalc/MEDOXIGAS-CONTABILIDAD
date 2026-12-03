import { expect, test } from "@playwright/test";

import { email, entrar, escucharErrores, LENTO, password } from "./ayudantes";

type VentanaConContadorImpresion = Window & { __impresionesTicket?: number };

function contadorImpresiones(): number {
  return (window as VentanaConContadorImpresion).__impresionesTicket ?? 0;
}

test.describe("ticket térmico desde Facturación", () => {
  test.skip(!email || !password, "falta E2E_EMAIL o E2E_PASSWORD");

  test("el botón Ticket monta TicketPos por ImpresionPos sin errores RSC ni autoprint", async ({ page }) => {
    test.setTimeout(120_000);
    const errores = escucharErrores(page);

    await page.addInitScript(() => {
      const win = window as VentanaConContadorImpresion;
      win.__impresionesTicket = 0;
      win.print = () => {
        win.__impresionesTicket = (win.__impresionesTicket ?? 0) + 1;
      };
    });

    await entrar(page, "El usuario de E2E no tiene perfil en la base de pruebas; no puede abrir facturas.");
    await page.goto("/dashboard/facturacion", { timeout: LENTO });

    const enlaceFactura = page.locator('tbody tr td:first-child a[href^="/dashboard/facturacion/"]').first();
    await expect(enlaceFactura, "la base de pruebas no tiene una factura existente para esta lectura").toBeVisible({
      timeout: LENTO,
    });
    const ncf = (await enlaceFactura.textContent())?.trim();
    if (!ncf) throw new Error("No se pudo leer el NCF de la primera factura de pruebas.");

    await enlaceFactura.click();
    await page.waitForURL(/\/dashboard\/facturacion\/[0-9a-f-]{36}/, { timeout: LENTO });

    const botonTicket = page.getByRole("button", { name: "Imprimir ticket de 80 mm" });
    await expect(botonTicket).toBeVisible({ timeout: LENTO });
    expect(await page.evaluate(contadorImpresiones), "el ticket ERP no debe imprimirse solo al abrir la factura").toBe(
      0,
    );

    await botonTicket.click();

    const ticket = page.locator('[data-print-root][data-print-pos="ticket-80"] .ticket-pos');
    await expect(ticket, "TicketPos no llegó al portal de ImpresionPos").toBeAttached({ timeout: 5_000 });
    await expect(ticket).toContainText(ncf);
    await expect(ticket).toContainText("Total");
    await expect.poll(async () => page.evaluate(contadorImpresiones), { timeout: 5_000 }).toBe(1);
    expect(errores, "la consola del navegador registró errores durante la impresión del ticket ERP").toEqual([]);
  });
});
