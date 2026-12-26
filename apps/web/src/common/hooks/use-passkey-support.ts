'use client';
import { useSyncExternalStore } from 'react';
import { neverChanges } from '@/common/helpers/never-changes';

const hasPasskeys = () => 'PublicKeyCredential' in window;
/** The server cannot know, so the first drawing goes without them. */
const unknownOnServer = () => false;

/** Whether this browser can sign in with a passkey. */
export const usePasskeySupport = (): boolean =>
  useSyncExternalStore(neverChanges, hasPasskeys, unknownOnServer);
