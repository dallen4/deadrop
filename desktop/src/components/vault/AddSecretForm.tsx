import { type ClipboardEvent, useState } from 'react';
import {
  Badge,
  Button,
  Divider,
  Group,
  Modal,
  ScrollArea,
  Stack,
  Text,
  TextInput,
} from '@mantine/core';
import { SecretValueInput } from '@shared/components';
import { EnvEntry, parseEnvPaste } from '@shared/lib/env-paste';
import { AddRowButton } from './AddRowButton';
import { TargetDetails } from './TargetDetails';

export const AddSecretForm = ({
  disabled,
  vaultName,
  cloudName,
  environment,
  existingNames,
  onSubmit,
}: {
  disabled: boolean;
  vaultName: string;
  cloudName?: string;
  environment: string;
  // Names already in this environment; pasted duplicates are skipped.
  existingNames: string[];
  onSubmit: (name: string, value: string) => Promise<void>;
}) => {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState('');
  const [value, setValue] = useState('');
  const [batch, setBatch] = useState<EnvEntry[] | null>(null);

  const close = () => {
    setOpen(false);
    setName('');
    setValue('');
    setBatch(null);
  };

  const handleSubmit = async () => {
    if (!name.trim() || !value) return;
    await onSubmit(name.trim(), value);
    close();
  };

  const toAdd = (batch ?? []).filter(
    (e) => !existingNames.includes(e.name),
  );

  const handleBatchSubmit = async () => {
    for (const entry of toAdd) await onSubmit(entry.name, entry.value);
    close();
  };

  // Pasting `NAME=value` (or a whole .env) into the name field splits it.
  const handlePaste = (e: ClipboardEvent) => {
    const entries = parseEnvPaste(e.clipboardData.getData('text'));
    if (!entries) return;
    e.preventDefault();
    if (entries.length === 1) {
      setName(entries[0].name);
      setValue(entries[0].value);
    } else setBatch(entries);
  };

  return (
    <>
      <AddRowButton
        label={'Add secret'}
        onClick={() => setOpen(true)}
      />
      <Modal
        centered
        opened={open}
        onClose={close}
        title={batch ? `Add ${batch.length} secrets` : 'New secret'}
        size={'lg'}
      >
        <Stack gap={'md'}>
          <TargetDetails
            vaultName={vaultName}
            cloudName={cloudName}
            environment={environment}
          />

          <Divider />

          {batch ? (
            <ScrollArea.Autosize mah={300}>
              <Stack gap={6}>
                {batch.map((entry) => (
                  <Group
                    key={entry.name}
                    justify={'space-between'}
                    wrap={'nowrap'}
                  >
                    <Text ff={'monospace'} size={'sm'} truncate>
                      {entry.name}
                    </Text>
                    {existingNames.includes(entry.name) && (
                      <Badge variant={'light'} color={'gray'}>
                        exists, skipped
                      </Badge>
                    )}
                  </Group>
                ))}
              </Stack>
            </ScrollArea.Autosize>
          ) : (
            <>
              <TextInput
                label={'Name'}
                placeholder={'API_KEY'}
                description={'Paste a .env snippet to add several'}
                inputWrapperOrder={[
                  'label',
                  'input',
                  'description',
                  'error',
                ]}
                value={name}
                autoFocus
                onPaste={handlePaste}
                onChange={(e) => setName(e.currentTarget.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') void handleSubmit();
                }}
              />
              <SecretValueInput
                placeholder={'secret value'}
                value={value}
                onChange={setValue}
                onSubmit={() => void handleSubmit()}
              />
            </>
          )}

          <Group justify={'flex-end'}>
            <Button
              variant={'subtle'}
              onClick={batch ? () => setBatch(null) : close}
            >
              {batch ? 'Back' : 'Cancel'}
            </Button>
            <Button
              loading={disabled}
              disabled={batch ? !toAdd.length : !name.trim() || !value}
              onClick={() =>
                void (batch ? handleBatchSubmit() : handleSubmit())
              }
            >
              {batch ? `Add ${toAdd.length}` : 'Add'}
            </Button>
          </Group>
        </Stack>
      </Modal>
    </>
  );
};
