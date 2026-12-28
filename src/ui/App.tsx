import { useLayoutEffect, useRef } from "react";
import type { ReactNode } from "react";
import type { AppearanceMode } from "../settings/schema";
import type { SettingsState } from "./useSettings";
import { RestoreButton } from "./components";
import "./styles/app.css";

function useResolvedTheme(mode: AppearanceMode = "system") {
  useLayoutEffect(() => {
    const root = document.documentElement;
    if (mode !== "system") {
      root.dataset.theme = mode;
      return;
    }
    const media = window.matchMedia("(prefers-color-scheme: dark)");
    const apply = () => {
      root.dataset.theme = media.matches ? "dark" : "light";
    };
    apply();
    media.addEventListener("change", apply);
    return () => media.removeEventListener("change", apply);
  }, [mode]);
}

export function App({
  state,
  navigation,
  children,
}: {
  state: SettingsState;
  navigation?: ReactNode;
  children: ReactNode;
}) {
  const { settings, saving, notice, error, reset } = state;
  useResolvedTheme(settings?.appearance.mode);
  const alert = useRef<HTMLParagraphElement>(null);
  useLayoutEffect(() => {
    if (error) alert.current?.scrollIntoView({ block: "nearest" });
  }, [error]);

  return (
    <main className={navigation ? "app app--options" : "app app--popup"}>
      <header className="topbar">
        <h1 className="brand">
          <img src="/icon-32.png" alt="" width="32" height="32" />
          SECCHATS
        </h1>
        {settings && navigation}
        <span className="local-label" role="status">
          {saving ? "Saving…" : notice}
        </span>
      </header>
      <div className="page-content">
        {error && (
          <p ref={alert} className="notice" role="alert">
            {error}
          </p>
        )}
        {settings === undefined && <p role="status">Loading local settings…</p>}
        {settings === null && (
          <div className="button-row">
            <button className="button" disabled={saving} onClick={() => window.location.reload()}>
              Retry
            </button>
            <RestoreButton disabled={saving} reset={reset} label="Restore defaults" />
          </div>
        )}
        {children}
      </div>
    </main>
  );
}
