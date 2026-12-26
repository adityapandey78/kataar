import { MAX_SUGGESTED_TYPE } from '@kataar/shared';
import { SearchableSelect } from '@/common/components/controls';
import { Field } from '@/common/components/field';
import {
  findTypeOptions,
  SOMETHING_ELSE,
  type TypeChoice,
  typeChoiceLabel,
} from '@/modules/shows/helpers/type-choice';
import type { TypeFieldsProps } from '@/modules/shows/types/components';

export const TypeFields = ({
  form: { type, ownType },
  errors,
  change,
  leaveField,
}: TypeFieldsProps) => (
  <>
    <SearchableSelect
      label="What is it?"
      value={type}
      valueText={typeChoiceLabel(type)}
      placeholder="Type a word: dandiya, trek"
      searchLabel="Search"
      emptyText=""
      hint="This decides where buyers find it."
      error={errors.type}
      findOptions={findTypeOptions}
      onChange={(value) => change({ type: value as TypeChoice })}
    />
    {type === SOMETHING_ELSE && (
      <Field
        label="What would you call it?"
        value={ownType}
        maxLength={MAX_SUGGESTED_TYPE}
        autoComplete="off"
        hint="Buyers do not see this word. We read all of them and make new types from them. Your event is on Explore, but under no category."
        error={errors.ownType}
        onChange={(event) => change({ ownType: event.target.value })}
        onBlur={() => leaveField('ownType')}
      />
    )}
  </>
);
