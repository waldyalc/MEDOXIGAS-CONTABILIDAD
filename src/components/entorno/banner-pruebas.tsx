import { IconFlask } from "@tabler/icons-react";

export function esEntornoPruebas(valor?: string): boolean {
  return (valor ?? process.env.NEXT_PUBLIC_ENTORNO)?.trim().toLowerCase() === "pruebas";
}

export function BannerPruebas({ entorno, compacto }: { entorno?: string; compacto?: boolean }) {
  if (!esEntornoPruebas(entorno)) return null;

  return (
    <div
      role="status"
      aria-label="Entorno de pruebas"
      className="flex shrink-0 items-center justify-center gap-1.5 border-b border-amber-500/30 bg-amber-500/15 px-3 py-1 text-xs font-medium text-amber-950 dark:border-amber-500/30 dark:bg-amber-500/15 dark:text-amber-200 print:hidden"
    >
      <IconFlask size={14} stroke={1.5} aria-hidden="true" className="shrink-0" />
      <span>
        {compacto
          ? "ENTORNO DE PRUEBAS · OXYMAT-PRUEBAS (no afecta producción)"
          : "ENTORNO DE PRUEBAS · Base de datos OXYMAT-PRUEBAS (no afecta producción)"}
      </span>
    </div>
  );
}
