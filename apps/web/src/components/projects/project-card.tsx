import Image from 'next/image';
import Link from 'next/link';
import type { Project } from '@/lib/projects';
import { Arrow } from '@/components/ui';

export function ProjectCard({
  project,
  index = 0,
}: {
  project: Project;
  index?: number;
}) {
  return (
    <article className="project-card">
      <Link
        href={`/projects/${project.slug}`}
        className="project-image-link"
        aria-label={`Explore ${project.name}`}
      >
        <div className="project-image">
          <Image
            src={project.image.src}
            alt={project.image.alt}
            fill
            sizes="(max-width: 700px) 100vw, (max-width: 1100px) 50vw, 45vw"
          />
          <span className="image-badge">DEMO CONCEPT</span>
          <span className="project-image-arrow">
            <Arrow diagonal />
          </span>
        </div>
      </Link>
      <div className="project-card-meta">
        <span>
          {project.category} / {project.type}
        </span>
        <span>0{index + 1}</span>
      </div>
      <h3>
        <Link href={`/projects/${project.slug}`}>{project.name}</Link>
      </h3>
      <p>{project.tagline}</p>
    </article>
  );
}
