import type { Metadata } from 'next';
import { CorporatePage } from '@/components/shared/corporate-page';
export const metadata: Metadata = {
  title: 'Our Story',
  description:
    'Explore the people-first architectural vision behind the APEX demonstration brand.',
};
export default function AboutPage() {
  return (
    <CorporatePage
      title="Beyond buildings. Towards belonging."
      eyebrow="OUR STORY"
      description="A considered development vision for homes, destinations and workplaces that enrich everyday life."
    />
  );
}
