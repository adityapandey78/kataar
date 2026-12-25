'use client';
import { type ComponentProps, type ReactNode, type Ref, useId } from 'react';
import { Cross, Info, Search } from '@/common/components/icons';
import { useFieldProblem } from '@/common/hooks/use-field-problem';
import '@/common/components/controls.css';

interface Around {
  label: string;
  hint?: ReactNode;
  error?: string | null;
}

/** A labelled input. The hint and any error are read out with it. Without an `error` of the page's own it says what the browser finds wrong. `before` stands inside it, like a currency sign. */
export const Field = ({
  label,
  hint,
  error: said,
  before,
  className = '',
  ...input
}: ComponentProps<'input'> & Around & { before?: string }) => {
  const id = useId();
  const { problem, ...checks } = useFieldProblem();
  const error = said ?? problem;
  return (
    <Labelled {...{ id, label, hint, error }}>
      <span className="relative block">
        {before && (
          <span aria-hidden className="absolute inset-y-0 left-4 flex items-center text-mute">
            {before}
          </span>
        )}
        <input
          id={id}
          aria-invalid={error ? true : undefined}
          aria-describedby={hint || error ? `${id}-note` : undefined}
          {...checks}
          {...input}
          className={`field ${before ? '!pl-9' : ''} ${className}`}
        />
      </span>
    </Labelled>
  );
};

export const TextArea = ({
  label,
  hint,
  error: said,
  className = '',
  ...area
}: ComponentProps<'textarea'> & Around) => {
  const id = useId();
  const { problem, ...checks } = useFieldProblem();
  const error = said ?? problem;
  return (
    <Labelled {...{ id, label, hint, error }}>
      <textarea
        id={id}
        aria-invalid={error ? true : undefined}
        aria-describedby={hint || error ? `${id}-note` : undefined}
        {...checks}
        {...area}
        className={`field block resize-y !py-3 leading-snug ${className}`}
      />
    </Labelled>
  );
};

/** A search box: a glass in front, and a cross of its own, which shows while there is something to clear. */
export const SearchField = ({
  label,
  hideLabel = false,
  ref,
  onClear,
  className = '',
  ...input
}: ComponentProps<'input'> & {
  label: string;
  hideLabel?: boolean;
  ref?: Ref<HTMLInputElement>;
  onClear(): void;
}) => {
  const id = useId();
  return (
    <Labelled {...{ id, label, hideLabel }}>
      <SearchFace onClear={onClear}>
        <input
          ref={ref}
          id={id}
          type="search"
          placeholder=" "
          autoComplete="off"
          autoCapitalize="none"
          spellCheck={false}
          enterKeyHint="search"
          {...input}
          className={`${SEARCH_INPUT} ${className}`}
        />
      </SearchFace>
    </Labelled>
  );
};

export const SEARCH_INPUT = 'field !pr-12 !pl-12';

/** What stands around the input of a search box. */
export const SearchFace = ({ onClear, children }: { onClear(): void; children: ReactNode }) => (
  <span className="search relative block">
    <Search className="pointer-events-none absolute top-1/2 left-4 z-1 size-5 -translate-y-1/2 text-mute" />
    {children}
    <button
      type="button"
      aria-label="Clear the search"
      data-name=""
      className="search-clear"
      onClick={(event) => {
        event.currentTarget.parentElement?.querySelector('input')?.focus();
        onClear();
      }}
    >
      <Cross className="size-4" />
    </button>
  </span>
);

const Labelled = ({
  id,
  label,
  hideLabel,
  hint,
  error,
  children,
}: Around & { id: string; hideLabel?: boolean; children: ReactNode }) => {
  return (
    <div className="min-w-0">
      <label htmlFor={id} className={hideLabel ? 'sr-only' : 'mb-1.5 block font-semibold'}>
        {label}
      </label>
      {children}
      {(hint || typeof error === 'string') && (
        <Beneath id={`${id}-note`} hint={hint} error={error} />
      )}
    </div>
  );
};

/** What stands under a control: how to fill it in, or what is wrong with it. A way on, like "Forgot it?", stays there either way. */
export const Beneath = ({ id, hint, error }: Omit<Around, 'label'> & { id: string }) => {
  return (
    <div id={id} className="mt-1.5 min-h-[1lh] text-[0.9375rem] leading-snug text-mute">
      {error && (
        <p key={error} className="field-wrong flex gap-2 font-medium text-alert">
          <Info className="mt-[0.15em] size-4" />
          <span className="min-w-0">{error}</span>
        </p>
      )}
      {(!error || typeof hint !== 'string') && hint}
    </div>
  );
};
