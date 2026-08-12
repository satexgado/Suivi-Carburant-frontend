import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ConfirmDialogComponent } from './confirm-dialog.component';
import { ConfirmDialogService } from './confirm-dialog.service';

describe('ConfirmDialogComponent', () => {
  let fixture: ComponentFixture<ConfirmDialogComponent>;
  let service: ConfirmDialogService;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [ConfirmDialogComponent],
    }).compileComponents();

    fixture = TestBed.createComponent(ConfirmDialogComponent);
    service = TestBed.inject(ConfirmDialogService);
    fixture.detectChanges();
  });

  it('renders nothing until confirm() is called', () => {
    expect(fixture.nativeElement.querySelector('.confirm-dialog__panel')).toBeNull();
  });

  it('opens with the given title/message when confirm() is called', () => {
    service.confirm({ title: 'Supprimer', message: 'Sûr ?' }).subscribe();
    fixture.detectChanges();

    const panel = fixture.nativeElement.querySelector('.confirm-dialog__panel');
    expect(panel).toBeTruthy();
    expect(panel.textContent).toContain('Supprimer');
    expect(panel.textContent).toContain('Sûr ?');
  });

  it('resolves false and closes when cancel is clicked', () => {
    let result: boolean | undefined;
    service.confirm({ title: 'Supprimer', message: 'Sûr ?' }).subscribe((v) => (result = v));
    fixture.detectChanges();

    const cancelBtn: HTMLButtonElement = Array.from(
      fixture.nativeElement.querySelectorAll('.confirm-dialog__actions button')
    ).find((b: any) => b.textContent.trim() === 'Annuler') as HTMLButtonElement;
    cancelBtn.click();
    fixture.detectChanges();

    expect(result).toBe(false);
    expect(fixture.nativeElement.querySelector('.confirm-dialog__panel')).toBeNull();
  });

  it('resolves true when confirm is clicked', () => {
    let result: boolean | undefined;
    service.confirm({ title: 'Supprimer', message: 'Sûr ?' }).subscribe((v) => (result = v));
    fixture.detectChanges();

    const confirmBtn: HTMLButtonElement = Array.from(
      fixture.nativeElement.querySelectorAll('.confirm-dialog__actions button')
    ).find((b: any) => b.textContent.trim() === 'Confirmer') as HTMLButtonElement;
    confirmBtn.click();
    fixture.detectChanges();

    expect(result).toBe(true);
  });

  it('resolves false on Escape', () => {
    let result: boolean | undefined;
    service.confirm({ title: 'Supprimer', message: 'Sûr ?' }).subscribe((v) => (result = v));
    fixture.detectChanges();

    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    fixture.detectChanges();

    expect(result).toBe(false);
  });
});
