"use client";

import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";

export function RetryButton({ label = "Tentar novamente" }: { label?: string }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  return (
    <Button variant="secondary" disabled={pending} onClick={() => startTransition(() => router.refresh())}>
      <RefreshCw aria-hidden className={pending ? "size-4 animate-spin" : "size-4"} />
      {label}
    </Button>
  );
}
