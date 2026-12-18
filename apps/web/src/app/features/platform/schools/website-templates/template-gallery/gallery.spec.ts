import { reflectComponentType } from '@angular/core';
import { it,expect } from 'vitest';
import { TemplateGallery } from './gallery';
it('registers TemplateGallery as a standalone component',()=>expect(reflectComponentType(TemplateGallery)?.isStandalone).toBe(true));
