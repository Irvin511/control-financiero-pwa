import { CreditCard, Banknote, Ticket } from 'lucide-react';

interface BankLogoSpec {
  src: string;
  alt: string;
  bgClass: string;
  imgClass: string;
}

function resolveBankLogo(tarjeta: string): BankLogoSpec | null {
  const s = (tarjeta || '').toLowerCase();

  // Vexi Amex -> Logo oficial de American Express (a petición de Irvin)
  if (s.includes('amex') || s.includes('vexi') || s.includes('american express')) {
    return {
      src: './logos/amex.svg',
      alt: 'American Express',
      bgClass: 'bg-[#016fd0] border-[#016fd0]/30',
      imgClass: 'h-full w-full object-cover',
    };
  }
  if (s.includes('volaris') || s.includes('invex')) {
    return {
      src: './logos/volaris.svg',
      alt: 'Volaris INVEX',
      bgClass: 'bg-white border-slate-200/90 dark:border-slate-700',
      imgClass: 'h-[78%] w-[78%] object-contain',
    };
  }
  if (s.includes('bbva')) {
    return {
      src: './logos/bbva.svg',
      alt: 'BBVA',
      bgClass: 'bg-white border-slate-200/90 dark:border-slate-700',
      imgClass: 'h-[62%] w-[82%] object-contain',
    };
  }
  if (s.includes('mercado pago') || s.includes('mercadopago')) {
    return {
      src: './logos/mercadopago.webp',
      alt: 'Mercado Pago',
      bgClass: 'bg-white border-slate-200/90 dark:border-slate-700',
      imgClass: 'h-[86%] w-[86%] object-contain',
    };
  }
  if (s.includes('rappi')) {
    return {
      src: './logos/rappi.svg',
      alt: 'RappiCard',
      bgClass: 'bg-white border-slate-200/90 dark:border-slate-700',
      imgClass: 'h-[76%] w-[84%] object-contain',
    };
  }
  if (s.includes('nu ') || s.startsWith('nu') || s.includes('nubank')) {
    return {
      src: './logos/nu.svg',
      alt: 'Nu',
      bgClass: 'bg-white border-slate-200/90 dark:border-slate-700',
      imgClass: 'h-[62%] w-[78%] object-contain',
    };
  }
  if (s.includes('plata')) {
    return {
      src: './logos/plata.png',
      alt: 'Banco Plata',
      bgClass: 'bg-white border-slate-200/90 dark:border-slate-700',
      imgClass: 'h-full w-full object-cover',
    };
  }
  if (s.includes('viva')) {
    return {
      src: './logos/viva.svg',
      alt: 'HSBC Viva',
      bgClass: 'bg-white border-slate-200/90 dark:border-slate-700',
      imgClass: 'h-[74%] w-[84%] object-contain',
    };
  }
  if (s.includes('hsbc')) {
    return {
      src: './logos/hsbc.svg',
      alt: 'HSBC',
      bgClass: 'bg-white border-slate-200/90 dark:border-slate-700',
      imgClass: 'h-[72%] w-[86%] object-contain',
    };
  }
  if (s.includes('f_credit') || s.includes('falabella')) {
    return {
      src: './logos/falabella.svg',
      alt: 'Falabella',
      bgClass: 'bg-white border-slate-200/90 dark:border-slate-700',
      imgClass: 'h-[74%] w-[84%] object-contain',
    };
  }
  if (s.includes('openbank')) {
    return {
      src: './logos/openbank.svg',
      alt: 'Openbank',
      bgClass: 'bg-white border-slate-200/90 dark:border-slate-700',
      imgClass: 'h-[62%] w-[86%] object-contain',
    };
  }
  if (s.includes('costco')) {
    return {
      src: './logos/costco.svg',
      alt: 'Costco Banamex',
      bgClass: 'bg-white border-slate-200/90 dark:border-slate-700',
      imgClass: 'h-[64%] w-[88%] object-contain',
    };
  }
  return null;
}

const SIZE_CLASSES = {
  xs: 'h-6 w-6 rounded-lg',
  sm: 'h-8 w-8 rounded-xl',
  md: 'h-10 w-10 rounded-xl',
  lg: 'h-11 w-11 rounded-2xl',
};

export function BankLogo({
  tarjeta,
  size = 'md',
  className = '',
}: {
  tarjeta: string;
  size?: 'xs' | 'sm' | 'md' | 'lg';
  className?: string;
}) {
  const spec = resolveBankLogo(tarjeta);
  const sz = SIZE_CLASSES[size];

  if (spec) {
    return (
      <span
        className={`inline-flex shrink-0 items-center justify-center overflow-hidden border shadow-xs ${spec.bgClass} ${sz} ${className}`}
        title={spec.alt}
      >
        <img src={spec.src} alt={spec.alt} loading="lazy" className={spec.imgClass} />
      </span>
    );
  }

  const lower = (tarjeta || '').toLowerCase();
  if (lower.includes('efectivo') || lower.includes('débito') || lower.includes('debito')) {
    return (
      <span
        className={`inline-flex shrink-0 items-center justify-center rounded-xl border border-emerald-200 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 ${sz} ${className}`}
        title={tarjeta}
      >
        <Banknote className="h-4 w-4" />
      </span>
    );
  }
  if (lower.includes('vale')) {
    return (
      <span
        className={`inline-flex shrink-0 items-center justify-center rounded-xl border border-amber-200 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 ${sz} ${className}`}
        title={tarjeta}
      >
        <Ticket className="h-4 w-4" />
      </span>
    );
  }

  return (
    <span
      className={`inline-flex shrink-0 items-center justify-center rounded-xl border border-indigo-200 dark:border-indigo-800 bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 ${sz} ${className}`}
      title={tarjeta}
    >
      <CreditCard className="h-4 w-4" />
    </span>
  );
}
