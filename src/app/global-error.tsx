"use client";

export default function GlobalError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <html lang="pt-BR">
      <body style={{ fontFamily: "system-ui, sans-serif", maxWidth: "32rem", margin: "20vh auto", padding: "0 1.5rem", textAlign: "center" }}>
        <h1>Algo deu errado</h1>
        <p>Não foi possível carregar a loja. Tente novamente em instantes.</p>
        <button type="button" onClick={reset} style={{ padding: "0.75rem 1.25rem", fontSize: "1rem" }}>
          Tentar novamente
        </button>
      </body>
    </html>
  );
}
