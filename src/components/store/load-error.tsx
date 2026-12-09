import { RetryButton } from "./retry-button";

/** Friendly replacement for a page whose data could not be loaded (API busy, rate limited, down). */
export function LoadError({ title = "Estamos com muito acesso", retryAfterSeconds }: { title?: string; retryAfterSeconds?: number | null }) {
  return (
    <section role="alert" className="mx-auto max-w-md py-16 text-center">
      <h1 className="text-2xl font-bold text-gray-950">{title}</h1>
      <p className="mt-3 text-gray-600">
        Não conseguimos carregar esta página agora.{" "}
        {retryAfterSeconds && retryAfterSeconds > 0 ? `Tente novamente em cerca de ${retryAfterSeconds} segundos.` : "Tente novamente em alguns instantes."}
      </p>
      <div className="mt-6 flex justify-center">
        <RetryButton />
      </div>
    </section>
  );
}
