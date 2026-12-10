import React, { useState } from 'react';
import { CheckCircle2, Circle, Copy, Plus, Trash2 } from 'lucide-react';
import { ModalDialog } from './ModalDialog';
import { createId, type ProjectPart } from '../types';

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

  const handleAddPart = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newPartName.trim();
    if (!trimmed) return;
    const part: ProjectPart = {
      id: createId('part'),
      name: trimmed,
      currentRound: 1,
      stitchCounter: 0,
      rounds: [],
      completed: false,
    };
    onUpdateParts([...parts, part], part.id);
    setNewPartName('');
  };

  const handleRename = (partId: string, name: string) => {
    onUpdateParts(parts.map((p) => (p.id === partId ? { ...p, name } : p)));
  };

  const handleDuplicate = (part: ProjectPart) => {
    const copy: ProjectPart = {
      ...part,
      id: createId('part'),
      name: `${part.name} (2)`,
      currentRound: 1,
      stitchCounter: 0,
      completed: false,
      rounds: part.rounds.map((r) => ({ ...r, id: createId('rnd') })),
    };
    const idx = parts.findIndex((p) => p.id === part.id);
    const next = [...parts];
    next.splice(idx + 1, 0, copy);
    onUpdateParts(next, copy.id);
  };

  const handleToggleDone = (partId: string) => {
    onUpdateParts(parts.map((p) => (p.id === partId ? { ...p, completed: !p.completed } : p)));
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
      subtitle="Track separate pieces like Head, Body, or duplicate Arms"
      onClose={onClose}
    >
      <div className="form-stack">
        <form className="add-part-form" onSubmit={handleAddPart}>
          <input
            type="text"
            className="text-input"
            placeholder="Add part (e.g. Left Ear, Tail, Sleeve)"
            value={newPartName}
            onChange={(e) => setNewPartName(e.target.value)}
          />
          <button type="submit" className="btn btn-primary" disabled={!newPartName.trim()}>
            <Plus size={18} />
            Add
          </button>
        </form>

        <div className="parts-manage-list">
          {parts.map((part) => {
            const isActive = part.id === activePartId;
            return (
              <div
                key={part.id}
                className={`part-manage-row ${isActive ? 'is-active' : ''} ${part.completed ? 'is-done' : ''}`}
              >
                <button
                  type="button"
                  className="icon-btn"
                  aria-label={part.completed ? 'Mark part in progress' : 'Mark part complete'}
                  title={part.completed ? 'Completed' : 'Mark complete'}
                  onClick={() => handleToggleDone(part.id)}
                >
                  {part.completed ? (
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
                    Round {part.currentRound}
                    {part.rounds.length > 0 ? ` of ${part.rounds.length}` : ''}
                    {part.bookmark?.label ? ` · ${part.bookmark.label}` : ''}
                  </span>
                </div>

                <div className="inline-btns">
                  <button
                    type="button"
                    className="icon-btn"
                    title="Duplicate part (e.g. second arm)"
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
