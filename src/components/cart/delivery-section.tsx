"use client";

import { useEffect, useRef, useState } from "react";
import { getBrowserApi } from "@/components/store/store-provider";
import { Field } from "@/components/ui/field";
import type { PostalCodeAddress } from "@/lib/api/schemas";
import {
  BR_STATES,
  addressFieldId,
  maskCep,
  type AddressErrors,
  type AddressField,
  type AddressFormValues,
  type DeliveryMethod,
} from "@/lib/checkout/address";
import { CEP_STATUS_MESSAGES, createCepLookup, type CepLookupStatus } from "@/lib/checkout/postal-code";
import { cn } from "@/lib/utils";

export const CEP_STATUS_ID = "checkout-addr-postalCode-status";

function Option({ value, current, title, text, onChange }: { value: DeliveryMethod; current: DeliveryMethod; title: string; text: string; onChange: (value: DeliveryMethod) => void }) {
  return (
    <label
      className={cn(
        "flex min-h-11 cursor-pointer items-start gap-3 rounded-lg border p-3 has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2",
        current === value ? "border-brand bg-white ring-1 ring-brand" : "border-gray-300 bg-white",
      )}
    >
      <input type="radio" name="delivery" value={value} checked={current === value} onChange={() => onChange(value)} className="mt-1 size-4 accent-[var(--brand)]" />
      <span>
        <span className="block text-sm font-semibold text-gray-950">{title}</span>
        <span className="block text-xs text-gray-600">{text}</span>
      </span>
    </label>
  );
}

export function DeliverySection({
  method,
  address,
  recipientCustom,
  buyerName,
  errors,
  onMethod,
  onField,
  onPostalCodeFound,
}: {
  method: DeliveryMethod;
  address: AddressFormValues;
  recipientCustom: boolean;
  buyerName: string;
  errors: AddressErrors;
  onMethod: (method: DeliveryMethod) => void;
  onField: (field: AddressField, value: string) => void;
  /** Called with the address of the CEP the buyer just typed (never for a CEP that has changed since). */
  onPostalCodeFound: (address: PostalCodeAddress) => void;
}) {
  const field = (name: AddressField) => ({ id: addressFieldId(name), error: errors[name] });
  const [cepStatus, setCepStatus] = useState<CepLookupStatus>("idle");
  const onFound = useRef(onPostalCodeFound);
  useEffect(() => {
    onFound.current = onPostalCodeFound;
  });
  const cepLookup = useRef<ReturnType<typeof createCepLookup> | null>(null);
  useEffect(() => {
    const lookup = createCepLookup({
      lookup: (digits, signal) => getBrowserApi().lookupPostalCode(digits, { signal }),
      onStatus: setCepStatus,
      onFound: (found) => onFound.current(found),
    });
    cepLookup.current = lookup;
    return () => {
      lookup.dispose();
      cepLookup.current = null;
    };
  }, []);

  const changeMethod = (next: DeliveryMethod) => {
    cepLookup.current?.dispose();
    setCepStatus("idle");
    onMethod(next);
  };
  const cepMessage = CEP_STATUS_MESSAGES[cepStatus];

  return (
    <fieldset className="space-y-4">
      <legend className="text-lg font-semibold text-gray-950">Entrega</legend>
      <div className="grid gap-2 sm:grid-cols-2">
        <Option value="ship" current={method} title="Receber (entrega no Brasil)" text="Informe o endereço de entrega." onChange={changeMethod} />
        <Option value="pickup" current={method} title="Retirar com a loja" text="Sem endereço: combine a retirada com a loja." onChange={changeMethod} />
      </div>

      {method === "pickup" ? (
        <p className="rounded-lg bg-gray-50 p-3 text-sm text-gray-700">A loja vai entrar em contato para combinar a retirada do seu pedido.</p>
      ) : (
        <div className="grid gap-4 sm:grid-cols-6">
          <Field {...field("recipientName")} label="Quem vai receber" className="sm:col-span-6" hint="Pode ser outra pessoa; por padrão usamos o seu nome.">
            {(props) => (
              <input
                {...props}
                name="recipientName"
                autoComplete="shipping name"
                maxLength={120}
                value={recipientCustom ? address.recipientName : buyerName}
                onChange={(event) => onField("recipientName", event.target.value)}
              />
            )}
          </Field>

          <Field {...field("postalCode")} label="CEP" className="sm:col-span-2" hint="8 dígitos">
            {(props) => (
              <>
                <input
                  {...props}
                  aria-describedby={[props["aria-describedby"], CEP_STATUS_ID].filter(Boolean).join(" ")}
                  name="postalCode"
                  inputMode="numeric"
                  autoComplete="shipping postal-code"
                  placeholder="00000-000"
                  maxLength={9}
                  value={address.postalCode}
                  onChange={(event) => {
                    const value = maskCep(event.target.value);
                    onField("postalCode", value);
                    cepLookup.current?.input(value);
                  }}
                />
                {/* Always in the DOM so screen readers announce changes; empty when there is nothing to say */}
                <p id={CEP_STATUS_ID} role="status" aria-live="polite" className={cepMessage ? "mt-1 text-xs text-gray-700" : "sr-only"}>
                  {cepMessage}
                </p>
              </>
            )}
          </Field>

          <Field {...field("street")} label="Rua ou avenida" className="sm:col-span-4">
            {(props) => (
              <input {...props} name="street" autoComplete="shipping address-line1" maxLength={160} value={address.street} onChange={(event) => onField("street", event.target.value)} />
            )}
          </Field>

          <Field {...field("number")} label="Número" className="sm:col-span-2">
            {(props) => (
              <input {...props} name="number" autoComplete="shipping address-line2" maxLength={20} placeholder="Ex.: 123 ou S/N" value={address.number} onChange={(event) => onField("number", event.target.value)} />
            )}
          </Field>

          <Field {...field("complement")} label="Complemento (opcional)" className="sm:col-span-4">
            {(props) => (
              <input {...props} name="complement" maxLength={80} placeholder="Apto, bloco, referência…" value={address.complement} onChange={(event) => onField("complement", event.target.value)} />
            )}
          </Field>

          <Field {...field("neighborhood")} label="Bairro" className="sm:col-span-6">
            {(props) => (
              <input {...props} name="neighborhood" maxLength={80} value={address.neighborhood} onChange={(event) => onField("neighborhood", event.target.value)} />
            )}
          </Field>

          <Field {...field("city")} label="Cidade" className="sm:col-span-4">
            {(props) => (
              <input {...props} name="city" autoComplete="shipping address-level2" maxLength={80} value={address.city} onChange={(event) => onField("city", event.target.value)} />
            )}
          </Field>

          <Field {...field("state")} label="Estado (UF)" className="sm:col-span-2">
            {(props) => (
              <select {...props} name="state" autoComplete="shipping address-level1" value={address.state} onChange={(event) => onField("state", event.target.value)}>
                <option value="">Selecione</option>
                {BR_STATES.map((state) => (
                  <option key={state.uf} value={state.uf}>
                    {state.uf} — {state.name}
                  </option>
                ))}
              </select>
            )}
          </Field>
        </div>
      )}
    </fieldset>
  );
}
