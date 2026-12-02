import Link from "next/link";

import { Check } from "@/components/icons";
import { LoginForm, MarcaLogin } from "@/components/login-form";

export const metadata = {
  title: "Iniciar sesión · OXYMAT Ferretería ERP",
};

const BENEFICIOS = [
  "Inventario, compras, ventas y POS en una sola operación",
  "Nómina dominicana y contabilidad integradas con partida doble",
  "Reportes operativos y fiscales para la DGII",
];

function primerParametro(valor: string | string[] | undefined): string | undefined {
  return Array.isArray(valor) ? valor[0] : valor;
}

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const error = primerParametro(params.error);
  const aviso = primerParametro(params.aviso);

  return (
    <div className="bg-background grid min-h-screen lg:grid-cols-[1fr_1.15fr]">
      <aside className="bg-primary/10 dark:bg-primary/15 relative hidden overflow-hidden px-12 py-10 lg:flex lg:flex-col lg:justify-between">
        <div
          aria-hidden="true"
          className="bg-card/60 pointer-events-none absolute -top-24 -right-24 size-72 rounded-full"
        />
        <div
          aria-hidden="true"
          className="bg-primary/15 pointer-events-none absolute -bottom-28 -left-24 size-80 rounded-full"
        />
        <div
          aria-hidden="true"
          className="border-primary/20 pointer-events-none absolute right-14 bottom-24 size-24 rounded-full border"
        />

        <Link href="/login" className="relative w-fit" aria-label="Ir al inicio de sesión de OXYMAT">
          <MarcaLogin />
        </Link>

        <div className="relative flex max-w-[440px] flex-col gap-6">
          <p className="text-primary text-[11px] font-semibold tracking-[0.18em] uppercase">
            ERP ferretero · República Dominicana
          </p>
          <h2 className="text-foreground text-[2rem] leading-[1.15] font-bold tracking-[-0.03em]">
            La operación de tu ferretería, ordenada y en línea.
          </h2>
          <p className="text-muted-foreground text-sm leading-6">
            Centraliza inventario, ventas, POS, compras, nómina y contabilidad en un solo espacio seguro, con la
            identidad de OXYMAT.
          </p>
          <ul className="flex flex-col gap-2.5">
            {BENEFICIOS.map((beneficio) => (
              <li key={beneficio} className="text-foreground/85 flex items-start gap-2 text-sm">
                <span className="bg-primary text-primary-foreground mt-0.5 flex size-4 shrink-0 items-center justify-center rounded-full">
                  <Check className="size-3" />
                </span>
                {beneficio}
              </li>
            ))}
          </ul>
        </div>

        <p className="text-muted-foreground relative text-xs">OXYMAT, SRL · ERP ferretero dominicano</p>
      </aside>

      <main className="flex min-h-screen flex-col items-center justify-center px-4 py-10 sm:px-8">
        <div className="w-full max-w-[410px]">
          <div className="mb-8 lg:hidden">
            <MarcaLogin />
          </div>
          <LoginForm key={`${error ?? ""}:${aviso ?? ""}`} error={error} aviso={aviso} />
        </div>
      </main>
    </div>
  );
}
