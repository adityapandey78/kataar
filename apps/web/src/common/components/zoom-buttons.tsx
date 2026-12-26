import { Button } from '@/common/components/button';
import { Minus, Plus } from '@/common/components/icons';
import { BUTTON_SIZE } from '@/common/constants/looks';
import type { ZoomButtonsProps } from '@/common/types/components';

/** In the corner of a map. `children` stand before them. */
export const ZoomButtons = ({
  factor,
  canZoomOut,
  className = '',
  onZoom,
  children,
}: ZoomButtonsProps) => (
  <div className={`absolute right-3 bottom-4 flex gap-2 ${className}`}>
    {children}
    <Button
      size={BUTTON_SIZE.SMALL}
      className="w-11 !px-0"
      aria-label="Zoom out"
      data-name=""
      disabled={!canZoomOut}
      onClick={() => onZoom(1 / factor)}
    >
      <Minus />
    </Button>
    <Button
      size={BUTTON_SIZE.SMALL}
      className="w-11 !px-0"
      aria-label="Zoom in"
      data-name=""
      onClick={() => onZoom(factor)}
    >
      <Plus />
    </Button>
  </div>
);
