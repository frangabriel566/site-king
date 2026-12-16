"use client";

import type { BannerPhoto } from "@/components/shop/banner-photos";
import { SafeImage } from "@/components/shop/safe-image";
import { cn } from "@/lib/utils";

/**
 * The finished arts of an editable banner — its slides with the texts
 * switched off. Each is shown whole, never cropped, centred on the banner's
 * background: the phone's version below 768px of banner, the computer's
 * above. The `current` one shows, the others fade out, like BannerPhotos.
 */
export function BannerArts({
  arts,
  current,
  priority,
}: {
  arts: (BannerPhoto | null)[];
  current: number;
  priority: boolean;
}) {
  return (
    <>
      {arts.map((art, index) => {
        if (!art) return null;
        const visible = index === current;
        return (
          <div
            key={`${index}-${art.desktop}`}
            aria-hidden="true"
            className={cn(
              "absolute inset-0 transition-opacity duration-1000 ease-in-out motion-reduce:transition-none",
              visible ? "opacity-100" : "opacity-0",
            )}
          >
            {(["mobile", "desktop"] as const).map((device) => (
              <div
                key={device}
                className={cn(
                  "absolute inset-0",
                  device === "mobile" ? "@3xl:hidden" : "hidden @3xl:block",
                )}
              >
                <SafeImage
                  src={art[device]}
                  alt=""
                  fill
                  priority={priority && index === 0}
                  sizes="100vw"
                  fallbackLabel=""
                  className="object-contain"
                />
              </div>
            ))}
          </div>
        );
      })}
    </>
  );
}
