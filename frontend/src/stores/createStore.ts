import { useSyncExternalStore } from 'react';

export type SetState<T> = (partial: Partial<T> | ((state: T) => Partial<T>)) => void;
export type GetState<T> = () => T;
export type StateCreator<T> = (set: SetState<T>, get: GetState<T>) => T;
export type Listener<T> = (state: T, prevState: T) => void;

export interface StoreApi<T> {
  (): T;
  <U>(selector: (state: T) => U): U;
  getState: () => T;
  setState: SetState<T>;
  subscribe: (listener: Listener<T>) => () => void;
}

export function createStore<T extends object>(initializer: StateCreator<T>): StoreApi<T> {
  let state: T;
  const listeners = new Set<Listener<T>>();

  const getState: GetState<T> = () => state;

  const setState: SetState<T> = (partial) => {
    const nextPatch = typeof partial === 'function' ? partial(state) : partial;
    const prevState = state;
    state = { ...state, ...nextPatch };
    for (const listener of listeners) {
      listener(state, prevState);
    }
  };

  const subscribe = (listener: Listener<T>) => {
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  };

  state = initializer(setState, getState);

  function useBoundStore(): T;
  function useBoundStore<U>(selector: (s: T) => U): U;
  function useBoundStore<U>(selector?: (s: T) => U): T | U {
    const sliceSelector = selector ?? ((s: T) => s as unknown as U);
    return useSyncExternalStore(
      (onStoreChange) => subscribe(() => { onStoreChange(); }),
      () => sliceSelector(state),
      () => sliceSelector(state)
    );
  }

  useBoundStore.getState = getState;
  useBoundStore.setState = setState;
  useBoundStore.subscribe = subscribe;

  return useBoundStore;
}
