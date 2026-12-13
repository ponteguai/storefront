import type { Metadata } from "next";
import { TermsDocument } from "@/docs/legal/terms";
import { readLegalConfig } from "@/lib/legal/config";

// The company identity comes from environment variables read at request time (not baked in at build time)
export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: { absolute: "Termos de Uso · Ponteguai" },
  description: "Termos de Uso da plataforma Ponteguai: serviço, conta e equipe, planos e taxa sobre vendas, responsabilidades da empresa, agente de IA, WhatsApp e encerramento.",
  alternates: { canonical: "/termos" },
};

export default function TermsPage() {
  return <TermsDocument config={readLegalConfig()} />;
}
