import type { CrochetProject, LibraryDocument, StoredPatternFile } from '../types';

const DB_NAME = 'loopline-crochet-db';
const DB_VERSION = 2;
const PROJECTS_STORE = 'projects';
const FILES_STORE = 'files';
const LIBRARY_STORE = 'library';

let dbPromise: Promise<IDBDatabase> | null = null;

function openDb(): Promise<IDBDatabase> {
  if (dbPromise) return dbPromise;

  dbPromise = new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);

    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(PROJECTS_STORE)) {
        const store = db.createObjectStore(PROJECTS_STORE, { keyPath: 'id' });
        store.createIndex('updatedAt', 'updatedAt', { unique: false });
      }
      if (!db.objectStoreNames.contains(FILES_STORE)) {
        db.createObjectStore(FILES_STORE, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(LIBRARY_STORE)) {
        const libStore = db.createObjectStore(LIBRARY_STORE, { keyPath: 'id' });
        libStore.createIndex('updatedAt', 'updatedAt', { unique: false });
      }
    };

    request.onsuccess = () => resolve(request.result);
    request.onerror = () => {
      dbPromise = null;
      reject(request.error ?? new Error('Failed to open local database'));
    };
  });

  return dbPromise;
}

function reqToPromise<T>(req: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('IndexedDB request failed'));
  });
}

function txDone(tx: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error('IndexedDB transaction failed'));
    tx.onabort = () => reject(tx.error ?? new Error('IndexedDB transaction aborted'));
  });
}

export async function listProjects(): Promise<CrochetProject[]> {
  const db = await openDb();
  const tx = db.transaction(PROJECTS_STORE, 'readonly');
  const all = await reqToPromise<CrochetProject[]>(tx.objectStore(PROJECTS_STORE).getAll());
  return all.sort((a, b) => b.updatedAt - a.updatedAt);
}

export async function getProject(id: string): Promise<CrochetProject | undefined> {
  const db = await openDb();
  const tx = db.transaction(PROJECTS_STORE, 'readonly');
  return reqToPromise<CrochetProject | undefined>(tx.objectStore(PROJECTS_STORE).get(id));
}

export async function saveProject(project: CrochetProject): Promise<void> {
  const db = await openDb();
  const tx = db.transaction(PROJECTS_STORE, 'readwrite');
  tx.objectStore(PROJECTS_STORE).put({
    ...project,
    updatedAt: Date.now(),
  });
  await txDone(tx);
}

/**
 * Deletes a project. Only deletes its file blob if it is NOT owned by a shared LibraryDocument.
 */
export async function deleteProject(project: CrochetProject): Promise<void> {
  const db = await openDb();
  const tx = db.transaction([PROJECTS_STORE, FILES_STORE], 'readwrite');
  tx.objectStore(PROJECTS_STORE).delete(project.id);
  if (project.pattern.fileId && !project.pattern.libraryDocId) {
    tx.objectStore(FILES_STORE).delete(project.pattern.fileId);
  }
  await txDone(tx);
}

export async function listLibraryDocuments(): Promise<LibraryDocument[]> {
  const db = await openDb();
  const tx = db.transaction(LIBRARY_STORE, 'readonly');
  const all = await reqToPromise<LibraryDocument[]>(tx.objectStore(LIBRARY_STORE).getAll());
  return all.sort((a, b) => b.updatedAt - a.updatedAt);
}

export async function saveLibraryDocument(doc: LibraryDocument): Promise<void> {
  const db = await openDb();
  const tx = db.transaction(LIBRARY_STORE, 'readwrite');
  tx.objectStore(LIBRARY_STORE).put({
    ...doc,
    updatedAt: Date.now(),
  });
  await txDone(tx);
}

export async function deleteLibraryDocument(doc: LibraryDocument): Promise<void> {
  const db = await openDb();
  const tx = db.transaction([LIBRARY_STORE, FILES_STORE], 'readwrite');
  tx.objectStore(LIBRARY_STORE).delete(doc.id);
  if (doc.fileId) {
    tx.objectStore(FILES_STORE).delete(doc.fileId);
  }
  await txDone(tx);
}

export async function savePatternFile(fileRecord: StoredPatternFile): Promise<void> {
  const db = await openDb();
  const tx = db.transaction(FILES_STORE, 'readwrite');
  tx.objectStore(FILES_STORE).put(fileRecord);
  await txDone(tx);
}

export async function getPatternFile(fileId: string): Promise<StoredPatternFile | undefined> {
  const db = await openDb();
  const tx = db.transaction(FILES_STORE, 'readonly');
  return reqToPromise<StoredPatternFile | undefined>(tx.objectStore(FILES_STORE).get(fileId));
}

export async function deletePatternFile(fileId: string): Promise<void> {
  const db = await openDb();
  const tx = db.transaction(FILES_STORE, 'readwrite');
  tx.objectStore(FILES_STORE).delete(fileId);
  await txDone(tx);
}

export async function requestPersistentStorage(): Promise<boolean> {
  if (typeof navigator !== 'undefined' && navigator.storage?.persist) {
    try {
      return await navigator.storage.persist();
    } catch {
      return false;
    }
  }
  return false;
}
