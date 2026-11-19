import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { Router } from '@angular/router';
import { DemandeActionsService } from './demande-actions.service';

describe('DemandeActionsService.edit', () => {
  it('opens the form of modification of the demande', () => {
    const navigate = vi.fn();
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting(), { provide: Router, useValue: { navigate } }] });

    TestBed.inject(DemandeActionsService).edit({ id: 17 });

    expect(navigate).toHaveBeenCalledWith(['/demandes', 17, 'modifier']);
  });
});
