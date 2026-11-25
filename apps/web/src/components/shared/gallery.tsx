'use client';

import Image from 'next/image';
import { useRef, useState } from 'react';
import type { ProjectImage } from '@/lib/projects';

export function Gallery({ images }: { images: ProjectImage[] }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [selected, setSelected] = useState(0);
  if (!images.length)
    return <p>No public gallery images have been supplied.</p>;
  function change(direction: number) {
    setSelected((value) => (value + direction + images.length) % images.length);
  }
  return (
    <>
      <div className="gallery-grid">
        {images.map((image, index) => (
          <figure key={`${image.src}-${index}`}>
            <button
              className="gallery-image"
              aria-label={`Enlarge image ${index + 1}: ${image.alt}`}
              onClick={() => {
                setSelected(index);
                dialog.current?.showModal();
              }}
            >
              <Image
                src={image.src}
                alt={image.alt}
                fill
                sizes="(max-width: 700px) 100vw, 50vw"
              />
              <span aria-hidden="true">↗</span>
            </button>
            <figcaption>
              <span>0{index + 1}</span>
              {image.caption}
            </figcaption>
          </figure>
        ))}
      </div>
      <dialog
        ref={dialog}
        className="gallery-dialog"
        aria-label="Illustrative architectural image gallery"
        onClick={(event) => {
          if (event.target === dialog.current) dialog.current?.close();
        }}
        onKeyDown={(event) => {
          if (event.key === 'ArrowRight') change(1);
          if (event.key === 'ArrowLeft') change(-1);
        }}
      >
        <div className="gallery-dialog-inner">
          <button
            className="dialog-close"
            onClick={() => dialog.current?.close()}
            aria-label="Close gallery"
          >
            ×
          </button>
          <div className="dialog-image">
            <Image
              src={images[selected].src}
              alt={images[selected].alt}
              fill
              sizes="90vw"
              style={{ objectFit: 'contain' }}
            />
          </div>
          <div className="dialog-controls">
            <button onClick={() => change(-1)} aria-label="Previous image">
              ←
            </button>
            <p aria-live="polite">
              {selected + 1} / {images.length} · Illustrative photography
            </p>
            <button onClick={() => change(1)} aria-label="Next image">
              →
            </button>
          </div>
        </div>
      </dialog>
    </>
  );
}
