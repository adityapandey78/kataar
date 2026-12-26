import { ORDER_STATUS, PERMISSION, type Permission } from '@kataar/shared';
import type { OrderDetails } from '@/common/types/services';

export const getOrderPermissions = (
  { status, checkoutId, boxOffice, refundRefused }: OrderDetails,
  can: (permission: Permission) => boolean,
) => {
  const isSold = status === ORDER_STATUS.SOLD;
  const wasPaidThroughKataar = checkoutId !== null;
  return {
    canRefund: isSold && wasPaidThroughKataar && can(PERMISSION.ORDER_REFUND),
    canCancel:
      isSold &&
      !wasPaidThroughKataar &&
      can(boxOffice ? PERMISSION.SALE_OPERATE : PERMISSION.ORDER_REFUND),
    canRetry: refundRefused && can(PERMISSION.ORDER_REFUND),
  };
};
