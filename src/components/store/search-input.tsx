"use client";

import { Suspense } from "react";
import { useSearchParams } from "next/navigation";

interface SearchInputProps {
  id: string;
}

function Field({ id, value }: SearchInputProps & { value?: string }) {
  return (
    <input
      id={id}
      name="q"
      type="search"
      maxLength={100}
      defaultValue={value}
      placeholder="Buscar produtos"
      className="h-11 w-full rounded-lg border border-gray-300 bg-white pl-9 pr-3 text-base"
    />
  );
}

function FieldFromUrl({ id }: SearchInputProps) {
  const query = useSearchParams().get("q") ?? "";
  // The key resets the uncontrolled input when the visitor navigates to another search
  return <Field key={query} id={id} value={query} />;
}

/**
 * Search box of the header. The header is rendered on the server without the URL, so the box reads `?q=` in the browser
 * and shows what was searched. Without JavaScript, or until it loads, it renders empty and the GET form still works.
 */
export function SearchInput({ id }: SearchInputProps) {
  return (
    <Suspense fallback={<Field id={id} />}>
      <FieldFromUrl id={id} />
    </Suspense>
  );
}
