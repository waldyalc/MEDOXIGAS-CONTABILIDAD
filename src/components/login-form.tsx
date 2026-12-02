"use client";

import { useState } from "react";

import Image from "next/image";
import { useRouter } from "next/navigation";

import { zodResolver } from "@hookform/resolvers/zod";
import { cn } from "cn";
import { useForm } from "react-hook-form";
import { z } from "zod";

import { CircleAlert, Eye, Loader2 } from "@/components/icons";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { createClient } from "@/lib/supabase/client";

const MENSAJE_CONFIG = "Faltan NEXT_PUBLIC_SUPABASE_URL y NEXT_PUBLIC_SUPABASE_ANON_KEY.";

const MENSAJES_CODIGO: Record<string, string> = {
  "1": "Correo o contraseña incorrectos.",
  google: "No se pudo entrar con Google. Tu correo debe estar registrado en el sistema.",
  auth: "No pudimos completar el inicio de sesión. Inténtalo de nuevo.",
};

const esquema = z.object({
  email: z.string().trim().min(1, "Ingresa tu correo.").email("Ingresa un correo válido."),
  password: z.string().min(1, "Ingresa tu contraseña."),
});

type Formulario = z.infer<typeof esquema>;

function mensajeInicial(error?: string, aviso?: string): string | null {
  if (aviso === "config") return MENSAJE_CONFIG;
  if (!error) return null;
  return MENSAJES_CODIGO[error] ?? "No pudimos completar el inicio de sesión. Inténtalo de nuevo.";
}

function mensajeDeError(mensaje: string): string {
  const normalizado = mensaje.toLowerCase();

  if (normalizado.includes("invalid login credentials")) {
    return "Correo o contraseña incorrectos.";
  }
  if (normalizado.includes("email not confirmed")) {
    return "Tu correo aún no está confirmado. Contacta al administrador.";
  }
  if (normalizado.includes("rate limit") || normalizado.includes("too many requests")) {
    return "Demasiados intentos. Espera un momento e inténtalo de nuevo.";
  }
  if (normalizado.includes("network") || normalizado.includes("failed to fetch")) {
    return "No pudimos conectar con el servidor. Revisa tu conexión.";
  }

  return "No pudimos iniciar sesión. Inténtalo de nuevo.";
}

function crearClienteSupabase() {
  try {
    return createClient();
  } catch {
    return null;
  }
}

function IconoGoogle() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className="size-4">
      <path
        fill="#4285F4"
        d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47a5.54 5.54 0 0 1-2.4 3.63v3h3.86c2.26-2.09 3.56-5.17 3.56-8.87Z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96H1.29v3.09A12 12 0 0 0 12 24Z"
      />
      <path fill="#FBBC05" d="M5.27 14.29a7.2 7.2 0 0 1 0-4.58V6.62H1.29a12 12 0 0 0 0 10.76l3.98-3.09Z" />
      <path
        fill="#EA4335"
        d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0A12 12 0 0 0 1.29 6.62l3.98 3.09C6.22 6.86 8.87 4.75 12 4.75Z"
      />
    </svg>
  );
}

export function MarcaLogin({ className }: { className?: string }) {
  const [logoFallo, setLogoFallo] = useState(false);

  if (logoFallo) {
    return (
      <span className={cn("flex w-fit items-center gap-2.5", className)}>
        <span className="bg-primary text-primary-foreground flex size-10 items-center justify-center rounded-[12px] text-lg font-bold shadow-sm">
          O
        </span>
        <span className="text-foreground text-lg font-bold tracking-[-0.03em]">OXYMAT Ferretería ERP</span>
      </span>
    );
  }

  return (
    <span className={cn("inline-flex w-fit items-center", className)}>
      <span className="rounded-[14px] bg-white px-3 py-2 shadow-sm ring-1 ring-black/5">
        <Image
          src="/marca/logo-oxymat.png"
          alt="OXYMAT Ferretería ERP"
          width={235}
          height={70}
          priority
          className="h-10 w-auto"
          onError={() => setLogoFallo(true)}
        />
      </span>
    </span>
  );
}

export interface LoginFormProps {
  error?: string;
  aviso?: string;
}

export function LoginForm({ error, aviso }: LoginFormProps) {
  const router = useRouter();
  const [errorGeneral, setErrorGeneral] = useState<string | null>(() => mensajeInicial(error, aviso));
  const [verPassword, setVerPassword] = useState(false);
  const [cargando, setCargando] = useState(false);
  const [cargandoGoogle, setCargandoGoogle] = useState(false);

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<Formulario>({
    resolver: zodResolver(esquema),
    defaultValues: { email: "", password: "" },
  });

  async function alEnviar(datos: Formulario) {
    setErrorGeneral(null);
    setCargando(true);

    const supabase = crearClienteSupabase();
    if (!supabase) {
      setErrorGeneral(MENSAJE_CONFIG);
      setCargando(false);
      return;
    }

    try {
      const { error: errorAuth } = await supabase.auth.signInWithPassword({
        email: datos.email.trim(),
        password: datos.password,
      });

      if (errorAuth) {
        setErrorGeneral(mensajeDeError(errorAuth.message));
        setCargando(false);
        return;
      }
    } catch {
      setErrorGeneral("No pudimos conectar con el servidor. Revisa tu conexión.");
      setCargando(false);
      return;
    }

    router.replace("/dashboard");
    router.refresh();
  }

  async function continuarConGoogle() {
    setErrorGeneral(null);
    setCargandoGoogle(true);

    const supabase = crearClienteSupabase();
    if (!supabase) {
      setErrorGeneral(MENSAJE_CONFIG);
      setCargandoGoogle(false);
      return;
    }

    try {
      const { error: errorAuth } = await supabase.auth.signInWithOAuth({
        provider: "google",
        options: { redirectTo: `${window.location.origin}/auth/callback` },
      });

      if (errorAuth) {
        setErrorGeneral("No pudimos abrir el ingreso con Google. Inténtalo de nuevo.");
        setCargandoGoogle(false);
      }
    } catch {
      setErrorGeneral("No pudimos abrir el ingreso con Google. Inténtalo de nuevo.");
      setCargandoGoogle(false);
    }
  }

  const ocupado = cargando || cargandoGoogle;

  return (
    <section className="flex flex-col gap-6">
      <header className="flex flex-col gap-1.5">
        <h1 className="text-foreground text-2xl font-bold tracking-[-0.03em]">Inicia sesión</h1>
        <p className="text-muted-foreground text-sm">Accede al ERP de OXYMAT con tu cuenta autorizada.</p>
      </header>

      {errorGeneral ? (
        <div
          role="alert"
          className="border-destructive/20 bg-destructive/5 text-destructive flex items-start gap-2 rounded-[10px] border px-3 py-2.5 text-sm"
        >
          <CircleAlert className="mt-0.5 size-4 shrink-0" />
          <p>{errorGeneral}</p>
        </div>
      ) : null}

      <Button
        type="button"
        variant="outline"
        size="lg"
        className="border-border bg-card text-foreground h-10 w-full justify-center gap-2.5"
        disabled={ocupado}
        onClick={continuarConGoogle}
      >
        {cargandoGoogle ? <Loader2 className="size-4 animate-spin" /> : <IconoGoogle />}
        Continuar con Google
      </Button>

      <div className="flex items-center gap-3">
        <span className="bg-border h-px flex-1" />
        <span className="text-muted-foreground text-xs">o ingresa con tu correo</span>
        <span className="bg-border h-px flex-1" />
      </div>

      <form className="flex flex-col gap-4" method="post" onSubmit={handleSubmit(alEnviar)} noValidate>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="login-email">Correo electrónico</Label>
          <Input
            id="login-email"
            type="email"
            inputMode="email"
            autoComplete="email"
            placeholder="nombre@empresa.com"
            className="h-10"
            aria-invalid={Boolean(errors.email)}
            aria-describedby={errors.email ? "login-email-error" : undefined}
            {...register("email")}
          />
          {errors.email ? (
            <p id="login-email-error" className="text-destructive text-xs">
              {errors.email.message}
            </p>
          ) : null}
        </div>

        <div className="flex flex-col gap-1.5">
          <Label htmlFor="login-password">Contraseña</Label>
          <div className="relative">
            <Input
              id="login-password"
              type={verPassword ? "text" : "password"}
              autoComplete="current-password"
              placeholder="••••••••••••"
              className="h-10 pr-10"
              aria-invalid={Boolean(errors.password)}
              aria-describedby={errors.password ? "login-password-error" : undefined}
              {...register("password")}
            />
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              className="text-muted-foreground absolute top-1/2 right-1 -translate-y-1/2"
              aria-label={verPassword ? "Ocultar contraseña" : "Mostrar contraseña"}
              onClick={() => setVerPassword((valor) => !valor)}
            >
              <span className="relative inline-flex size-4 items-center justify-center">
                <Eye className="size-4" />
                {verPassword ? (
                  <span
                    aria-hidden="true"
                    className="absolute top-1/2 left-1/2 h-[1.5px] w-4 -translate-x-1/2 -translate-y-1/2 rotate-45 rounded-full bg-current"
                  />
                ) : null}
              </span>
            </Button>
          </div>
          {errors.password ? (
            <p id="login-password-error" className="text-destructive text-xs">
              {errors.password.message}
            </p>
          ) : null}
        </div>

        <Button type="submit" size="lg" className="h-10 w-full" disabled={ocupado}>
          {cargando ? (
            <>
              <Loader2 className="size-4 animate-spin" />
              Ingresando…
            </>
          ) : (
            "Iniciar sesión"
          )}
        </Button>
      </form>

      <p className="text-muted-foreground text-center text-xs leading-5">
        ¿No tienes acceso? El administrador de OXYMAT crea las cuentas. No hay registro público.
      </p>
    </section>
  );
}
