'use client';
import * as React from 'react';
import { DEFAULT_TENANT_SETTINGS, formatRate, type TenantSettingsDto } from '@whitebank/core/shared';
import { formatDateTime, formatMoney } from '@whitebank/core/shared';

// The default keeps signed-out pages (sign-in) and isolated renders on the built-in theme.
const TenantContext = React.createContext<TenantSettingsDto>(DEFAULT_TENANT_SETTINGS);

export function TenantProvider({ settings, children }: { settings: TenantSettingsDto; children: React.ReactNode }) {
  return <TenantContext.Provider value={settings}>{children}</TenantContext.Provider>;
}

export const useTenant = (): TenantSettingsDto => React.useContext(TenantContext);

/** Money, dates and rates in the tenant's currency, locale and zone. Components never format on their own. */
export function useFormat() {
  const t = useTenant();
  return React.useMemo(
    () => ({
      money: (value: string) => formatMoney(value, t),
      dateTime: (iso: string) => formatDateTime(iso, t),
      dateTimeSeconds: (iso: string) => formatDateTime(iso, t, true),
      rate: (fraction: string) => formatRate(fraction),
      currencyCode: t.currency,
    }),
    [t],
  );
}
