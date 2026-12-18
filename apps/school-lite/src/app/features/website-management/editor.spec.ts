import { reflectComponentType } from '@angular/core';
import { it,expect } from 'vitest';
import { WebsiteEditor } from './editor';
it('registers WebsiteEditor as a standalone component',()=>expect(reflectComponentType(WebsiteEditor)?.isStandalone).toBe(true));
