import { reflectComponentType } from '@angular/core';
import { it,expect } from 'vitest';
import { PublicSite } from './public';
it('registers PublicSite as a standalone component',()=>expect(reflectComponentType(PublicSite)?.isStandalone).toBe(true));
