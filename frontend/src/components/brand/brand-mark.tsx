import { useId } from 'react';
import Link from 'next/link';
import { cn } from '@/lib/cn';

/**
 * vCraft Mascot Mark — Mẫu 10: "Gấu Măng Nón Mây" (Bamboo Panda wearing a Phú Vinh woven rattan hat).
 * Uses unique gradient IDs via `useId()` so multiple instances on the same page (header, footer, bot) never clash.
 */
export function WeaveMark({
  size = 38,
  className,
}: {
  size?: number;
  className?: string;
}) {
  const uid = useId().replace(/:/g, '');
  const hatGrad = `panda-hat-${uid}`;
  const earGrad = `panda-ear-${uid}`;

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 120 120"
      fill="none"
      aria-hidden="true"
      className={cn('shrink-0', className)}
    >
      <defs>
        <linearGradient id={hatGrad} x1="60" y1="14" x2="60" y2="44" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#F7E5BC" />
          <stop offset="100%" stopColor="#CA8C42" />
        </linearGradient>
        <linearGradient id={earGrad} x1="20" y1="24" x2="95" y2="54" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#356D51" />
          <stop offset="100%" stopColor="#1D4132" />
        </linearGradient>
      </defs>

      {/* Fresh V-bamboo sprout on top of conical hat */}
      <path d="M60 16C53 8 44 8 42 14C48 18 55 18 60 16Z" fill="#367053" />
      <path d="M60 16C67 8 76 8 78 14C72 18 65 18 60 16Z" fill="#26523E" />

      {/* Round bamboo-green panda ears */}
      <circle cx="27" cy="43" r="13.5" fill={`url(#${earGrad})`} />
      <circle cx="27" cy="43" r="6.5" fill="#E5C083" />
      <circle cx="93" cy="43" r="13.5" fill={`url(#${earGrad})`} />
      <circle cx="93" cy="43" r="6.5" fill="#E5C083" />

      {/* Chubby cream panda head */}
      <ellipse cx="60" cy="69" rx="42" ry="35" fill="#FFFDF8" stroke="#E4DBC9" strokeWidth="2.5" />

      {/* Woven Phu Vinh conical rattan hat */}
      <path d="M60 15C65 15 92 30 103 40C77 47 43 47 17 40C28 30 55 15 60 15Z" fill={`url(#${hatGrad})`} />
      <path d="M44 25L74 41" stroke="#A66B28" strokeOpacity="0.35" strokeWidth="2" strokeLinecap="round" />
      <path d="M76 25L46 41" stroke="#A66B28" strokeOpacity="0.35" strokeWidth="2" strokeLinecap="round" />
      <path d="M17 40Q60 49 103 40" stroke="#A96E2B" strokeWidth="4.5" strokeLinecap="round" />

      {/* Soft tilted bamboo-green eye patches */}
      <ellipse cx="42" cy="67" rx="12" ry="14" transform="rotate(14 42 67)" fill="#234C3A" />
      <ellipse cx="78" cy="67" rx="12" ry="14" transform="rotate(-14 78 67)" fill="#234C3A" />

      {/* Sparkling eyes */}
      <circle cx="43.5" cy="64.5" r="4.2" fill="#FFFFFF" />
      <circle cx="46.5" cy="70" r="1.8" fill="#FFFFFF" />
      <circle cx="76.5" cy="64.5" r="4.2" fill="#FFFFFF" />
      <circle cx="79.5" cy="70" r="1.8" fill="#FFFFFF" />

      {/* Cute nose & happy smile */}
      <path d="M55 75Q60 72.5 65 75Q63.5 80 60 80Q56.5 80 55 75Z" fill="#2B2119" />
      <path
        d="M51.5 83Q55.8 87.5 60 83Q64.2 87.5 68.5 83"
        stroke="#2B2119"
        strokeWidth="2.6"
        strokeLinecap="round"
        fill="none"
      />

      {/* Warm terracotta rosy cheeks */}
      <ellipse cx="27" cy="77" rx="6.5" ry="4" fill="#E37554" fillOpacity="0.55" />
      <ellipse cx="93" cy="77" rx="6.5" ry="4" fill="#E37554" fillOpacity="0.55" />

      {/* Cozy terracotta collar with golden V charm */}
      <path d="M35 97Q60 107 85 97" stroke="#C45C36" strokeWidth="6" strokeLinecap="round" />
      <circle cx="60" cy="103" r="6.5" fill="#E9C27D" stroke="#A96E2B" strokeWidth="1.5" />
      <path
        d="M57.5 101L60 105.5L62.5 101"
        stroke="#234C3A"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

/** Logo lock-up: Gấu Măng mascot + wordmark, with the area name for the portals. */
export function BrandLockup({
  href = '/',
  area,
  className,
}: {
  href?: string;
  area?: string;
  className?: string;
}) {
  return (
    <Link href={href} className={cn('group flex items-center gap-2.5', className)}>
      <WeaveMark
        size={42}
        className="transition-transform duration-300 ease-[var(--ease-calm)] group-hover:-rotate-6 group-hover:scale-105"
      />
      <span className="flex flex-col leading-none">
        <span className="font-display text-[19px] font-bold tracking-[-0.02em] text-[var(--text-primary)]">
          vCraft
        </span>
        <span className="mt-1 text-[10.5px] font-semibold uppercase tracking-[0.14em] text-[var(--brand-rattan)]">
          {area ?? 'Phú Vinh'}
        </span>
      </span>
    </Link>
  );
}
