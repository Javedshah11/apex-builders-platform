import { cacheTag } from 'next/cache';
export type ProjectCategory =
  'Residential' | 'Commercial' | 'Mixed-use' | 'Construction';
export type ProjectImage = { src: string; alt: string; caption: string };
export type Project = {
  status: string;
  slug: string;
  name: string;
  category: ProjectCategory;
  type: string;
  district: string;
  tagline: string;
  description: string;
  image: ProjectImage;
  gallery: ProjectImage[];
  facts: { label: string; value: string }[];
  amenities: string[];
  demo: boolean;
  progress: number | null;
  phase: string;
  floorPlans?: { id: string; name: string; url: string }[];
  progressUpdates?: {
    id: string;
    title: string;
    description: string;
    date: string;
    percent: number | null;
    status: string;
    photo: string | null;
  }[];
};

export const media = {
  villa: {
    src: '/images/villa.jpg',
    alt: 'Contemporary white home framed by trees and a landscaped garden',
    caption: 'Residential exterior · architectural reference',
  },
  residences: {
    src: '/images/residences.jpg',
    alt: 'Light-filled contemporary residential interior with natural materials',
    caption: 'Residential interior · design reference',
  },
  business: {
    src: '/images/business.jpg',
    alt: 'Glass office towers viewed from below against a blue sky',
    caption: 'Commercial skyline · architectural reference',
  },
  mall: {
    src: '/images/mall.jpg',
    alt: 'Multi-level shopping atrium with curved balconies and a turquoise ceiling installation',
    caption: 'Retail destination · architectural reference',
  },
  architecture: {
    src: '/images/architecture.jpg',
    alt: 'Symmetrical glass office facades rising into an overcast sky',
    caption: 'Form and proportion · architectural reference',
  },
  interior: {
    src: '/images/interior.jpg',
    alt: 'Warm contemporary living space with considered furnishings',
    caption: 'Material and light · interior reference',
  },
  construction: {
    src: '/images/construction.jpg',
    alt: 'Architectural drawings and planning materials',
    caption: 'From drawing to detail · process reference',
  },
} satisfies Record<string, ProjectImage>;

export interface ProjectRepository {
  list(): Promise<readonly Project[]>;
  findBySlug(slug: string): Promise<Project | undefined>;
}

async function listProjects(): Promise<readonly Project[]> {
  'use cache';
  cacheTag('portfolio');
  const response = await fetch(
    (process.env.API_URL ?? 'http://127.0.0.1:4000') +
      '/api/projects?limit=100',
  );
  if (!response.ok) throw new Error('Developments are temporarily unavailable');
  const result: unknown = await response.json();
  if (
    !result ||
    typeof result !== 'object' ||
    !('items' in result) ||
    !Array.isArray(result.items)
  )
    throw new Error('Invalid development response');
  return result.items.map(parseProject);
}
function parseProject(value: unknown): Project {
  if (!value || typeof value !== 'object')
    throw new Error('Invalid development response');
  const p = value as Record<string, unknown>;
  if (
    typeof p.slug !== 'string' ||
    typeof p.name !== 'string' ||
    !['Residential', 'Commercial', 'Mixed-use', 'Construction'].includes(
      String(p.category),
    ) ||
    !Array.isArray(p.gallery) ||
    !Array.isArray(p.amenities) ||
    !p.image ||
    typeof p.description !== 'string'
  )
    throw new Error('Invalid development response');
  return value as Project;
}
async function findProject(slug: string): Promise<Project | undefined> {
  'use cache';
  cacheTag('portfolio');
  const response = await fetch(
    (process.env.API_URL ?? 'http://127.0.0.1:4000') +
      '/api/projects/' +
      encodeURIComponent(slug),
  );
  if (response.status === 404) return undefined;
  if (!response.ok) throw new Error('Development is temporarily unavailable');
  return parseProject(await response.json());
}
export const projectRepository: ProjectRepository = {
  list: listProjects,
  findBySlug: findProject,
};
