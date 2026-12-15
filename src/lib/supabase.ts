import { createClient } from '@supabase/supabase-js';

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const publishableKey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string | undefined;

export const configError: string | null = (() => {
  if (!url || !publishableKey) {
    return 'Missing VITE_SUPABASE_URL or VITE_SUPABASE_PUBLISHABLE_KEY. See .env.example.';
  }
  if (publishableKey.startsWith('sb_secret_') || /service[_-]?role/i.test(publishableKey)) {
    return 'A Supabase secret key must never be used in the kiosk. Use the publishable key.';
  }
  return null;
})();

export const supabase = createClient(
  configError ? 'http://invalid.localhost' : (url as string),
  configError ? 'invalid' : (publishableKey as string),
  {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: false,
    },
  },
);
