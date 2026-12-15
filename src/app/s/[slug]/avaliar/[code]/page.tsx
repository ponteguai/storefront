import type { Metadata } from "next";
import { OrderNotFound } from "@/components/order/order-view";
import { ReviewPage } from "@/components/order/review-page";

// The link is private to the buyer: no indexing, no referrer
export const metadata: Metadata = {
  title: "Avaliar pedido",
  robots: { index: false, follow: false, nocache: true },
  referrer: "no-referrer",
};

type Props = { params: Promise<{ slug: string; code: string }> };

// A review code is `<order id>.<signature>`: only the shape is checked here, the API verifies the signature
const CODE_RE = /^[0-9a-f-]{36}\.[A-Za-z0-9_-]{22}$/;

export default async function ReviewRoute({ params }: Props) {
  const { code } = await params;
  if (!CODE_RE.test(code)) return <OrderNotFound />;
  return <ReviewPage code={code} />;
}
