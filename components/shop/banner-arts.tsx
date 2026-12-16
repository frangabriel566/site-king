"use client";

import type { BannerPhoto } from "@/components/shop/banner-photos";
import { SafeImage } from "@/components/shop/safe-image";
import { cn } from "@/lib/utils";

/**
 * The finished arts of an editable banner — its slides with the texts
 * switched off. Each is shown whole, never cropped, centred on the banner's
 * background: the phone's version below 768px of banner, the computer's
 * above. The `current` one shows, the others fade out, like BannerPhotos.
 *
 * `natural`: the arts give the banner its height — full width at their own
 * proportions, nothing left over above or below. They share one grid cell,
 * so with arts of different heights the tallest one counts.
 */
export function BannerArts({
  arts,
  current,
  priority,
  natural,
}: {
  arts: (BannerPhoto | null)[];
  current: number;
  priority: boolean;
  natural: boolean;
}) {
  if (natural) {
    return (
      <div className="grid">
        {arts.map((art, index) => {
          if (!art) return null;
          const eager = priority && index === 0;
          return (
            <div
              key={`${index}-${art.desktop}`}
              aria-hidden="true"
              className={cn(
                "self-center transition-opacity duration-1000 ease-in-out [grid-area:1/1] motion-reduce:transition-none",
                index === current ? "opacity-100" : "opacity-0",
              )}
            >
              {(["mobile", "desktop"] as const).map((device) => (
                // Plain <img>: shown at its own proportions, which next/image
                // would need to know. width/height only hold the place until
                // it loads; then its real proportions take over.
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  key={device}
                  src={art[device]}
                  alt=""
                  width={device === "mobile" ? 1080 : 1920}
                  height={device === "mobile" ? 1350 : 800}
                  loading={eager ? "eager" : "lazy"}
                  fetchPriority={eager ? "high" : "auto"}
                  className={cn(
                    "h-auto w-full",
                    device === "mobile" ? "block @3xl:hidden" : "hidden @3xl:block",
                  )}
                />
              ))}
            </div>
          );
        })}
      </div>
    );
  }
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
