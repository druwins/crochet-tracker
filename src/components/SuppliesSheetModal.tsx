import React from 'react';
import { Edit3, Palette, Wrench } from 'lucide-react';
import { ModalDialog } from './ModalDialog';
import {
  getProjectHooks,
  getProjectYarns,
  type CrochetProject,
} from '../types';

interface SuppliesSheetModalProps {
  open: boolean;
  project: CrochetProject;
  onClose: () => void;
  onEditSupplies: () => void;
}

export const SuppliesSheetModal: React.FC<SuppliesSheetModalProps> = ({
  open,
  project,
  onClose,
  onEditSupplies,
}) => {
  const hooks = getProjectHooks(project);
  const yarns = getProjectYarns(project);

  return (
    <ModalDialog
      open={open}
      title="Hooks, Yarns & Notes"
      subtitle={project.name}
      onClose={onClose}
    >
      <div className="form-stack">
        {/* Hooks list */}
        <section className="supplies-view-block">
          <h3 className="supplies-view-heading">
            <Wrench size={15} className="accent-icon" />
            Hooks ({hooks.length})
          </h3>
          {hooks.length === 0 ? (
            <p className="muted-note">No hooks recorded yet.</p>
          ) : (
            <ul className="supplies-view-list">
              {hooks.map((hook) => (
                <li key={hook.id} className="supply-view-item">
                  <strong>{hook.size}</strong>
                  {hook.note && <span className="supply-sub-note">{hook.note}</span>}
                </li>
              ))}
            </ul>
          )}
        </section>

        {/* Yarns list */}
        <section className="supplies-view-block">
          <h3 className="supplies-view-heading">
            <Palette size={15} className="accent-icon" />
            Yarns ({yarns.length})
          </h3>
          {yarns.length === 0 ? (
            <p className="muted-note">No yarns recorded yet.</p>
          ) : (
            <ul className="supplies-view-list">
              {yarns.map((yarn) => (
                <li key={yarn.id} className="supply-view-item is-yarn">
                  <div className="supply-yarn-top">
                    <strong>{yarn.color || yarn.name || 'Yarn'}</strong>
                    {yarn.color && yarn.name && (
                      <span className="supply-sub-note">{yarn.name}</span>
                    )}
                  </div>
                  {(yarn.weight || yarn.material) && (
                    <div className="supply-tags">
                      {yarn.weight && <span className="supply-tag">{yarn.weight}</span>}
                      {yarn.material && <span className="supply-tag">{yarn.material}</span>}
                    </div>
                  )}
                </li>
              ))}
            </ul>
          )}
        </section>

        {/* Notes */}
        {project.notes && (
          <section className="supplies-view-block">
            <h3 className="supplies-view-heading">Notes</h3>
            <p className="supplies-notes-body">{project.notes}</p>
          </section>
        )}

        <div className="dialog-actions">
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => {
              onClose();
              onEditSupplies();
            }}
          >
            <Edit3 size={16} />
            Edit Hooks &amp; Yarns
          </button>
        </div>
      </div>
    </ModalDialog>
  );
};
