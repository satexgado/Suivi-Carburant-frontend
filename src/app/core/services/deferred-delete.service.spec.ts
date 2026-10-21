import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Observable, Subject, of, throwError } from 'rxjs';
import { UndoToastOptions, UndoToastService } from '../../shared/ui/undo-toast/undo-toast.service';
import { DeferredDeleteService } from './deferred-delete.service';

/** A stand-in for the toast: the test decides when the grace window expires or the user clicks « Annuler ». */
class FakeUndoToast {
  last!: UndoToastOptions;
  cleared: string[] = [];

  showUndo(options: UndoToastOptions): number {
    this.last = options;
    return 1;
  }

  clearPending(key: string): void {
    this.cleared.push(key);
  }
}

describe('DeferredDeleteService', () => {
  let service: DeferredDeleteService;
  let toast: FakeUndoToast;

  beforeEach(() => {
    toast = new FakeUndoToast();
    TestBed.configureTestingModule({ providers: [{ provide: UndoToastService, useValue: toast }] });
    service = TestBed.inject(DeferredDeleteService);
  });

  const rows = () => signal([{ id: 1 }, { id: 2 }, { id: 3 }]);

  it('removes the row at once and sends nothing until the grace window expires', () => {
    const list = rows();
    const delete$ = vi.fn(() => of(null));

    service.scheduleListDeletion({ rows: list, match: (r) => r.id === 2, key: 'k', message: 'm', delete$ });

    expect(list().map((r) => r.id)).toEqual([1, 3]);
    expect(delete$).not.toHaveBeenCalled();
  });

  it('puts the row back at its place on undo, and never calls the server', () => {
    const list = rows();
    const delete$ = vi.fn(() => of(null));
    service.scheduleListDeletion({ rows: list, match: (r) => r.id === 2, key: 'k', message: 'm', delete$ });

    toast.last.onUndo?.();

    expect(list().map((r) => r.id)).toEqual([1, 2, 3]);
    expect(delete$).not.toHaveBeenCalled();
  });

  it('calls the server on expiry and reports the deletion', () => {
    const list = rows();
    const onDeleted = vi.fn();
    service.scheduleListDeletion({ rows: list, match: (r) => r.id === 2, key: 'k', message: 'm', delete$: () => of(null), onDeleted });

    toast.last.onExpire();

    expect(onDeleted).toHaveBeenCalledOnce();
    expect(toast.cleared).toEqual(['k']);
    expect(list().map((r) => r.id)).toEqual([1, 3]);
  });

  it('restores the row and reports the error when the server refuses', () => {
    const list = rows();
    const onError = vi.fn();
    service.scheduleListDeletion({
      rows: list,
      match: (r) => r.id === 2,
      key: 'k',
      message: 'm',
      delete$: () => throwError(() => new Error('403')),
      onError,
    });

    toast.last.onExpire();

    expect(list().map((r) => r.id)).toEqual([1, 2, 3]);
    expect(onError).toHaveBeenCalledOnce();
    expect(toast.cleared).toEqual(['k']);
  });

  it('does nothing when the row is not in the list', () => {
    const list = rows();
    service.scheduleListDeletion({ rows: list, match: (r) => r.id === 99, key: 'k', message: 'm', delete$: () => of(null) });

    expect(list()).toHaveLength(3);
    expect(toast.last).toBeUndefined();
  });

  it('scheduleDeletion hands the caller its own undo and defers the call', () => {
    const subject = new Subject<string>();
    const delete$ = vi.fn((): Observable<string> => subject);
    const onUndo = vi.fn();
    const onDeleted = vi.fn();

    service.scheduleDeletion({ key: 'd', message: 'm', delete$, onUndo, onDeleted });
    expect(delete$).not.toHaveBeenCalled();

    toast.last.onUndo?.();
    expect(onUndo).toHaveBeenCalledOnce();

    toast.last.onExpire();
    subject.next('ok');
    expect(onDeleted).toHaveBeenCalledWith('ok');
  });
});
