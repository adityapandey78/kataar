import { type ComponentProps, type ReactNode, type Ref, useId } from 'react';
import { Cross } from '@/common/components/cross';
import '@/common/components/controls.css';

interface Around {
  label: string;
  hint?: ReactNode;
  error?: string | null;
}

/** A labelled input. The hint and any error are read out with it. `before` stands inside it, like a currency sign. */
export function Field({ label, hint, error, before, className = '', ...input }: ComponentProps<'input'> & Around & { before?: string }) {
  const id = useId();
  return (
    <Labelled {...{ id, label, hint, error }}>
      <span className="relative block">
        {before && (
          <span aria-hidden className="absolute inset-y-0 left-4 flex items-center text-mute">
            {before}
          </span>
        )}
        <input id={id} aria-invalid={error ? true : undefined} aria-describedby={hint || error ? `${id}-note` : undefined} {...input} className={`field ${before ? '!pl-9' : ''} ${className}`} />
      </span>
    </Labelled>
  );
}

export function TextArea({ label, hint, error, className = '', ...area }: ComponentProps<'textarea'> & Around) {
  const id = useId();
  return (
    <Labelled {...{ id, label, hint, error }}>
      <textarea id={id} aria-invalid={error ? true : undefined} aria-describedby={hint || error ? `${id}-note` : undefined} {...area} className={`field block resize-y !py-3 leading-snug ${className}`} />
    </Labelled>
  );
}

/** A search box with a cross of its own, which shows while there is something to clear. */
export function SearchField({ label, hideLabel = false, ref, onClear, className = '', ...input }: ComponentProps<'input'> & { label: string; hideLabel?: boolean; ref?: Ref<HTMLInputElement>; onClear(): void }) {
  const id = useId();
  return (
    <Labelled {...{ id, label, hideLabel }}>
      <span className="search relative block">
        <input ref={ref} id={id} type="search" placeholder=" " autoComplete="off" autoCapitalize="none" spellCheck={false} enterKeyHint="search" {...input} className={`field !pr-12 ${className}`} />
        <button
          type="button"
          aria-label="Clear the search"
          className="search-clear"
          onClick={(event) => {
            event.currentTarget.parentElement?.querySelector('input')?.focus();
            onClear();
          }}
        >
          <Cross />
        </button>
      </span>
    </Labelled>
  );
}

function Labelled({ id, label, hideLabel, hint, error, children }: Around & { id: string; hideLabel?: boolean; children: ReactNode }) {
  return (
    <div className="min-w-0">
      <label htmlFor={id} className={hideLabel ? 'sr-only' : 'mb-1.5 block font-semibold'}>
        {label}
      </label>
      {children}
      {(error || hint) && (
        <p id={`${id}-note`} className={`mt-1.5 text-[0.9375rem] leading-snug ${error ? 'font-medium text-alert' : 'text-mute'}`}>
          {error ?? hint}
        </p>
      )}
    </div>
  );
}
