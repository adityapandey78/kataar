import type { PaymentOptions } from './types/payment.ts';

/** Stands in for Razorpay's payment window. It is sent as text, so it may use nothing from outside itself. */
const install = (): void => {
  const payUrl = new URL('pay/', (document.currentScript as HTMLScriptElement).src);

  class PretendPayment {
    readonly options: PaymentOptions;

    constructor(options: PaymentOptions) {
      this.options = options;
    }

    open(): void {
      const { name, description, order_id: orderId, handler, modal } = this.options;
      const dialog = document.createElement('dialog');
      dialog.setAttribute('aria-label', 'Test payment');
      dialog.style.cssText =
        'margin:auto;width:min(24rem,calc(100vw - 2rem));padding:1.75rem;border-radius:.75rem;background:#fff;color:#16131a;box-shadow:0 30px 80px #000c';
      const line = (text: string, style: string) => {
        const element = document.createElement('p');
        element.textContent = text;
        element.style.cssText = style;
        dialog.append(element);
      };
      const button = (text: string, style: string, action: () => void) => {
        const element = document.createElement('button');
        element.textContent = text;
        element.style.cssText = `width:100%;min-height:3rem;border-radius:.5rem;font-weight:700;${style}`;
        element.addEventListener('click', action);
        dialog.append(element);
        return element;
      };
      line('Test payment', 'font-size:1.375rem;font-weight:800');
      line(`${description}, sold by ${name}`, 'margin-top:.25rem');
      line('Pretend money. Keep yours.', 'margin:1rem 0 1.5rem;color:#5b5560');

      let isPaid = false;
      const send = async () => {
        payButton.disabled = true;
        const answer = await fetch(new URL(orderId, payUrl), { method: 'POST' }).catch(() => null);
        if (!answer?.ok) {
          payButton.textContent = 'That did not work. Try again';
          payButton.disabled = false;
          return;
        }
        isPaid = true;
        dialog.close();
      };
      const payButton = button('Pay', 'background:#16131a;color:#fff', () => void send());
      button('Close without paying', 'margin-top:.5rem', () => dialog.close());
      dialog.addEventListener('close', () => {
        dialog.remove();
        if (isPaid) {
          handler();
        } else {
          modal.ondismiss();
        }
      });
      document.body.append(dialog);
      dialog.showModal();
    }
  }
  Object.assign(window, { Razorpay: PretendPayment });
};

/** `pnpm demo` serves it too, from the server that plays the payment provider. */
export const PAYMENT_WINDOW = `(${install})()`;
