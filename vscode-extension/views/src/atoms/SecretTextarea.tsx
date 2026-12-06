import React, { useState } from 'react';
import { describeValue } from '@shared/lib/env-paste';
import { useMaskedTextarea } from '@shared/hooks/use-masked-textarea';
import { SECRET_FIELD_PROPS } from '@shared/lib/mask';
import IconButton from './IconButton';
import { EyeIcon, EyeOffIcon } from './icons';

type SecretTextareaProps = {
  value: string;
  onChange: (value: string) => void;
  // Fired on ⌘/Ctrl+Enter; plain Enter adds a newline.
  onSubmit?: () => void;
  onCancel?: () => void;
  placeholder?: string;
  disabled?: boolean;
  autoFocus?: boolean;
};

const MOD_KEY = /Mac/.test(navigator.userAgent) ? '⌘' : 'Ctrl+';

export default function SecretTextarea({
  value,
  onChange,
  onSubmit,
  onCancel,
  placeholder,
  disabled,
  autoFocus,
}: SecretTextareaProps) {
  const [revealed, setRevealed] = useState(false);
  const masking = useMaskedTextarea({
    value,
    onChange,
    masked: !revealed,
  });
  const hint = [
    describeValue(value),
    onSubmit && `${MOD_KEY}Enter to save`,
  ]
    .filter(Boolean)
    .join(' · ');

  return (
    <div className="secret-textarea">
      <div className="secret-textarea-field">
        <textarea
          {...SECRET_FIELD_PROPS}
          ref={masking.ref}
          className="vault-input secret-textarea-input"
          rows={1}
          placeholder={placeholder}
          value={masking.value}
          disabled={disabled}
          autoFocus={autoFocus}
          onChange={masking.onChange}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) {
              e.preventDefault();
              onSubmit?.();
            }
            if (e.key === 'Escape') onCancel?.();
          }}
        />
        <IconButton
          type="button"
          onClick={() => setRevealed((r) => !r)}
          title={revealed ? 'Hide' : 'Show'}
          aria-label={revealed ? 'Hide value' : 'Show value'}
        >
          {revealed ? <EyeOffIcon /> : <EyeIcon />}
        </IconButton>
      </div>
      {hint && <div className="secret-textarea-hint">{hint}</div>}
    </div>
  );
}
