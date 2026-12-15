import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { getLiveSyncPulseRequest } from "../api/sync";
import {
  LiveSyncPulseResponse,
  SyncDomain,
  SyncHighlightSession,
  SyncUpdateItem,
} from "../types/auth";
import { useAuth } from "./AuthContext";

export type LiveSyncConnectionState =
  | "live"
  | "syncing"
  | "paused"
  | "reconnecting";

export interface LiveSyncToast {
  id: string;
  title: string;
  subtitle: string;
  meetingUrl?: string;
  href?: string;
}

interface SubscriberEntry {
  domains: Set<SyncDomain>;
  callback: () => void;
}

interface LiveSyncContextValue {
  enabled: boolean;
  setEnabled: (next: boolean) => void;
  status: LiveSyncConnectionState;
  isSyncing: boolean;
  lastSyncedAt: Date | null;
  pulse: LiveSyncPulseResponse | null;
  liveClassHighlight: SyncHighlightSession | null;
  recentUpdates: SyncUpdateItem[];
  unreadCount: number;
  markUpdatesRead: () => void;
  toast: LiveSyncToast | null;
  dismissToast: () => void;
  syncNow: () => Promise<void>;
  subscribe: (domains: SyncDomain[], callback: () => void) => () => void;
}

const POLL_INTERVAL_MS = 3_000;
const PREF_STORAGE_KEY = "sna_live_sync_enabled";

const LiveSyncContext = createContext<LiveSyncContextValue | undefined>(
  undefined
);

const DOMAIN_LABELS: Record<SyncDomain, string> = {
  batches: "Cohorts",
  liveSessions: "Live Classes",
  curriculum: "Curriculum",
  assignments: "Assignments",
  announcements: "Announcements",
  attendance: "Attendance",
  doubts: "Doubt Desk",
  checklist: "Setup Checklist",
  capstone: "Capstone & Vivas",
};

export function LiveSyncProvider({ children }: { children: React.ReactNode }) {
  const { user } = useAuth();
  const [enabled, setEnabledState] = useState<boolean>(() => {
    try {
      const saved = window.localStorage.getItem(PREF_STORAGE_KEY);
      return saved === null ? true : saved === "true";
    } catch {
      return true;
    }
  });
  const [status, setStatus] = useState<LiveSyncConnectionState>("live");
  const [isSyncing, setIsSyncing] = useState(false);
  const [lastSyncedAt, setLastSyncedAt] = useState<Date | null>(null);
  const [pulse, setPulse] = useState<LiveSyncPulseResponse | null>(null);
  const [unreadCount, setUnreadCount] = useState(0);
  const [toast, setToast] = useState<LiveSyncToast | null>(null);

  const prevDomainsRef = useRef<Record<SyncDomain, string> | null>(null);
  const prevHighlightRef = useRef<SyncHighlightSession | null>(null);
  const inFlightRef = useRef(false);
  const subscribersRef = useRef<Set<SubscriberEntry>>(new Set());
  const toastTimerRef = useRef<number | null>(null);

  const canSync = Boolean(user && !user.mustChangePassword);

  const showToast = useCallback((nextToast: LiveSyncToast) => {
    setToast(nextToast);
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => {
      setToast(null);
    }, 8000);
  }, []);

  const dismissToast = useCallback(() => {
    setToast(null);
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
      toastTimerRef.current = null;
    }
  }, []);

  const setEnabled = useCallback((next: boolean) => {
    setEnabledState(next);
    try {
      window.localStorage.setItem(PREF_STORAGE_KEY, String(next));
    } catch {
      // Ignore storage availability issues
    }
    if (!next) {
      setStatus("paused");
    }
  }, []);

  const runPulse = useCallback(
    async (options?: { manual?: boolean; suppressToast?: boolean }) => {
      const manual = Boolean(options?.manual);
      const suppressToast = Boolean(options?.suppressToast);
      if (!canSync || inFlightRef.current) return;
      inFlightRef.current = true;
      setIsSyncing(true);
      if (manual) {
        setStatus("syncing");
      }

      try {
        const nextPulse = await getLiveSyncPulseRequest();
        const prevDomains = prevDomainsRef.current;
        const prevHighlight = prevHighlightRef.current;

        if (prevDomains) {
          const changedDomains = new Set<SyncDomain>();
          (Object.keys(nextPulse.domains) as SyncDomain[]).forEach((domain) => {
            if (prevDomains[domain] !== nextPulse.domains[domain]) {
              changedDomains.add(domain);
            }
          });

          if (changedDomains.size > 0) {
            subscribersRef.current.forEach((entry) => {
              for (const d of changedDomains) {
                if (entry.domains.has(d)) {
                  entry.callback();
                  break;
                }
              }
            });

            if (!suppressToast) {
              setUnreadCount((c) => Math.min(9, c + 1));

              const nextHl = nextPulse.liveClassHighlight;
              if (
                changedDomains.has("liveSessions") &&
                nextHl &&
                (prevHighlight?.id !== nextHl.id ||
                  prevHighlight?.status !== nextHl.status)
              ) {
                showToast({
                  id: `live-${nextHl.id}-${nextHl.status}`,
                  title:
                    nextHl.status === "LIVE"
                      ? `Live Class Now: ${nextHl.title}`
                      : `Live Class Updated: ${nextHl.title}`,
                  subtitle: `${nextHl.batchCode} • Real-time sync updated your schedule.`,
                  meetingUrl:
                    user?.role === "STUDENT" ? nextHl.meetingUrl : undefined,
                  href:
                    user?.role === "STUDENT"
                      ? "/student"
                      : user?.role === "MENTOR"
                        ? "/mentor/curriculum"
                        : "/admin/curriculum",
                });
              } else {
                const firstChanged = Array.from(changedDomains)[0];
                showToast({
                  id: `sync-${Date.now()}`,
                  title: `${DOMAIN_LABELS[firstChanged]} updated`,
                  subtitle: "Your workspace synced with the latest changes.",
                });
              }
            }
          }
        }

        prevDomainsRef.current = nextPulse.domains;
        prevHighlightRef.current = nextPulse.liveClassHighlight;
        setPulse(nextPulse);
        setLastSyncedAt(new Date());
        setStatus(enabled ? "live" : "paused");
      } catch {
        setStatus(enabled ? "reconnecting" : "paused");
      } finally {
        inFlightRef.current = false;
        setIsSyncing(false);
      }
    },
    [canSync, enabled, showToast, user?.role]
  );

  // Reset cached snapshots when user logs out or switches role/account
  useEffect(() => {
    prevDomainsRef.current = null;
    prevHighlightRef.current = null;
    setPulse(null);
    setLastSyncedAt(null);
    setUnreadCount(0);
    setToast(null);
    if (canSync) {
      void runPulse({ manual: false });
    }
  }, [canSync, user?.id, runPulse]);

  useEffect(() => {
    if (!canSync || !enabled) {
      setStatus("paused");
      return;
    }

    setStatus("live");

    const intervalId = window.setInterval(() => {
      if (document.visibilityState === "visible") {
        void runPulse({ manual: false });
      }
    }, POLL_INTERVAL_MS);

    const handleVisibility = () => {
      if (document.visibilityState === "visible") {
        void runPulse({ manual: false });
      }
    };

    const handleFocus = () => {
      void runPulse({ manual: false });
    };

    const handleOnline = () => {
      void runPulse({ manual: false });
    };

    const handleLocalMutation = () => {
      void runPulse({ manual: false, suppressToast: true });
    };

    document.addEventListener("visibilitychange", handleVisibility);
    window.addEventListener("focus", handleFocus);
    window.addEventListener("online", handleOnline);
    window.addEventListener("sna:data-mutated", handleLocalMutation);

    return () => {
      window.clearInterval(intervalId);
      document.removeEventListener("visibilitychange", handleVisibility);
      window.removeEventListener("focus", handleFocus);
      window.removeEventListener("online", handleOnline);
      window.removeEventListener("sna:data-mutated", handleLocalMutation);
    };
  }, [canSync, enabled, runPulse]);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
    };
  }, []);

  const subscribe = useCallback(
    (domains: SyncDomain[], callback: () => void) => {
      const entry: SubscriberEntry = {
        domains: new Set(domains),
        callback,
      };
      subscribersRef.current.add(entry);
      return () => {
        subscribersRef.current.delete(entry);
      };
    },
    []
  );

  const syncNow = useCallback(async () => {
    await runPulse({ manual: true });
  }, [runPulse]);

  const markUpdatesRead = useCallback(() => {
    setUnreadCount(0);
  }, []);

  const value = useMemo<LiveSyncContextValue>(
    () => ({
      enabled,
      setEnabled,
      status,
      isSyncing,
      lastSyncedAt,
      pulse,
      liveClassHighlight: pulse?.liveClassHighlight ?? null,
      recentUpdates: pulse?.recentUpdates ?? [],
      unreadCount,
      markUpdatesRead,
      toast,
      dismissToast,
      syncNow,
      subscribe,
    }),
    [
      enabled,
      setEnabled,
      status,
      isSyncing,
      lastSyncedAt,
      pulse,
      unreadCount,
      markUpdatesRead,
      toast,
      dismissToast,
      syncNow,
      subscribe,
    ]
  );

  return (
    <LiveSyncContext.Provider value={value}>
      {children}
    </LiveSyncContext.Provider>
  );
}

export function useLiveSync() {
  const ctx = useContext(LiveSyncContext);
  if (!ctx) {
    throw new Error("useLiveSync must be used within a LiveSyncProvider");
  }
  return ctx;
}

/**
 * Automatically invokes `onRefresh` silently whenever any watched domain
 * updates in the background via Live Sync.
 */
export function useLiveSyncRefresh(
  domains: SyncDomain[],
  onRefresh: () => void | Promise<void>
) {
  const { subscribe } = useLiveSync();
  const callbackRef = useRef(onRefresh);
  callbackRef.current = onRefresh;
  const domainKey = domains.join(",");

  useEffect(() => {
    const watched = domainKey
      .split(",")
      .filter(Boolean) as SyncDomain[];
    if (watched.length === 0) return;

    return subscribe(watched, () => {
      void callbackRef.current();
    });
  }, [domainKey, subscribe]);
}
