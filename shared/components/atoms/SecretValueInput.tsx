import { useState } from 'react';
import { ActionIcon, Textarea, Tooltip } from '@mantine/core';
import { IconEye, IconEyeOff } from '@tabler/icons-react';
import { describeValue } from '../../lib/env-paste';
import { useMaskedTextarea } from '../../hooks/use-masked-textarea';
import { SECRET_FIELD_PROPS } from '../../lib/mask';

export type SecretValueInputProps = {
  value: string;
  onChange: (value: string) => void;
  // Fired on ⌘/Ctrl+Enter; plain Enter adds a newline.
  onSubmit?: () => void;
  label?: string;
  placeholder?: string;
  disabled?: boolean;
  autoFocus?: boolean;
};

const MOD_KEY =
  typeof navigator !== 'undefined' &&
  /Mac|iPhone|iPad/.test(navigator.userAgent)
    ? '⌘'
    : 'Ctrl+';

export const SecretValueInput = ({
  value,
  onChange,
  onSubmit,
  label = 'Value',
  placeholder,
  disabled,
  autoFocus,
}: SecretValueInputProps) => {
  const [revealed, setRevealed] = useState(false);
  const meta = describeValue(value);
  const masking = useMaskedTextarea({
    value,
    onChange,
    masked: !revealed,
  });

  return (
    <Textarea
      {...SECRET_FIELD_PROPS}
      label={label}
      placeholder={placeholder}
      ref={masking.ref}
      value={masking.value}
      disabled={disabled}
      autoFocus={autoFocus}
      autosize
      minRows={1}
      maxRows={10}
      description={[meta, onSubmit && `${MOD_KEY}Enter to save`]
        .filter(Boolean)
        .join(' · ')}
      inputWrapperOrder={['label', 'input', 'description', 'error']}
      onChange={masking.onChange}
      onKeyDown={(e) => {
        if (e.key === 'Enter' && (e.metaKey || e.ctrlKey) && onSubmit) {
          e.preventDefault();
          onSubmit();
        }
      }}
      rightSection={
        <Tooltip label={revealed ? 'Hide' : 'Show'}>
          <ActionIcon
            variant={'subtle'}
            color={'gray'}
            aria-label={revealed ? 'Hide value' : 'Show value'}
            onClick={() => setRevealed((r) => !r)}
          >
            {revealed ? <IconEyeOff size={16} /> : <IconEye size={16} />}
          </ActionIcon>
        </Tooltip>
      }
      // Pin the toggle to the first line as the field grows.
      rightSectionProps={{
        style: { alignItems: 'flex-start', paddingTop: 4 },
      }}
      styles={{
        input: {
          fontFamily: 'monospace',
          fontSize: 'var(--mantine-font-size-sm)',
          wordBreak: 'break-all',
        },
      }}
    />
  );
};
