import { MAX_EVENT_NAME } from '@kataar/shared';
import { Field } from '@/common/components/field';
import { AboutField } from '@/modules/shows/components/about-field';
import { ExploreSwitch } from '@/modules/shows/components/explore-switch';
import { PosterField } from '@/modules/shows/components/poster-field';
import { RulesFields } from '@/modules/shows/components/rules-fields';
import { TypeFields } from '@/modules/shows/components/type-fields';
import { VideoField } from '@/modules/shows/components/video-field';
import { VisitFields } from '@/modules/shows/components/visit-fields';
import { WhenFields } from '@/modules/shows/components/when-fields';
import { eventKindOf } from '@/modules/shows/helpers/event-form';
import type { DetailsStepProps } from '@/modules/shows/types/components';

export const DetailsStep = ({
  form,
  seed,
  upload,
  film,
  people,
  errors,
  change,
  leaveField,
  hourCycle,
  inSeries,
  isPass,
}: DetailsStepProps) => {
  return (
    <>
      <Field
        label="Event name"
        value={form.name}
        maxLength={MAX_EVENT_NAME}
        autoComplete="off"
        error={errors.name}
        onChange={(event) => change({ name: event.target.value })}
        onBlur={() => leaveField('name')}
      />
      <TypeFields form={form} errors={errors} change={change} leaveField={leaveField} />
      <WhenFields
        form={form}
        errors={errors}
        change={change}
        leaveField={leaveField}
        hourCycle={hourCycle}
        inSeries={inSeries}
      />
      <PosterField
        seed={seed}
        name={form.name.trim()}
        picture={form.poster}
        upload={upload}
        onTakeAway={() => change({ poster: null })}
      />
      <VideoField video={form.video} words={form.videoWords} upload={film} onChange={change} />
      <AboutField
        value={form.about}
        error={errors.about}
        onChange={(about) => change({ about })}
        onBlur={() => leaveField('about')}
      />
      <VisitFields
        event={eventKindOf(form)}
        form={form.visit}
        errors={errors}
        change={(part) => change({ visit: { ...form.visit, ...part } })}
        leaveField={leaveField}
      />
      {people}
      <RulesFields form={form} errors={errors} change={change} leaveField={leaveField} />
      {!isPass && (
        <ExploreSwitch on={form.onExplore} onChange={(onExplore) => change({ onExplore })} />
      )}
    </>
  );
};
