/** What our checkout hands to Razorpay's script. */
export interface PaymentOptions {
  name: string;
  description: string;
  order_id: string;
  handler(): void;
  modal: { ondismiss(): void };
}
