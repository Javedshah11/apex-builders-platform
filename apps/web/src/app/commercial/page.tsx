import type { Metadata } from 'next';
import Link from 'next/link';
import { projectRepository } from '@/lib/projects';
import { ProjectCard } from '@/components/projects/project-card';
import { DemoNote, Eyebrow } from '@/components/ui';
export const metadata: Metadata = { title: 'Commercial Developments' };
export default async function CommercialPage() {
  const projects = (await projectRepository.list()).filter(
    (project) => project.category === 'Commercial',
  );
  return (
    <main id="main-content" className="section container">
      <nav aria-label="Breadcrumb">
        <Link href="/">Home</Link> / Commercial
      </nav>
      <div className="section-heading" style={{ marginTop: 40 }}>
        <div>
          <Eyebrow>SPACES TO THRIVE</Eyebrow>
          <h1>
            A place for enterprise.
            <br />
            <em>Room for possibility.</em>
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
