'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { Arrow, Brand } from '@/components/ui';

const links = [
  { href: '/projects', label: 'Our developments' },
  { href: '/about', label: 'Our story' },
  { href: '/construction', label: 'Expertise' },
  { href: '/contact', label: 'Contact' },
];

export function Navigation() {
  const [open, setOpen] = useState(false);
  const pathname = usePathname();
  const menu = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const reduce = useReducedMotion();

  useEffect(() => {
    if (!open) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const first = menu.current?.querySelector<HTMLAnchorElement>('a');
    first?.focus();
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpen(false);
        trigger.current?.focus();
      }
      if (event.key === 'Tab') {
        const focusables = [
          trigger.current,
          ...Array.from(
            menu.current?.querySelectorAll<HTMLAnchorElement>('a') ?? [],
          ),
        ].filter(Boolean) as HTMLElement[];
        const index = focusables.indexOf(document.activeElement as HTMLElement);
        if (event.shiftKey && index === 0) {
          event.preventDefault();
          focusables.at(-1)?.focus();
        } else if (!event.shiftKey && index === focusables.length - 1) {
          event.preventDefault();
          focusables[0]?.focus();
        }
      }
    };
    const media = window.matchMedia('(min-width: 1000px)');
    const handleResize = () => {
      if (media.matches) setOpen(false);
    };
    document.addEventListener('keydown', handleKey);
    media.addEventListener('change', handleResize);
    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener('keydown', handleKey);
      media.removeEventListener('change', handleResize);
    };
  }, [open]);

  return (
    <header className="site-header">
      <div className="nav-inner">
        <Brand />
        <nav className="desktop-nav" aria-label="Main navigation">
          {links.map((link) => (
            <Link
              key={link.href}
              href={link.href}
              aria-current={link.href === pathname ? 'page' : undefined}
            >
              {link.label}
            </Link>
          ))}
        </nav>
        <Link href="/#inquiry" className="nav-inquiry">
          Let’s talk <Arrow diagonal />
        </Link>
        <button
          ref={trigger}
          className="menu-toggle"
          aria-expanded={open}
          aria-controls="mobile-navigation"
          aria-label={open ? 'Close navigation' : 'Open navigation'}
          onClick={() => setOpen(!open)}
        >
          <span className={open ? 'menu-line open' : 'menu-line'} />
          <span className={open ? 'menu-line open' : 'menu-line'} />
        </button>
      </div>
      <AnimatePresence>
        {open && (
          <motion.div
            ref={menu}
            id="mobile-navigation"
            className="mobile-navigation"
            initial={{ opacity: 0, y: reduce ? 0 : -12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            transition={{ duration: reduce ? 0 : 0.2 }}
          >
            <nav aria-label="Mobile navigation">
              {links.map((link, index) => (
                <Link
                  href={link.href}
                  key={link.href}
                  onClick={() => {
                    setOpen(false);
                    trigger.current?.focus();
                  }}
                >
                  <small>0{index + 1}</small>
                  {link.label}
                  <Arrow diagonal />
                </Link>
              ))}
              <Link href="/#inquiry" onClick={() => setOpen(false)}>
                Start a conversation
                <Arrow />
              </Link>
            </nav>
            <p>A considered vision for the way we live.</p>
            <span className="small-label">APEX · DEMONSTRATION WEBSITE</span>
          </motion.div>
        )}
      </AnimatePresence>
    </header>
  );
}
