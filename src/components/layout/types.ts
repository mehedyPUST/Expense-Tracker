import type { LucideIcon } from 'lucide-react';
import type { TabKey } from '../../lib/routes';

export interface NavGroupItem {
  key: TabKey;
  label: string;
  icon: LucideIcon;
}

export interface NavGroup {
  label: string;
  items: NavGroupItem[];
}
