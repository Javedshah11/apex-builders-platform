import Image from 'next/image';
import Link from 'next/link';
import { projectRepository, media } from '@/lib/projects';
import { Arrow, ButtonLink, DemoNote, Eyebrow } from '@/components/ui';
import { ProjectCard } from '@/components/projects/project-card';
import { InquiryForm } from '@/components/shared/inquiry-form';
import { PageAnimations } from '@/components/home/page-animations';
import { Gallery } from '@/components/shared/gallery';

const services = [
  {
    title: 'Vision & master planning',
    text: 'A considered beginning. Exploring the site, the brief and the people who will bring a place to life — before the first line is drawn.',
  },
  {
    title: 'Architecture & development',
    text: 'From spatial studies to material selections, our demonstration approach brings architecture, landscape and the everyday experience into one coherent vision.',
  },
  {
    title: 'Construction & delivery',
    text: 'A methodical approach to structure, coordination and quality. Explore a sample construction journey across our fictional development portfolio.',
  },
  {
    title: 'Interiors & finishing',
    text: 'The details that make a space feel complete: tactile surfaces, considered lighting and a thoughtful relationship between function and atmosphere.',
  },
];

export default async function Home() {
  const projects = await projectRepository.list();
  return (
    <main id="main-content">
      <PageAnimations />
      <section className="hero" aria-labelledby="hero-title">
        <Image
          className="hero-image"
          src={media.villa.src}
          alt={media.villa.alt}
          fill
          sizes="100vw"
          preload
        />
        <div className="hero-shade" />
        <div className="hero-content container">
          <div className="hero-kicker" data-hero-line>
            <span className="gold-line" />A VISION BEYOND THE ORDINARY
          </div>
          <h1 id="hero-title">
            <span data-hero-line>Building</span>
            <span data-hero-line>Tomorrow’s</span>
            <em data-hero-line>Landmarks.</em>
          </h1>
          <p data-hero-line>
            Places that inspire. Spaces that endure.
            <br />A considered vision for the way we live.
          </p>
          <div className="hero-actions" data-hero-line>
            <ButtonLink href="/projects">Explore projects</ButtonLink>
            <ButtonLink href="/#contact" variant="outline">
              Contact us
            </ButtonLink>
          </div>
        </div>
        <div className="hero-bottom container">
          <a href="#possibilities" className="scroll-link">
            <span className="scroll-icon">↓</span>
            <span>SCROLL TO DISCOVER</span>
          </a>
          <span className="hero-image-note">
            ILLUSTRATIVE ARCHITECTURE · DEMO WEBSITE
          </span>
          <Link href="/projects/apex-signature-villas" className="hero-feature">
            <span>
              <small>THE RESIDENTIAL COLLECTION</small>Signature Villas
            </span>
            <Arrow diagonal />
          </Link>
        </div>
        <span className="hero-side-label" aria-hidden="true">
          ARCHITECTURE. PURPOSE. POSSIBILITY.
        </span>
      </section>

      <section id="possibilities" className="section container possibilities">
        <div className="section-heading" data-reveal>
          <div>
            <Eyebrow>THE WORLD OF APEX</Eyebrow>
            <h2>
              A place for every
              <br />
              <em>possibility.</em>
            </h2>
          </div>
          <p>
            From the intimacy of home to the energy of a thriving destination,
            discover a vision built around people.
          </p>
        </div>
        <div className="category-grid">
          <Link
            className="category-card"
            href="/projects?category=residential"
            data-image-reveal
          >
            <Image
              src={media.residences.src}
              alt={media.residences.alt}
              fill
              sizes="(max-width: 700px) 100vw, 50vw"
            />
            <div className="category-overlay" />
            <div className="category-copy">
              <span className="small-label">01 / SPACES TO BELONG</span>
              <h3>Residential</h3>
              <p>Exceptional living, thoughtfully imagined.</p>
            </div>
            <span className="category-arrow">
              <Arrow diagonal />
            </span>
          </Link>
          <Link
            className="category-card"
            href="/projects?category=commercial"
            data-image-reveal
          >
            <Image
              src={media.business.src}
              alt={media.business.alt}
              fill
              sizes="(max-width: 700px) 100vw, 50vw"
            />
            <div className="category-overlay" />
            <div className="category-copy">
              <span className="small-label">02 / SPACES TO THRIVE</span>
              <h3>Commercial</h3>
              <p>Destinations for ideas, enterprise and connection.</p>
            </div>
            <span className="category-arrow">
              <Arrow diagonal />
            </span>
          </Link>
        </div>
        <DemoNote />
      </section>

      <section className="section featured-section">
        <div className="container">
          <div className="section-heading" data-reveal>
            <div>
              <Eyebrow>SELECTED DEVELOPMENTS</Eyebrow>
              <h2>
                Distinctive by design.
                <br />
                <em>Connected by vision.</em>
              </h2>
            </div>
            <ButtonLink href="/projects" variant="navy">
              View all developments
            </ButtonLink>
          </div>
          <div className="project-grid featured-grid">
            {[projects[2], projects[0]].map((project, index) => (
              <div data-reveal key={project.slug}>
                <ProjectCard project={project} index={index} />
              </div>
            ))}
          </div>
          <div className="collection-footnote">
            <span>A COLLECTION OF FOUR FICTIONAL CONCEPTS</span>
            <Link href="/projects">
              Discover the full portfolio <Arrow />
            </Link>
          </div>
        </div>
      </section>

      <section id="about" className="section container about-section">
        <div className="about-image-wrap" data-image-reveal>
          <div className="about-image">
            <Image
              src={media.architecture.src}
              alt={media.architecture.alt}
              fill
              sizes="(max-width: 850px) 100vw, 45vw"
            />
          </div>
          <div className="about-image-caption">
            <span>THE APEX PHILOSOPHY</span>
            <span>Built around a better everyday.</span>
          </div>
          <span className="about-outline" aria-hidden="true" />
        </div>
        <div className="about-copy" data-reveal>
          <Eyebrow>OUR STORY</Eyebrow>
          <h2>
            Beyond buildings.
            <br />
            <em>Towards belonging.</em>
          </h2>
          <p className="lead-copy">
            Great places begin with a simple question: how do we want to live?
          </p>
          <p>
            APEX Builders & Developers is a demonstration of a people-first
            development vision. A balance of architectural ambition, thoughtful
            planning and care for the details that shape everyday life.
          </p>
          <p>
            Our fictional portfolio explores that belief — through homes that
            offer a sense of retreat, places that bring communities together,
            and workspaces that make room for what comes next.
          </p>
          <div className="principles">
            <div>
              <span>01</span>
              <p>
                Purpose in
                <br />
                every plan
              </p>
            </div>
            <div>
              <span>02</span>
              <p>
                Care in
                <br />
                every detail
              </p>
            </div>
            <div>
              <span>03</span>
              <p>
                People at
                <br />
                the centre
              </p>
            </div>
          </div>
          <Link className="text-link" href="#expertise">
            Discover our approach <Arrow diagonal />
          </Link>
        </div>
      </section>

      <section id="expertise" className="expertise-section">
        <div className="container expertise-grid">
          <div data-reveal>
            <Eyebrow light>FROM VISION TO REALITY</Eyebrow>
            <h2>
              Ambition, grounded
              <br />
              in <em>craft.</em>
            </h2>
            <p>
              One considered journey, from the first conversation to the final
              detail.
            </p>
            <div className="expertise-image" data-image-reveal>
              <Image
                src={media.construction.src}
                alt={media.construction.alt}
                fill
                sizes="(max-width: 850px) 100vw, 40vw"
              />
              <span>ILLUSTRATIVE DESIGN PROCESS</span>
            </div>
          </div>
          <div className="service-list">
            {services.map((service, index) => (
              <details
                key={service.title}
                name="services"
                open={index === 0 ? true : undefined}
              >
                <summary>
                  <span className="service-number">0{index + 1}</span>
                  <h3>{service.title}</h3>
                  <span className="service-toggle" aria-hidden="true">
                    +
                  </span>
                </summary>
                <p>{service.text}</p>
              </details>
            ))}
            <Link className="text-link text-link-light" href="#inquiry">
              Explore a construction consultation <Arrow diagonal />
            </Link>
          </div>
        </div>
      </section>

      <section id="gallery" className="section container">
        <div className="section-heading" data-reveal>
          <div>
            <Eyebrow>THE DESIGN JOURNAL</Eyebrow>
            <h2>
              Perspective makes
              <br />
              <em>the difference.</em>
            </h2>
          </div>
          <p>
            Light. Material. Proportion. A visual exploration of the details and
            processes behind a considered place.
          </p>
        </div>
        <Gallery
          images={[media.interior, media.construction, media.architecture]}
        />
        <DemoNote>
          Architectural and process references, not completed APEX projects or
          actual construction sites.
        </DemoNote>
      </section>

      <section className="vision-banner">
        <Image src={media.residences.src} alt="" fill sizes="100vw" />
        <div className="vision-banner-shade" />
        <div className="container" data-reveal>
          <Eyebrow light>YOUR NEXT CHAPTER</Eyebrow>
          <h2>
            Imagine what
            <br />
            <em>comes next.</em>
          </h2>
          <p>
            A home. A business. A place to begin.
            <br />
            Explore the possibilities with APEX.
          </p>
          <ButtonLink href="#inquiry">Start a conversation</ButtonLink>
        </div>
        <span className="banner-note">
          ILLUSTRATIVE INTERIOR · FICTIONAL DEVELOPMENT BRAND
        </span>
      </section>

      <section id="inquiry" className="section container inquiry-section">
        <div data-reveal>
          <Eyebrow>LET’S BUILD A CONVERSATION</Eyebrow>
          <h2>
            Your vision.
            <br />
            <em>Our starting point.</em>
          </h2>
          <p>
            Interested in a home, a commercial space or a construction
            consultation? Explore a sample inquiry and tell us what you have in
            mind.
          </p>
          <div className="inquiry-aside">
            <span className="small-label">A THOUGHTFUL FIRST STEP</span>
            <p>No pressure. Just possibilities.</p>
            <Arrow diagonal />
          </div>
          <p className="muted small-copy">
            This demonstration does not offer properties or investments for
            sale. No real pricing, availability or returns are represented.
          </p>
        </div>
        <InquiryForm
          projectNames={projects.map((project) => project.name)}
          projectSlugs={Object.fromEntries(
            projects.map((p) => [p.name, p.slug]),
          )}
        />
      </section>

      <section id="contact" className="contact-section">
        <div className="container contact-inner">
          <div>
            <Eyebrow>STAY CONNECTED</Eyebrow>
            <h2>
              Every landmark starts
              <br />
              with <em>a conversation.</em>
            </h2>
          </div>
          <div>
            <p>
              Explore the APEX demonstration experience.
              <br />
              Official contact details will be added at launch.
            </p>
            <Link href="#inquiry" className="text-link">
              Start an inquiry <Arrow diagonal />
            </Link>
            <Link href="/disclosures" className="contact-disclosure">
              About this demonstration
            </Link>
          </div>
        </div>
      </section>
    </main>
  );
}
