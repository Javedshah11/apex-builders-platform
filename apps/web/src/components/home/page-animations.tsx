'use client';

import { useEffect, useRef } from 'react';

export function PageAnimations() {
  const mounted = useRef(false);
  useEffect(() => {
    let active = true;
    let cleanup: (() => void) | undefined;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    void Promise.all([import('gsap'), import('gsap/ScrollTrigger')])
      .then(([{ gsap }, { ScrollTrigger }]) => {
        if (!active) return;
        gsap.registerPlugin(ScrollTrigger);
        const media = gsap.matchMedia();
        media.add('(prefers-reduced-motion: no-preference)', () => {
          const context = gsap.context(() => {
            if (!mounted.current) {
              gsap.from('[data-hero-line]', {
                y: 50,
                opacity: 0,
                duration: 1.1,
                stagger: 0.13,
                ease: 'power3.out',
              });
              mounted.current = true;
            }
            gsap.utils
              .toArray<HTMLElement>('[data-reveal]')
              .forEach((element) => {
                gsap.from(element, {
                  y: 28,
                  opacity: 0,
                  duration: 0.8,
                  ease: 'power2.out',
                  scrollTrigger: {
                    trigger: element,
                    start: 'top 92%',
                    once: true,
                  },
                });
              });
            gsap.utils
              .toArray<HTMLElement>('[data-image-reveal]')
              .forEach((element) => {
                gsap.from(element, {
                  clipPath: 'inset(0 0 12% 0)',
                  duration: 1.2,
                  ease: 'power2.out',
                  scrollTrigger: {
                    trigger: element,
                    start: 'top 85%',
                    once: true,
                  },
                });
              });
          });
          return () => context.revert();
        });
        cleanup = () => media.revert();
      })
      .catch(() => {
        /* Static content remains visible if animation code cannot load. */
      });
    return () => {
      active = false;
      cleanup?.();
    };
  }, []);
  return null;
}
