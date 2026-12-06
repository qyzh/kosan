import { cn } from '@/lib/utils';

export type SketchIllustrationName = 'doorway-key' | 'empty-tickets' | 'empty-rooms';

const ILLUSTRATION_PATHS: Record<SketchIllustrationName, string> = {
  'doorway-key': '/illustrations/doorway-key.jpg',
  'empty-tickets': '/illustrations/empty-tickets.jpg',
  'empty-rooms': '/illustrations/empty-rooms.jpg',
};

export interface SketchIllustrationProps {
  name: SketchIllustrationName;
  alt: string;
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}

export function SketchIllustration({
  name,
  alt,
  size = 'md',
  className,
}: SketchIllustrationProps) {
  const sizeClass =
    size === 'sm'
      ? 'size-28'
      : size === 'lg'
        ? 'size-44 sm:size-52'
        : 'size-36 sm:size-44';

  return (
    <div className={cn('flex items-center justify-center p-2', className)}>
      <img
        src={ILLUSTRATION_PATHS[name]}
        alt={alt}
        loading="lazy"
        decoding="async"
        className={cn('kos-sketch-img aspect-square object-contain', sizeClass)}
      />
    </div>
  );
}
