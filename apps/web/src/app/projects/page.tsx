import type { Metadata } from 'next';
import { Suspense } from 'react';
import { projectRepository } from '@/lib/projects';
import { ProjectCard } from '@/components/projects/project-card';
import { ProjectFilters } from '@/components/projects/project-filters';
import { ButtonLink, DemoNote, Eyebrow } from '@/components/ui';

export const metadata: Metadata = {
  title: 'Our Developments',
  description:
    'Explore four fictional residential, retail and commercial concepts in the APEX demonstration portfolio.',
  openGraph: {
    title: 'Our Developments | APEX',
    description: 'Four fictional concepts. One considered vision.',
    images: ['/images/business.jpg'],
  },
};

export default async function ProjectsPage() {
  const projects = await projectRepository.list();
  const items = projects.map((project, index) => ({
    slug: project.slug,
    category: project.category,
    status: project.status,
    card: <ProjectCard project={project} index={index} />,
  }));
  return (
    <main id="main-content">
      <section className="portfolio-intro container">
        <Eyebrow>THE APEX COLLECTION</Eyebrow>
        <div className="section-heading">
          <h1>
            Places with purpose.
            <br />
            <em>Possibilities without limits.</em>
          </h1>
          <p>
            Discover an imagined portfolio of residences, destinations and
            workspaces. Each one an exploration of a better everyday.
          </p>
        </div>
        <DemoNote />
      </section>
      <section
        className="container portfolio-section"
        aria-label="Project portfolio"
      >
        <Suspense
          fallback={
            <>
              <div className="filter-bar">
                <span>Loading project filters…</span>
              </div>
              <div className="project-grid">
                {items.map((item) => (
                  <div key={item.slug}>{item.card}</div>
                ))}
              </div>
            </>
          }
        >
          <ProjectFilters items={items} />
        </Suspense>
      </section>
      <section className="portfolio-cta container">
        <div>
          <Eyebrow>FIND YOUR NEXT CHAPTER</Eyebrow>
          <h2>
            Something caught <em>your eye?</em>
          </h2>
          <p>
            Explore a sample inquiry about a development or your own vision.
          </p>
        </div>
        <ButtonLink href="/#inquiry" variant="navy">
          Let’s talk possibilities
        </ButtonLink>
      </section>
    </main>
  );
}
