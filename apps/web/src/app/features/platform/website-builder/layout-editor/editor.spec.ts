import { provideHttpClient } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { TranslateService } from '@ngx-translate/core';
import { expect, it, vi } from 'vitest';
import { LanguageService } from '../../../../core/i18n/language.service';
import { LayoutService } from '../services/layout.service';
import { Builder } from './editor';

const design = (id: string) => ({
  schemaVersion: 1,
  pages: [{ slug: 'home', blocks: [id, 'second'].map(key => ({
    id: key, key: 'announcement-01', version: 1, locked: false, style: {}, hide: [], editable: [],
  })) }],
});

async function setup(draftDesign: ReturnType<typeof design> | null = design('draft'), liveDesign = design('live')) {
  const info = { name: 'School', domains: [], website: { revision: 83, draftDesign, liveDesign } };
  const call = vi.fn(async (path: string, method = 'GET') => {
    if (path === 'schools') return [{ id: 'other', name: 'School' }, { id: 'target', name: 'School' }];
    if (path === 'layouts' && method === 'POST') return { id: 'new', versions: [{ id: 'version' }] };
    if (path === 'schools/target/website-layout' || path.endsWith('/assign')) return info;
    if (path.endsWith('/preview')) return { content: { settings: {}, lists: {} } };
    return [];
  });
  TestBed.configureTestingModule({
    imports: [Builder],
    providers: [
      provideHttpClient(), provideRouter([]),
      { provide: ActivatedRoute, useValue: { snapshot: { queryParamMap: convertToParamMap({ school: 'target' }) } } },
      { provide: TranslateService, useValue: { instant: (key: string) => key } },
      { provide: LanguageService, useValue: { currentLanguage: () => 'en' } },
      { provide: LayoutService, useValue: { call } },
    ],
  });
  const fixture = TestBed.createComponent(Builder);
  await fixture.whenStable();
  const root: HTMLElement = fixture.nativeElement;
  return { fixture, root, call, info };
}

it('opens the school draft, selects and edits a block and assigns only to the requested school', async () => {
  const { fixture, root, call, info } = await setup();
  const editor = fixture.componentInstance;
  expect(editor.chosen?.id).toBe('draft');
  root.querySelectorAll<HTMLElement>('.node.edit')[1].click();
  await fixture.whenStable();
  expect(editor.chosen?.id).toBe('second');
  root.querySelector<HTMLInputElement>('.props input[type=checkbox]')!.click();
  await fixture.whenStable();
  expect(editor.chosen?.locked).toBe(true);
  expect(info.website.draftDesign).toEqual(design('draft'));
  expect(info.website.liveDesign).toEqual(design('live'));
  root.querySelector<HTMLButtonElement>('nav .active')!.click();
  expect(editor.blocks).toHaveLength(2);
  Array.from(root.querySelectorAll('button')).find(b => b.textContent.trim() === 'Save school draft')!.click();
  await vi.waitFor(() => expect(call).toHaveBeenCalledWith('schools/target/website-layout/assign', 'POST', {
    versionId: 'version', revision: 83,
  }));
  expect(call).toHaveBeenCalledWith('layouts', 'POST', expect.objectContaining({ design: editor.design }));
});

it('edits a clone of a live-only design and clears school mode for library layouts', async () => {
  const { fixture, info } = await setup(null);
  const editor = fixture.componentInstance;
  expect(editor.chosen?.id).toBe('live');
  expect(editor.design).not.toBe(info.website.liveDesign);
  editor.open();
  expect(editor.editingSchool).toBe(false);
});
