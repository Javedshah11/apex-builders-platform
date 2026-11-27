import type { VisualMappingDto } from './visual.dto.js';

export interface PublicVisualPlan {
  id: string;
  name: string;
  url: string;
  mime: string;
  caption: string;
}
export interface PublicVisualUnit {
  id: string;
  identifier: string;
  type: string;
  buildingId: string | null;
  floor: number | null;
  area: number;
  measurement: string;
  status: 'Demo' | 'Available' | 'Reserved' | 'Sold' | 'Withdrawn';
  price: number | null;
  currency: string | null;
  description: string;
  plan: PublicVisualPlan | null;
}
export interface PublicExplorerResponse {
  demo: boolean;
  buildings: { id: string; name: string }[];
  floors: {
    id: string;
    buildingId: string;
    level: number;
    label: string;
    plan: PublicVisualPlan | null;
  }[];
  model: {
    url: string;
    description: string;
    caption: string;
    mappings: VisualMappingDto[];
    metadata: Record<string, unknown>;
  } | null;
  scenes: {
    id: string;
    title: string;
    description: string;
    url: string;
    caption: string;
  }[];
  types: string[];
}
export interface PublicVisualUnitPage {
  items: PublicVisualUnit[];
  total: number;
  page: number;
  limit: number;
}
