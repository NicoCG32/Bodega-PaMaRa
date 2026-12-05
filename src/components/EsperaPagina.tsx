export function EsperaPagina() {
  return (
    <div className="mx-auto w-full max-w-3xl px-6 py-16" role="status" aria-live="polite">
      <p className="font-semibold text-foreground">Preparando tu página…</p>
      <p className="mt-2 text-sm text-muted-foreground">Ya estamos cargando lo que necesitas.</p>
      <div className="mt-6 space-y-3 motion-safe:animate-pulse" aria-hidden="true">
        <div className="h-8 w-2/3 rounded-lg bg-muted" />
        <div className="h-36 rounded-2xl bg-muted" />
      </div>
    </div>
  );
}
