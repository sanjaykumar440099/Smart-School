import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideTranslateService } from '@ngx-translate/core';
import { describe, expect, it } from 'vitest';
import { ContentEditorComponent } from './content-editor.component';

@Component({
  imports: [ContentEditorComponent],
  template: `<app-content-editor fieldId="body" labelKey="Message" language="hi" [text]="value" [limit]="limit()">
    <textarea #writingArea id="body" [value]="value" (input)="value=writingArea.value"></textarea>
  </app-content-editor>`,
})
class EditorHost { value = 'पढ़ें\nलिखें'; limit = signal(100); }

describe('School content editor', () => {
  function setup() {
    TestBed.configureTestingModule({ providers: [provideTranslateService()] });
    const view = TestBed.createComponent(EditorHost);
    view.detectChanges();
    const field: HTMLTextAreaElement = view.nativeElement.querySelector('textarea');
    field.setSelectionRange(0, field.value.length);
    return { view, field, buttons: view.nativeElement.querySelectorAll('button') as NodeListOf<HTMLButtonElement> };
  }
  it('numbers selected Hindi lines and previews the exact saved text', () => {
    const { view, buttons } = setup();
    buttons[1].click();
    view.detectChanges();
    expect(view.componentInstance.value).toBe('1. पढ़ें\n2. लिखें');
    buttons[2].click();
    view.detectChanges();
    expect(view.nativeElement.querySelector('.preview').textContent).toBe(view.componentInstance.value);
  });
  it('preserves the draft when adding markers would exceed the field limit', () => {
    const { view, field, buttons } = setup();
    view.componentInstance.limit.set(field.value.length);
    view.detectChanges();
    buttons[0].click();
    view.detectChanges();
    expect(field.value).toBe('पढ़ें\nलिखें');
    expect(view.nativeElement.querySelector('[role=alert]')).toBeTruthy();
  });
});
