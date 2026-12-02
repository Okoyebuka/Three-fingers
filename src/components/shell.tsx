import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { Link, useNavigate, useRouterState } from "@tanstack/react-router";
import { Menu, X } from "lucide-react";
import { UserButton } from "@/lib/auth/gates";
import { useCurrentUserState } from "@/lib/auth/use-current-user";
import { getMyProfile, getPublicConfig } from "@/lib/marketplace/api";
import { formatNaira } from "@/lib/marketplace/money";
import type { Profile, PublicConfig } from "@/lib/marketplace/types";
import { GalleryScore } from "@/components/music";

const DEFAULT_CONFIG: PublicConfig = {
  feeKobo: 0,
  feeVersion: "2026.3",
  minAge: 18,
  reviewRequired: false,
  approvalRequired: false,
  contactEmail: "hello@threefingers.art",
  contactPhone: "+234 1 700 3464",
  contactAddress: "14 Breadfruit Lane, Lagos Island, Lagos",
  lowValuePolicy: "",
};

export type DisplayCurrency = "NGN" | "USD" | "GBP" | "EUR" | "CAD";

export const DISPLAY_CURRENCIES: { value: DisplayCurrency; label: string }[] = [
  { value: "NGN", label: "Nigerian naira (NGN)" },
  { value: "USD", label: "US dollar (USD)" },
  { value: "GBP", label: "British pound (GBP)" },
  { value: "EUR", label: "Euro (EUR)" },
  { value: "CAD", label: "Canadian dollar (CAD)" },
];

type StudioValue = {
  ready: boolean;
  displayCurrency: DisplayCurrency;
  setDisplayCurrency: (currency: DisplayCurrency) => void;
  exchangeRates: Partial<Record<DisplayCurrency, number>>;
  profile: Profile | null;
  config: PublicConfig;
  refresh: () => void;
  adopt: (next: Profile) => void;
};

const StudioContext = createContext<StudioValue>({
  ready: false,
  displayCurrency: "NGN",
  setDisplayCurrency: () => undefined,
  exchangeRates: { NGN: 1 },
  profile: null,
  config: DEFAULT_CONFIG,
  refresh: () => undefined,
  adopt: () => undefined,
});

export function useStudio() {
  return useContext(StudioContext);
}

export function Mark({ className = "h-7 w-7" }: { className?: string }) {
  return (
    <svg viewBox="0 0 36 36" className={className} aria-hidden="true">
      <rect x="4" y="14" width="6" height="16" rx="3" fill="currentColor" />
      <rect x="15" y="6" width="6" height="24" rx="3" fill="currentColor" />
      <rect x="26" y="11" width="6" height="19" rx="3" fill="currentColor" />
    </svg>
  );
}

const NAV = [
  { to: "/", label: "Home" },
  { to: "/explore", label: "Explore" },
  { to: "/digital", label: "Digital" },
  { to: "/handmade", label: "Handmade" },
  { to: "/sell", label: "Sell" },
  { to: "/about", label: "About" },
] as const;

export function Shell({ children }: { children: ReactNode }) {
  const { user, isPending } = useCurrentUserState();
  const pathname = useRouterState({ select: (state) => state.location.pathname });
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [mounted, setMounted] = useState(false);
  const [config, setConfig] = useState(DEFAULT_CONFIG);
  const [displayCurrency, setDisplayCurrencyState] = useState<DisplayCurrency>("NGN");
  const [exchangeRates, setExchangeRates] = useState<Partial<Record<DisplayCurrency, number>>>({ NGN: 1 });
  const [profile, setProfile] = useState<Profile | null>(null);
  const [profileUserId, setProfileUserId] = useState<string | null>(null);
  const [ready, setReady] = useState(false);
  const [tick, setTick] = useState(0);

  useEffect(() => {
    setMounted(true);
    try {
      const saved = window.localStorage.getItem("three-fingers-display-currency");
      if (DISPLAY_CURRENCIES.some((item) => item.value === saved)) {
        setDisplayCurrencyState(saved as DisplayCurrency);
      }
    } catch {
      // Currency preference is optional; keep the default if storage is unavailable.
    }
    let cancelled = false;
    fetch("https://open.er-api.com/v6/latest/NGN")
      .then((response) => {
        if (!response.ok) throw new Error("Exchange-rate service unavailable");
        return response.json() as Promise<{ result?: string; rates?: Record<string, number> }>;
      })
      .then((data) => {
        if (cancelled || data.result !== "success" || !data.rates) return;
        const next: Partial<Record<DisplayCurrency, number>> = { NGN: 1 };
        for (const currency of ["USD", "GBP", "EUR", "CAD"] as const) {
          const rate = data.rates[currency];
          if (typeof rate === "number" && Number.isFinite(rate) && rate > 0) next[currency] = rate;
        }
        setExchangeRates(next);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, []);

  const setDisplayCurrency = (currency: DisplayCurrency) => {
    setDisplayCurrencyState(currency);
    try {
      window.localStorage.setItem("three-fingers-display-currency", currency);
    } catch {
      // The selected currency still applies for the current session.
    }
  };

  useEffect(() => {
    let cancel = false;
    getPublicConfig()
      .then((next) => {
        if (!cancel) setConfig(next);
      })
      .catch(() => undefined);
    return () => {
      cancel = true;
    };
  }, []);

  useEffect(() => {
    if (isPending) return;
    if (!user) {
      setProfile(null);
      setProfileUserId(null);
      setReady(true);
      return;
    }
    let cancel = false;
    const userId = user.id;
    setReady(false);
    getMyProfile()
      .then((result) => {
        if (cancel) return;
        setProfile(result.ok ? result.data : null);
        setProfileUserId(userId);
        setReady(true);
      })
      .catch(() => {
        if (cancel) return;
        setProfile(null);
        setProfileUserId(userId);
        setReady(true);
      });
    return () => {
      cancel = true;
    };
  }, [user?.id, isPending, tick]);

  const profileSettled = !user || profileUserId === user.id;

  useEffect(() => {
    if (!user || isPending || !profileSettled) return;
    if (profile) return;
    const allowed = ["/onboarding", "/login", "/register", "/legal"];
    if (allowed.some((path) => pathname === path || pathname.startsWith(`${path}/`))) return;
    void navigate({ to: "/onboarding" });
  }, [user, isPending, profile, profileSettled, pathname, navigate]);

  useEffect(() => {
    setOpen(false);
  }, [pathname]);

  const studio: StudioValue = {
    ready: !isPending && ready && profileSettled,
    displayCurrency,
    setDisplayCurrency,
    exchangeRates,
    profile: profileSettled ? profile : null,
    config,
    refresh: () => setTick((value) => value + 1),
    adopt: (next) => {
      setProfile(next);
      setProfileUserId(next.userId);
      setReady(true);
    },
  };

  return (
    <StudioContext.Provider value={studio}>
      <div className="flex min-h-dvh flex-col overflow-x-clip">
        <a href="#content" className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-50 focus:bg-card focus:px-3 focus:py-2">
          Skip to content
        </a>
        <header className="sticky top-0 z-30 border-b border-line bg-paper/95">
          <div className="mx-auto flex max-w-6xl items-center gap-4 px-4 py-3 sm:px-6">
            <Link to="/" activeOptions={{ exact: true }} className="flex items-center gap-2 font-display text-xl text-ink">
              <Mark />
              Three Fingers
            </Link>
            <nav className="ml-4 hidden items-center gap-4 text-sm text-ink-soft lg:flex" aria-label="Primary">
              {NAV.map((item) => (
                <Link
                  key={item.to}
                  to={item.to}
                  className={pathname === item.to ? "text-ink" : "hover:text-ink"}
                >
                  {item.label}
                </Link>
              ))}
            </nav>
            <div className="ml-auto hidden items-center gap-3 lg:flex">
              <AuthLinks
                isPending={!mounted || isPending}
                user={mounted && Boolean(user)}
                profile={mounted ? profile : null}
              />
            </div>
            <button
              type="button"
              className="ml-auto grid h-11 w-11 place-items-center rounded-full border border-line lg:hidden"
              aria-expanded={open}
              aria-label={open ? "Close menu" : "Open menu"}
              onClick={() => setOpen((value) => !value)}
            >
              {open ? <X /> : <Menu />}
            </button>
          </div>
          {open ? (
            <nav className="flex flex-col gap-1 border-t border-line px-4 py-3 lg:hidden" aria-label="Mobile">
              {NAV.map((item) => (
                <Link key={item.to} to={item.to} className="rounded-xl px-2 py-3 text-lg">
                  {item.label}
                </Link>
              ))}
              <AuthLinks isPending={!mounted || isPending} user={mounted && Boolean(user)} profile={mounted ? profile : null} />
            </nav>
          ) : null}
        </header>
        <main id="content" className="flex-1">
          {children}
        </main>
        <footer className="mt-16 border-t border-line bg-ink text-paper">
          <div className="mx-auto grid max-w-6xl gap-8 px-4 py-12 sm:px-6 md:grid-cols-4">
            <div className="md:col-span-2">
              <p className="font-display text-2xl">Three Fingers</p>
              <p className="mt-3 max-w-sm text-sm text-paper-2">
                Digital and handmade art, priced in naira. The studio fee is {formatNaira(config.feeKobo)} on each completed sale.
              </p>
              <p className="mt-4 text-sm">{config.contactAddress}</p>
              <p className="text-sm">{config.contactPhone}</p>
              <p className="text-sm">{config.contactEmail}</p>
            </div>
            <div className="flex flex-col gap-2 text-sm">
              <Link to="/legal/$slug" params={{ slug: "terms" }} className="hover:underline">Terms</Link>
              <Link to="/legal/$slug" params={{ slug: "privacy" }} className="hover:underline">Privacy</Link>
              <Link to="/legal/$slug" params={{ slug: "fees" }} className="hover:underline">Seller fee</Link>
              <Link to="/legal/$slug" params={{ slug: "contact" }} className="hover:underline">Contact</Link>
            </div>
            <div className="flex flex-col gap-2 text-sm">
              <a href="https://x.com" className="hover:underline">X</a>
              <a href="https://instagram.com" className="hover:underline">Instagram</a>
              <a href="https://pinterest.com" className="hover:underline">Pinterest</a>
              <Link to="/admin" className="hover:underline">Curator desk</Link>
            </div>
          </div>
        </footer>
        <GalleryScore />
      </div>
    </StudioContext.Provider>
  );
}

function AuthLinks({
  isPending,
  user,
  profile,
}: {
  isPending: boolean;
  user: boolean;
  profile: Profile | null;
}) {
  if (isPending) return <span className="h-8 w-24 animate-pulse rounded-full bg-paper-2" />;
  if (!user) {
    return (
      <div className="flex flex-wrap items-center gap-2">
        <Link to="/login" className="btn btn-ghost">Sign in</Link>
        <Link to="/register" className="btn btn-clay">Register</Link>
      </div>
    );
  }
  const dash = profile?.role === "seller" ? "/seller" : "/dashboard";
  return (
    <div className="flex flex-wrap items-center gap-3">
      {dash === "/seller" ? (
        <Link to="/seller" className="text-sm font-medium">Dashboard</Link>
      ) : (
        <Link to="/dashboard" className="text-sm font-medium">Dashboard</Link>
      )}
      {profile?.isAdmin ? <Link to="/admin" className="text-sm">Curator</Link> : null}
      <Link to="/account" className="text-sm">Account</Link>
      <UserButton />
    </div>
  );
}
