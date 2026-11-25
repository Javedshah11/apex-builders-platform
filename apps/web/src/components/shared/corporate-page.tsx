import Image from 'next/image';
import Link from 'next/link';
import { ButtonLink, DemoNote, Eyebrow } from '@/components/ui';
import { media } from '@/lib/projects';

export function CorporatePage({
  title,
  eyebrow,
  description,
  image = 'architecture',
}: {
  title: string;
  eyebrow: string;
  description: string;
  image?: keyof typeof media;
}) {
  return (
    <main id="main-content">
      <section className="section container">
        <nav aria-label="Breadcrumb">
          <Link href="/">Home</Link> / <span aria-current="page">{title}</span>
        </nav>
        <div className="section-heading" style={{ marginTop: 40 }}>
          <div>
            <Eyebrow>{eyebrow}</Eyebrow>
            <h1>{title}</h1>
          </div>
          <p>{description}</p>
        </div>
        <div
          className="expertise-image"
          style={{ height: 'clamp(280px, 45vw, 560px)' }}
        >
          <Image
            src={media[image].src}
            alt={media[image].alt}
            fill
            sizes="100vw"
          />
        </div>
        <DemoNote />
        <div className="section-heading" style={{ marginTop: 48 }}>
          <p>
            {description} This demonstration brand explores thoughtful
            architecture, responsible planning and a people-first approach.
            Official company credentials and verified contact information have
            not yet been supplied.
          </p>
          <ButtonLink href="/projects" variant="navy">
            Explore developments
          </ButtonLink>
        </div>
        <ButtonLink href="/contact#inquiry" variant="navy">
          Discuss your vision
        </ButtonLink>
      </section>
    </main>
  );
}
