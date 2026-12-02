import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace: vi.fn(), refresh: vi.fn() }),
}));

const { LoginForm, MarcaLogin } = await import("./login-form");

describe("LoginForm", () => {
  it("mantiene el orden de referencia: Google, divisor y luego correo con contraseña", () => {
    const html = renderToStaticMarkup(<LoginForm />);
    const google = html.indexOf("Continuar con Google");
    const divisor = html.indexOf("o ingresa con tu correo");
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
    expect(html).toContain("No hay registro público");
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
