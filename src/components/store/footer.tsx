import Link from "next/link";
import { Mail, MessageCircle } from "lucide-react";
import type { StoreProfile } from "@/lib/api/schemas";
import { mailtoLink, waLink } from "@/lib/format/phone";
import type { StoreTheme } from "@/lib/theme/schema";
import { storeHref, type StoreContext } from "@/lib/tenancy/store-href";
import { platformLegalHref } from "@/lib/legal/links";

function Contacts({ profile }: { profile: StoreProfile }) {
  const whatsapp = waLink(profile.contactPhone);
  const mail = mailtoLink(profile.contactEmail);
  if (!whatsapp && !mail) return null;
  return (
    <div>
      <p className="text-sm font-semibold text-gray-900">Fale com a loja</p>
      <ul className="mt-2 space-y-2 text-sm">
        {whatsapp ? (
          <li>
            <a href={whatsapp} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-9 items-center gap-2 font-medium text-brand-text underline">
              <MessageCircle aria-hidden className="size-4" />
              WhatsApp<span className="sr-only"> (abre em uma nova aba)</span>
            </a>
          </li>
        ) : null}
        {mail ? (
          <li>
            <a href={mail} className="inline-flex min-h-9 items-center gap-2 font-medium text-brand-text underline">
              <Mail aria-hidden className="size-4" />
              {profile.contactEmail}
            </a>
          </li>
        ) : null}
      </ul>
    </div>
  );
}

function LegalLine({ ctx }: { ctx: StoreContext }) {
  return (
    <p className="mx-auto max-w-6xl px-4 pb-6 text-xs text-gray-600" data-legal="privacy">
      Loja criada com a plataforma Ponteguai.{" "}
      <a href={platformLegalHref(ctx.mode, "privacidade")} className="inline-flex min-h-9 items-center font-medium text-brand-text underline">
        Política de Privacidade
      </a>
    </p>
  );
}

export function StoreFooter({
  profile,
  ctx,
  variant = "simple",
}: {
  profile: StoreProfile;
  ctx: StoreContext;
  variant?: StoreTheme["layout"]["footer"];
}) {
  const hasContact = Boolean(waLink(profile.contactPhone) || mailtoLink(profile.contactEmail));

  if (variant === "columns") {
    return (
      <footer className="mt-12 border-t border-gray-200 bg-white" data-footer="columns">
        <div className="mx-auto grid max-w-6xl gap-8 px-4 py-[calc(var(--sf-main-y)+0.5rem)] sm:grid-cols-2 lg:grid-cols-3">
          <div>
            <p className="font-heading text-base font-bold text-gray-950">{profile.name}</p>
            {profile.description ? <p className="mt-2 whitespace-pre-line text-sm text-gray-600">{profile.description}</p> : null}
          </div>
          <nav aria-label="Navegação da loja">
            <p className="text-sm font-semibold text-gray-900">Navegue</p>
            <ul className="mt-2 space-y-1 text-sm">
              {[
                ["Produtos", "/"],
                ["Carrinho", "/carrinho"],
                ["Meu pedido", "/pedido"],
              ].map(([label, path]) => (
                <li key={path}>
                  <Link href={storeHref(ctx, path)} prefetch={false} className="inline-flex min-h-9 items-center font-medium text-brand-text underline">
                    {label}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
          {hasContact ? <Contacts profile={profile} /> : null}
        </div>
        <LegalLine ctx={ctx} />
      </footer>
    );
  }

  return (
    <footer className="mt-12 border-t border-gray-200 bg-white" data-footer="simple">
      <div className="mx-auto grid max-w-6xl gap-6 px-4 py-8 sm:grid-cols-2">
        <div>
          <p className="font-heading text-base font-bold text-gray-950">{profile.name}</p>
          {profile.description ? <p className="mt-2 whitespace-pre-line text-sm text-gray-600">{profile.description}</p> : null}
        </div>
        {hasContact ? <Contacts profile={profile} /> : null}
      </div>
      <LegalLine ctx={ctx} />
    </footer>
  );
}
