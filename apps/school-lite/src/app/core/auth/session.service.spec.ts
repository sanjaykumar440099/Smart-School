import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { afterEach, expect, it } from 'vitest';
import { TenantConfigService } from '../tenant/tenant-config.service';
import { SessionService } from './session.service';

const key = 'smart-school.auth-session.v1';
const tokens = {accessToken: 'test', refreshToken: 'test', tokenType: 'Bearer', expiresIn: 600};
function setup() {
  TestBed.configureTestingModule({providers: [
    provideHttpClient(), provideHttpClientTesting(),
    {provide: TenantConfigService, useValue: {schoolId: 'first'}},
  ]});
  return {sessions: TestBed.inject(SessionService), http: TestBed.inject(HttpTestingController)};
}
afterEach(() => sessionStorage.removeItem(key));

it('rejects a school login belonging to another tenant before storing it', async () => {
  const {sessions,http} = setup();
  const login = sessions.loginSchool('test@example.invalid','test');
  http.expectOne('/api/v1/auth/school/login').flush(tokens);
  await Promise.resolve();
  http.expectOne('/api/v1/auth/school/session').flush({user:{id:'admin',schoolId:'second',role:'SCHOOL_ADMIN',permissions:[]}});
  await expect(login).rejects.toThrow('School identity');
  expect(sessions.session()).toBeNull();
  expect(sessionStorage.getItem(key)).toBeNull();
  http.verify();
});

it.each(['first','second'])('checks restored session for %s against the resolved domain', schoolId => {
  sessionStorage.setItem(key,JSON.stringify({...tokens,kind:'school',schoolId,role:'SCHOOL_ADMIN',expiresAt:Date.now()+600000}));
  const {sessions} = setup();
  expect(sessions.validateSchool()).toBe(schoolId === 'first');
  expect(sessions.isAuthenticated()).toBe(schoolId === 'first');
});
