import type { Size } from '@/common/types/helpers';

/** A poster stands, 4 to 5. */
const SHAPE = 4 / 5;
const NEARLY = 0.05;
/** Of the short side. Less than this is blurred when it fills a page. */
export const SHARP_FROM = 600;

export const isSmall = ({ width, height }: Size): boolean => Math.min(width, height) < SHARP_FROM;

/** Whether a picture is the whole sheet. Any other lies on the sheet that we draw for the event, and nothing of it is cut off. */
export const fillsSheet = (size: Size): boolean =>
  !isSmall(size) && Math.abs(size.width / size.height / SHAPE - 1) <= NEARLY;
