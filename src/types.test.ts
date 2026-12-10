import { describe, expect, it } from 'vitest';
import {
  formatSuppliesSummary,
  getProjectHooks,
  getProjectYarns,
  type CrochetProject,
} from './types';

function makeBaseProject(overrides: Partial<CrochetProject> = {}): CrochetProject {
  return {
    id: 'p1',
    name: 'Test',
    accentColor: '#c25e44',
    pattern: { kind: 'none' },
    patternPosition: {},
    parts: [],
    activePartId: 'part1',
    createdAt: 0,
    updatedAt: 0,
    ...overrides,
  };
}

describe('project hooks and yarns helpers', () => {
  it('formats multi-hook and multi-yarn summaries concisely', () => {
    const proj = makeBaseProject({
      hooks: [
        { id: 'h1', size: '3.5 mm', note: 'Body' },
        { id: 'h2', size: '2.75 mm', note: 'Details' },
      ],
      yarns: [
        { id: 'y1', color: 'Oatmeal', weight: '4 — Medium (Worsted)', material: 'Cotton' },
        { id: 'y2', color: 'Sage', weight: '3 — Light (DK)', material: 'Wool' },
        { id: 'y3', color: 'Cream', weight: '5 — Bulky', material: 'Acrylic' },
      ],
    });

    expect(formatSuppliesSummary(proj)).toBe('3.5 mm, 2.75 mm · 3 yarns (Oatmeal, Sage…)');
  });

  it('falls back cleanly to legacy single hookSize and yarnInfo fields', () => {
    const legacy = makeBaseProject({
      hookSize: '4.0 mm',
      yarnInfo: 'Cotton DK',
    });

    expect(getProjectHooks(legacy)).toEqual([{ id: 'legacy_hook', size: '4.0 mm' }]);
    expect(getProjectYarns(legacy)).toEqual([{ id: 'legacy_yarn', name: 'Cotton DK' }]);
    expect(formatSuppliesSummary(legacy)).toBe('4.0 mm · Cotton DK');
  });
});
