import Link from 'next/link';
import { ButtonLink } from '@/common/components/button';
import type { ShellProps } from '@/modules/store/types';

export function Shell({ storeName, storeSlug, viewer, signInHref, onSignOut, children }: ShellProps) {
  return (
    <div className="flex min-h-dvh flex-col">
      <a href="#main" className="fixed top-2 left-2 z-50 -translate-y-20 rounded bg-ink px-4 py-3 font-bold text-canvas focus:translate-y-0">
        Skip to content
      </a>
      <header className="absolute inset-x-0 top-0 z-30">
        <div className="mx-auto flex h-18 max-w-[84rem] items-center justify-between gap-4 px-5 lg:px-10">
          <Link href={`/${storeSlug}`} className="display flex min-h-11 min-w-0 items-center text-xl drop-shadow-[0_1px_8px_rgb(0_0_0/.8)] lg:text-2xl">
            <span className="truncate py-1">{storeName}</span>
          </Link>
          <nav aria-label="Your account" className="flex shrink-0 items-center gap-3">
            {viewer ? (
              <>
                <ButtonLink href={`/${storeSlug}/tickets`} size="small">
                  My tickets
                </ButtonLink>
                <button type="button" popoverTarget="account" aria-label="Account" className="btn w-11 !px-0 uppercase" data-size="small">
                  {viewer.email[0]}
                </button>
                <div id="account" popover="auto" className="inset-auto top-18 right-5 m-0 w-72 rounded-lg bg-lifted p-5 text-ink shadow-[0_0_0_1px_var(--color-line),0_30px_60px_rgb(0_0_0/.8)] lg:right-[max(2.5rem,calc(50vw-39.5rem))]">
                  <p className="label text-mute">Signed in as</p>
                  <p className="mt-1 mb-5 font-semibold break-words">{viewer.email}</p>
                  <button type="button" className="btn w-full" data-size="small" onClick={onSignOut}>
                    Sign out
                  </button>
                </div>
              </>
            ) : (
              signInHref && (
                <ButtonLink href={signInHref} size="small">
                  Sign in
                </ButtonLink>
              )
            )}
          </nav>
        </div>
      </header>
      <main id="main" className="grow">
        {children}
      </main>
      <footer className="mx-auto flex w-full max-w-[84rem] items-center justify-between px-5 pt-16 pb-8 text-[0.9375rem] text-faint lg:px-10">
        <span>{storeName}</span>
        <Link href="/" className="flex min-h-11 items-center hover:text-ink">
          Ticketing by Kataar
        </Link>
      </footer>
    </div>
  );
}
