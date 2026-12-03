import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace: vi.fn(), refresh: vi.fn() }),
}));

const { LoginForm, MarcaLogin } = await import("./login-form");
const { default: LoginPage } = await import("../app/login/page");

function textoVisible(html: string): string {
  return html
    .replace(/<script[\s\S]*?<\/script>/g, " ")
    .replace(/<style[\s\S]*?<\/style>/g, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "");
}

describe("LoginForm", () => {
  it("mantiene el orden de referencia: Google, divisor y luego correo con contraseña", () => {
    const html = renderToStaticMarkup(<LoginForm />);
    const google = html.indexOf("Continuar con Google");
    const divisor = html.indexOf(">o<");
    const correo = html.indexOf("Correo electrónico");
    const clave = html.indexOf("Contraseña");

    expect(html).toContain("Inicia sesión");
    expect(google).toBeGreaterThan(-1);
    expect(divisor).toBeGreaterThan(google);
    expect(correo).toBeGreaterThan(divisor);
    expect(clave).toBeGreaterThan(correo);
    expect(html).toContain('method="post"');
    expect(html).toContain('type="email"');
    expect(html).toContain('type="password"');
    expect(html).toContain('aria-label="Mostrar contraseña"');
    expect(html).toContain("Iniciar sesión");
    expect(html).not.toContain("Accede al ERP");
    expect(html).not.toContain("No hay registro público");
  });

  it("limita el panel público al mensaje institucional sin revelar capacidades internas", async () => {
    const pagina = await LoginPage({ searchParams: Promise.resolve({}) });
    const html = renderToStaticMarkup(pagina);
    const texto = textoVisible(html);
    const capacidadesInternas = [
      /inventario/,
      /ventas/,
      /(?:^|[^a-z0-9])pos(?:[^a-z0-9]|$)/,
      /compras/,
      /nomina/,
      /contabilidad/,
      /dgii/,
      /reportes/,
    ];

    expect(html).toContain("Sistema ERP de OXYMAT Ferretería");
    for (const capacidad of capacidadesInternas) {
      expect(texto).not.toMatch(capacidad);
    }
    expect(texto).not.toContain("republica dominicana");
    expect(texto).not.toContain("la operacion de tu ferreteria");
  });

  it("traduce los códigos actuales error=1 y error=google", () => {
    const credenciales = renderToStaticMarkup(<LoginForm error="1" />);
    const google = renderToStaticMarkup(<LoginForm error="google" />);

    expect(credenciales).toContain("Correo o contraseña incorrectos.");
    expect(google).toContain("No se pudo entrar con Google. Tu correo debe estar registrado en el sistema.");
  });

  it("conserva el aviso de configuración sin exponer valores", () => {
    const html = renderToStaticMarkup(<LoginForm aviso="config" />);

    expect(html).toContain("Faltan NEXT_PUBLIC_SUPABASE_URL y NEXT_PUBLIC_SUPABASE_ANON_KEY.");
  });

  it("usa la marca OXYMAT con texto alternativo", () => {
    const html = renderToStaticMarkup(<MarcaLogin />);

    expect(html).toContain('alt="OXYMAT Ferretería ERP"');
    expect(html).toContain("logo-oxymat");
  });
});
