'use client';

import React from 'react';
import { Lock } from 'lucide-react';
import { useApp } from '@/app/providers';
import { routes } from '@/lib/route';
import { Button, Card, CardContent } from '@/components/ui/primitives';

/**
 * Halaman "Mainnet belum diluncurkan" (bukan 404): mainnet tidak punya deployment sendiri. Aplikasi ini
 * (`zevrigo-explorer-testnet`) terkunci ke testnet saja (dipisah 1 Des 2026) dan tidak lagi punya switcher
 * jaringan di header; rute ini tetap ada untuk tautan historis / `/mainnet-segera/` yang mungkin dibagikan.
 */
export default function MainnetSegeraPage() {
  const { t } = useApp();

  return (
    <div className="py-16 flex justify-center">
      <Card className="max-w-md w-full text-center">
        <CardContent className="pt-8 pb-8 space-y-4">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-slate-100 dark:bg-slate-800 text-emerald-600 dark:text-emerald-400">
            <Lock className="h-6 w-6" />
          </div>
          <div className="space-y-1">
            <h1 className="text-lg font-bold text-slate-900 dark:text-slate-100">
              {t('mainnetLockedTitle')}
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
              {t('mainnetLockedBody')}
            </p>
          </div>
          <div className="pt-2 flex justify-center">
            <Button asChild>
              <a href={routes.home()}>{t('mainnetLockedBackTestnet')}</a>
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
