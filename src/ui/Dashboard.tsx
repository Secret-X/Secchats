import { useEffect, useState } from "react";
import { App } from "./App";
import { Appearance } from "./Appearance";
import { DataSettings } from "./DataSettings";
import { Library } from "./Library";
import { Privacy } from "./Privacy";
import { useSettings } from "./useSettings";

const sections = ["Privacy", "Appearance", "Tools", "Settings"] as const;

function sectionFromHash() {
  return sections.find((name) => "#" + name.toLowerCase() === window.location.hash) ?? "Privacy";
}

export function Dashboard() {
  const state = useSettings();
  const { settings, setNotice } = state;
  const [section, setSection] = useState(sectionFromHash);

  useEffect(() => {
    function onHashChange() {
      setSection(sectionFromHash());
      setNotice("");
    }
    window.addEventListener("hashchange", onHashChange);
    return () => window.removeEventListener("hashchange", onHashChange);
  }, [setNotice]);

  const navigation = (
    <nav className="section-nav" aria-label="Settings sections">
      {sections.map((item) => (
        <button
          key={item}
          type="button"
          className="nav-button"
          aria-current={section === item ? "page" : undefined}
          onClick={() => {
            window.location.hash = item.toLowerCase();
          }}
        >
          {item}
        </button>
      ))}
    </nav>
  );

  return (
    <App state={state} navigation={navigation}>
      {settings && section === "Privacy" && (
        <Privacy
          privacy={settings.privacy}
          updatePrivacy={state.updatePrivacy}
          replacing={state.replacing}
        />
      )}
      {settings && section === "Appearance" && <Appearance state={state} />}
      {section === "Tools" && <Library />}
      {settings && section === "Settings" && <DataSettings state={state} />}
    </App>
  );
}
