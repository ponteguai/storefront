"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Loader2, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { useStore, getBrowserApi } from "@/components/store/store-provider";
import { CheckoutTestNote } from "@/components/store/test-mode";
import { isApiError } from "@/lib/api/client";
import { describeApiError } from "@/lib/api/messages";
import type { CheckoutInput, PostalCodeAddress } from "@/lib/api/schemas";
import { browserStorage } from "@/lib/cart/storage";
import { CheckoutAttempt } from "@/lib/checkout/attempt";
import {
  applyCepAnswer,
  clearDeliveryDraft,
  emptyAddress,
  firstAddressError,
  loadDeliveryDraft,
  mapAddressApiError,
  saveDeliveryDraft,
  addressFieldId,
  type AddressField,
  type CepAutofill,
  type DeliveryMethod,
} from "@/lib/checkout/address";
import { CHECKOUT_ERROR_ID, firstInvalidFieldId, focusById } from "@/lib/checkout/focus";
import { rememberOrderToken } from "@/lib/checkout/order-token";
import { afterCheckout, checkoutCopy } from "@/lib/checkout/payment-mode";
import { MAX_NOTES, validateCheckoutForm, type CheckoutFormErrors, type CheckoutFormValues } from "@/lib/checkout/validate";
import { formatBRL } from "@/lib/format/money";
import { maskBrPhone } from "@/lib/format/phone";
import { CartSkeleton, EmptyCart } from "./cart-view";
import { DeliverySection } from "./delivery-section";
import { useCart } from "./use-cart";
import { useQuote } from "./use-quote";


export function CheckoutView() {
  const { slug, href, testMode, onlinePayments, privacyHref } = useStore();
  const router = useRouter();
  const cart = useCart();
  const { state, notice, reload } = useQuote(cart.items, cart.removeMany);
  const attempt = useRef<CheckoutAttempt | null>(null);

  // The form only renders after hydration, so reading the saved draft here never mismatches the server HTML
  const [values, setValues] = useState<CheckoutFormValues>(() => {
    const draft = loadDeliveryDraft(browserStorage("local"), slug);
    return {
      name: "",
      email: "",
      phone: "",
      notes: "",
      delivery: draft?.method ?? "ship",
      address: draft?.address ?? emptyAddress(),
      recipientCustom: Boolean(draft?.address.recipientName),
    };
  });
  const [errors, setErrors] = useState<CheckoutFormErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [redirecting, setRedirecting] = useState(false);
  const [testOrder, setTestOrder] = useState(false);

  // Focus requests wait until the form is enabled: browsers ignore focus() on controls inside a disabled <fieldset>
  const pendingFocus = useRef<string | null>(null);
  const [focusNonce, setFocusNonce] = useState(0);
  const requestFocus = (id: string) => {
    pendingFocus.current = id;
    setFocusNonce((nonce) => nonce + 1);
  };
  useEffect(() => {
    const id = pendingFocus.current;
    if (!id || submitting) return;
    if (focusById(id, document) !== "disabled") pendingFocus.current = null;
  }, [focusNonce, submitting]);
  const set = (field: "name" | "email" | "phone" | "notes", value: string) => {
    setValues((current) => ({ ...current, [field]: value }));
    setErrors((current) => ({ ...current, [field]: undefined, ...(field === "email" || field === "phone" ? { contact: undefined } : {}) }));
  };

  const draftOf = (next: CheckoutFormValues) => ({
    method: next.delivery,
    // The recipient is only saved when the buyer typed one: otherwise it keeps following the buyer's name
    address: { ...next.address, recipientName: next.recipientCustom ? next.address.recipientName : "" },
  });

  const setDelivery = (delivery: DeliveryMethod) => {
    const next = { ...values, delivery };
    setValues(next);
    setErrors((current) => ({ ...current, address: undefined }));
    saveDeliveryDraft(browserStorage("local"), slug, draftOf(next));
  };

  const setAddressField = (field: AddressField, value: string) => {
    const next = { ...values, address: { ...values.address, [field]: value }, recipientCustom: values.recipientCustom || field === "recipientName" };
    setValues(next);
    setErrors((current) => ({ ...current, address: { ...current.address, [field]: undefined } }));
    saveDeliveryDraft(browserStorage("local"), slug, draftOf(next));
  };

  // What the last CEP lookup wrote: those fields may be replaced by the next lookup, anything the buyer typed never is
  const cepAutofill = useRef<CepAutofill>({});
  const fillFromPostalCode = (found: PostalCodeAddress) => {
    const result = applyCepAnswer(values.address, found, cepAutofill.current);
    cepAutofill.current = result.autofill;
    const next = { ...values, address: result.address };
    setValues(next);
    setErrors((current) => ({ ...current, address: { ...current.address, ...Object.fromEntries(result.filled.map((field) => [field, undefined])) } }));
    saveDeliveryDraft(browserStorage("local"), slug, draftOf(next));
    // Only while the buyer is still on the CEP field: never pull the focus away from another field they moved to
    if (result.focusNumber && document.activeElement?.id === addressFieldId("postalCode")) requestFocus(addressFieldId("number"));
  };

  if (redirecting) {
    return (
      <div role="status" className="mx-auto max-w-md py-16 text-center">
        <Loader2 aria-hidden className="mx-auto size-10 animate-spin text-gray-500" />
        <p className="mt-4 text-lg font-semibold text-gray-950">Pedido enviado!</p>
        <p className="mt-1 text-gray-600">Estamos levando você para a próxima etapa…</p>
        {testOrder ? <p className="mt-2 text-sm font-semibold text-gray-950">Este é um pedido de teste.</p> : null}
      </div>
    );
  }
  if (!cart.hydrated) return <CartSkeleton />;
  if (cart.items.length === 0) return <EmptyCart />;

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting) return;

    const checked = validateCheckoutForm(values);
    if (!checked.ok) {
      setErrors(checked.errors);
      setFormError("Revise os campos destacados para continuar.");
      requestFocus(firstInvalidFieldId(checked.errors) ?? CHECKOUT_ERROR_ID);
      return;
    }

    const input: CheckoutInput = {
      items: cart.items.map(({ productId, quantity }) => ({ productId, quantity })),
      ...checked.value,
    };

    setErrors({});
    setFormError(null);
    setSubmitting(true);
    attempt.current ??= new CheckoutAttempt(slug, browserStorage("session"));

    try {
      // One key per distinct payload: a retry of the same attempt returns the same order instead of a new one
      const result = await getBrowserApi().checkout(slug, input, attempt.current.keyFor(input));

      // The token is the buyer's only access to the order: persist it before anything else can fail
      const saved = rememberOrderToken(browserStorage("local"), slug, result.token);
      attempt.current.reset();
      clearDeliveryDraft(browserStorage("local"), slug);
      cart.clear();
      setTestOrder(result.isTest);
      setRedirecting(true);

      const next = afterCheckout(result, saved);
      if (next.kind === "pay") {
        window.location.assign(next.url);
        return;
      }
      router.push(href(`/pedido/${result.token}${next.notice ? `?aviso=${next.notice}` : ""}`));
    } catch (error) {
      const addressErrors = isApiError(error) && error.status === 400 ? mapAddressApiError(error.message) : null;
      if (addressErrors) {
        // Show the API's complaint next to the field it names
        setErrors({ address: addressErrors });
        setFormError("Confira os campos do endereço destacados.");
        const first = firstAddressError(addressErrors);
        // The fieldset is still disabled until setSubmitting(false) renders: focus happens in the effect after that
        requestFocus(first ? addressFieldId(first) : CHECKOUT_ERROR_ID);
        setSubmitting(false);
        return;
      }
      setFormError(
        isApiError(error) && error.status === 400
          ? "Alguns itens podem não estar mais disponíveis. Atualizamos o carrinho: confira o resumo e tente novamente."
          : describeApiError(error, "checkout"),
      );
      if (isApiError(error) && error.status === 400) reload();
      requestFocus(CHECKOUT_ERROR_ID);
      setSubmitting(false);
    }
  }

  const quote = state.status === "ready" ? state.quote : state.status === "loading" ? state.previous : null;
  const copy = checkoutCopy(onlinePayments, state.status === "ready" ? state.quote.totalCents : null);

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_24rem]">
      <form onSubmit={onSubmit} noValidate aria-busy={submitting} className="space-y-4 rounded-xl border border-gray-200 bg-white p-4 sm:p-6">
        <fieldset disabled={submitting} className="space-y-4">
          <legend className="text-lg font-semibold text-gray-950">Seus dados</legend>

          <Field id="checkout-name" label="Nome completo" error={errors.name}>
            {(props) => (
              <input {...props} name="name" autoComplete="name" required maxLength={120} value={values.name} onChange={(event) => set("name", event.target.value)} />
            )}
          </Field>

          <p className="text-sm text-gray-600">Informe pelo menos um contato: e-mail ou telefone.</p>
          {errors.contact ? (
            <p role="alert" className="text-sm text-red-700">
              {errors.contact}
            </p>
          ) : null}

          <Field id="checkout-email" label="E-mail" error={errors.email}>
            {(props) => (
              <input
                {...props}
                name="email"
                type="email"
                autoComplete="email"
                maxLength={254}
                placeholder="nome@exemplo.com.br"
                value={values.email}
                onChange={(event) => set("email", event.target.value)}
              />
            )}
          </Field>

          <Field id="checkout-phone" label="Telefone / WhatsApp" error={errors.phone} hint="Com DDD. Ex.: (45) 99999-0000">
            {(props) => (
              <input
                {...props}
                name="phone"
                type="tel"
                inputMode="tel"
                autoComplete="tel-national"
                placeholder="(00) 00000-0000"
                value={values.phone}
                onChange={(event) => set("phone", maskBrPhone(event.target.value))}
              />
            )}
          </Field>

          <DeliverySection
            method={values.delivery}
            address={values.address}
            recipientCustom={values.recipientCustom}
            buyerName={values.name}
            errors={errors.address ?? {}}
            onMethod={setDelivery}
            onField={setAddressField}
            onPostalCodeFound={fillFromPostalCode}
          />

          <Field id="checkout-notes" label="Observações (opcional)" error={errors.notes} hint={`${values.notes.length}/${MAX_NOTES} caracteres`}>
            {(props) => (
              <textarea
                {...props}
                name="notes"
                rows={4}
                maxLength={MAX_NOTES}
                className={`${props.className} h-auto py-2`}
                value={values.notes}
                onChange={(event) => set("notes", event.target.value)}
              />
            )}
          </Field>
        </fieldset>

        <div
          id={CHECKOUT_ERROR_ID}
          tabIndex={-1}
          role="alert"
          aria-live="assertive"
          className={formError ? "rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-900" : "sr-only"}
        >
          {formError}
        </div>

        {testMode ? <CheckoutTestNote /> : null}
        <Button type="submit" size="lg" className="w-full" disabled={submitting || state.status === "loading"} aria-disabled={submitting || state.status === "loading"}>
          {submitting ? (
            <>
              <Loader2 aria-hidden className="size-5 animate-spin" />
              Enviando pedido…
            </>
          ) : (
            copy.submit
          )}
        </Button>
        <p className="text-center text-xs text-gray-600">{copy.footnote}</p>
        <p className="text-center text-xs text-gray-600" data-legal="checkout-privacy">
          Ao finalizar, você concorda com a{" "}
          <a href={privacyHref} target="_blank" rel="noopener noreferrer" className="font-medium text-brand-text underline">
            Política de Privacidade<span className="sr-only"> (abre em uma nova aba)</span>
          </a>
          .
        </p>
      </form>

      <aside aria-labelledby="checkout-resumo" className="h-fit rounded-xl border border-gray-200 bg-white p-4 lg:sticky lg:top-20">
        <h2 id="checkout-resumo" className="text-lg font-semibold text-gray-950">
          Resumo do pedido
        </h2>
        {notice ? (
          <p role="status" className="mt-3 rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-950">
            {notice}
          </p>
        ) : null}
        {quote ? (
          <ul className="mt-3 divide-y divide-gray-100 text-sm">
            {quote.lines.map((line) => (
              <li key={line.productId} className="flex justify-between gap-3 py-2">
                <span className="min-w-0 break-words text-gray-800">
                  {line.quantity} × {line.name}
                </span>
                <span className="shrink-0 font-medium text-gray-950">{formatBRL(line.lineTotalCents)}</span>
              </li>
            ))}
          </ul>
        ) : state.status === "error" ? null : (
          <div aria-busy="true" className="mt-3 h-20 animate-pulse rounded-lg bg-gray-200" />
        )}
        {state.status === "error" ? (
          <div role="alert" className="mt-3 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-900">
            <p>{state.message}</p>
            <Button variant="secondary" size="sm" className="mt-2" onClick={reload}>
              <RefreshCw aria-hidden className="size-4" />
              Tentar novamente
            </Button>
          </div>
        ) : null}
        <dl className="mt-3 flex items-baseline justify-between border-t border-gray-200 pt-3">
          <dt className="font-medium text-gray-800">Total</dt>
          <dd className="text-2xl font-bold text-gray-950">{state.status === "ready" ? formatBRL(state.quote.totalCents) : "—"}</dd>
        </dl>
        <Link href={href("/carrinho")} className="mt-3 inline-flex min-h-11 items-center text-sm font-medium text-brand-text underline">
          Editar carrinho
        </Link>
      </aside>
    </div>
  );
}
