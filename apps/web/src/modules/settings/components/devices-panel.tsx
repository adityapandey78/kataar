'use client';
import { Notice } from '@/common/components/notice';
import { BlankRows, Panel, Row, Rows } from '@/common/components/panel';
import { TextButton } from '@/common/components/text-button';
import { LoadingOrError } from '@/common/components/waiting';
import { NOTICE_TONE } from '@/common/constants/looks';
import { explainAuth } from '@/common/helpers/auth-message';
import { formatWhen } from '@/common/helpers/when';
import { useAccount } from '@/common/hooks/use-account';
import { useAction } from '@/common/hooks/use-action';
import type { ActionMessages } from '@/common/types/helpers';
import type { QueryResult } from '@/common/types/hooks';
import { deviceName } from '@/modules/settings/helpers/device-name';
import { deviceLoggedOut, OTHERS_LOGGED_OUT } from '@/modules/settings/helpers/settings-messages';
import { endOtherSessions, endSession } from '@/modules/settings/services/settings-api';
import type { Device } from '@/modules/settings/types/services';

export const DevicesPanel = ({
  data: devices,
  error: loadError,
  reload,
}: Pick<QueryResult<Device[]>, 'data' | 'error' | 'reload'>) => {
  const { busy, pressed, error, run } = useAction(explainAuth);
  /** Busy until the new list is there, so nobody acts on the old one. */
  const logOut = (
    endSessions: () => Promise<unknown>,
    messages: ActionMessages,
    buttonName?: string,
  ) => void run(() => endSessions().finally(reload), messages, { buttonName });
  return (
    <Panel
      title="Signed in on"
      aside={
        devices &&
        devices.length > 1 && (
          <TextButton
            busy={busy && !pressed}
            disabled={busy}
            className="text-ink"
            onClick={() => logOut(endOtherSessions, OTHERS_LOGGED_OUT)}
          >
            Log out the others
          </TextButton>
        )
      }
    >
      {error && <Notice tone={NOTICE_TONE.FAILED}>{error}</Notice>}
      {(loadError || !devices) && (
        <LoadingOrError what="your devices" error={loadError} onRetry={reload}>
          <BlankRows rows={2} />
        </LoadingOrError>
      )}
      <Rows>
        {devices?.map((device) => (
          <DeviceRow
            key={device.token}
            device={device}
            isAnyBusy={busy}
            isLoggingOut={busy && pressed === device.token}
            onLogOut={(name) =>
              logOut(() => endSession(device.token), deviceLoggedOut(name), device.token)
            }
          />
        ))}
      </Rows>
    </Panel>
  );
};

const DeviceRow = ({
  device: { userAgent, updatedAt, isCurrent },
  isAnyBusy,
  isLoggingOut,
  onLogOut,
}: {
  device: Device;
  isAnyBusy: boolean;
  isLoggingOut: boolean;
  onLogOut(name: string): void;
}) => {
  const { account } = useAccount();
  const name = deviceName(userAgent);
  return (
    <Row
      title={name}
      detail={isCurrent ? 'This device' : `Last seen ${formatWhen(updatedAt, account.preferences)}`}
      action={
        !isCurrent && (
          <TextButton
            busy={isLoggingOut}
            disabled={isAnyBusy}
            aria-label={`Log out ${name}`}
            onClick={() => onLogOut(name)}
          >
            Log out
          </TextButton>
        )
      }
    />
  );
};
