import type { Metadata } from 'next';
import Link from 'next/link';
import { projectRepository } from '@/lib/projects';
import { ProjectCard } from '@/components/projects/project-card';
import { DemoNote, Eyebrow } from '@/components/ui';
export const metadata: Metadata = { title: 'Residential Developments' };
export default async function ResidentialPage() {
  const projects = (await projectRepository.list()).filter(
    (project) => project.category === 'Residential',
  );
  return (
    <main id="main-content" className="section container">
      <nav aria-label="Breadcrumb">
        <Link href="/">Home</Link> / Residential
      </nav>
      <div className="section-heading" style={{ marginTop: 40 }}>
        <div>
          <Eyebrow>SPACES TO BELONG</Eyebrow>
          <h1>
            Thoughtfully imagined.
            <br />
            <em>Beautifully lived.</em>
          </h1>
        </div>
      </div>
      <DemoNote />
      <div className="project-grid" style={{ marginTop: 40 }}>
        {projects.map((project, index) => (
          <ProjectCard key={project.slug} project={project} index={index} />
        ))}
      </div>
    </main>
  );
}
