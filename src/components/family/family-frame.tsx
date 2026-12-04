import Image from 'next/image';
import { cn } from '@/lib/utils';

/** Where each swatch looks into the cloth, so no two of them match. */
const CLOTH_FOCUS = ['6% 97%', '24% 100%', '40% 100%', '14% 100%', '32% 96%'];

/**
 * One family frame, filling its (positioned) parent.
 *
 * The person's photograph when there is one; otherwise a swatch of the
 * workshop's own painted cloth (`familyClothDetail`) washed in their dye, with
 * a hairline inner frame like a mounted textile sample. The swatch is
 * decoration — `aria-hidden`, empty alt — and is never presented as a picture
 * of the person. Used by the home page's family section and the family pages.
 *
 * Works in server and client components alike: no state, no effects.
 */
export function FamilyFrame({
  photo,
  cloth,
  wash,
  index,
  large,
  label,
  sizes,
  priority,
  round,
}: {
  photo: { src: string; position: string } | null;
  cloth: string;
  /** The deep dye tone (`accent.wash`). */
  wash: string;
  /** The person's place in the household, to vary where the swatch looks. */
  index: number;
  large?: boolean;
  /** Alt text for a real photograph; omit where the frame is already named. */
  label?: string;
  /** For the photograph; defaults suit the home page. */
  sizes?: string;
  priority?: boolean;
  /** In a circle: no square hairline frame. */
  round?: boolean;
}) {
  if (photo) {
    return (
      <Image
        src={photo.src}
        alt={label ?? ''}
        fill
        priority={priority}
        sizes={sizes ?? (large ? '(min-width: 1800px) 896px, (min-width: 1024px) 28rem, 92vw' : '(min-width: 1800px) 192px, 6rem')}
        className="object-cover"
        style={{ objectPosition: photo.position }}
      />
    );
  }

  const focus = CLOTH_FOCUS[index % CLOTH_FOCUS.length];
  return (
    <span aria-hidden="true" className="absolute inset-0 overflow-hidden">
      {/* Zoomed into the cloth so the linework reads as texture, not a scene. */}
      <span className="absolute inset-0 scale-[3.4]" style={{ transformOrigin: focus }}>
        <Image
          src={cloth}
          alt=""
          fill
          priority={priority}
          // Asked for at the zoomed size, so the enlarged linework stays sharp.
          sizes={large ? '(min-width: 1800px) 2304px, (min-width: 1024px) 72rem, 280vw' : '(min-width: 1800px) 576px, 18rem'}
          className="object-cover grayscale"
          style={{ objectPosition: focus }}
        />
      </span>
      {/* The dye, struck over the cloth: the linework shows through it. */}
      <span className={cn('absolute inset-0 opacity-[0.72] mix-blend-multiply', wash)} />
      <span className="absolute inset-0 bg-gradient-to-t from-black/15 via-transparent to-transparent" />
      {!round && <span
        className={cn(
          'absolute border border-cotton-50/35',
          large ? 'inset-3 rounded-[1.125rem] sm:inset-4 sm:rounded-[1.25rem]' : 'inset-1 rounded-[1px]',
        )}
      />}
    </span>
  );
}
