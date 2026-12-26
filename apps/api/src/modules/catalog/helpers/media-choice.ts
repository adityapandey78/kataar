/**
 * Whether what a form sent about a picture or a video is what somebody wants. Left out, nobody spoke of it. And with the storage off a form sees no pictures and no
 * videos, so the null that it sends back is not a wish to take them away.
 */
export const isMediaChoice = (
  mediaId: string | null | undefined,
  isStorageOn: boolean,
): mediaId is string | null => mediaId !== undefined && (mediaId !== null || isStorageOn);
