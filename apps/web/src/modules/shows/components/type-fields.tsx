import { MAX_SUGGESTED_TYPE } from '@kataar/shared';
import { Choice } from '@/common/components/controls';
import { Field } from '@/common/components/field';
import type { Errors, TypeForm } from '@/modules/shows/helpers/event-form';
import {
  choiceLabel,
  SOMETHING_ELSE,
  type TypeChoice,
  typesFor,
} from '@/modules/shows/helpers/type-choice';

interface Props {
  form: TypeForm;
  errors: Errors;
  change(part: Partial<TypeForm>): void;
  leaveField(field: string): void;
}

/** What an event is: one of our types, or a word of the organizer's own. */
export const TypeFields = ({ form: { type, ownType }, errors, change, leaveField }: Props) => (
  <>
    <Choice
      label="What is it?"
      value={type}
      shown={choiceLabel(type)}
      placeholder="Type a word: dandiya, trek"
      search="Search"
      nothing=""
      hint="This decides where buyers find it."
      error={errors.type}
      find={typesFor}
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
