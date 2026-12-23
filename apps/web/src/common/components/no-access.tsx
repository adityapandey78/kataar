import { Page } from '@/common/components/page';
import { ActionLink } from '@/common/components/text-button';

/** For a page opened by its address that the person's role does not cover. */
export const NoAccess = ({ to, cannot = `see ${to}`, who = 'An owner or admin can change that.' }: { to?: string; cannot?: string; who?: string }) => (
  <Page>
    <h1 className="display max-w-[16ch] text-[clamp(2.75rem,12vw,4rem)] lg:text-[5rem]">Your role cannot {cannot}</h1>
    <p className="mt-6 mb-3 text-lg text-mute">{who}</p>
    <ActionLink href="/dashboard">Back to today</ActionLink>
  </Page>
);
