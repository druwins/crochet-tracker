import React, { useCallback, useEffect, useState } from 'react';
import {
  cleanDocumentTitle,
  createId,
  isProjectInactive,
  restartProjectRun,
  type CrochetProject,
  type LibraryDocument,
  type PatternBookmark,
  type PatternMeta,
  type ProjectPart,
  type ThemePreference,
} from './types';
import {
  deleteLibraryDocument,
  deleteProject,
  listLibraryDocuments,
  listProjects,
  requestPersistentStorage,
  saveLibraryDocument,
  saveProject,
} from './lib/db';
import { addFileToLibrary, buildPatternMetaFromLibrary } from './lib/libraryHelper';
import { buildSampleProject } from './lib/sampleProject';
import { ProjectsHome, type HomeTab } from './components/ProjectsHome';
import { ProjectWorkspace } from './components/ProjectWorkspace';
import {
  LibraryDocViewer,
  type StartProjectFromLibraryPayload,
} from './components/LibraryDocViewer';
import { ProjectFormModal, type ProjectFormValues } from './components/ProjectFormModal';
import { StitchGuideModal } from './components/StitchGuideModal';

const THEME_STORAGE_KEY = 'loopline-theme';

function getInitialTheme(): ThemePreference {
  const saved = localStorage.getItem(THEME_STORAGE_KEY);
  if (saved === 'light' || saved === 'dark') return saved;
  if (window.matchMedia?.('(prefers-color-scheme: dark)').matches) return 'dark';
  return 'light';
}

function buildInitialPosition(meta: PatternMeta): PatternBookmark {
  return {
    pdfPage: meta.range?.pdfStartPage ?? 1,
    pdfZoom: 1,
    epubChapterIndex: meta.range?.epubChapterIndex ?? 0,
    scrollRatio: 0,
    markerRatio: 0.35,
    markerVisible: false,
    label: meta.range?.label,
  };
}

export const App: React.FC = () => {
  const [projects, setProjects] = useState<CrochetProject[]>([]);
  const [libraryDocs, setLibraryDocs] = useState<LibraryDocument[]>([]);
  const [loaded, setLoaded] = useState(false);

  const [homeTab, setHomeTab] = useState<HomeTab>('projects');
  const [activeProjectId, setActiveProjectId] = useState<string | null>(null);
  const [activeLibraryDocId, setActiveLibraryDocId] = useState<string | null>(null);

  const [formModalOpen, setFormModalOpen] = useState(false);
  const [editingProject, setEditingProject] = useState<CrochetProject | null>(null);
  const [seedFromLibrary, setSeedFromLibrary] = useState<StartProjectFromLibraryPayload | null>(
    null
  );
  const [stitchGuideOpen, setStitchGuideOpen] = useState(false);
  const [stitchGuideId, setStitchGuideId] = useState<string | null>(null);

  const openStitchGuide = (stitchId?: string) => {
    setStitchGuideId(stitchId ?? null);
    setStitchGuideOpen(true);
  };

  const [theme, setTheme] = useState<ThemePreference>(getInitialTheme);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    localStorage.setItem(THEME_STORAGE_KEY, theme);
  }, [theme]);

  // Initial load from IndexedDB (plus one-time migration of any v1 project files into Library)
  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        await requestPersistentStorage();
        const [loadedProjects, loadedLibrary] = await Promise.all([
          listProjects(),
          listLibraryDocuments(),
        ]);

        const libraryByFileId = new Map(
          loadedLibrary.filter((d) => d.fileId).map((d) => [d.fileId!, d])
        );
        const nextLibrary = [...loadedLibrary];
        const nextProjects = [...loadedProjects];

        for (let i = 0; i < nextProjects.length; i++) {
          const proj = nextProjects[i];
          if (proj.pattern.kind !== 'none' && proj.pattern.fileId && !proj.pattern.libraryDocId) {
            let libDoc = libraryByFileId.get(proj.pattern.fileId);
            if (!libDoc) {
              libDoc = {
                id: createId('lib'),
                title: cleanDocumentTitle(proj.pattern.fileName || proj.name) || proj.name,
                kind: proj.pattern.kind,
                fileName: proj.pattern.fileName || proj.name,
                mimeType: proj.pattern.mimeType,
                fileSize: proj.pattern.fileSize,
                fileId: proj.pattern.fileId,
                pageCount: proj.pattern.pageCount,
                createdAt: proj.createdAt,
                updatedAt: proj.updatedAt,
              };
              await saveLibraryDocument(libDoc);
              nextLibrary.push(libDoc);
              libraryByFileId.set(proj.pattern.fileId, libDoc);
            }
            const migrated: CrochetProject = {
              ...proj,
              pattern: {
                ...proj.pattern,
                libraryDocId: libDoc.id,
                libraryTitle: libDoc.title,
              },
            };
            await saveProject(migrated);
            nextProjects[i] = migrated;
          }
        }

        if (mounted) {
          setProjects(nextProjects.sort((a, b) => b.updatedAt - a.updatedAt));
          setLibraryDocs(nextLibrary.sort((a, b) => b.updatedAt - a.updatedAt));
        }
      } finally {
        if (mounted) setLoaded(true);
      }
    })();
    return () => {
      mounted = false;
    };
  }, []);

  const activeProject = projects.find((p) => p.id === activeProjectId) ?? null;
  const activeLibraryDoc = libraryDocs.find((d) => d.id === activeLibraryDocId) ?? null;

  const handleUpdateProject = useCallback((updated: CrochetProject) => {
    const stamped: CrochetProject = { ...updated, updatedAt: Date.now() };
    setProjects((prev) =>
      prev
        .map((p) => (p.id === stamped.id ? stamped : p))
        .sort((a, b) => b.updatedAt - a.updatedAt)
    );
    void saveProject(stamped);
  }, []);

  const handleAddLibraryFile = async (file: File) => {
    const doc = await addFileToLibrary(file);
    setLibraryDocs((prev) => [doc, ...prev]);
    setHomeTab('library');
    setActiveLibraryDocId(doc.id);
  };

  const handleDeleteLibraryDoc = async (doc: LibraryDocument) => {
    await deleteLibraryDocument(doc);
    setLibraryDocs((prev) => prev.filter((d) => d.id !== doc.id));
    if (activeLibraryDocId === doc.id) {
      setActiveLibraryDocId(null);
    }

    // Cleanly detach any projects that pointed to this deleted library document
    const affected = projects.filter((p) => p.pattern.libraryDocId === doc.id);
    if (affected.length > 0) {
      const updatedMap = new Map<string, CrochetProject>();
      for (const proj of affected) {
        const detached: CrochetProject = {
          ...proj,
          pattern: { kind: 'none' },
          patternPosition: {},
        };
        await saveProject(detached);
        updatedMap.set(detached.id, detached);
      }
      setProjects((prev) => prev.map((p) => updatedMap.get(p.id) ?? p));
    }
  };

  const handleCreateOrEditSubmit = async (values: ProjectFormValues) => {
    // Resolve PatternMeta (either newly uploaded to Library, chosen from Library, kept, or cleared)
    const resolvePatternFromValues = async (
      existing?: PatternMeta
    ): Promise<{ meta: PatternMeta; changedDoc: boolean }> => {
      if (values.file) {
        const newDoc = await addFileToLibrary(values.file);
        setLibraryDocs((prev) => [newDoc, ...prev]);
        return {
          meta: buildPatternMetaFromLibrary(newDoc, values.patternRange),
          changedDoc: true,
        };
      }
      if (values.libraryDocId) {
        const libDoc = libraryDocs.find((d) => d.id === values.libraryDocId);
        if (libDoc) {
          const sameDoc = existing?.libraryDocId === libDoc.id;
          return {
            meta: buildPatternMetaFromLibrary(libDoc, values.patternRange),
            changedDoc: !sameDoc,
          };
        }
      }
      if (values.removeExistingFile || (values.libraryDocId === null && !existing?.fileId)) {
        return { meta: { kind: 'none' }, changedDoc: true };
      }
      if (existing) {
        return {
          meta: {
            ...existing,
            range: values.patternRange ?? existing.range,
          },
          changedDoc: false,
        };
      }
      return { meta: { kind: 'none' }, changedDoc: false };
    };

    if (editingProject) {
      const { meta, changedDoc } = await resolvePatternFromValues(editingProject.pattern);
      const nextPosition = changedDoc
        ? buildInitialPosition(meta)
        : editingProject.patternPosition;

      handleUpdateProject({
        ...editingProject,
        name: values.name,
        hooks: values.hooks,
        yarns: values.yarns,
        hookSize: undefined,
        yarnInfo: undefined,
        notes: values.notes || undefined,
        timesMade: values.timesMade,
        inactive: values.inactive ? true : undefined,
        accentColor: values.accentColor,
        pattern: meta,
        patternPosition: nextPosition,
      });
      return;
    }

    // Create new project
    const { meta } = await resolvePatternFromValues();

    let parts: ProjectPart[];
    if (values.autoParsedSections && values.autoParsedSections.length > 0) {
      parts = values.autoParsedSections.map((sec) => ({
        id: createId('part'),
        name: sec.name,
        currentRound: sec.rounds[0]?.number ?? 1,
        stitchCounter: 0,
        rounds: sec.rounds,
        completed: false,
        ...(sec.repeatCount && sec.repeatCount > 1
          ? { repeatCount: sec.repeatCount, completedRepeats: 0 }
          : {}),
        ...(sec.rowRepeat ? { rowRepeat: sec.rowRepeat } : {}),
      }));
    } else {
      parts = values.partSpecs.map((spec) => ({
        id: createId('part'),
        name: spec.name,
        currentRound: 1,
        stitchCounter: 0,
        rounds: [],
        completed: false,
        ...(spec.repeatCount && spec.repeatCount > 1
          ? { repeatCount: spec.repeatCount, completedRepeats: 0 }
          : {}),
      }));
    }

    const now = Date.now();
    const created: CrochetProject = {
      id: createId('proj'),
      name: values.name,
      hooks: values.hooks,
      yarns: values.yarns,
      notes: values.notes || undefined,
      ...(values.abbreviations && values.abbreviations.length > 0
        ? { abbreviations: values.abbreviations }
        : {}),
      accentColor: values.accentColor,
      pattern: meta,
      patternPosition: buildInitialPosition(meta),
      parts,
      activePartId: parts[0].id,
      createdAt: now,
      updatedAt: now,
    };

    await saveProject(created);
    setProjects((prev) => [created, ...prev]);
    setActiveLibraryDocId(null);
    setActiveProjectId(created.id);
    setHomeTab('projects');
  };

  const handleDeleteProject = async (project: CrochetProject) => {
    await deleteProject(project);
    setProjects((prev) => prev.filter((p) => p.id !== project.id));
    if (activeProjectId === project.id) {
      setActiveProjectId(null);
    }
  };

  const handleAttachPatternFile = async (file: File) => {
    if (!activeProject) return;
    const newDoc = await addFileToLibrary(file);
    setLibraryDocs((prev) => [newDoc, ...prev]);
    const meta = buildPatternMetaFromLibrary(newDoc);
    handleUpdateProject({
      ...activeProject,
      pattern: meta,
      patternPosition: buildInitialPosition(meta),
    });
  };

  const handleLoadSampleProject = async () => {
    const sample = buildSampleProject();
    await saveProject(sample);
    setProjects((prev) => [sample, ...prev]);
    setActiveProjectId(sample.id);
  };

  if (!loaded) {
    return (
      <div className="splash-loader">
        <img src={`${import.meta.env.BASE_URL}favicon.svg`} alt="LoopLine" width={48} height={48} />
      </div>
    );
  }

  return (
    <>
      {activeProject ? (
        <ProjectWorkspace
          project={activeProject}
          hasLibraryDocs={libraryDocs.length > 0}
          onBack={() => setActiveProjectId(null)}
          onUpdateProject={handleUpdateProject}
          onOpenSettings={() => {
            setEditingProject(activeProject);
            setSeedFromLibrary(null);
            setFormModalOpen(true);
          }}
          onOpenStitchGuide={openStitchGuide}
          onAttachPatternFile={handleAttachPatternFile}
        />
      ) : activeLibraryDoc ? (
        <LibraryDocViewer
          doc={activeLibraryDoc}
          linkedProjects={projects.filter((p) => p.pattern.libraryDocId === activeLibraryDoc.id)}
          onBack={() => setActiveLibraryDocId(null)}
          onOpenProject={(id) => {
            setActiveLibraryDocId(null);
            setActiveProjectId(id);
          }}
          onStartProjectHere={(payload) => {
            setEditingProject(null);
            setSeedFromLibrary(payload);
            setFormModalOpen(true);
          }}
          onDeleteDocument={handleDeleteLibraryDoc}
        />
      ) : (
        <ProjectsHome
          projects={projects}
          libraryDocs={libraryDocs}
          activeTab={homeTab}
          theme={theme}
          onChangeTab={setHomeTab}
          onToggleTheme={() => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))}
          onOpenProject={(id) => setActiveProjectId(id)}
          onRestartProject={(proj) => {
            const restarted = restartProjectRun(proj);
            handleUpdateProject(restarted);
            setActiveProjectId(restarted.id);
          }}
          onToggleProjectInactive={(proj) => {
            handleUpdateProject({
              ...proj,
              inactive: !isProjectInactive(proj),
            });
          }}
          onOpenLibraryDoc={(docId) => setActiveLibraryDocId(docId)}
          onAddLibraryFile={handleAddLibraryFile}
          onCreateProject={() => {
            setEditingProject(null);
            setSeedFromLibrary(null);
            setFormModalOpen(true);
          }}
          onLoadSampleProject={handleLoadSampleProject}
          onOpenStitchGuide={() => openStitchGuide()}
        />
      )}

      <ProjectFormModal
        open={formModalOpen}
        editingProject={editingProject}
        libraryDocs={libraryDocs}
        seedFromLibrary={seedFromLibrary}
        onClose={() => {
          setFormModalOpen(false);
          setSeedFromLibrary(null);
        }}
        onSubmit={handleCreateOrEditSubmit}
        onDelete={handleDeleteProject}
      />

      <StitchGuideModal
        open={stitchGuideOpen}
        initialStitchId={stitchGuideId}
        onClose={() => setStitchGuideOpen(false)}
      />
    </>
  );
};

export default App;
