export type Plan = {
  id: string;
  name: string;
  url: string;
  mime: string;
  caption: string;
};
export type VisualUnit = {
  id: string;
  identifier: string;
  type: string;
  buildingId: string | null;
  floor: number | null;
  area: number;
  measurement: string;
  status: string;
  price: number | null;
  currency: string | null;
  description: string;
  plan: Plan | null;
};
export type Mapping = {
  kind: 'building' | 'floor' | 'unit';
  id: string;
  node: string;
};
export type ExplorerData = {
  demo: boolean;
  types: string[];
  buildings: { id: string; name: string }[];
  floors: {
    id: string;
    buildingId: string;
    level: number;
    label: string;
    plan: Plan | null;
  }[];
  model: {
    url: string;
    description: string;
    caption: string;
    mappings: Mapping[];
  } | null;
  scenes: {
    id: string;
    title: string;
    description: string;
    url: string;
    caption: string;
  }[];
};
