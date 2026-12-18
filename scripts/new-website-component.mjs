import {
  mkdirSync,
  writeFileSync,
  appendFileSync,
  readFileSync,
  existsSync,
} from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
const [key, versionText, name, hi, source = 'events'] = process.argv.slice(2);
const version = Number(versionText);
if (
  !/^[a-z][a-z0-9-]{1,48}$/.test(key) ||
  !Number.isSafeInteger(version) ||
  version < 1 ||
  !name ||
  !hi ||
  ![
    'events',
    'notices',
    'faculty',
    'achievements',
    'facilities',
    'news',
    'testimonials',
  ].includes(source)
)
  throw Error('Expected key, version, English name, Hindi name and collection');
const root = fileURLToPath(new URL('../', import.meta.url));
const shared = join(root, 'apps/web/src/app/features/public-website/shared');
const folder = key + '-v' + version;
const dir = join(shared, 'extensions', folder);
const metadata = join(root, 'apps/api/src/website/extensions.ts');
if (
  existsSync(dir) ||
  readFileSync(metadata, 'utf8').includes(
    '"key":"' + key + '","version":' + version + ',',
  ) ||
  (version === 1 &&
    readFileSync(join(shared, 'variants.ts'), 'utf8').includes('"' + key + '"'))
)
  throw Error('Existing version');
mkdirSync(dir, { recursive: true });
const write = (ext, text) =>
  writeFileSync(join(dir, 'block.' + ext), text + '\n', { flag: 'wx' });
write(
  'ts',
  `import {Component,input} from '@angular/core';
import type {WebsiteView} from '../../site';
import type {Block} from '../../../models/site';
import type {Parts} from '../../layout-tree';
@Component({selector:'school-${folder}',templateUrl:'./block.html',styleUrl:'./block.scss'})
export class Extension {
 readonly view=input.required<WebsiteView>();
 readonly block=input.required<Block>();
 readonly parts=input.required<Parts>();
}`,
);
write(
  'html',
  `@let v=view();
@for(item of v.list('${source}');track item['id']){
 <article><h3>{{v.text(item)}}</h3><p>{{v.text(item,'description')}}</p></article>
}`,
);
write('scss', 'article{border-left:4px solid var(--primary);padding:1rem}');
write(
  'spec.ts',
  `import {reflectComponentType} from '@angular/core';
import {expect,it} from 'vitest';
import {Extension} from './block';
it('registers ${folder}',()=>expect(reflectComponentType(Extension)?.isStandalone).toBe(true));`,
);
appendFileSync(
  metadata,
  '\nextensions.push(' +
    JSON.stringify({ key, version, name, hi, source, category: source }) +
    ');\n',
);
appendFileSync(
  join(shared, 'extensions.ts'),
  "\nextensions['" +
    key +
    '@' +
    version +
    "']=()=>import('./extensions/" +
    folder +
    "/block').then(m=>m.Extension);\n",
);
console.log('Created', folder);
