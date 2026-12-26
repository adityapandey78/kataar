'use client';
import { useEffect } from 'react';
import { Toasts } from '@/common/components/toasts';
import { listenForPresses } from '@/common/helpers/sound';
import { startTooltips } from '@/common/helpers/tooltips';

/** Stands once in the root layout, before the page. */
export const Everywhere = () => {
  useEffect(startTooltips, []);
  useEffect(listenForPresses, []);
  return <Toasts />;
};
