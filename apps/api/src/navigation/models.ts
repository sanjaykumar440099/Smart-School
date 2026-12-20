export interface Menu {
  key: string;
  parent: string;
  label: string;
  hindi: string;
  description: string;
  descriptionHi: string;
  icon: string;
  type: 'ROUTE' | 'GROUP' | 'DIVIDER' | 'SECTION_HEADER';
  route: string;
  module: string;
  enabled: boolean;
  show: boolean;
  expanded: boolean;
  archived: boolean;
  permissions: string[];
  plans: string[];
  roles: string[];
  schools: string[];
  overrides: Record<string, 'ALLOW' | 'DENY'>;
  badge: string;
  color: string;
}
export interface Policy {
  presentation?: Record<
    string,
    {
      sections: Record<string, string>;
      icons: Record<string, string>;
    }
  >;
  plans: Record<string, string[]>;
  schools: Record<string, Record<string, 'ALLOW' | 'DENY'>>;
}
export interface Config {
  revision: number;
  menus: Menu[];
  policy: Policy;
}
export interface NavNode {
  key: string;
  label: string;
  hindi: string;
  icon: string;
  type: string;
  route: string;
  expanded: boolean;
  badge: string;
  color: string;
  children: NavNode[];
}
export interface Preview {
  tree: NavNode[];
  hidden: Record<string, string>;
  allowed: string[];
  modules: string[];
}
