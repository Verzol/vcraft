'use client';

import { ImagePlus, X } from 'lucide-react';
import Image from 'next/image';
import { useEffect, useRef } from 'react';
import { Button } from '@/components/arc/button/button';
import { imageTypes, messages, validSelection, type Photo } from './logbook';
import { subtext } from './lot-ui';

type Props = {
  photos: Photo[];
  error?: string;
  disabled: boolean;
  onChange: (photos: Photo[], error?: string) => void;
};

export function StepPhotos({ photos, disabled, error, onChange }: Props) {
  const picker = useRef<HTMLInputElement>(null);
  const previews = useRef(new Set<string>());

  useEffect(() => {
    const urls = previews.current;
    return () => urls.forEach((url) => URL.revokeObjectURL(url));
  }, []);

  function add(files: File[]) {
    if (!files.length || disabled) return;
    if (!validSelection(photos.length, files)) return onChange(photos, messages.image);
    const next = files.map((file) => {
      const preview = URL.createObjectURL(file);
      previews.current.add(preview);
      return { file, preview };
    });
    onChange([...photos, ...next]);
  }

  function remove(photo: Photo) {
    if (previews.current.delete(photo.preview)) URL.revokeObjectURL(photo.preview);
    const next = photos.filter((item) => item !== photo);
    onChange(next, next.length ? undefined : messages.missing);
  }

  return (
    <fieldset disabled={disabled} className="min-w-0 space-y-2">
      <legend className="text-sm font-medium">Ảnh minh chứng · {photos.length}/10</legend>
      <p id="logbook-image-hint" className={subtext}>
        Chọn 1–10 ảnh JPG, PNG hoặc WebP, mỗi ảnh tối đa 10 MB. Ảnh sẽ hiển thị công khai.
      </p>
      {photos.length > 0 && (
        <ul className="grid grid-cols-3 gap-2 sm:grid-cols-5">
          {photos.map((photo, index) => (
            <li key={photo.preview} className="relative">
              <Image
                unoptimized
                src={photo.preview}
                alt={'Ảnh minh chứng ' + (index + 1)}
                width={112}
                height={112}
                className="aspect-square w-full rounded-[var(--radius-sm)] object-cover"
              />
              <Button
                type="button"
                variant="secondary"
                aria-label={'Bỏ ảnh ' + (index + 1)}
                className="!absolute top-1 right-1 !size-10 !p-0"
                disabled={disabled}
                onClick={() => remove(photo)}
              >
                <X size={16} />
              </Button>
            </li>
          ))}
        </ul>
      )}
      <input
        ref={picker}
        type="file"
        multiple
        hidden
        aria-label="Ảnh minh chứng"
        accept={imageTypes.join(',')}
        onChange={(event) => {
          add(Array.from(event.currentTarget.files ?? []));
          event.currentTarget.value = '';
        }}
      />
      <Button
        id="logbook-imageIds"
        type="button"
        variant="secondary"
        disabled={disabled}
        aria-invalid={!!error}
        aria-describedby={error ? 'logbook-image-error' : 'logbook-image-hint'}
        onClick={() => picker.current?.click()}
      >
        <ImagePlus size={16} /> Chọn ảnh
      </Button>
      {error && (
        <p id="logbook-image-error" role="alert" className="text-[13.5px] text-[var(--danger)]">
          {error}
        </p>
      )}
    </fieldset>
  );
}
