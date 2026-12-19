// Developer-owned metadata. Keep previous versions available to published sites.
export const extensions: {
  key: string;
  version: number;
  name: string;
  hi: string;
  source: string;
  category: string;
  thumbnail?: string;
  fields?: string[];
  options?: Record<string, string[]>;
  defaultConfig?: Record<string, string>;
}[] = [
  {
    key: 'student-result-checker', version: 1, name: 'Student Result Checker',
    hi: 'विद्यार्थी परीक्षा परिणाम', source: 'results', category: 'Academic Services', fields: [],
    options: { presentation: ['checker', 'button'], heading:['text'], headingHi:['text'], description:['text'], descriptionHi:['text'], buttonColor:['color'] },
    defaultConfig: {presentation:'checker',buttonColor:'#136b61'},
  },
  {
    key: 'premium-cinematic-banner',
    version: 1,
    name: 'Premium Cinematic Banner',
    hi: 'प्रीमियम सिनेमैटिक बैनर',
    source: 'banners',
    category: 'banner',
    thumbnail: '/assets/website-builder/premium-cinematic-banner-v1.webp',
    fields: ['title', 'description', 'image', 'url'],
    options: {
      framing: ['wide', 'tall'],
      focus: ['left', 'center', 'right'],
      motion: ['drift', 'still'],
      accentColor: ['color'],
    },
    defaultConfig: {
      framing: 'wide',
      focus: 'center',
      motion: 'drift',
      accentColor: '#ffda86',
    },
  },
];
