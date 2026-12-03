"use client";

import { usePathname, useRouter } from "next/navigation";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import type { SupabaseClient, User } from "@supabase/supabase-js";

export type UserProfile = {
  full_name: string;
  avatar_url: string | null;
} | null;

type AuthContextValue = {
  loading: boolean;
  user: User | null;
  profile: UserProfile;
  isAdmin: boolean;
  refreshProfile: () => Promise<void>;
  signOut: () => Promise<void>;
};

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

// Quem só está lendo o site (sem login) não precisa do Supabase no navegador: o código dele
// pesa bastante e atrasaria a página. Ele só é carregado quando há uma sessão aberta ou
// quando a pessoa está nas telas de login, perfil e painel.
function needsSupabase(pathname: string): boolean {
  try {
    if (document.cookie.includes("-auth-token")) return true;
    if (/^\/(entrar|perfil|admin)(\/|$)/.test(pathname)) return true;
    if (new URLSearchParams(location.search).has("editar")) return true;
  } catch {
    return true;
  }
  return false;
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const client = useRef<SupabaseClient | null>(null);
  const started = useRef(false);
  const [ready, setReady] = useState(false);
  const [loading, setLoading] = useState(true);
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile>(null);
  const [isAdmin, setIsAdmin] = useState(false);

  // Carrega o Supabase só quando for preciso (uma vez).
  useEffect(() => {
    if (started.current) return;
    if (!needsSupabase(pathname)) {
      // Visitante comum: sem sessão, nada a carregar.
      void Promise.resolve().then(() => setLoading(false));
      return;
    }
    started.current = true;
    void import("@/lib/supabase/client").then(({ createClient }) => {
      client.current = createClient();
      setReady(true);
    });
  }, [pathname]);

  const loadDetails = useCallback(async (current: User | null) => {
    const supabase = client.current;
    if (!current || !supabase) {
      setProfile(null);
      setIsAdmin(false);
      setLoading(false);
      return;
    }
    const [profileResult, adminResult] = await Promise.all([
      supabase
        .from("profiles")
        .select("full_name, avatar_url")
        .eq("user_id", current.id)
        .maybeSingle(),
      supabase.rpc("is_admin"),
    ]);
    setProfile(profileResult.data ?? null);
    setIsAdmin(adminResult.data === true);
    setLoading(false);
  }, []);

  useEffect(() => {
    const supabase = client.current;
    if (!ready || !supabase) return;
    let active = true;

    supabase.auth.getSession().then(({ data }) => {
      if (!active) return;
      const current = data.session?.user ?? null;
      setUser(current);
      void loadDetails(current);
    });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      const current = session?.user ?? null;
      setUser(current);
      // Adiado: não se deve chamar o Supabase de dentro do callback.
      setTimeout(() => {
        if (active) void loadDetails(current);
      }, 0);
    });

    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, [ready, loadDetails]);

  const refreshProfile = useCallback(async () => {
    await loadDetails(user);
  }, [loadDetails, user]);

  const signOut = useCallback(async () => {
    await client.current?.auth.signOut();
    setUser(null);
    setProfile(null);
    setIsAdmin(false);
    router.push("/");
    router.refresh();
  }, [router]);

  const value = useMemo(
    () => ({ loading, user, profile, isAdmin, refreshProfile, signOut }),
    [loading, user, profile, isAdmin, refreshProfile, signOut],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) throw new Error("useAuth precisa estar dentro de AuthProvider");
  return context;
}

export function displayName(user: User | null, profile: UserProfile): string {
  const full = profile?.full_name?.trim();
  if (full) return full;
  return user?.email?.split("@")[0] ?? "";
}
