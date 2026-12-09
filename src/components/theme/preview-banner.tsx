import { Eye } from "lucide-react";
import { PREVIEW_BANNER_COLORS, PREVIEW_BANNER_TEXT } from "@/lib/theme/preview";

/** Slim banner shown while an unsaved design is being previewed (inside the dashboard's iframe). */
export function PreviewBanner() {
  return (
    <div
      role="status"
      data-preview-banner
      style={PREVIEW_BANNER_COLORS}
      className="flex items-center justify-center gap-2 px-3 py-1.5 text-xs font-semibold"
    >
      <Eye aria-hidden className="size-3.5" />
      {PREVIEW_BANNER_TEXT}
    </div>
  );
}
