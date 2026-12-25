/** Adds another company's script to the page. */
export const loadScript = (src: string): Promise<void> => {
  return new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = src;
    script.addEventListener('load', () => resolve());
    script.addEventListener('error', () => {
      script.remove(); // so another try loads it again
      reject(new Error(`${src} could not be loaded`));
    });
    document.head.append(script);
  });
};
