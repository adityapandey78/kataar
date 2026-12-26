'use client';
import { useCallback, useState } from 'react';
import { fillsSheet } from '@/common/helpers/poster-fit';
import type { PosterPictureProps } from '@/common/types/components';

/** An organizer's own picture on the drawn sheet, never cut and never blown up. */
export const PosterPicture = ({
  picture: { width, height, sizes },
  fallback,
  onBand = false,
}: PosterPictureProps) => {
  const [hasFailed, setHasFailed] = useState(false);
  // On a page that our server drew it may have failed before this code was here to hear of it
  const checkLoaded = useCallback((image: HTMLImageElement | null) => {
    if (image?.complete && image.naturalWidth === 0) {
      setHasFailed(true);
    }
  }, []);
  if (hasFailed) {
    return fallback;
  }
  return (
    // oxlint-disable-next-line nextjs/no-img-element -- it is in every size already, and does not go through our server
    <img
      ref={checkLoaded}
      alt=""
      src={sizes[0]?.url}
      srcSet={sizes.map((size) => `${size.url} ${size.width}w`).join(', ')}
      sizes="auto, (min-width: 64rem) 25rem, 100vw"
      width={width}
      height={height}
      loading="lazy"
      decoding="async"
      onError={() => setHasFailed(true)}
      data-fills={(!onBand && fillsSheet({ width, height })) || undefined}
      style={{ maxWidth: width, maxHeight: height }}
      className="poster-picture"
    />
  );
};
