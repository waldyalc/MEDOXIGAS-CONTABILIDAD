import { cn } from "cn";

import { entrar, entrarConGoogle } from "@/app/login/actions";
import { CircleAlert } from "@/components/icons";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Field, FieldGroup, FieldLabel, FieldSeparator } from "@/components/ui/field";
import { Input } from "@/components/ui/input";

function MensajeError({ children }: { children: React.ReactNode }) {
  return (
    <p className="text-destructive flex items-center gap-2 text-sm">
      <CircleAlert className="size-4 shrink-0" />
      {children}
    </p>
  );
}

export function LoginForm({
  className,
  error,
  aviso,
  ...props
}: React.ComponentProps<"div"> & { error?: string; aviso?: string }) {
  const credenciales = error === "1";
  const google = error === "google";
  const faltaConfig = aviso === "config";

  return (
    <div className={cn("flex flex-col gap-6", className)} {...props}>
      <Card className="overflow-hidden p-0">
        <CardContent className="grid p-0 md:grid-cols-2">
          <div className="flex flex-col gap-6 p-6 md:p-8">
            <div className="flex flex-col items-center gap-2 text-center">
              {/* biome-ignore lint/performance/noImgElement: logo configurable de la empresa */}
              <img
                src="/marca/logo-oxymat.png"
                alt="OXYMAT, SRL"
                className="h-14 w-auto max-w-[180px] rounded bg-white object-contain p-1"
              />
              <h1 className="text-2xl font-bold">Bienvenido</h1>
              <p className="text-muted-foreground text-balance">Entra a OXYMAT Ferretería</p>
            </div>
            <form action={entrar}>
              <FieldGroup>
                {faltaConfig ? (
                  <MensajeError>Faltan NEXT_PUBLIC_SUPABASE_URL y NEXT_PUBLIC_SUPABASE_ANON_KEY.</MensajeError>
                ) : null}
                {credenciales ? <MensajeError>Correo o contraseña incorrectos.</MensajeError> : null}
                <Field>
                  <FieldLabel htmlFor="email">Correo</FieldLabel>
                  <Input
                    id="email"
                    name="email"
                    type="email"
                    autoComplete="email"
                    placeholder="tucorreo@ejemplo.com"
                    required
                  />
                </Field>
                <Field>
                  <FieldLabel htmlFor="password">Contraseña</FieldLabel>
                  <Input
                    id="password"
                    name="password"
                    type="password"
                    autoComplete="current-password"
                    placeholder="••••••••"
                    required
                  />
                </Field>
                <Field>
                  <Button type="submit" className="w-full">
                    Entrar
                  </Button>
                </Field>
              </FieldGroup>
            </form>
            <FieldSeparator className="*:data-[slot=field-separator-content]:bg-card">O continúa con</FieldSeparator>
            <form action={entrarConGoogle} className="flex flex-col gap-4">
              {google ? (
                <MensajeError>
                  No se pudo entrar con Google. Tu correo debe estar registrado en el sistema.
                </MensajeError>
              ) : null}
              <Button type="submit" variant="outline" className="w-full">
                <svg aria-hidden="true" viewBox="0 0 24 24">
                  <path
                    fill="#4285F4"
                    d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                  />
                  <path
                    fill="#34A853"
                    d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                  />
                  <path
                    fill="#FBBC05"
                    d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
                  />
                  <path
                    fill="#EA4335"
                    d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
                  />
                </svg>
                Entrar con Google
              </Button>
            </form>
          </div>
          <div className="bg-muted hidden flex-col justify-center gap-2 p-8 md:flex">
            <p className="text-2xl font-semibold tracking-tight">OXYMAT Ferretería</p>
            <p className="text-muted-foreground text-sm text-balance">
              Inventario, compras, ventas, POS, nómina y contabilidad para OXYMAT, SRL.
            </p>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
