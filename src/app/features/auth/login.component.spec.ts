import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { ActivatedRoute } from '@angular/router';
import { ReactiveFormsModule } from '@angular/forms';
import { SKIP_ERROR_HANDLING } from '../../core/services/http/api-error.util';
import { LoginComponent } from './login.component';

describe('Login', () => {
  let component: LoginComponent;
  let fixture: ComponentFixture<LoginComponent>;
  let httpMock: HttpTestingController;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [LoginComponent, ReactiveFormsModule],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        { provide: ActivatedRoute, useValue: { snapshot: { queryParams: {} } } },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(LoginComponent);
    component = fixture.componentInstance;
    httpMock = TestBed.inject(HttpTestingController);
    await fixture.whenStable();
  });

  afterEach(() => {
    httpMock.verify();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('shows a single error message on failed login, without triggering the global error toast', () => {
    component.loginForm.setValue({ login: 'admin@autosuivi.test', password: 'wrong' });
    component.onSubmit();

    // csrf-cookie fetch, then the actual login POST.
    httpMock.expectOne((req) => req.url.endsWith('/sanctum/csrf-cookie')).flush(null);
    const loginReq = httpMock.expectOne((req) => req.url.endsWith('/api/login'));

    // This is the exact fix for the double-toast bug: without this header,
    // error.interceptor.ts also fires a redundant global toast on top of
    // this component's own error message.
    expect(loginReq.request.headers.has(SKIP_ERROR_HANDLING)).toBe(true);

    loginReq.flush({ message: 'Les identifiants sont incorrects.' }, { status: 401, statusText: 'Unauthorized' });

    expect(component.errorMessage()).toBe('Identifiants incorrects');
    expect(component.loading()).toBe(false);
  });
});
