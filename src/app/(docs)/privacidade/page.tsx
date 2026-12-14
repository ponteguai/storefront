import type { Metadata } from "next";
import { PrivacyDocument } from "@/docs/legal/privacy";

export const metadata: Metadata = {
  title: { absolute: "Política de Privacidade · Ponteguai" },
  description: "Como a Ponteguai trata dados pessoais: papéis de controladora e operadora, dados tratados, finalidades, compartilhamento, retenção e direitos dos titulares (LGPD).",
  alternates: { canonical: "/privacidade" },
};

export default function PrivacyPage() {
  return <PrivacyDocument />;
}
