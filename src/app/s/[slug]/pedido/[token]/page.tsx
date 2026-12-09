import type { Metadata } from "next";
import { OrderNotFound, OrderView } from "@/components/order/order-view";
import { isWellFormedOrderToken } from "@/lib/checkout/order-token";
import { parseOrderNotice } from "@/lib/order-status";

// The order URL is private: no indexing, no referrer
export const metadata: Metadata = {
  title: "Acompanhar pedido",
  robots: { index: false, follow: false, nocache: true },
  referrer: "no-referrer",
};

type Props = {
  params: Promise<{ slug: string; token: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export default async function OrderPage({ params, searchParams }: Props) {
  const { token } = await params;
  const { aviso } = await searchParams;
  if (!isWellFormedOrderToken(token)) return <OrderNotFound />;
  return <OrderView token={token} notice={parseOrderNotice(aviso)} />;
}
