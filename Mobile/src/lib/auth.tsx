import { useQueryClient } from "@tanstack/react-query";
import * as React from "react";
import {
  API_BASE_URL,
  ApiError,
  clearTokens,
  getRefreshToken,
  loadTokens,
  saveTokens,
  setSessionExpiredHandler,
} from "@/lib/api";
import type { TokenPair } from "@/types/api";
import { tearDownPush } from "@/lib/push";

type Status = "loading" | "signedOut" | "signedIn";

interface AuthContextValue {
  status: Status;
  login: (email: string, password: string) => Promise<void>;
  register: (full_name: string, email: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
}

const AuthContext = React.createContext<AuthContextValue | null>(null);

async function postAuth(path: string, body: unknown): Promise<TokenPair> {
  let res: Response;
  try {
    res = await fetch(`${API_BASE_URL}${path}`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-Client": "mobile" },
      body: JSON.stringify(body),
    });
  } catch {
    throw new ApiError(0, "NETWORK_ERROR", "Không kết nối được máy chủ. Kiểm tra mạng và thử lại.");
  }
  const data = await res.json().catch(() => null);
  if (!res.ok) {
    throw new ApiError(res.status, data?.error?.code ?? "UNKNOWN", data?.error?.message ?? `Lỗi ${res.status}`);
  }
  return data as TokenPair;
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [status, setStatus] = React.useState<Status>("loading");
  const queryClient = useQueryClient();

  React.useEffect(() => {
    loadTokens().then((ok) => setStatus(ok ? "signedIn" : "signedOut"));
    setSessionExpiredHandler(() => {
      queryClient.clear();
      setStatus("signedOut");
    });
    return () => setSessionExpiredHandler(null);
  }, [queryClient]);

  const value = React.useMemo<AuthContextValue>(
    () => ({
      status,
      login: async (email, password) => {
        await saveTokens(await postAuth("/api/auth/login", { email, password }));
        queryClient.clear();
        setStatus("signedIn");
      },
      register: async (full_name, email, password) => {
        await saveTokens(await postAuth("/api/auth/register", { full_name, email, password }));
        queryClient.clear();
        setStatus("signedIn");
      },
      logout: async () => {
        const refresh_token = getRefreshToken();
        // Best effort: revoke server-side, but always sign out locally.
        if (refresh_token) {
          await fetch(`${API_BASE_URL}/api/auth/logout`, {
            method: "POST",
            headers: { "Content-Type": "application/json", "X-Client": "mobile" },
            body: JSON.stringify({ refresh_token }),
          }).catch(() => undefined);
        }
        // Before the tokens go: the server needs them to know whose phone to forget.
        await tearDownPush();
        await clearTokens();
        queryClient.clear();
        setStatus("signedOut");
      },
    }),
    [status, queryClient],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = React.useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside AuthProvider");
  return ctx;
}
