import type { FileUpload } from '@/common/types/hooks';
import type { useWizardForm } from '@/modules/shows/hooks/use-wizard-form';

export const UploadNotes = ({
  posterUpload,
  videoUpload,
  personPictures,
}: Pick<ReturnType<typeof useWizardForm>, 'posterUpload' | 'videoUpload' | 'personPictures'>) => (
  <>
    <UploadNote
      upload={posterUpload}
      onItsWay="Your poster is still on its way. You can save as soon as it is here."
      failed="Your poster did not arrive. Choose it again under Details, or go on without it."
    />
    <UploadNote
      upload={videoUpload}
      onItsWay="Your video is still on its way. You can save as soon as it is ready."
      failed="Your video did not arrive. Choose it again under Details, or go on without it."
    />
    {personPictures.onTheWay && (
      <Note>
        A picture for the names on stage is still on its way. You can save as soon as it is here.
      </Note>
    )}
    {personPictures.failed && (
      <Note>
        A picture for the names on stage did not arrive. Choose it again under Details, or go on
        without it.
      </Note>
    )}
  </>
);

const UploadNote = ({
  upload: { progress, error },
  onItsWay,
  failed,
}: {
  upload: FileUpload;
  onItsWay: string;
  failed: string;
}) => (progress ?? error) && <Note>{progress ? onItsWay : failed}</Note>;

const Note = ({ children }: { children: string }) => (
  <output className="mt-8 block text-lg">{children}</output>
);
