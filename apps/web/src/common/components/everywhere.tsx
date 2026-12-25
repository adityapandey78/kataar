'use client';
import { useEffect } from 'react';
import { Toasts } from '@/common/components/toasts';
import { watchNames } from '@/common/helpers/names';
import { listenForPresses } from '@/common/helpers/sound';

/** What every page has, buyer's or organizer's. Stands once in the root layout, before the page. */
export const Everywhere = () => {
  useEffect(watchNames, []);
  useEffect(listenForPresses, []);
  return <Toasts />;
};
