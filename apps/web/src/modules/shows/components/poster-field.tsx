import { PICTURE_TYPES } from '@kataar/shared';
import { FileField } from '@/common/components/file-field';
import { Trash } from '@/common/components/icons';
import { Poster } from '@/common/components/poster';
import { TextButton } from '@/common/components/text-button';
import { UPLOAD_STEP } from '@/common/constants/progress';
import { isSmall, SHARP_FROM } from '@/common/helpers/poster-fit';
import type { PosterFieldProps } from '@/modules/shows/types/components';

export const PosterField = ({
  label = 'Poster, optional',
  hint = 'JPEG, PNG or WebP, up to 10 MB. Upright, 4 to 5, looks best. Without one we draw a poster for you.',
  seed,
  name,
  picture,
  upload,
  onRemove,
}: PosterFieldProps) => (
  <FileField
    label={label}
    chooseLabel={picture ? 'Choose another picture' : 'Choose a picture'}
    types={PICTURE_TYPES}
    hint={
      picture && isSmall(picture)
        ? `This picture is small, so buyers see it at its own size. From ${SHARP_FROM} pixels on the short side it can fill the poster.`
        : hint
    }
    upload={upload}
    progressText={{
      [UPLOAD_STEP.SENDING]: 'Sending your picture',
      [UPLOAD_STEP.CHECKING]: 'Checking your picture',
    }}
    aside={
      picture && (
        <TextButton
          onClick={() => {
            upload.stop();
            onRemove();
          }}
        >
          <Trash />
          Take the picture away
        </TextButton>
      )
    }
  >
    <Poster seed={seed} name={name} picture={picture} className="aspect-[4/5] w-20 shrink-0" />
  </FileField>
);
