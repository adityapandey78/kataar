export interface RazorpayOptions {
  key: string;
  order_id: string;
  name: string;
  description: string;
  prefill: { email: string };
  handler(): void;
  modal: { ondismiss(): void };
}
