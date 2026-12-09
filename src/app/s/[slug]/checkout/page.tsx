import type { Metadata } from "next";
import { CheckoutView } from "@/components/cart/checkout-view";

export const metadata: Metadata = {
  title: "Finalizar compra",
  robots: { index: false, follow: false },
};

export default function CheckoutPage() {
  return (
    <div>
      <h1 className="mb-5 text-2xl font-bold text-gray-950">Finalizar compra</h1>
      <CheckoutView />
    </div>
  );
}
