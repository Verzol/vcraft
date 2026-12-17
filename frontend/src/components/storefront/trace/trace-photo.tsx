'use client';

import * as Lightbox from '@radix-ui/react-dialog';
import { ImageOff, Maximize2, X } from 'lucide-react';
import Image from 'next/image';
import { useState } from 'react';
import { Button } from '@/components/arc/button/button';
import { Dialog, DialogClose, DialogTrigger } from '@/components/arc/dialog/dialog';

export type TraceImage = { url: string; thumbnailUrl: string | null };

function Unavailable() {
  return (
    <span
      role="img"
      aria-label="Ảnh không tải được"
      className="flex items-center justify-center gap-2"
    >
      <ImageOff size={20} aria-hidden="true" /> Ảnh không tải được
    </span>
  );
}

export function TracePhoto({ image, label }: { image: TraceImage; label: string }) {
  const [preview, setPreview] = useState(image.thumbnailUrl ?? image.url);
  const [failed, setFailed] = useState(false);
  const frame =
    'relative grid aspect-[4/3] w-full place-items-center overflow-hidden rounded-[var(--radius-md)] bg-[var(--bg-subtle)] text-[var(--text-secondary)]';

  if (!preview) {
    return (
      <div className={frame}>
        <Unavailable />
      </div>
    );
  }

  return (
    <Dialog>
      <DialogTrigger asChild>
        <button type="button" className={frame} aria-label={'Phóng to: ' + label}>
          <Image
            unoptimized
            fill
            loading="lazy"
            className="object-cover"
            alt={label}
            src={preview}
            onError={() => setPreview(preview === image.url ? '' : image.url)}
          />
          <span className="absolute right-3 bottom-3 rounded-full bg-[var(--bg-surface)] p-2 text-[var(--ink-primary)]">
            <Maximize2 size={16} aria-hidden="true" />
          </span>
        </button>
      </DialogTrigger>
      <Lightbox.Portal>
        <Lightbox.Overlay className="fixed inset-0 z-[99] bg-[var(--ink-primary)]" />
        <Lightbox.Content
          aria-describedby={undefined}
          className="fixed top-0 left-0 z-[100] flex h-dvh w-screen flex-col bg-[var(--ink-primary)] text-[var(--cta-fg)]"
        >
          <div className="flex items-center justify-between gap-3 p-4">
            <Lightbox.Title className="min-w-0 text-sm font-medium [overflow-wrap:anywhere]">
              {label}
            </Lightbox.Title>
            <DialogClose asChild>
              <Button
                type="button"
                variant="secondary"
                className="!size-11 shrink-0 !p-0"
                aria-label="Đóng ảnh"
              >
                <X size={20} aria-hidden="true" />
              </Button>
            </DialogClose>
          </div>
          <div className="relative grid min-h-0 flex-1 place-items-center">
            {failed ? (
              <Unavailable />
            ) : (
              <Image
                unoptimized
                fill
                src={image.url}
                alt={label}
                className="object-contain"
                onError={() => setFailed(true)}
              />
            )}
          </div>
        </Lightbox.Content>
      </Lightbox.Portal>
    </Dialog>
  );
}
