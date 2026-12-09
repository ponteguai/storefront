import Image from "next/image";
import { ImageOff } from "lucide-react";
import { isOptimizableImage } from "@/lib/images";

/**
 * Tenant-provided images are arbitrary https URLs. Only hosts listed in IMAGE_OPTIMIZE_HOSTS go through the
 * Next optimizer; everything else is served as-is (unoptimized) inside a fixed-aspect box, so nothing
 * shifts and the optimizer can never be abused as an open image proxy.
 */
export function ProductImage({
  src,
  alt,
  sizes,
  priority = false,
}: {
  src: string | undefined;
  alt: string;
  sizes: string;
  priority?: boolean;
}) {
  if (!src) {
    return (
      <div className="grid size-full place-items-center bg-gray-100 text-gray-400" role="img" aria-label={`${alt} (sem foto)`}>
        <ImageOff aria-hidden className="size-10" />
      </div>
    );
  }
  return (
    <Image
      src={src}
      alt={alt}
      fill
      sizes={sizes}
      priority={priority}
      unoptimized={!isOptimizableImage(src)}
      className="object-cover"
    />
  );
}
