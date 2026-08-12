import { HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { finalize } from 'rxjs';
import { LoadingService } from '../services/loading.service';

/**
 * Drives the global HTTP progress bar (ds-progress-bar in both shells) —
 * every request bumps LoadingService's 'global' key regardless of whether
 * the calling code also tracks its own per-screen loading state via
 * BaseApiService.trackLoading(). The two are independent consumers of the
 * same signal, never double-counted since LoadingService.start()/stop() use
 * a Set keyed by name, not a counter.
 */
export const loadingInterceptor: HttpInterceptorFn = (req, next) => {
  const loadingService = inject(LoadingService);
  loadingService.start('global');
  return next(req).pipe(finalize(() => loadingService.stop('global')));
};
