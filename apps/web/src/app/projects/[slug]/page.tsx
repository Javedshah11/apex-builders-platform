import { UnitExplorer } from '@/components/projects/unit-explorer';
import type { Metadata } from 'next';
import Image from 'next/image';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { media, projectRepository } from '@/lib/projects';
import { Arrow, ButtonLink, DemoNote, Eyebrow } from '@/components/ui';
import { Gallery } from '@/components/shared/gallery';
import { InquiryForm } from '@/components/shared/inquiry-form';
import { ProjectCard } from '@/components/projects/project-card';

export async function generateStaticParams() {
  return (await projectRepository.list()).map((project) => ({
    slug: project.slug,
  }));
}
export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const project = await projectRepository.findBySlug((await params).slug);
  if (!project) return { title: 'Project not found' };
  return {
    title: project.name,
    description: `${project.tagline} A fictional ${project.type.toLowerCase()} concept in the APEX demonstration portfolio.`,
    openGraph: {
      title: `${project.name} | APEX`,
      description:
        'Fictional demonstration development. Illustrative imagery and sample figures.',
      images: [{ url: project.image.src, alt: project.image.alt }],
    },
  };
}
export default async function ProjectPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const project = await projectRepository.findBySlug((await params).slug);
  if (!project) notFound();
  const projects = await projectRepository.list();
  const related = projects
    .filter((item) => item.slug !== project.slug)
    .slice(0, 2);
  return (
    <main id="main-content">
      <section className="detail-hero">
        <Image
          src={project.image.src}
          alt={project.image.alt}
          fill
          sizes="100vw"
          preload
        />
        <div className="detail-hero-shade" />
        <div className="container detail-hero-content">
          <Link href="/projects" className="back-link">
            <span aria-hidden="true">←</span> Back to developments
          </Link>
          <span className="detail-badge">
            {project.demo
              ? 'FICTIONAL DEMO PROJECT'
              : 'DEVELOPMENT PRESENTATION'}
          </span>
          <p className="small-label">
            {project.category} / {project.type}
          </p>
          <h1>{project.name}</h1>
          <p className="detail-tagline">{project.tagline}</p>
          <div className="detail-hero-bottom">
            <span>{project.district}</span>
            <ButtonLink href="#project-inquiry">
              Inquire about this concept
            </ButtonLink>
          </div>
        </div>
      </section>
      <div className="detail-subnav">
        <div className="container">
          <a href="#overview">Overview</a>
          <a href="#amenities">Amenities</a>
          <a href="#project-gallery">Gallery</a>
          <a href="#progress">Progress</a>
          <a href="#project-inquiry">
            Inquire <Arrow diagonal />
          </a>
        </div>
      </div>
      <section id="overview" className="section container overview-section">
        <div>
          <Eyebrow>THE CONCEPT</Eyebrow>
          <h2>
            A different way
            <br />
            <em>to imagine space.</em>
          </h2>
        </div>
        <div>
          <p className="lead-copy">{project.tagline}</p>
          <p>{project.description}</p>
          <DemoNote>
            Concept presentation only. This is not an active development, offer
            or investment opportunity.
          </DemoNote>
        </div>
        <div className="project-facts">
          {project.facts.map((fact, index) => (
            <div key={`${fact.label}-${index}`}>
              <strong>{fact.value}</strong>
              <span>{fact.label}</span>
            </div>
          ))}
          <p>ILLUSTRATIVE CONCEPT FIGURES</p>
        </div>
      </section>
      <section id="amenities" className="amenities-section">
        <div className="container amenities-grid">
          <div>
            <Eyebrow>THOUGHTFUL BY NATURE</Eyebrow>
            <h2>
              The details that
              <br />
              <em>make a difference.</em>
            </h2>
            <p>
              A sample amenity vision for this fictional development. Features
              are illustrative and are not commitments or specifications.
            </p>
          </div>
          <ul>
            {project.amenities.map((amenity, index) => (
              <li key={amenity}>
                <span>0{index + 1}</span>
                {amenity}
                <span className="amenity-mark" aria-hidden="true">
                  ◇
                </span>
              </li>
            ))}
          </ul>
        </div>
      </section>
      <section id="project-gallery" className="section container">
        <div className="section-heading">
          <div>
            <Eyebrow>EXPLORE THE VISION</Eyebrow>
            <h2>
              A closer <em>perspective.</em>
            </h2>
          </div>
          <p>
            Architectural references selected to convey the concept’s mood,
            materiality and spatial ambition.
          </p>
        </div>
        <Gallery images={project.gallery} />
        <DemoNote>
          Stock architectural photography. These are not images or renderings of
          an actual APEX development.
        </DemoNote>
      </section>
      <section id="progress" className="progress-section">
        <div className="container progress-grid">
          <div className="progress-image">
            <Image
              src={media.construction.src}
              alt={media.construction.alt}
              fill
              sizes="(max-width: 850px) 100vw, 45vw"
            />
            <span className="image-badge">ILLUSTRATIVE PROCESS IMAGE</span>
          </div>
          <div>
            <Eyebrow light>A VISION TAKING SHAPE</Eyebrow>
            <h2>
              From the ground up.
              <br />
              <em>Detail by detail.</em>
            </h2>
            <div className="progress-label">
              <span>Sample construction progress</span>
              <strong>
                {project.progress ?? 'Not reported'}
                {project.progress !== null && <small>%</small>}
              </strong>
            </div>
            {project.progress !== null && (
              <progress
                max={100}
                value={project.progress}
                aria-label={`${project.name} illustrative construction progress`}
              />
            )}
            <div className="progress-stage">
              <span>ILLUSTRATIVE PHASE</span>
              <p>{project.phase}</p>
            </div>
            <p className="progress-disclaimer">
              Demonstration values only. No live site activity, completion
              timeline or delivery commitment is represented.
            </p>
          </div>
        </div>
      </section>
      {!!project.progressUpdates?.length && (
        <section className="section container">
          <Eyebrow>DATED PROJECT RECORDS</Eyebrow>
          <h2>Construction updates.</h2>
          <div className="project-grid">
            {project.progressUpdates.map((update) => (
              <article key={update.id}>
                <p>
                  {update.date} · {update.status}
                </p>
                <h3>{update.title}</h3>
                <p>{update.description}</p>
                {update.percent !== null && (
                  <p>Reported progress: {update.percent}%</p>
                )}
                {update.photo && (
                  <Image
                    src={update.photo}
                    alt={update.title}
                    width={900}
                    height={600}
                    sizes="(max-width:700px) 100vw, 50vw"
                    style={{ width: '100%', height: 'auto' }}
                  />
                )}
              </article>
            ))}
          </div>
        </section>
      )}
      {!!project.floorPlans?.length && (
        <section className="section container" id="documents">
          <Eyebrow>PROJECT DOCUMENTS</Eyebrow>
          <h2>Floor plans & brochures.</h2>
          <ul>
            {project.floorPlans.map((plan) => (
              <li key={plan.id}>
                <a className="text-link" href={plan.url}>
                  {plan.name} — Download document
                </a>
              </li>
            ))}
          </ul>
        </section>
      )}
      <UnitExplorer slug={project.slug} name={project.name} />
      <section
        id="project-inquiry"
        className="section container inquiry-section"
      >
        <div>
          <Eyebrow>CONTINUE THE CONVERSATION</Eyebrow>
          <h2>
            Picture yourself
            <br />
            <em>in the possibilities.</em>
          </h2>
          <p>
            Explore a sample inquiry for {project.name}. Requests are stored for
            follow-up; visits require confirmation.
          </p>
          <Link href="/projects" className="text-link">
            Explore other concepts <Arrow />
          </Link>
        </div>
        <InquiryForm
          projectNames={projects.map((item) => item.name)}
          projectSlugs={Object.fromEntries(
            projects.map((p) => [p.name, p.slug]),
          )}
          selectedProject={project.name}
        />
      </section>
      <section className="section related-section">
        <div className="container">
          <div className="section-heading">
            <div>
              <Eyebrow>MORE TO DISCOVER</Eyebrow>
              <h2>
                Another <em>perspective.</em>
              </h2>
            </div>
            <ButtonLink href="/projects" variant="navy">
              All developments
            </ButtonLink>
          </div>
          <div className="project-grid">
            {related.map((item, index) => (
              <ProjectCard key={item.slug} project={item} index={index} />
            ))}
          </div>
        </div>
      </section>
    </main>
  );
}
