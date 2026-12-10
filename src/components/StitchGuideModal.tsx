import React, { useEffect, useMemo, useState } from 'react';
import { ChevronDown, ChevronUp, Search } from 'lucide-react';
import { ModalDialog } from './ModalDialog';
import {
  STITCH_GUIDE_ITEMS,
  type StitchCategory,
  type StitchGuideItem,
} from '../data/stitchGuide';

interface StitchGuideModalProps {
  open: boolean;
  initialStitchId?: string | null;
  onClose: () => void;
}

const CATEGORY_LABELS: { id: 'all' | StitchCategory; label: string }[] = [
  { id: 'all', label: 'All (18)' },
  { id: 'essentials', label: 'Essentials' },
  { id: 'stitches', label: 'Stitches' },
  { id: 'techniques', label: 'Techniques' },
];

export const StitchGuideModal: React.FC<StitchGuideModalProps> = ({
  open,
  initialStitchId,
  onClose,
}) => {
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<'all' | StitchCategory>('all');
  const [expandedId, setExpandedId] = useState<string | null>(initialStitchId ?? 'sc');

  useEffect(() => {
    if (!open) return;
    if (initialStitchId) {
      setQuery('');
      setCategory('all');
      setExpandedId(initialStitchId);
    } else if (!expandedId) {
      setExpandedId('sc');
    }
  }, [open, initialStitchId]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return STITCH_GUIDE_ITEMS.filter((item) => {
      if (category !== 'all' && item.category !== category) return false;
      if (!q) return true;
      return (
        item.name.toLowerCase().includes(q) ||
        (item.abbreviation?.toLowerCase().includes(q) ?? false) ||
        item.matchTokens.some((t) => t.toLowerCase().includes(q))
      );
    });
  }, [query, category]);

  const toggleItem = (item: StitchGuideItem) => {
    setExpandedId((curr) => (curr === item.id ? null : item.id));
  };

  return (
    <ModalDialog
      open={open}
      title="Stitch Guide"
      subtitle="Offline stitch & technique diagrams"
      onClose={onClose}
    >
      <div className="stitch-guide-stack">
        {/* Search Input */}
        <div className="stitch-search-box">
          <Search size={16} className="stitch-search-icon" />
          <input
            type="search"
            className="text-input stitch-search-input"
            placeholder="Search stitch or abbreviation (sc, dec, BLO, MR…)"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>

        {/* Category Filter Pills */}
        <div className="preset-pills">
          {CATEGORY_LABELS.map((cat) => (
            <button
              key={cat.id}
              type="button"
              className={`pill-btn ${category === cat.id ? 'is-active' : ''}`}
              onClick={() => setCategory(cat.id)}
            >
              {cat.label}
            </button>
          ))}
        </div>

        {/* Stitch Accordion List */}
        {filtered.length === 0 ? (
          <p className="muted-note">No stitches match &ldquo;{query}&rdquo;.</p>
        ) : (
          <div className="stitch-list">
            {filtered.map((item) => {
              const isOpen = expandedId === item.id;
              return (
                <article
                  key={item.id}
                  className={`stitch-card ${isOpen ? 'is-expanded' : ''}`}
                >
                  <button
                    type="button"
                    className="stitch-card-trigger"
                    aria-expanded={isOpen}
                    onClick={() => toggleItem(item)}
                  >
                    <div className="stitch-card-title-group">
                      {item.abbreviation && (
                        <span className="stitch-abbr-badge">{item.abbreviation}</span>
                      )}
                      <strong>{item.name}</strong>
                    </div>
                    {isOpen ? <ChevronUp size={18} /> : <ChevronDown size={18} />}
                  </button>

                  {isOpen && (
                    <div className="stitch-card-content">
                      <div className="stitch-diagram-stage">
                        <img
                          src={`${import.meta.env.BASE_URL}${item.image.replace(/^\/+/, '')}`}
                          alt={`${item.name} diagram`}
                          className="stitch-diagram-img"
                          loading="lazy"
                        />
                      </div>
                      <div className="stitch-card-prose">
                        {item.paragraphs.map((p, idx) => (
                          <p key={idx}>{p}</p>
                        ))}
                      </div>
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        )}
      </div>
    </ModalDialog>
  );
};
