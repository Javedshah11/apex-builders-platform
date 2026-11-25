import type { Metadata } from 'next';
import { CorporatePage } from '@/components/shared/corporate-page';
export const metadata: Metadata = {
  title: 'Construction & Expertise',
  description:
    'Planning, architecture, construction and finishing: the APEX demonstration approach.',
};
export default function ConstructionPage() {
  return (
    <CorporatePage
      title="Ambition, grounded in craft."
      eyebrow="CONSTRUCTION & EXPERTISE"
      image="construction"
      description="From master planning and architectural coordination to structural delivery and interior finishing, explore a considered construction journey."
    />
  );
}
