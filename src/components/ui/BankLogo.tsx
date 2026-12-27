import { CreditCard, Banknote } from 'lucide-react';

interface BankLogoSpec {
  src: string;
  alt: string;
  bgClass: string;
  imgClass: string;
}

function resolveBankLogo(tarjeta: string): BankLogoSpec | null {
  const s = (tarjeta || '').toLowerCase();

  if (s.includes('costco') || s.includes('banamex')) {
    return {
      src: './logos/banamex_app.png',
      alt: 'Costco Banamex',
      bgClass: 'bg-[#003c46] border-slate-200/60 dark:border-slate-700',
      imgClass: 'h-full w-full object-cover',
    };
  }
  // Vexi Amex -> Logo oficial de American Express (NO usar logo Vexi; \bamex\b evita choque con banamex)
  if (/\bamex\b/.test(s) || s.includes('vexi') || s.includes('american express')) {
    return {
      src: './logos/amex.svg',
      alt: 'American Express',
      bgClass: 'bg-[#016fd0] border-[#016fd0]/30',
      imgClass: 'h-full w-full object-cover',
    };
  }
  if (s.includes('volaris') || s.includes('invex')) {
    return {
      src: './logos/invex_now.png',
      alt: 'Volaris INVEX',
      bgClass: 'bg-[#5c164e] border-slate-200/60 dark:border-slate-700',
      imgClass: 'h-full w-full object-cover',
    };
  }
  if (s.includes('bbva')) {
    return {
      src: './logos/bbva_app.png',
      alt: 'BBVA MX',
      bgClass: 'bg-[#001a99] border-slate-200/60 dark:border-slate-700',
      imgClass: 'h-full w-full object-cover',
    };
  }
  if (s.includes('mercado pago') || s.includes('mercadopago')) {
    return {
      src: './logos/mp_app.png',
      alt: 'Mercado Pago',
      bgClass: 'bg-white border-slate-200/90 dark:border-slate-700',
      imgClass: 'h-full w-full object-cover',
    };
  }
  if (s.includes('rappi')) {
    return {
      src: './logos/rappi_app.png',
      alt: 'RappiCard',
      bgClass: 'bg-white border-slate-200/90 dark:border-slate-700',
      imgClass: 'h-full w-full object-cover',
    };
  }
  if (s.includes('nu ') || s.startsWith('nu') || s.includes('nubank')) {
    return {
      src: './logos/nu_app.png',
      alt: 'Nu',
      bgClass: 'bg-[#820ad1] border-purple-500/30',
      imgClass: 'h-full w-full object-cover',
    };
  }
  if (s.includes('plata')) {
    return {
      src: './logos/plata_app.png',
      alt: 'Plata Card',
      bgClass: 'bg-[#ff5a1f] border-orange-500/30',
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
      src: './logos/hsbc_mx.png',
      alt: 'HSBC México',
      bgClass: 'bg-white border-slate-200/90 dark:border-slate-700',
      imgClass: 'h-full w-full object-cover',
    };
  }
  if (s.includes('f_credit') || s.includes('fcredit')) {
    return {
      src: './logos/fcredit_app.png',
      alt: 'F_Credit',
      bgClass: 'bg-black border-slate-700',
      imgClass: 'h-full w-full object-cover',
    };
  }
  if (s.includes('openbank')) {
    return {
      src: './logos/openbank_app.png',
      alt: 'Openbank MX',
      bgClass: 'bg-[#111111] border-slate-700',
      imgClass: 'h-full w-full object-cover',
    };
  }
  if (s.includes('finsus')) {
    return {
      src: './logos/finsus_app.png',
      alt: 'Finsus',
      bgClass: 'bg-[#121629] border-slate-700',
      imgClass: 'h-full w-full object-cover',
    };
  }
  if (s.includes('vale')) {
    return {
      src: './logos/sivale_app.png',
      alt: 'Up Sí Vale',
      bgClass: 'bg-[#f97316] border-orange-400/40',
      imgClass: 'h-full w-full object-cover',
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

  return (
    <span
      className={`inline-flex shrink-0 items-center justify-center rounded-xl border border-indigo-200 dark:border-indigo-800 bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 ${sz} ${className}`}
      title={tarjeta}
    >
      <CreditCard className="h-4 w-4" />
    </span>
  );
}
