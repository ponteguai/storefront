import type { Metadata } from "next";
import { CartView } from "@/components/cart/cart-view";

export const metadata: Metadata = {
  title: "Carrinho",
  robots: { index: false, follow: false },
};

export default function CartPage() {
  return (
    <div>
      <h1 className="mb-5 text-2xl font-bold text-gray-950">Carrinho</h1>
      <CartView />
    </div>
  );
}
