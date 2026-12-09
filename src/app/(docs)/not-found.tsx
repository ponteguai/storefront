import Link from "next/link";

export default function NotFound() {
  return (
    <main className="mx-auto max-w-2xl px-4 py-24 text-center">
      <h1 className="text-3xl font-bold">Page not found</h1>
      <p className="mt-3 text-slate-600 dark:text-slate-400">The page you are looking for does not exist or moved.</p>
      <p className="mt-6">
        <Link href="/docs" className="text-sky-700 underline dark:text-sky-400">
          Browse the documentation
        </Link>
      </p>
    </main>
  );
}
