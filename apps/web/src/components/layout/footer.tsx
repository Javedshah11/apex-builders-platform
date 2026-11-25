import Link from 'next/link';
import { Brand, Arrow } from '@/components/ui';

export function Footer() {
  return (
    <footer className="site-footer">
      <div className="container">
        <div className="footer-top">
          <div>
            <Brand light />
            <p>
              Considered spaces.
              <br />
              Lasting possibilities.
            </p>
          </div>
          <div>
            <h2>Discover</h2>
            <Link href="/projects">All developments</Link>
            <Link href="/projects?category=residential">Residential</Link>
            <Link href="/projects?category=commercial">Commercial</Link>
          </div>
          <div>
            <h2>APEX</h2>
            <Link href="/#about">Our story</Link>
            <Link href="/#expertise">Our expertise</Link>
            <Link href="/#gallery">Design journal</Link>
          </div>
          <div className="footer-conversation">
            <h2>A new beginning</h2>
            <p>
              Have a vision in mind?
              <br />
              Let’s explore the possibilities.
            </p>
            <Link href="/#inquiry">
              Start a conversation <Arrow diagonal />
            </Link>
          </div>
        </div>
        <div className="footer-bottom">
          <span>© 2026 APEX Builders & Developers. Demo brand.</span>
          <span>
            Fictional projects. Illustrative imagery. No properties offered for
            sale.
          </span>
          <Link href="/disclosures">
            Demo & media information <Arrow diagonal />
          </Link>
        </div>
      </div>
    </footer>
  );
}
