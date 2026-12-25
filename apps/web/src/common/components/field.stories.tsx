import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { useState } from 'react';
import { Select } from '@/common/components/controls';
import { Field, SearchField, TextArea } from '@/common/components/field';
import { Switch } from '@/common/components/switch';

export default { title: 'Fields' } satisfies Meta;

const ROLES = ['Support', 'Finance', 'Admin'].map((name) => ({ value: name, label: name }));

export const Fields: StoryObj = {
  render: () => {
    const [search, setSearch] = useState('asha');
    const [role, setRole] = useState('Support');
    const [on, setOn] = useState(true);
    return (
      <div className="grid max-w-md gap-8">
        <Field
          label="Email"
          type="email"
          hint="We send a code to it."
          defaultValue="asha@example.com"
        />
        <Field
          label="Email"
          type="email"
          error="That email is not complete."
          defaultValue="asha@"
        />
        <Field label="Price" before="₹" inputMode="numeric" defaultValue="1800" />
        <SearchField
          label="Email or order number"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          onClear={() => setSearch('')}
        />
        <Select label="Role" value={role} options={ROLES} onChange={setRole} />
        <TextArea label="Description" rows={3} defaultValue="Doors open at eight." />
        <Switch on={on} onChange={setOn}>
          Sounds
        </Switch>
      </div>
    );
  },
};
