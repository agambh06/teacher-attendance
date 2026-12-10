import type { Session, SupabaseClient } from "@supabase/supabase-js";
import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { appStrings } from "@/features/requests/strings";
import { createBrowserSupabaseClient } from "@/lib/supabase-client";

export function useAnonymousSession() {
  const queryClient = useQueryClient();
  const [client, setClient] = useState<SupabaseClient | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [configMissing, setConfigMissing] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const authUserIdRef = useRef<string | null>(null);

  useEffect(() => {
    const browserClient = createBrowserSupabaseClient();
    if (!browserClient) {
      setConfigMissing(true);
      setLoading(false);
      return;
    }

    setClient(browserClient);
    let cancelled = false;
    void (async () => {
      try {
        const { data: sessionData } = await browserClient.auth.getSession();
        let activeSession = sessionData.session;
        if (!activeSession) {
          const { data, error: authError } =
            await browserClient.auth.signInAnonymously();
          if (authError) throw authError;
          activeSession = data.session;
        }
        if (cancelled || !activeSession) return;
        authUserIdRef.current = activeSession.user.id;
        setSession(activeSession);
        await browserClient.realtime.setAuth(activeSession.access_token);
      } catch {
        if (!cancelled) setError(appStrings.messages.signInError);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();

    const { data: authListener } = browserClient.auth.onAuthStateChange(
      (_event, newSession) => {
        const newUserId = newSession?.user.id ?? null;
        if (authUserIdRef.current !== newUserId) {
          queryClient.removeQueries({ queryKey: ["attendance"] });
        }
        authUserIdRef.current = newUserId;
        setSession(newSession);
        if (newSession) {
          void browserClient.realtime.setAuth(newSession.access_token);
        }
      },
    );

    return () => {
      cancelled = true;
      authListener.subscription.unsubscribe();
    };
  }, [queryClient]);

  return { client, session, configMissing, loading, error };
}
