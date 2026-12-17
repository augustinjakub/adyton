import { useEffect, useState } from "react";
import { getSettings, updateSettings } from "../services/vaultService";
import type { AppSettings } from "../types/vault";

// Security settings live in the backend, not in localStorage
function useSettings() {
  // null until the backend answers
  const [settings, setSettings] = useState<AppSettings | null>(null);
  // Bumped after a sync download: the new vault.db brings its own settings
  const [reloadCount, setReloadCount] = useState(0);

  useEffect(() => {
    let ignore = false;
    async function loadSettings() {
      const result = await getSettings();
      if (!ignore) setSettings(result);
    }
    loadSettings();

    return () => {
      ignore = true;
    };
  }, [reloadCount]);

  // The backend checks the whole object, stores it and answers with what it saved
  async function changeSettings(newSettings: AppSettings) {
    const saved = await updateSettings(newSettings);
    setSettings(saved);
  }

  return {
    settings,
    changeSettings,
    reloadSettings: () => setReloadCount(reloadCount + 1),
  };
}

export default useSettings;
