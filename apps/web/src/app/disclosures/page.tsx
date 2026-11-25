import type { Metadata } from 'next';
import { ButtonLink, Eyebrow } from '@/components/ui';
export const metadata: Metadata = { title: 'Demo & Media Information' };
export default function Disclosures() {
  return (
    <main id="main-content" className="container disclosure-page">
      <Eyebrow>TRANSPARENCY, BY DESIGN</Eyebrow>
      <h1>
        About this
        <br />
        <em>demonstration.</em>
      </h1>
      <div className="disclosure-content">
        <h2>A fictional development brand</h2>
        <p>
          APEX Builders & Developers is presented here as a demonstration
          company. Apex Grand Mall, Apex Heights Residences, Apex Signature
          Villas and Apex Business Centre are fictional project concepts. Their
          locations, amenities, figures and construction progress are
          illustrative samples, not actual developments or commitments.
        </p>
        <h2>No property or investment offer</h2>
        <p>
          This website does not offer properties or investments for sale. It
          makes no representations about real availability, prices, approvals,
          rental income or investment returns. No customer testimonials,
          operating history or delivered-project claims are represented.
        </p>
        <h2>Architectural photography</h2>
        <p>
          All project, interior and process photographs are stock architectural
          references sourced from Unsplash. They do not depict APEX projects,
          employees or construction sites. Visible third-party buildings, brands
          and people do not endorse APEX. Photography is used under the{' '}
          <a
            href="https://unsplash.com/license"
            target="_blank"
            rel="noopener noreferrer"
          >
            Unsplash License
          </a>
          . Full source records are kept in the repository’s media
          documentation.
        </p>
        <h2>Your requests and privacy</h2>
        <p>
          Inquiry and visit requests are stored in our local PostgreSQL database
          with your consent. Public visitors cannot read customer records. No
          emails or WhatsApp messages are sent, and visit requests are not
          confirmed bookings. Do not submit sensitive financial information. A
          production launch requires a verified privacy contact, retention
          policy and deletion process.
        </p>
        <h2>Technology</h2>
        <p>
          The experience supports keyboard navigation and reduced-motion
          preferences. Animations are decorative; the portfolio and content
          remain usable without animation.
        </p>
        <ButtonLink href="/projects" variant="navy">
          Explore the demo portfolio
        </ButtonLink>
      </div>
    </main>
  );
}
