import type { Metadata } from "next";
import { PrivacyDocument } from "@/docs/legal/privacy";
import { readLegalConfig } from "@/lib/legal/config";

// The company identity comes from environment variables read at request time (not baked in at build time)
export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: { absolute: "Política de Privacidade · Ponteguai" },
  description: "Como a Ponteguai trata dados pessoais: papéis de controladora e operadora, dados tratados, finalidades, compartilhamento, retenção e direitos dos titulares (LGPD).",
  alternates: { canonical: "/privacidade" },
};

export default function PrivacyPage() {
  return <PrivacyDocument config={readLegalConfig()} />;
}
