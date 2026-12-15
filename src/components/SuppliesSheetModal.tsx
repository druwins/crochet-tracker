import React from 'react';
import { BookOpen, Edit3, ExternalLink, Palette, Wrench } from 'lucide-react';
import { ModalDialog } from './ModalDialog';
import {
  getProjectHooks,
  getProjectYarns,
  type CrochetProject,
} from '../types';

function isSafeHttpUrl(url?: string): url is string {
  if (!url) return false;
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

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
                    <div className="supply-yarn-title-wrap">
                      <strong>{yarn.color || yarn.name || 'Yarn'}</strong>
                      {yarn.color && yarn.name && (
                        <span className="supply-sub-note">{yarn.name}</span>
                      )}
                    </div>
                    {isSafeHttpUrl(yarn.url) && (
                      <a
                        href={yarn.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="supply-yarn-link"
                        title="Open yarn link"
                      >
                        <ExternalLink size={13} aria-hidden="true" />
                        <span>Link</span>
                      </a>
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

        {/* Stitch Abbreviations */}
        {project.abbreviations && project.abbreviations.length > 0 && (
          <section className="supplies-view-block">
            <h3 className="supplies-view-heading">
              <BookOpen size={15} className="accent-icon" />
              Abbreviations ({project.abbreviations.length})
            </h3>
            <dl className="abbr-list is-compact">
              {project.abbreviations.map((item) => (
                <div key={item.abbr} className="abbr-row">
                  <dt className="abbr-term">
                    <span className="abbr-code-pill">{item.abbr}</span>
                  </dt>
                  <dd className="abbr-meaning">{item.meaning}</dd>
                </div>
              ))}
            </dl>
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
