import { reflectComponentType } from '@angular/core';
import { it,expect } from 'vitest';
import { WebsiteView } from './site';
it('registers WebsiteView as a standalone component',()=>expect(reflectComponentType(WebsiteView)?.isStandalone).toBe(true));
