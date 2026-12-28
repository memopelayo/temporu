// Bind isolated Auth pages to the live project config.
// The production Supabase project stays only in data/config.js, which the QA build replaces.
import { supabaseConfig } from './data/config.js?v=aca6cf2e39';

const QA_URL = 'https://rtvtfhdwfemyjfqjpnrm.supabase.co';
const QA_ORIGINS = new Set(['https://temporu-booking-router-test.memopelayo.workers.dev','https://temporu-pro-test.memopelayo.workers.dev']);
const PROD_ORIGIN = 'https://temporu.com';

export function boundAuthOrigin(config, origin) {
  if (!/^sb_publishable_[A-Za-z0-9_-]+$/.test(config?.anonKey || '')) {
    throw new Error('Entorno no disponible.');
  }
  if (config?.url === QA_URL && QA_ORIGINS.has(origin)) return origin;
  if (
    origin === PROD_ORIGIN
    && config?.url === supabaseConfig.url
    && supabaseConfig.url !== QA_URL
  ) {
    return origin;
  }
  throw new Error('Entorno no disponible.');
}
