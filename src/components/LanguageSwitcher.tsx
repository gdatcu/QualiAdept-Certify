'use client';

import { useLocale } from 'next-intl';
import { usePathname, useRouter } from '@/i18n/routing';
import { useTransition } from 'react';

export default function LanguageSwitcher() {
  const locale = useLocale();
  const router = useRouter();
  const pathname = usePathname();
  const [isPending, startTransition] = useTransition();

  const handleLanguageChange = (nextLocale: string) => {
    if (nextLocale === locale) return;
    startTransition(() => {
      router.replace(pathname, { locale: nextLocale });
    });
  };

  return (
    <div role="group" aria-label={locale === 'ro' ? 'Limbă' : 'Language'} className="inline-flex items-center gap-1 bg-zinc-900 border border-zinc-800 rounded-lg p-0.5 font-mono text-xs">
      <button
        type="button"
        disabled={isPending}
        onClick={() => handleLanguageChange('en')}
        aria-pressed={locale === 'en'}
        className={`min-h-[44px] min-w-[44px] px-2.5 py-2 rounded-md transition-all text-xs font-semibold cursor-pointer inline-flex items-center justify-center ${
          locale === 'en'
            ? 'bg-zinc-100 text-zinc-950'
            : 'text-zinc-300 hover:text-zinc-100 hover:bg-zinc-800'
        }`}
      >
        EN
      </button>

      <button
        type="button"
        disabled={isPending}
        onClick={() => handleLanguageChange('ro')}
        aria-pressed={locale === 'ro'}
        className={`min-h-[44px] min-w-[44px] px-2.5 py-2 rounded-md transition-all text-xs font-semibold cursor-pointer inline-flex items-center justify-center ${
          locale === 'ro'
            ? 'bg-zinc-100 text-zinc-950'
            : 'text-zinc-300 hover:text-zinc-100 hover:bg-zinc-800'
        }`}
      >
        RO
      </button>
    </div>
  );
}
