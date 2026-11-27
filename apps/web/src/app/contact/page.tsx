import type { Metadata } from 'next';
import Link from 'next/link';
import { projectRepository } from '@/lib/projects';
import { InquiryForm } from '@/components/shared/inquiry-form';
import { Eyebrow } from '@/components/ui';
export const metadata: Metadata = { title: 'Contact & Consultation' };
export default async function ContactPage() {
  const projects = await projectRepository.list();
  return (
    <main id="main-content" className="container">
      <nav aria-label="Breadcrumb" style={{ paddingTop: 40 }}>
        <Link href="/">Home</Link> / Contact
      </nav>
      <section id="inquiry" className="section inquiry-section">
        <div>
          <Eyebrow>START A CONVERSATION</Eyebrow>
          <h1>
            Your vision.
            <br />
            <em>Our starting point.</em>
          </h1>
          <p>
            Explore a consultation about a residence, commercial concept or
            construction brief. Official company contact details are pending
            verification.
          </p>
          <p>
            Requests are stored securely for follow-up. No message delivery or
            visit confirmation is implied. Do not include sensitive financial
            details.
          </p>
        </div>
        <InquiryForm
          projectNames={projects.map((project) => project.name)}
          projectSlugs={Object.fromEntries(
            projects.map((p) => [p.name, p.slug]),
          )}
        />
      </section>
    </main>
  );
}
