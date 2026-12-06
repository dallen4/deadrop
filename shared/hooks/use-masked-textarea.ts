import {
  type ChangeEvent,
  useEffect,
  useLayoutEffect,
  useRef,
} from 'react';
import { applyMaskedEdit, maskValue } from '../lib/mask';

// Masks a textarea without CSS tricks: while masked the DOM only ever holds
// mask chars, and edits are mapped back onto the real value by caret.
export function useMaskedTextarea({
  value,
  onChange,
  masked,
}: {
  value: string;
  onChange: (value: string) => void;
  masked: boolean;
}) {
  const ref = useRef<HTMLTextAreaElement>(null);
  const selection = useRef({ start: 0, end: 0 });
  const caret = useRef<number | null>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el || !masked) return;
    const snapshot = (e: InputEvent) => {
      // Undo and drag-drop replay masked text the mapping can't place.
      if (
        e.inputType.startsWith('history') ||
        e.inputType === 'insertFromDrop' ||
        e.inputType === 'deleteByDrag'
      ) {
        e.preventDefault();
        return;
      }
      selection.current = {
        start: el.selectionStart,
        end: el.selectionEnd,
      };
    };
    el.addEventListener('beforeinput', snapshot);
    return () => el.removeEventListener('beforeinput', snapshot);
  }, [masked]);

  // Re-rendering the mask resets the cursor, so put it back.
  useLayoutEffect(() => {
    if (caret.current === null || !ref.current) return;
    ref.current.setSelectionRange(caret.current, caret.current);
    caret.current = null;
  });

  const handleChange = (e: ChangeEvent<HTMLTextAreaElement>) => {
    const el = e.currentTarget;
    if (!masked) return onChange(el.value);
    caret.current = el.selectionStart;
    onChange(
      applyMaskedEdit(
        value,
        selection.current,
        el.value,
        el.selectionStart,
      ),
    );
  };

  return {
    ref,
    value: masked ? maskValue(value) : value,
    onChange: handleChange,
  };
}
