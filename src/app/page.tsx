"use client";

import { useEffect, useState } from "react";
import { Loader2 } from "lucide-react";
import { apiClient, SessionUser } from "@/lib/client";
import { LoginView } from "@/components/login-view";
import { SignupView } from "@/components/signup-view";
import { AppShell } from "@/components/app-shell";

type AuthMode = "signin" | "signup";

export default function Page() {
  const [user, setUser] = useState<SessionUser | null>(null);
  const [loading, setLoading] = useState(true);
  const [mode, setMode] = useState<AuthMode>("signin");
  const [firstRun, setFirstRun] = useState(false);
  const [registrationEnabled, setRegistrationEnabled] = useState(false);
  const [tokenRequired, setTokenRequired] = useState(false);

  useEffect(() => {
    let cancelled = false;
    apiClient
      .me()
      .then((u) => {
        if (!cancelled) setUser(u);
      })
      .catch(() => {
        if (!cancelled) setUser(null);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    // Detect a fresh deployment (zero accounts) so the UI offers first-run setup.
    apiClient
      .authStatus()
      .then((s) => {
        if (!cancelled) {
          setFirstRun(s.firstRun);
          setRegistrationEnabled(s.registrationEnabled);
          setTokenRequired(s.tokenRequired);
          if (s.firstRun && s.registrationEnabled) setMode("signup");
        }
      })
      .catch(() => {
        // status is cosmetic — ignore failures
      });
    return () => {
      cancelled = true;
    };
  }, []);

  if (loading) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-3">
        <Loader2 className="h-6 w-6 animate-spin text-primary" />
        <p className="text-sm text-muted-foreground">Loading RSCR…</p>
      </div>
    );
  }

  if (!user) {
    if (mode === "signup") {
      return (
        <SignupView
          firstRun={firstRun}
          tokenRequired={tokenRequired}
          onSignup={(account) => {
            setUser(account);
            setFirstRun(false);
            setRegistrationEnabled(tokenRequired);
          }}
          onBackToSignIn={() => setMode("signin")}
        />
      );
    }
    return (
      <LoginView
        onLogin={setUser}
        firstRun={firstRun && registrationEnabled}
        onSignUp={registrationEnabled ? () => setMode("signup") : undefined}
      />
    );
  }

  return (
    <AppShell
      user={user}
      onUserChange={setUser}
      onLogout={() => {
        setUser(null);
        setMode("signin");
      }}
    />
  );
}
