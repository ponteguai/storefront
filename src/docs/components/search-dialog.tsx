"use client";

import { Search } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useId, useMemo, useRef, useState } from "react";
import { createSearch, type SearchEntry, type SearchHit } from "@/docs/lib/search-core";

type Status = "idle" | "loading" | "ready" | "error";

/** Client-side full-text search over the index emitted at build time (/search-index.json). Works offline. */
export function SearchDialog() {
  const router = useRouter();
  const dialog = useRef<HTMLDialogElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const listId = useId();
  const [status, setStatus] = useState<Status>("idle");
  const [entries, setEntries] = useState<SearchEntry[] | null>(null);
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);

  const search = useMemo(() => (entries ? createSearch(entries) : null), [entries]);
  const hits: SearchHit[] = useMemo(() => (search ? search(query) : []), [search, query]);

  async function open() {
    dialog.current?.showModal();
    input.current?.focus();
    if (status === "idle" || status === "error") {
      setStatus("loading");
      try {
        const response = await fetch("/search-index.json");
        if (!response.ok) throw new Error(String(response.status));
        setEntries((await response.json()) as SearchEntry[]);
        setStatus("ready");
      } catch {
        setStatus("error");
      }
    }
  }

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        void open();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  useEffect(() => {
    const element = dialog.current;
    if (!element) return;
    const close = (event: MouseEvent) => {
      if (event.target === element) element.close();
    };
    element.addEventListener("click", close);
    return () => element.removeEventListener("click", close);
  }, []);

  function go(hit: SearchHit) {
    dialog.current?.close();
    router.push(hit.url);
  }

  function onKeyDown(event: React.KeyboardEvent) {
    if (event.key === "ArrowDown") {
      event.preventDefault();
      setActive((index) => Math.min(index + 1, hits.length - 1));
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      setActive((index) => Math.max(index - 1, 0));
    } else if (event.key === "Enter" && hits[active]) {
      event.preventDefault();
      go(hits[active]);
    }
  }

  return (
    <>
      <button
        type="button"
        onClick={() => void open()}
        className="inline-flex h-9 items-center gap-2 rounded-md border border-slate-200 px-3 text-sm text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
        aria-label="Search the documentation"
      >
        <Search className="h-4 w-4" aria-hidden="true" />
        <span className="hidden sm:inline">Search</span>
        <kbd className="hidden rounded border border-slate-300 px-1 text-xs sm:inline dark:border-slate-600">Ctrl K</kbd>
      </button>
      <dialog
        ref={dialog}
        aria-label="Search"
        className="mx-auto mt-[10vh] w-[min(40rem,92vw)] rounded-xl border border-slate-200 bg-white p-0 text-slate-900 shadow-2xl backdrop:bg-black/40 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
      >
        <div className="border-b border-slate-200 p-3 dark:border-slate-700">
          <input
            ref={input}
            type="search"
            role="combobox"
            aria-expanded={hits.length > 0}
            aria-controls={listId}
            aria-activedescendant={hits[active] ? `${listId}-${active}` : undefined}
            aria-label="Search the documentation"
            placeholder="Search guides and endpoints…"
            autoComplete="off"
            value={query}
            onChange={(event) => {
              setQuery(event.target.value);
              setActive(0);
            }}
            onKeyDown={onKeyDown}
            className="w-full bg-transparent px-2 py-1.5 text-base outline-none placeholder:text-slate-400"
          />
        </div>
        <div className="max-h-[60vh] overflow-y-auto p-2" aria-live="polite">
          {status === "loading" && <p className="p-3 text-sm text-slate-500">Loading the search index…</p>}
          {status === "error" && (
            <p className="p-3 text-sm text-red-700 dark:text-red-400">The search index could not be loaded. Reload the page and try again.</p>
          )}
          {status === "ready" && query.trim().length >= 2 && hits.length === 0 && <p className="p-3 text-sm text-slate-500">No results for “{query}”.</p>}
          {status === "ready" && query.trim().length < 2 && <p className="p-3 text-sm text-slate-500">Type at least two characters.</p>}
          <ul id={listId} role="listbox" aria-label="Search results">
            {hits.map((hit, index) => (
              <li key={hit.id} id={`${listId}-${index}`} role="option" aria-selected={index === active}>
                <button
                  type="button"
                  onClick={() => go(hit)}
                  onMouseEnter={() => setActive(index)}
                  className={`block w-full rounded-md px-3 py-2 text-left ${index === active ? "bg-sky-50 dark:bg-sky-950/60" : ""}`}
                >
                  <span className="block text-xs text-slate-500 dark:text-slate-400">
                    {hit.group} › {hit.title}
                  </span>
                  <span className="block font-medium">{hit.heading}</span>
                  <span className="block truncate text-sm text-slate-600 dark:text-slate-400">{hit.snippet}</span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      </dialog>
    </>
  );
}
