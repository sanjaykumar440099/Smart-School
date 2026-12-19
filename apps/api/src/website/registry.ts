import { extensions } from './extensions.js';
import { BadRequestException, ForbiddenException } from '@nestjs/common';
import { collections, type Site } from './content.js';
import { isDeepStrictEqual } from 'node:util';

const groups = [
  [
    'header',
    'menus',
    'Traditional header|Centered masthead|Transparent navigation|Information bar',
    'पारंपरिक शीर्ष|केंद्रित शीर्ष|पारदर्शी मेनू|सूचना पट्टी',
  ],
  [
    'banner',
    'banners',
    'Image slider|Full screen hero|Split banner|Video background|Image overlay',
    'चित्र स्लाइडर|पूर्ण स्क्रीन|विभाजित बैनर|वीडियो पृष्ठभूमि|चित्र पर पाठ',
  ],
  [
    'about',
    'sections',
    'Introduction · left|Introduction · right|Centered introduction',
    'परिचय बाएँ|परिचय दाएँ|केंद्रित परिचय',
  ],
  [
    'principal',
    'principal',
    'Photo and message|Principal profile',
    'प्रधानाचार्य का संदेश|प्रधानाचार्य परिचय',
  ],
  [
    'notice',
    'notices',
    'Notice board|Scrolling notices|Tabbed notices',
    'सूचना सूची|चलती सूचनाएँ|सूचना टैब',
  ],
  [
    'events',
    'events',
    'Event cards|Event timeline|Event carousel',
    'कार्यक्रम कार्ड|समयरेखा|कार्यक्रम स्लाइडर',
  ],
  [
    'gallery',
    'media',
    'Photo grid|Masonry wall|Photo carousel',
    'चित्र ग्रिड|चित्र दीवार|चित्र स्लाइडर',
  ],
  [
    'facilities',
    'facilities',
    'Icon features|Campus facilities',
    'सुविधा चिह्न|परिसर की सुविधाएँ',
  ],
  [
    'statistics',
    'statistics',
    'Animated counters|Campus numbers',
    'आँकड़े|परिसर के आँकड़े',
  ],
  [
    'testimonials',
    'testimonials',
    'Parent stories|Testimonial cards',
    'अभिभावक अनुभव|प्रशंसा कार्ड',
  ],
  [
    'faculty',
    'faculty',
    'Teacher profiles|Faculty carousel',
    'शिक्षक परिचय|शिक्षक स्लाइडर',
  ],
  [
    'footer',
    'settings',
    'Three columns|Four columns|Dark footer|Contact and map',
    'तीन स्तंभ|चार स्तंभ|गहरा पादलेख|संपर्क और नक्शा',
  ],
  ...[
    'admissions admissions Admission_action प्रवेश',
    'contact settings Contact_form संपर्क',
    'enquiry settings Admission_enquiry प्रवेश_पूछताछ',
    'map settings Google_Maps नक्शा',
    'links links Important_links जरूरी_लिंक',
    'downloads downloads Downloads डाउनलोड',
    'achievements achievements Achievements उपलब्धियाँ',
    'videos media Video_gallery वीडियो',
    'text sections Rich_text आलेख',
    'image sections Image चित्र',
    'button sections Button बटन',
    'divider none Divider विभाजक',
    'spacer none Spacer अंतर',
    'accordion sections Accordion प्रश्नोत्तर',
    'academics academics Academic_programs शैक्षणिक_कार्यक्रम',
    'news news Latest_news ताज़ा_समाचार',
    'announcement settings Announcement_bar घोषणा',
  ].map((x) =>
    x
      .replaceAll('_', '~')
      .split(' ')
      .map((v) => v.replaceAll('~', ' ')),
  ),
];
export const rules: Record<string, number | string[]> = {
  padding: 160,
  margin: 120,
  gap: 120,
  maxWidth: 2400,
  minHeight: 1400,
  radius: 120,
  fontSize: 96,
  background: ['color'],
  color: ['color'],
  align: ['start', 'center', 'end'],
  vertical: ['start', 'center', 'end', 'stretch'],
  shadow: ['none', 'soft', 'deep'],
  font: ['Poppins', 'Georgia', 'Arial'],
  image: ['none', 'banner'],
  overlay: 100,
  border: 12,
  limit: 100,
};
export const registry = groups.flatMap(
  ([category, source, names, translations]) =>
    names.split('|').map((name, i) => ({
      key: category + '-' + String(i + 1).padStart(2, '0'),
      name,
      hi: translations.split('|')[i],
      category,
      source,
      version: 1,
      description: name + ' · ' + source,
      thumbnail: category + '-' + (i + 1),
      defaultConfig: {},
      style: rules,
      responsive: ['desktop', 'tablet', 'mobile'],
      children: [],
      fields: source === 'none' ? [] : ['title', 'description', 'image', 'url'],
    })),
);
for (const extension of extensions) {
  if (
    registry.some(
      (x) => x.key === extension.key && x.version === extension.version,
    )
  )
    throw new Error('Duplicate website component version');
  registry.push({
    ...registry[0],
    ...extension,
    style: { ...rules, ...extension.options },
    thumbnail: extension.thumbnail ?? extension.key,
    description: extension.name,
  });
}
export function latestComponents(entries = registry) {
  const current = new Map<string, (typeof registry)[number]>();
  for (const entry of entries) {
    if (entry.version > (current.get(entry.key)?.version ?? 0)) {
      current.set(entry.key, entry);
    }
  }
  return [...current.values()];
}
export interface Block {
  id: string;
  key: string;
  version: number;
  style: Record<string, string | number>;
  hide: string[];
  locked: boolean;
  editable: string[];
  widths?: number[];
  columns?: Block[][];
}
export interface Design {
  category?: 'Premium';
  schemaVersion: 1;
  pages: { slug: string; blocks: Block[] }[];
}
const reject = (): never => {
  throw new BadRequestException(
    'Invalid layout, component version or property',
  );
};
const exact = (x: unknown, keys: string) => {
  if (
    !x ||
    typeof x !== 'object' ||
    Array.isArray(x) ||
    Object.keys(x).some((k) => !keys.split(' ').includes(k))
  )
    reject();
};
export function check(input: unknown, complete = false): Design {
  const d = input as Design;
  exact(d, 'schemaVersion pages category');
  if (
    (d.category !== undefined && d.category !== 'Premium') ||
    d.schemaVersion !== 1 ||
    !Array.isArray(d.pages) ||
    !d.pages.length ||
    d.pages.length > 100 ||
    d.pages[0]?.slug !== 'home'
  )
    reject();
  const ids = new Set<string>(),
    pages = new Set<string>();
  function walk(nodes: Block[], depth: number) {
    if (depth > 5 || !Array.isArray(nodes)) reject();
    for (const n of nodes) {
      exact(n, 'id key version style hide locked editable widths columns');
      if (
        typeof n.id !== 'string' ||
        !/^[a-zA-Z0-9-]{1,80}$/.test(n.id) ||
        ids.has(n.id) ||
        ids.size >= 300 ||
        (n.key === 'row' && n.version !== 1) ||
        typeof n.locked !== 'boolean'
      )
        reject();
      ids.add(n.id);
      const spec = registry.find(
        (c) => c.key === n.key && c.version === n.version,
      );
      if (
        new Set(Array.isArray(n.editable) ? n.editable : []).size !==
          n.editable?.length ||
        !Array.isArray(n.hide) ||
        n.hide.some((k) => !['mobile', 'tablet', 'desktop'].includes(k)) ||
        !Array.isArray(n.editable) ||
        n.editable.some((k) => !spec?.fields.includes(k))
      )
        reject();
      const allowed = spec?.style ?? rules;
      exact(n.style, Object.keys(allowed).join(' '));
      for (const [k, v] of Object.entries(n.style)) {
        const rule = allowed[k];
        if (
          typeof rule === 'number'
            ? !Number.isInteger(v) || +v < 0 || +v > rule
            : typeof v !== 'string' ||
              (rule[0] === 'color'
                ? !/^#[a-f0-9]{6}$/i.test(v)
                : rule[0] === 'text' ? v.length > 300 : !rule.includes(v))
        )
          reject();
      }
      if (n.key === 'row') {
        const { columns, widths } = n;
        if (
          !Array.isArray(columns) ||
          !Array.isArray(widths) ||
          columns.length !== widths.length ||
          !columns.length ||
          columns.length > 6 ||
          widths.some((x) => !Number.isInteger(x) || x < 1 || x > 100) ||
          widths.reduce((a, b) => a + b, 0) !== 100
        )
          return reject();
        for (const col of columns) walk(col, depth + 1);
      } else if (!spec || n.columns !== undefined || n.widths !== undefined)
        reject();
    }
  }
  for (const page of d.pages) {
    exact(page, 'slug blocks');
    if (
      typeof page.slug !== 'string' ||
      !/^([a-z0-9-]{1,90})$/.test(page.slug) ||
      pages.has(page.slug)
    )
      reject();
    pages.add(page.slug);
    walk(page.blocks, 0);
  }
  if (complete && !d.pages[0].blocks.length) reject();
  return d;
}
export function flatten(d: Design): Block[] {
  const visit = (n: Block): Block[] => [
    n,
    ...(n.columns?.flatMap((c) => c.flatMap(visit)) ?? []),
  ];
  return d.pages.flatMap((p) => p.blocks.flatMap(visit));
}
export function protect(design: unknown, before: Site, after: Site) {
  if (!design) return;
  const nodes = flatten(check(design));
  for (const n of nodes) {
    const spec = registry.find(
      (c) => c.key === n.key && c.version === n.version,
    );
    if (!spec) continue;
    const deny = () => {
      throw new ForbiddenException(
        'This property is locked by the website designer',
      );
    };
    if (
      spec.category === 'banner' &&
      (n.locked || !n.editable.includes('description'))
    )
      for (const k of ['auto', 'duration', 'effect', 'arrows', 'dots', 'pause'])
        if (before.settings[k] !== after.settings[k]) deny();
    if (spec.source === 'settings' || spec.source === 'menus') {
      const fields: Record<string, string[]> = {
        header: [
          'logo',
          'title',
          'tagline',
          'phone',
          'email',
          'address',
          'headerColor',
          'sticky',
          'login',
          'apply',
        ],
        footer: Object.keys({ ...before.settings, ...after.settings }).filter(
          (k) =>
            k.startsWith('footer') ||
            ['copyright', 'terms', 'privacy', 'columns'].includes(k),
        ),
        announcement: ['announcement'],
        map: ['map'],
        contact: ['phone', 'email', 'address'],
      };
      for (const k of fields[spec.category] ?? [])
        if (
          n.locked ||
          !n.editable.includes(
            k === 'logo' ? 'image' : k === 'title' ? 'title' : 'description',
          )
        )
          for (const f of [k, k + 'Hi'])
            if (before.settings[f] !== after.settings[f]) deny();
    }
    if (!collections.includes(spec.source)) continue;
    const a = before.lists[spec.source],
      b = after.lists[spec.source];
    if (n.locked && !isDeepStrictEqual(a, b)) deny();
    if (!n.locked && n.editable.length < spec.fields.length) {
      if (
        !isDeepStrictEqual(
          a.map((r) => r.id),
          b.map((r) => r.id),
        )
      )
        deny();
      for (const [i, row] of a.entries())
        for (const k of Object.keys({ ...row, ...b[i] })) {
          const name = k.replace(/Hi$/, '');
          const field = [
            'image',
            'mobile',
            'video',
            'images',
            'cover',
          ].includes(name)
            ? 'image'
            : ['document', 'url', 'page'].includes(name)
              ? 'url'
              : name === 'title'
                ? 'title'
                : 'description';
          if (!n.editable.includes(field) && row[k] !== b[i][k]) deny();
        }
    }
  }
}
export function blank(title: string): Site {
  return {
    settings: {
      title,
      language: 'en',
      primary: '#164d61',
      secondary: '#087970',
      accent: '#efab36',
      background: '#ffffff',
      headingFont: 'Georgia',
      bodyFont: 'Poppins',
      radius: '8',
      button: 'soft',
      headerColor: '#ffffff',
      footerColor: '#123348',
      footerText: '#ffffff',
      login: '1',
      apply: '1',
      auto: '1',
      duration: '6',
      dots: '1',
      arrows: '1',
      pause: '1',
    },
    lists: Object.fromEntries(collections.map((c) => [c, []])),
  };
}
