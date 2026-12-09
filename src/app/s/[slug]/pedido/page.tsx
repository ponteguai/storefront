import type { Metadata } from "next";
import { RememberedOrder } from "@/components/order/remembered-order";

// The order URL is private: no indexing, no referrer
export const metadata: Metadata = {
  title: "Meu pedido",
  robots: { index: false, follow: false, nocache: true },
  referrer: "no-referrer",
};

export default function LastOrderPage() {
  return <RememberedOrder />;
}
