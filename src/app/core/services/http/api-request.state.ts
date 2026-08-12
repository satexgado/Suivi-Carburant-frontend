import { WritableSignal } from '@angular/core';

/** Standard async state for a single API call in a component. */
export interface ApiRequestState<T> {
  loading: boolean;
  error: string | null;
  data: T | null;
}

export function createRequestState<T>(initial: T | null = null): ApiRequestState<T> {
  return { loading: false, error: null, data: initial };
}

export function setRequestLoading<T>(state: WritableSignal<ApiRequestState<T>>): void {
  state.update((current) => ({ ...current, loading: true, error: null }));
}

export function setRequestSuccess<T>(state: WritableSignal<ApiRequestState<T>>, data: T): void {
  state.set({ loading: false, error: null, data });
}

export function setRequestError<T>(state: WritableSignal<ApiRequestState<T>>, message: string): void {
  state.update((current) => ({ ...current, loading: false, error: message }));
}

export function resetRequestState<T>(
  state: WritableSignal<ApiRequestState<T>>,
  initial: T | null = null
): void {
  state.set(createRequestState(initial));
}
