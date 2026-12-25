// Stands in for Razorpay's payment window in `pnpm demo`. No money moves.
const PAYMENTS = new URL(document.currentScript.src).origin;

window.Razorpay = class {
  constructor(options) {
    this.options = options;
  }

  open() {
    const { name, description, order_id: orderId, handler, modal } = this.options;
    const dialog = document.createElement('dialog');
    dialog.setAttribute('aria-label', 'Test payment');
    dialog.style.cssText =
      'margin:auto;width:min(24rem,calc(100vw - 2rem));padding:1.75rem;border-radius:.75rem;background:#fff;color:#16131a;box-shadow:0 30px 80px #000c';
    const line = (text, style) => {
      const element = document.createElement('p');
      element.textContent = text;
      element.style.cssText = style;
      dialog.append(element);
    };
    line('Test payment', 'font-size:1.375rem;font-weight:800');
    line(`${description}, sold by ${name}`, 'margin-top:.25rem');
    line(
      'This window replaces Razorpay in the local demo. No money moves.',
      'margin:1rem 0 1.5rem;color:#5b5560',
    );
    const button = (text, style, action) => {
      const element = document.createElement('button');
      element.textContent = text;
      element.style.cssText = `width:100%;min-height:3rem;border-radius:.5rem;font-weight:700;${style}`;
      element.addEventListener('click', action);
      dialog.append(element);
      return element;
    };
    let paid = false;
    const pay = button('Pay', 'background:#16131a;color:#fff', async () => {
      pay.disabled = true;
      const answer = await fetch(`${PAYMENTS}/pay/${orderId}`, { method: 'POST' }).catch(
        () => null,
      );
      if (!answer?.ok) {
        pay.textContent = 'That did not work. Try again';
        pay.disabled = false;
        return;
      }
      paid = true;
      dialog.close();
    });
    button('Close without paying', 'margin-top:.5rem', () => dialog.close());
    dialog.addEventListener('close', () => {
      dialog.remove();
      if (paid) {
        handler();
      } else {
        modal.ondismiss();
      }
    });
    document.body.append(dialog);
    dialog.showModal();
  }
};
