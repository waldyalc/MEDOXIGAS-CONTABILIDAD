<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

# AGENTS.md — OXYMAT Ferretería ERP

Sistema **ERP completo** (inventario, compras, ventas, POS, nómina RD y contabilidad) propio de **OXYMAT, SRL** y **MEDOXIGAS ALC, SRL**, República Dominicana. Dueño: Waldy Alcántara.

- **Historia y rumbo del proyecto (leer siempre):** este repositorio **antes se llamaba `MEDOXIGAS-CONTABILIDAD`**. El 01-12-2026 Waldy decidió renombrarlo a **`OXYMAT-FERRETERIA-ERP`** porque dejó de ser solo contabilidad y tomó rumbo de **ERP completo** (conservando todo el código, migraciones e historial; el respaldo privado íntegro quedó en `waldyalc/MEDOXIGAS-CONTABILIDAD-BACKUP`). Algunos identificadores heredados siguen con el nombre viejo a propósito para no romper producción: el proyecto Supabase de producción (`ljfdhrnvlsfaweuvnqxz`), el servicio `medoxigas-preview.service` y el alias `medoxigas-contabilidad.vercel.app` (dominio principal `https://ferreteria.medoxigas.com`). **No los renombres sin orden explícita de Waldy.**
- **Diseño (ley):** **copia exacta de Alegra** (`docs/alegra/ALEGRA.md`, `docs/DESIGN.md`, `docs/plantilla-diseno.md`) en estructura, ritmo y comportamiento — pero **sin copiar el verde teal ni la marca de Alegra**: todo acento sale del color global de marca (`--brand-primary: #ee6c22` en `src/lib/marca.ts` / `globals.css`; `--pos-*` derivados en POS; iconos Tabler; logo siempre OXYMAT desde `empresa.logo_url` con fallback `/marca/logo-oxymat.png`, nunca «Medoxigas» en la UI). Exports crudos SingleFile viven **fuera del repo** en `/root/alegra-refs/` (nunca se commitean).
- **Stack:** Next.js 16, React 19, Supabase (`@supabase/ssr`), shadcn/ui + Base UI + Tailwind 4, Biome, Vitest, Playwright, pnpm, Vercel.
- **Bases de datos Supabase (modelo obligatorio de dos entornos):** existen **dos proyectos separados** y no se mezclan. Roles en `perfiles`: `admin`, `contador`, `lector`. Fiscal RD: DGII (e-CF / NCF, 606, 607, 608).
  - **Pruebas / desarrollo (`develop`, preview VPS, local y worktrees):** proyecto **`OXYMAT-PRUEBAS`** (`xjwxnuwrjwymufvijbeg`, `us-east-1`, organización `Nexo Contable` — autorizado explícitamente por Waldy el 02-12-2026). Credenciales CLI: `/root/.supabase-pruebas.env` (`chmod 600`, fuera de Git). La app del preview está conectada con `NEXT_PUBLIC_ENTORNO=pruebas` para mostrar la franja visual.
  - **Producción (`main`, Vercel `https://ferreteria.medoxigas.com`):** proyecto **`MEDOXIGAS-CONTABILIDAD`** (`ljfdhrnvlsfaweuvnqxz`, `ca-central-1`, nombre heredado del proyecto de producción de OXYMAT Ferretería ERP). Credenciales CLI: `/root/.supabase.env` (`chmod 600`, fuera de Git).
  - **Regla obligatoria de Waldy:** TODOS los cambios, pruebas manuales, facturas de prueba, POS, capturas y migraciones en desarrollo (`develop`) se ejecutan contra **`OXYMAT-PRUEBAS` (`xjwxnuwrjwymufvijbeg`)**. Producción (`ljfdhrnvlsfaweuvnqxz`) **NO se toca durante desarrollo**: solo recibe cambios y migraciones cuando se delega/aprueba el pase a **`main`** (tras auditoría pre-`main` con Gemini 4 Neon High + OK explícito de Waldy).
  - **Acceso Supabase CLI en el VPS (OBLIGATORIO — aplica a Orquestador y a todos los Subagentes/Ejecutores):**
    - El VPS **ya tiene acceso a Supabase CLI** mediante `/root/.supabase-pruebas.env` para pruebas y `/root/.supabase.env` para producción (`set -a && . <archivo> && set +a` según el entorno autorizado).
    - **PROHIBIDO** pedirle un token de Supabase a Waldy ni abrirle tarjetas/pestañas de secreto (`request_secret`) para Supabase: ningún agente (ni Orquestador ni Ejecutor) debe volver a preguntar por tokens cuando ambos archivos ya viven en `/root/`. Si alguna vez devuelven `401`, solo indícalo en texto plano para que Waldy actualice el archivo correspondiente en el servidor. Jamás imprimas su valor.
    - **Aislamiento de Nexo Contable:** aunque `OXYMAT-PRUEBAS` (`xjwxnuwrjwymufvijbeg`) vive en la organización `Nexo Contable` por autorización de Waldy, el proyecto **`Nexo Contable` (`qadkuyyysjwtbxbzgimn`) jamás se toca** y `/root/NEXO-CONTABLE/.env.local` sigue prohibido para OXYMAT salvo orden explícita de Waldy.
- **Repo y ramas:** `waldyalc/OXYMAT-FERRETERIA-ERP` (respaldo histórico en `waldyalc/MEDOXIGAS-CONTABILIDAD-BACKUP`).
  - `main` → producción en Vercel (`https://ferreteria.medoxigas.com` / `https://medoxigas-contabilidad.vercel.app`). **Nada entra a `main` sin OK de Waldy + auditoría pre-`main`.**
  - `develop` → rama consolidada del **único preview oficial del VPS**: `https://medoxigas-agentes.tail25e53a.ts.net` (`medoxigas-preview.service`, puerto `3010`, carpeta `/root/OXYMAT-FERRETERIA-ERP`).

---

## Rol según cómo fuiste invocado (agnóstico de modelo)

Estas reglas aplican por igual sin importar qué IA esté corriendo (Gemini 4 Neon, Claude Fable 5.2, Claude Opus 5.5, SWE-2.1, DeepSeek, Codex, OpenCode, etc.).

### 1. Sesión principal (Orquestador / Tech Lead)
Si hablas **directamente con Waldy** en el hilo principal:
- **Aislamiento obligatorio anti-colisiones (regla dura de Waldy, 03-12-2026):** el proyecto en T3 Code usa `defaultThreadEnvMode: "worktree"`. **Ningún hilo que vaya a editar código directo (sin delegar)** puede trabajar en el checkout raíz `/root/OXYMAT-FERRETERIA-ERP` (`develop`): si arrancas en la raíz (`worktreePath: null`) y vas a modificar archivos directamente, muévete primero a tu propio worktree/rama con `t3_worktree_handoff` antes de editar. El checkout raíz `/root/OXYMAT-FERRETERIA-ERP` queda reservado exclusivamente para integrar ramas ya verificadas en `develop`, construir el preview (`medoxigas-preview`) y correr auditorías de solo lectura.
- Lee **`docs/ORQUESTADOR.md`** (tu playbook obligatorio: **Olas de máx. 3–4 agentes + Cola automática + Gate de Verifier**).
- Casting por defecto (Waldy, 27-11-2026):
  - **Workers (implementación en worktree):** `SWE-2.1 Max` (`acpRegistry_devin` / `swe-2-1-medium`, `{ "thought_level": "max" }`).
  - **Verifier de ola (solo lectura, contexto fresco antes de integrar):** `SWE-2.1 Max` (`role: "review"`).
  - **Auditor pre-`main` (solo lectura, antes de pedir merge a `main`):** `Gemini 4 Neon High` (`antigravity` / `gemini-4-neon`, `{ "thought_level": "high" }`, `role: "review"`).
- Nunca hagas `git merge` ciego: toda rama pasa primero por `.agents/agents/verifier.md` (`[accepted]`).
- Waldy aprueba todo lo irreversible: deploy/`main`, migraciones que borran o cambian datos, borrar datos reales y planes pagos.

### 2. Subagente / tarea delegada (Ejecutor o Verificador)
Si llegaste por un brief de `delegate_task`:
- **No leas `docs/ORQUESTADOR.md`** ni lances subagentes.
- Ejecuta solo tu brief en tu worktree sobre los archivos de tu lista cerrada de ownership.
- Verifica con `pnpm typecheck`, `pnpm check` y `pnpm test` (y `scripts/pgtap-local.sh` si hay SQL).
- **Prueba visual SIEMPRE (regla de Waldy):** si tocaste UI/diseño y el brief lo pide, entrega capturas claro/oscuro/móvil tomadas con `pnpm captura` (ZZTEST, sin imprimir claves ni commitear `.env*`). Sin evidencia, no está terminado.
- Haz commits chicos en tu rama. **No hagas push ni merge a `main`** salvo orden explícita.

---

## Comandos (verificados)

| Acción | Comando |
| --- | --- |
| Instalar (hooks) | `pnpm install` |
| Desarrollo | `pnpm dev` → `http://localhost:3000` (en worktree usa puerto `3011+`) |
| Tipos | `pnpm typecheck` |
| Formato + lint | `pnpm check` (`pnpm check:fix`) |
| Tests unitarios | `pnpm test` |
| Ticket 80 mm (PDF) | `pnpm test:pdf` (Chromium + Poppler; fuera de `pnpm test`) |
| Humo E2E | `pnpm test:e2e` |
| Build prod | `pnpm build` |
| Tipos Supabase | `pnpm db:types` (tras cada migración) |
| pgTAP local | `bash scripts/pgtap-local.sh` (Postgres local del VPS; **nunca** contra producción) |
| Re-clonar producción → pruebas | `node scripts/clonar-prod-a-pruebas.mjs --confirm` (destructivo solo en `OXYMAT-PRUEBAS`; producción se lee en modo solo lectura) |
| Capturas UI | `pnpm captura --ruta /pos --salida /root/referencias/capturas-terminadas/<fecha>-<tema> [--base http://localhost:3010]` |

## Skills y subagentes

- **Skills globales del VPS** (`/root/.agents/skills/`, enlazadas en `~/.claude/skills`, `~/.gemini/skills`, `~/.config/opencode/skills`):
  - `gemini-research` — **cuando tengas dudas técnicas, normativas (DGII), de librerías, PDFs o capturas, investiga con `gemini-api` en vez de adivinar.**
  - `flujo-git` — worktrees, commits chicos y reporte al Orquestador sin tocar `main`.
  - `probar-cambios` — `pnpm typecheck`, `pnpm check`, `pnpm test`, `pnpm build` y husky (nunca `--no-verify`).
  - `biome` — convertir cada corrección de Waldy en un candado automático.
  - `pedir-ayuda` — parar y preguntar tras 2 intentos fallidos en vez de inventar atajos.
- **Skills propias del proyecto** (`.agents/skills/`, enlazadas en `.opencode/skills` y `.claude/skills`):
  - `clonar-diseno-pdf` — replicar PDFs de referencia con HTML/CSS + Playwright y verificación visual (`pdf-to-img`).
  - `diseno-ui` — shadcn (`InputGroup`, `Select`, `DatePicker`), color global Medoxigas y copia exacta de Alegra.
  - `motor-contable` — doble partida, cuentas por defecto e invariantes.
  - `supabase-migraciones` — migraciones aditivas, timestamp UTC real, RLS y pgTAP.
  - `ticket-80mm` — medidas exactas pt/mm y carril `pnpm test:pdf`.
- **Skills vendorizadas de Anthropic** (`.agents/skills/`, licencia Apache-2.0 en cada `LICENSE.txt`, origen `github.com/anthropics/skills`):
  - `pdf` — leer/crear/validar PDFs: `pdftotext -bbox-layout` (coordenadas exactas), `qpdf --check`, `pdftoppm`+scan QR, pdfplumber/pypdf/reportlab.
  - `docx` — documentos Word (.docx/.dotx) con validación OOXML.
  - `xlsx` — hojas de cálculo (.xlsx/.csv) con `recalc.py` y validación OOXML.
- **Subagentes reutilizables** (`.agents/agents/` y `/root/.agents/agents/`): `verifier.md` (solo lectura) y `planner.md` (solo lectura).

### Uso obligatorio de `gemini-api` ante dudas externas
Tienes `gemini-api` instalado en `/usr/local/bin/gemini-api` (autenticado por API Key, modelo por defecto **`gemini-3.1-flash-lite`**). Cuando necesites investigar cualquier información externa (DGII, docs recientes de Next.js/React/librerías, PDFs o comparar capturas Alegra vs Medoxigas), úsalo desde la terminal:
- Consulta rápida: `gemini-api generate -m gemini-3.1-flash-lite "<pregunta>" --stream=false`
- Analizar PDFs / capturas: `gemini-api analyze -m gemini-3.1-flash-lite -i ref.png -i actual.png "<pregunta>"`
- Inspecciona `--help` / `--dry-run` antes de llamadas complejas. Nunca imprimas ni commitees `GEMINI_API_KEY`.

---

## Estructura y Ownership

- Rutas ERP: `src/app/(main)/dashboard/<modulo>/page.tsx` (Server Component chico) + `_components/` + `src/lib/<modulo>/`.
- POS: `src/app/(pos)/pos/` (shell propio con `menu-pos.tsx`, 5 rutas).
- Menú lateral: `src/navigation/sidebar/sidebar-items.ts`. Auth/proxy: `src/proxy.ts` + `src/lib/supabase/`. Backend/RLS: `supabase/AGENTS.md`.
- **Archivos compartidos de alto riesgo** (nunca dos workers a la vez): `package.json`, `pnpm-lock.yaml`, `AGENTS.md`, `src/app/globals.css`, `src/components/listas/tabla-lista.tsx`, `src/navigation/sidebar/sidebar-items.ts`, `src/lib/supabase/types.ts`.
- **Generados (no editar a mano):** `src/lib/supabase/types.ts` (`pnpm db:types`), `pnpm-lock.yaml`, `.next/`, `next-env.d.ts`.

## Calidad de código y Candados

- TS estricto (`noUncheckedIndexedAccess`). Biome: sin `any` (salvo `src/components/ui`), sin `!`, sin `@ts-ignore`, sin `console` salvo `error`/`warn` (`src/scripts/` exento). Toda supresión lleva motivo en el mismo comentario.
- Dinero: nunca flotante guardado (`numeric(14,2)` en BD; centavos en TS; cálculos de ITBIS y totales en servidor).
- Listas desplegables: `Select`/`SelectCampo`/`Combobox` (prohibido `<select>`/`NativeSelect` fuera de `components/ui`). Fechas: `DatePicker`/`DatePickerCampo` (prohibido `<input type="date">`).
- `supabase.rpc("nombre", args)` siempre directo (nunca extraerlo a variable ni castear con `as`).
- Sin nuevas dependencias en `package.json` sin justificación y aprobación explícita.
- Cada corrección de Waldy se vuelve candado (test o regla Biome). Catálogo completo en **`docs/candados.md`**.

### Estado de Facturación Electrónica (e-CF — candado obligatorio)

- **La facturación electrónica e-CF NO está en uso actualmente.** El proceso de OXYMAT SRL (`131488791`) quedó cerrado en pausa deliberada tras aprobar los Pasos 1–12 de `CerteCF`; la operación fiscal real sigue en Alegra. Ver `docs/bitacora-ecf-dgii.md`.
- La UI (`/dashboard/configuracion/facturacion-electronica`, `/dashboard/compras/recepcion-ecf` y las tarjetas e-CF en Facturación) se mantiene **visible a propósito** para revisión de Waldy, pero en modo solo consulta: no implica que el módulo esté operativo ni autorizado.
- El envío saliente está bloqueado en duro por servidor salvo `ECF_EMISION_HABILITADA=ACTIVA` (apagada/ausente por defecto) y por el candado `src/lib/ecf/candado-emision.test.ts`.
- Ningún agente puede activar, probar, habilitar ni reconectar e-CF salvo orden explícita de Waldy. La prohibición exacta también está en la sección **Never** y en `docs/candados.md`.

## Preview único en el VPS (`develop`)

- Enlace permanente único para Waldy: **https://medoxigas-agentes.tail25e53a.ts.net** (Tailscale, servicio `medoxigas-preview.service`, puerto `3010`, lectura con usuarios ZZTEST de `.env.pruebas`).
- El preview, el desarrollo local y los worktrees apuntan a **`OXYMAT-PRUEBAS` (`xjwxnuwrjwymufvijbeg`)**, nunca a producción. Para refrescar ese entorno desde producción se usa `node scripts/clonar-prod-a-pruebas.mjs --confirm`, que lee producción en modo solo lectura y escribe únicamente en el proyecto de pruebas.
- Flujo tras integrar una ola en `develop`: `pnpm build` → `systemctl restart medoxigas-preview` → verificar HTTP 200 → tomar capturas en `/root/referencias/capturas-terminadas/`.
- Nunca levantes dev servers en el puerto `3010` ni mates `medoxigas-preview.service`. Puertos `3011+` son solo internos de worktrees y nunca se le pasan a Waldy.

## Done means (criterio de terminado)

- `pnpm typecheck`, `pnpm check` y `pnpm test` en verde (y `scripts/pgtap-local.sh` si tocó SQL).
- Diff limpio, solo archivos de ownership, sin dependencias no aprobadas.
- Capturas entregadas en `/root/referencias/capturas-terminadas/` si hubo cambio de UI.
- Toda afirmación en el reporte respaldada por comando real o `ruta:línea`; lo no comprobado se declara `not measured`.
- Al cerrar bloque: actualizar **`HANDOFF.md`** (compacto; el histórico vive en `docs/handoff-archivo/`).

## Never

- `service_role` en cliente/scripts/prompts; apagar RLS; editar migraciones aplicadas; correr `supabase test` contra producción (`ljfdhrnvlsfaweuvnqxz`) ni contra el proyecto remoto de pruebas (`xjwxnuwrjwymufvijbeg`).
- Commitear `.env*`, claves, tokens (`/root/.supabase.env`, `/root/.supabase-pruebas.env`) o exports crudos de Alegra (`/root/alegra-refs/`).
- Pedirle un token de Supabase a Waldy o abrir tarjetas `request_secret` para Supabase (el acceso CLI vive en `/root/.supabase-pruebas.env` para pruebas y `/root/.supabase.env` para producción), ni usar el token/proyecto de `/root/NEXO-CONTABLE/.env.local` o `qadkuyyysjwtbxbzgimn` salvo orden explícita de Waldy.
- Apuntar `develop`, el preview del VPS, el desarrollo local o los worktrees a producción (`ljfdhrnvlsfaweuvnqxz`); todo ese trabajo va contra `OXYMAT-PRUEBAS` (`xjwxnuwrjwymufvijbeg`). Producción solo se modifica al delegar/aprobar el pase a `main` con auditoría pre-`main` + OK explícito de Waldy.
- Usar `--no-verify`, `--force`, push/merge a `main` sin OK de Waldy, ni usar el logo/marca/teal de Alegra.
- Habilitar `ECF_EMISION_HABILITADA`, poner `ecf_config.activo = true`, disparar envíos o runners contra `TesteCF`/`CerteCF`/`eCF`, reconectar la emisión automática al guardar factura, completar Pasos 13–15 DGII ni relajar `src/lib/ecf/candado-emision.test.ts` **sin orden explícita de Waldy**.
- Escribir en WhatsApp ni contactar a terceros.
