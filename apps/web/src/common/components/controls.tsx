'use client';
import dynamic from 'next/dynamic';

// The controls that stand on React Aria. The library weighs half as much as a page, and nobody needs it before the first press,
// so it comes after the page. The server still draws the controls. Until the library is here on a later page, their place is kept.

const Field = () => <span aria-hidden className="mb-1.5 block h-[4.6875rem]" />;
const Pill = () => <span aria-hidden className="block h-11 w-28 shrink-0" />;
const Mark = () => <span aria-hidden className="help" />;
const Face = () => <span aria-hidden className="btn invisible w-11 !px-0" data-size="small" />;

export const Select = dynamic(() => import('@/common/components/aria/select').then((file) => file.Select), { loading: Field });
export const DatePicker = dynamic(() => import('@/common/components/aria/date-picker').then((file) => file.DatePicker), { loading: Field });
export const TimePicker = dynamic(() => import('@/common/components/aria/time-picker').then((file) => file.TimePicker), { loading: Field });
export const DaysFilter = dynamic(() => import('@/common/components/aria/days-filter').then((file) => file.DaysFilter), { loading: Pill });
export const Help = dynamic(() => import('@/common/components/aria/help').then((file) => file.Help), { loading: Mark });
export const DropMenu = dynamic(() => import('@/common/components/aria/drop').then((file) => file.DropMenu), { loading: Face });
/** Only when the browser does not let us copy, so its place is not kept. */
export const CopyByHand = dynamic(() => import('@/common/components/aria/copy-by-hand').then((file) => file.CopyByHand));
