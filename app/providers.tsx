'use client';
import {Toaster} from 'sonner';
import { ThemeProvider, useThemePreference } from '@/components/theme-provider';
import { useEffect } from 'react';
import posthog from 'posthog-js';

// Keeps PostHog identity in step with the Supabase-backed session cookie on every full page load
// (page refresh, Google OAuth return, logout via link). Password login/signup identify directly in AuthForm.
function PostHogIdentity() {
  useEffect(() => {
    if (!posthog.__loaded) return;
    const controller = new AbortController();
    fetch('/api/auth/me', { cache: 'no-store', signal: controller.signal })
      .then(async (response) => {
        if (!response.ok) return;
        const result = await response.json();
        const user = result?.authenticated ? result.user : null;
        if (user?.id) {
          if (posthog.get_distinct_id() !== user.id) {
            posthog.identify(user.id, {
              ...(user.email ? { email: user.email } : {}),
              ...(user.role ? { role: user.role } : {}),
            });
          }
        } else if (result?.authenticated === false && posthog.get_property('$user_state') === 'identified') {
          posthog.reset();
        }
      })
      .catch(() => {});
    return () => controller.abort();
  }, []);
  return null;
}
function ThemedToaster(){const {theme}=useThemePreference();return <Toaster theme={theme} position='top-center'/>;}
export function Providers({children}:{children:React.ReactNode}){return <ThemeProvider><PostHogIdentity/>{children}<ThemedToaster/></ThemeProvider>}
