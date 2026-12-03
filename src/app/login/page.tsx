import Link from "next/link";

import { LoginForm, MarcaLogin } from "@/components/login-form";

export const metadata = {
  title: "Iniciar sesión · OXYMAT Ferretería ERP",
};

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
      <aside className="bg-primary/10 dark:bg-primary/15 relative hidden overflow-hidden px-12 py-10 lg:flex lg:flex-col">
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

        <div className="relative flex flex-1 items-center py-14">
          <div className="border-border/70 bg-card/55 flex max-w-[390px] flex-col gap-6 rounded-[28px] border p-8 shadow-sm backdrop-blur-sm">
            <p className="text-foreground text-xl leading-8 font-semibold tracking-[-0.02em]">
              Sistema ERP de OXYMAT Ferretería
            </p>
            <div aria-hidden="true" className="flex items-center gap-2">
              <span className="bg-primary h-1.5 w-16 rounded-full" />
              <span className="bg-primary/40 h-1.5 w-8 rounded-full" />
              <span className="bg-primary/20 h-1.5 w-4 rounded-full" />
            </div>
          </div>
        </div>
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
