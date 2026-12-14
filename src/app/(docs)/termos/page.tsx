import type { Metadata } from "next";
import { TermsDocument } from "@/docs/legal/terms";

export const metadata: Metadata = {
  title: { absolute: "Termos de Uso · Ponteguai" },
  description: "Termos de Uso da plataforma Ponteguai: serviço, conta e equipe, planos e taxa sobre vendas, responsabilidades da empresa, agente de IA, WhatsApp e encerramento.",
  alternates: { canonical: "/termos" },
};

export default function TermsPage() {
  return <TermsDocument />;
}
