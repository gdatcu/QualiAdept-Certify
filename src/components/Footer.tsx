import { useTranslations } from 'next-intl';
import { Link } from '@/i18n/routing';

export default function Footer({
  host = 'certify.qualiadept.eu',
  isStaging = false,
}: {
  host?: string;
  isStaging?: boolean;
}) {
  const t = useTranslations('Footer');

  return (
    <footer className="border-t border-zinc-800/60 bg-zinc-950/90 py-5 px-4 sm:px-6 md:px-8 mt-auto text-xs font-mono text-zinc-400">
      <div className="max-w-7xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-3 text-center sm:text-left">
        <div>
          {t('copyright', { year: new Date().getFullYear() })}
        </div>

        <div className="flex items-center gap-4 flex-wrap justify-center sm:justify-end">
          <Link
            href="/privacy"
            className="hover:text-emerald-400 transition-colors underline-offset-4 hover:underline"
          >
            {t('privacy')}
          </Link>
          <span className="text-zinc-700 font-sans">•</span>
          <Link
            href="/terms"
            className="hover:text-emerald-400 transition-colors underline-offset-4 hover:underline"
          >
            {t('terms')}
          </Link>
          <span className="text-zinc-700 font-sans">•</span>
          <span className={isStaging ? 'text-amber-400 font-semibold' : 'text-emerald-400 font-semibold'}>
            ● {host}
          </span>
          {isStaging && (
            <span className="px-1.5 py-0.5 rounded text-[10px] uppercase tracking-wider bg-amber-500/15 text-amber-300 border border-amber-500/30 font-bold">
              STAGING
            </span>
          )}
        </div>
      </div>
    </footer>
  );
}
