"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { usePathname, useRouter } from "next/navigation";
import { Loader2, Search, X } from "lucide-react";
import { Input } from "@/components/ui/input";

/**
 * Search box for the admin product list. Typing updates `?q=` (keeping the
 * current shelf filter) after a short pause, and the server page filters.
 * Enter on a barcode scanner works too: it searches right away.
 */
export function ProductSearch({
  defaultValue,
  secao,
  resultCount,
}: {
  defaultValue: string;
  secao: string | null;
  resultCount: number;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const [value, setValue] = useState(defaultValue);
  const [pending, startTransition] = useTransition();
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  function go(term: string) {
    if (timer.current) clearTimeout(timer.current);
    const params = new URLSearchParams();
    if (secao) params.set("secao", secao);
    const trimmed = term.trim();
    if (trimmed) params.set("q", trimmed);
    const qs = params.toString();
    startTransition(() => {
      router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
    });
  }

  function onChange(next: string) {
    setValue(next);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => go(next), 300);
  }

  useEffect(() => () => {
    if (timer.current) clearTimeout(timer.current);
  }, []);

  // "/" focuses the search from anywhere on the page.
  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      const target = event.target as HTMLElement | null;
      const typing =
        target?.tagName === "INPUT" || target?.tagName === "TEXTAREA" || target?.isContentEditable;
      if (event.key === "/" && !typing) {
        event.preventDefault();
        inputRef.current?.focus();
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const active = defaultValue.trim().length > 0;

  return (
    <div className="mb-5">
      <form
        role="search"
        onSubmit={(event) => {
          event.preventDefault();
          go(value);
        }}
        className="relative max-w-xl"
      >
        <Search
          className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-ink-muted"
          aria-hidden="true"
        />
        <Input
          ref={inputRef}
          type="search"
          value={value}
          onChange={(event) => onChange(event.target.value)}
          placeholder="Buscar produto por nome, marca, categoria ou código…"
          aria-label="Buscar produto"
          autoComplete="off"
          className="h-11 pr-10 pl-9 text-sm [&::-webkit-search-cancel-button]:hidden"
        />
        {pending ? (
          <Loader2
            className="absolute top-1/2 right-3 size-4 -translate-y-1/2 animate-spin text-ink-muted"
            aria-hidden="true"
          />
        ) : value ? (
          <button
            type="button"
            onClick={() => {
              setValue("");
              go("");
              inputRef.current?.focus();
            }}
            aria-label="Limpar busca"
            className="absolute top-1/2 right-2 -translate-y-1/2 rounded p-1 text-ink-muted hover:text-fg"
          >
            <X className="size-4" />
          </button>
        ) : null}
      </form>
      {active && (
        <p className="mt-2 text-xs text-ink-muted" aria-live="polite">
          {resultCount === 0
            ? `Nenhum produto encontrado para “${defaultValue.trim()}”.`
            : `${resultCount} ${resultCount === 1 ? "produto encontrado" : "produtos encontrados"} para “${defaultValue.trim()}”.`}
        </p>
      )}
    </div>
  );
}
