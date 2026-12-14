import React, { useState } from 'react';
import { EnvEntry, parseEnvPaste } from '@shared/lib/env-paste';
import SecretTextarea from '../atoms/SecretTextarea';

type AddSecretFormProps = {
  activeEnv: string;
  disabled: boolean;
  // Names already in this environment; pasted duplicates are skipped.
  existingNames: string[];
  onSubmit: (secrets: EnvEntry[]) => void;
};

export default function AddSecretForm({
  activeEnv,
  disabled,
  existingNames,
  onSubmit,
}: AddSecretFormProps) {
  const [form, setForm] = useState({ name: '', value: '' });
  const [batch, setBatch] = useState<EnvEntry[] | null>(null);

  const toAdd = (batch ?? []).filter(
    (e) => !existingNames.includes(e.name),
  );
  const canAdd = batch
    ? toAdd.length > 0
    : !!form.name.trim() && !!form.value.trim();

  function submit() {
    if (!canAdd || disabled) return;
    onSubmit(
      batch ? toAdd : [{ name: form.name.trim(), value: form.value }],
    );
    setForm({ name: '', value: '' });
    setBatch(null);
  }

  // Pasting `NAME=value` (or a whole .env) into the name field splits it.
  function handlePaste(e: React.ClipboardEvent) {
    const entries = parseEnvPaste(e.clipboardData.getData('text'));
    if (!entries) return;
    e.preventDefault();
    if (entries.length === 1) setForm(entries[0]);
    else setBatch(entries);
  }

  return (
    <form
      className="vault-add-form"
      onSubmit={(e) => {
        e.preventDefault();
        submit();
      }}
    >
      <div className="vault-add-label">
        {batch ? `Add ${batch.length} secrets` : 'New Secret'}
      </div>
      {batch ? (
        <ul className="vault-add-batch">
          {batch.map((entry) => {
            const exists = existingNames.includes(entry.name);
            return (
              <li
                key={entry.name}
                className={exists ? 'skipped' : undefined}
              >
                <span>{entry.name}</span>
                {exists && <span>exists, skipped</span>}
              </li>
            );
          })}
        </ul>
      ) : (
        <>
          <input
            className="vault-input secret-field-input"
            placeholder="NAME (or paste a .env snippet)"
            value={form.name}
            onPaste={handlePaste}
            onChange={(e) =>
              setForm((f) => ({ ...f, name: e.target.value }))
            }
            disabled={disabled}
          />
          <SecretTextarea
            placeholder="value"
            value={form.value}
            onChange={(value) => setForm((f) => ({ ...f, value }))}
            onSubmit={submit}
            disabled={disabled}
          />
        </>
      )}
      <div className="vault-add-actions">
        {batch && (
          <button
            className="vault-ghost-btn"
            type="button"
            onClick={() => setBatch(null)}
          >
            Back
          </button>
        )}
        <button
          className="vault-btn"
          type="submit"
          disabled={!canAdd || disabled}
        >
          {disabled
            ? 'Adding...'
            : batch
              ? `Add ${toAdd.length}`
              : 'Add'}
        </button>
      </div>
    </form>
  );
}
