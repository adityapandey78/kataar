/** Something to copy into a terminal or an editor. Scrolls by itself, also with the keyboard. */
export const Code = ({ label, children }: { label: string; children: string }) => (
  <pre
    // oxlint-disable-next-line jsx-a11y/no-noninteractive-tabindex -- without it a keyboard cannot reach the end of a long line
    tabIndex={0}
    aria-label={label}
    className="my-4 overflow-x-auto rounded-lg bg-lifted p-4 font-mono text-[0.9375rem] leading-relaxed"
  >
    <code>{children}</code>
  </pre>
);
