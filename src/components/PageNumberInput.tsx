import React, { useEffect, useRef, useState } from 'react';
import { Minus, Plus } from 'lucide-react';
import {
  clampPageNumber,
  commitPageDraft,
  parseInRangePageDraft,
  sanitizePageDraft,
  stepPageNumber,
} from '../lib/pageInput';

interface PageNumberInputProps {
  value: number;
  min: number;
  max: number;
  onChange: (nextValue: number) => void;
  ariaLabel: string;
  inputClassName?: string;
  wrapperClassName?: string;
  enterKeyHint?: 'go' | 'done' | 'next';
  /**
   * When true, updates the parent as soon as the typed digits are already inside [min, max]
   * without mutating the draft string (empty or partial numbers like "2" stay untouched until blur).
   */
  commitWhileTyping?: boolean;
  /** Renders touch-friendly - / + buttons around the input for phones without arrow keys. */
  showSteppers?: boolean;
  decreaseAriaLabel?: string;
  increaseAriaLabel?: string;
}

export const PageNumberInput: React.FC<PageNumberInputProps> = ({
  value,
  min,
  max,
  onChange,
  ariaLabel,
  inputClassName = 'page-jump-input',
  wrapperClassName,
  enterKeyHint = 'done',
  commitWhileTyping = false,
  showSteppers = false,
  decreaseAriaLabel,
  increaseAriaLabel,
}) => {
  const clampedProp = clampPageNumber(value, min, max);
  const [draft, setDraft] = useState<string>(() => String(clampedProp));
  const draftRef = useRef<string>(draft);
  const focusedRef = useRef<boolean>(false);
  const dirtyRef = useRef<boolean>(false);

  const updateDraft = (next: string) => {
    draftRef.current = next;
    setDraft(next);
  };

  // Sync external value/bound changes when the user is not actively typing a draft
  useEffect(() => {
    if (!focusedRef.current || !dirtyRef.current) {
      updateDraft(String(clampedProp));
    }
  }, [clampedProp]);

  const commitDraft = () => {
    const resolved = commitPageDraft(draftRef.current, clampedProp, min, max);
    dirtyRef.current = false;
    updateDraft(String(resolved));
    if (resolved !== value) {
      onChange(resolved);
    }
  };

  const handleStep = (delta: number) => {
    const current = commitPageDraft(draftRef.current, clampedProp, min, max);
    const next = stepPageNumber(current, delta, min, max);
    dirtyRef.current = false;
    updateDraft(String(next));
    if (next !== value) {
      onChange(next);
    }
  };

  const handleFocus = (e: React.FocusEvent<HTMLInputElement>) => {
    focusedRef.current = true;
    dirtyRef.current = false;
    const el = e.currentTarget;
    requestAnimationFrame(() => {
      if (document.activeElement === el) {
        el.select();
      }
    });
  };

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const cleaned = sanitizePageDraft(e.target.value);
    dirtyRef.current = true;
    updateDraft(cleaned);

    if (commitWhileTyping) {
      const valid = parseInRangePageDraft(cleaned, min, max);
      if (valid !== null && valid !== value) {
        onChange(valid);
      }
    }
  };

  const handleBlur = () => {
    focusedRef.current = false;
    commitDraft();
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.nativeEvent.isComposing) return;
    if (e.key === 'Enter') {
      e.preventDefault();
      commitDraft();
      e.currentTarget.blur();
    } else if (e.key === 'Escape') {
      e.preventDefault();
      dirtyRef.current = false;
      updateDraft(String(clampedProp));
      e.currentTarget.blur();
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      handleStep(1);
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      handleStep(-1);
    }
  };

  const inputEl = (
    <input
      type="text"
      inputMode="numeric"
      pattern="[0-9]*"
      autoComplete="off"
      autoCorrect="off"
      autoCapitalize="none"
      spellCheck={false}
      enterKeyHint={enterKeyHint}
      value={draft}
      aria-label={ariaLabel}
      className={inputClassName}
      onFocus={handleFocus}
      onChange={handleChange}
      onBlur={handleBlur}
      onKeyDown={handleKeyDown}
    />
  );

  if (!showSteppers) {
    return inputEl;
  }

  const displayNumeric = parseInRangePageDraft(draft, min, max) ?? clampedProp;

  return (
    <span className={`page-stepper ${wrapperClassName ?? ''}`.trim()}>
      <button
        type="button"
        className="page-stepper-btn"
        aria-label={decreaseAriaLabel || `Decrease ${ariaLabel.toLowerCase()}`}
        disabled={displayNumeric <= min}
        onClick={() => handleStep(-1)}
      >
        <Minus size={14} aria-hidden="true" />
      </button>
      {inputEl}
      <button
        type="button"
        className="page-stepper-btn"
        aria-label={increaseAriaLabel || `Increase ${ariaLabel.toLowerCase()}`}
        disabled={displayNumeric >= max}
        onClick={() => handleStep(1)}
      >
        <Plus size={14} aria-hidden="true" />
      </button>
    </span>
  );
};
