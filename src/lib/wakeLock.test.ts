import { describe, expect, it, vi } from 'vitest';
import {
  createWakeLockController,
  type WakeLockDocumentLike,
  type WakeLockSentinelLike,
} from './wakeLock';

function createFakeEnvironment() {
  let visibilityState = 'visible';
  const docListeners = new Set<() => void>();
  const sentinels: Array<{
    sentinel: WakeLockSentinelLike;
    triggerRelease: () => void;
    releaseSpy: ReturnType<typeof vi.fn>;
  }> = [];

  const requestSpy = vi.fn(async () => {
    const releaseListeners = new Set<() => void>();
    const state = { released: false };
    const releaseSpy = vi.fn(async () => {
      if (state.released) return;
      state.released = true;
      for (const fn of releaseListeners) fn();
    });
    const sentinel: WakeLockSentinelLike = {
      get released() {
        return state.released;
      },
      release: releaseSpy,
      addEventListener: (_type, listener) => {
        releaseListeners.add(listener);
      },
      removeEventListener: (_type, listener) => {
        releaseListeners.delete(listener);
      },
    };
    const triggerRelease = () => {
      state.released = true;
      for (const fn of releaseListeners) fn();
    };
    sentinels.push({ sentinel, triggerRelease, releaseSpy });
    return sentinel;
  });

  const documentLike: WakeLockDocumentLike = {
    get visibilityState() {
      return visibilityState;
    },
    addEventListener: (_type, listener) => {
      docListeners.add(listener);
    },
    removeEventListener: (_type, listener) => {
      docListeners.delete(listener);
    },
  };

  const setVisibility = (next: 'visible' | 'hidden') => {
    visibilityState = next;
    for (const fn of docListeners) fn();
  };

  return {
    navigatorLike: { wakeLock: { request: requestSpy } },
    documentLike,
    requestSpy,
    sentinels,
    setVisibility,
  };
}

describe('createWakeLockController', () => {
  it('acquires and releases screen wake lock cleanly', async () => {
    const env = createFakeEnvironment();
    const controller = createWakeLockController({
      navigator: env.navigatorLike,
      document: env.documentLike,
    });
    const states: boolean[] = [];
    controller.subscribe((active) => states.push(active));

    const res = await controller.setDesired(true);
    expect(res).toEqual({ supported: true, active: true });
    expect(controller.isActive()).toBe(true);
    expect(env.requestSpy).toHaveBeenCalledTimes(1);

    await controller.setDesired(false);
    expect(controller.isActive()).toBe(false);
    expect(env.sentinels[0].releaseSpy).toHaveBeenCalledTimes(1);
    expect(states).toEqual([true, false]);

    controller.dispose();
  });

  it('automatically re-acquires wake lock when returning to visible after OS release', async () => {
    const env = createFakeEnvironment();
    const controller = createWakeLockController({
      navigator: env.navigatorLike,
      document: env.documentLike,
    });

    await controller.setDesired(true);
    expect(controller.isActive()).toBe(true);
    expect(env.requestSpy).toHaveBeenCalledTimes(1);

    // Simulate OS releasing wake lock when tab goes hidden
    env.setVisibility('hidden');
    env.sentinels[0].triggerRelease();
    expect(controller.isActive()).toBe(false);
    expect(controller.isDesired()).toBe(true);

    // Returning to visible should re-request the lock automatically
    env.setVisibility('visible');
    await Promise.resolve();
    await Promise.resolve();

    expect(env.requestSpy).toHaveBeenCalledTimes(2);
    expect(controller.isActive()).toBe(true);

    controller.dispose();
  });

  it('reports unsupported cleanly when navigator.wakeLock is unavailable', async () => {
    const env = createFakeEnvironment();
    const controller = createWakeLockController({
      navigator: {},
      document: env.documentLike,
    });

    expect(controller.isSupported()).toBe(false);
    const res = await controller.setDesired(true);
    expect(res).toEqual({ supported: false, active: false });

    controller.dispose();
  });

  it('releases sentinel if desired flips to false while request is in flight', async () => {
    let resolveRequest!: (s: WakeLockSentinelLike) => void;
    const releaseSpy = vi.fn(async () => {});
    const pendingSentinel: WakeLockSentinelLike = {
      released: false,
      release: releaseSpy,
      addEventListener: () => {},
    };

    const env = createFakeEnvironment();
    const controller = createWakeLockController({
      navigator: {
        wakeLock: {
          request: () =>
            new Promise((resolve) => {
              resolveRequest = resolve;
            }),
        },
      },
      document: env.documentLike,
    });

    const acquirePromise = controller.setDesired(true);
    await controller.setDesired(false);
    resolveRequest(pendingSentinel);
    const res = await acquirePromise;

    expect(res.active).toBe(false);
    expect(releaseSpy).toHaveBeenCalledTimes(1);
    expect(controller.isActive()).toBe(false);

    controller.dispose();
  });
});
