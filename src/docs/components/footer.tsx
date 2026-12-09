export function Footer() {
  return (
    <footer className="border-t border-slate-200 py-8 text-sm text-slate-600 dark:border-slate-800 dark:text-slate-400">
      <div className="mx-auto flex max-w-[90rem] flex-wrap items-center justify-between gap-3 px-4">
        <p>Ponteguai developer documentation.</p>
        <p>
          Money is always an integer in centavos of BRL. The API contract on this site is generated from the OpenAPI files of the API repository.
        </p>
      </div>
    </footer>
  );
}
