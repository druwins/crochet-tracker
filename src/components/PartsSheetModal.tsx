import React, { useState } from 'react';
import { CheckCircle2, Circle, Copy, Minus, Plus, Repeat2, Trash2 } from 'lucide-react';
import { ModalDialog } from './ModalDialog';
import {
  MAX_PART_REPEATS,
  createId,
  getPartCompletedRepeats,
  getPartRepeatCount,
  isPartCompleted,
  togglePartCompleted,
  updatePartRepeatCount,
  type ProjectPart,
} from '../types';
import { parsePartNameAndRepeat } from '../lib/patternParser';

interface PartsSheetModalProps {
  open: boolean;
  parts: ProjectPart[];
  activePartId: string;
  onClose: () => void;
  onSelectPart: (partId: string) => void;
  onUpdateParts: (nextParts: ProjectPart[], nextActiveId?: string) => void;
}

export const PartsSheetModal: React.FC<PartsSheetModalProps> = ({
  open,
  parts,
  activePartId,
  onClose,
  onSelectPart,
  onUpdateParts,
}) => {
  const [newPartName, setNewPartName] = useState('');
  const [newPartRepeats, setNewPartRepeats] = useState('1');

  const handleAddPart = (e: React.FormEvent) => {
    e.preventDefault();
    const parsedName = parsePartNameAndRepeat(newPartName);
    const trimmed = parsedName.name.trim();
    if (!trimmed) return;

    const explicitQty = parseInt(newPartRepeats, 10);
    const qty =
      !Number.isNaN(explicitQty) && explicitQty > 1
        ? Math.min(MAX_PART_REPEATS, explicitQty)
        : parsedName.repeatCount ?? 1;

    const part: ProjectPart = {
      id: createId('part'),
      name: trimmed,
      currentRound: 1,
      stitchCounter: 0,
      rounds: [],
      completed: false,
      ...(qty > 1 ? { repeatCount: qty, completedRepeats: 0 } : {}),
    };
    onUpdateParts([...parts, part], part.id);
    setNewPartName('');
    setNewPartRepeats('1');
  };

  const handleRename = (partId: string, name: string) => {
    onUpdateParts(parts.map((p) => (p.id === partId ? { ...p, name } : p)));
  };

  const handleChangeRepeats = (partId: string, nextRepeats: number) => {
    onUpdateParts(
      parts.map((p) => (p.id === partId ? updatePartRepeatCount(p, nextRepeats) : p))
    );
  };

  const handleDuplicate = (part: ProjectPart) => {
    const rc = getPartRepeatCount(part);
    const copy: ProjectPart = {
      ...part,
      id: createId('part'),
      name: `${part.name} (2)`,
      currentRound: 1,
      stitchCounter: 0,
      completed: false,
      roundStartedAt: undefined,
      ...(rc > 1 ? { repeatCount: rc, completedRepeats: 0 } : {}),
      rounds: part.rounds.map((r) => ({ ...r, id: createId('rnd') })),
    };
    const idx = parts.findIndex((p) => p.id === part.id);
    const next = [...parts];
    next.splice(idx + 1, 0, copy);
    onUpdateParts(next, copy.id);
  };

  const handleToggleDone = (partId: string) => {
    onUpdateParts(parts.map((p) => (p.id === partId ? togglePartCompleted(p) : p)));
  };

  const handleDelete = (partId: string) => {
    if (parts.length <= 1) return;
    const next = parts.filter((p) => p.id !== partId);
    const nextActive = partId === activePartId ? next[0].id : activePartId;
    onUpdateParts(next, nextActive);
  };

  return (
    <ModalDialog
      open={open}
      title="Project Parts"
      subtitle="Track separate pieces like Head, Body, or sections made multiple times (e.g. 2 legs, 6 sun rays)"
      onClose={onClose}
    >
      <div className="form-stack">
        <form className="add-part-form" onSubmit={handleAddPart}>
          <input
            type="text"
            className="text-input"
            placeholder="Part name (e.g. Sun Rays, Legs)"
            value={newPartName}
            onChange={(e) => setNewPartName(e.target.value)}
          />
          <label className="add-part-qty-wrap" title="How many times to make this section">
            <span className="add-part-qty-prefix" aria-hidden="true">
              ×
            </span>
            <input
              type="number"
              min={1}
              max={MAX_PART_REPEATS}
              className="text-input add-part-qty-input"
              aria-label="How many times to make this section"
              value={newPartRepeats}
              onChange={(e) => setNewPartRepeats(e.target.value)}
            />
          </label>
          <button type="submit" className="btn btn-primary" disabled={!newPartName.trim()}>
            <Plus size={18} />
            Add
          </button>
        </form>

        <div className="parts-manage-list">
          {parts.map((part) => {
            const isActive = part.id === activePartId;
            const repeatCount = getPartRepeatCount(part);
            const completedRepeats = getPartCompletedRepeats(part);
            const partDone = isPartCompleted(part);
            return (
              <div
                key={part.id}
                className={`part-manage-row ${isActive ? 'is-active' : ''} ${partDone ? 'is-done' : ''}`}
              >
                <button
                  type="button"
                  className="icon-btn"
                  aria-label={partDone ? 'Mark part in progress' : 'Mark part complete'}
                  title={partDone ? 'Completed' : 'Mark complete'}
                  onClick={() => handleToggleDone(part.id)}
                >
                  {partDone ? (
                    <CheckCircle2 size={20} className="done-icon" />
                  ) : (
                    <Circle size={20} />
                  )}
                </button>

                <div className="part-manage-main">
                  <input
                    type="text"
                    className="part-inline-input"
                    value={part.name}
                    aria-label="Part name"
                    onChange={(e) => handleRename(part.id, e.target.value)}
                    onFocus={() => onSelectPart(part.id)}
                  />
                  <span className="part-manage-meta">
                    {repeatCount > 1 ? `${completedRepeats}/${repeatCount} pieces · ` : ''}
                    Round {part.currentRound}
                    {part.rounds.length > 0 ? ` of ${part.rounds.length}` : ''}
                    {part.bookmark?.label ? ` · ${part.bookmark.label}` : ''}
                  </span>
                </div>

                <div
                  className={`part-repeat-stepper ${repeatCount > 1 ? 'is-multi' : ''}`}
                  role="group"
                  aria-label={`Quantity for ${part.name}`}
                  title="How many times to make this section"
                >
                  <button
                    type="button"
                    className="part-repeat-step-btn"
                    aria-label={`Decrease quantity for ${part.name}`}
                    disabled={repeatCount <= 1}
                    onClick={() => handleChangeRepeats(part.id, repeatCount - 1)}
                  >
                    <Minus size={12} />
                  </button>
                  <span className="part-repeat-step-val">
                    {repeatCount > 1 && <Repeat2 size={11} aria-hidden="true" />}×{repeatCount}
                  </span>
                  <button
                    type="button"
                    className="part-repeat-step-btn"
                    aria-label={`Increase quantity for ${part.name}`}
                    disabled={repeatCount >= MAX_PART_REPEATS}
                    onClick={() => handleChangeRepeats(part.id, repeatCount + 1)}
                  >
                    <Plus size={12} />
                  </button>
                </div>

                <div className="inline-btns">
                  <button
                    type="button"
                    className="icon-btn"
                    title="Duplicate as a separate part"
                    aria-label={`Duplicate ${part.name}`}
                    onClick={() => handleDuplicate(part)}
                  >
                    <Copy size={16} />
                  </button>
                  <button
                    type="button"
                    className="icon-btn danger-text"
                    title="Delete part"
                    aria-label={`Delete ${part.name}`}
                    disabled={parts.length <= 1}
                    onClick={() => handleDelete(part.id)}
                  >
                    <Trash2 size={16} />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </ModalDialog>
  );
};
