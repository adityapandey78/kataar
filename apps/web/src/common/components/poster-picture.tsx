'use client';
import type { Picture } from '@kataar/shared';
import { type ReactNode, useCallback, useState } from 'react';
import { fillsSheet } from '@/common/helpers/poster-fit';

interface Props {
  picture: Picture;
  /** Printed on the sheet if the picture does not come. */
  instead?: ReactNode;
  /** The sheet is not shaped like a poster, so no picture fills it. */
  onBand?: boolean;
}

/** An organizer's own picture on the drawn sheet, never cut and never blown up. */
export const PosterPicture = ({
  picture: { width, height, sizes },
  instead,
  onBand = false,
}: Props) => {
  const [failed, setFailed] = useState(false);
  // On a page that our server drew it may have failed before this code was here to hear of it
  const look = useCallback((image: HTMLImageElement | null) => {
    if (image?.complete && image.naturalWidth === 0) {
      setFailed(true);
    }
  }, []);
  if (failed) {
    return instead;
  }
  return (
    // oxlint-disable-next-line nextjs/no-img-element -- it is in every size already, and does not go through our server
    <img
      ref={look}
      alt=""
      src={sizes[0]?.url}
      srcSet={sizes.map((size) => `${size.url} ${size.width}w`).join(', ')}
      sizes="auto, (min-width: 64rem) 25rem, 100vw"
      width={width}
      height={height}
      loading="lazy"
      decoding="async"
      onError={() => setFailed(true)}
      data-fills={(!onBand && fillsSheet({ width, height })) || undefined}
      style={{ maxWidth: width, maxHeight: height }}
      className="poster-picture"
    />
  );
};
