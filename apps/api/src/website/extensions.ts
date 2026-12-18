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
