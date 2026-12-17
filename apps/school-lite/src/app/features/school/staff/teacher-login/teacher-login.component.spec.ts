import { TestBed } from '@angular/core/testing';
import { provideTranslateService } from '@ngx-translate/core';
import { of } from 'rxjs';
import { expect, it, vi } from 'vitest';
import { StaffService } from '../../services/staff.service';
import { TeacherLoginComponent } from './teacher-login.component';

it.each([true, false])('displays temporary credentials only for a new account (created=%s)', async accountCreated => {
  const post = vi.fn().mockReturnValue(of({ accountCreated }));
  TestBed.configureTestingModule({ providers: [provideTranslateService(), { provide: StaffService, useValue: { post } }] });
  const fixture = TestBed.createComponent(TeacherLoginComponent);
  fixture.componentRef.setInput('teacher', { id: 'id', email: 'teacher@example.org', firstName: 'A', lastName: 'B' });
  const component = fixture.componentInstance;
  expect(post).not.toHaveBeenCalled();
  await component.create();
  expect(post).toHaveBeenCalledWith('/members', expect.objectContaining({ roleCode: 'TEACHER' }));
  expect(component.temporary()).toBe(accountCreated ? post.mock.calls[0][1].initialPassword : '');
  component.temporary.set('');
  await component.create();
  expect(post).toHaveBeenCalledTimes(1);
  expect(component.temporary()).toBe('');
});
