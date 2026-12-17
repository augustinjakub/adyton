import { useEffect, useState } from "react";
import { getSettings, updateSettings } from "../services/vaultService";
import type { AppSettings } from "../types/vault";

// Security settings live in the backend, not in localStorage
function useSettings() {
  // null until the backend answers
  const [settings, setSettings] = useState<AppSettings | null>(null);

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
  }, []);

  // The backend checks the whole object, stores it and answers with what it saved
  async function changeSettings(newSettings: AppSettings) {
    const saved = await updateSettings(newSettings);
    setSettings(saved);
  }

  // After a sync download: the new vault.db brings its own settings
  async function reloadSettings() {
    setSettings(await getSettings());
  }

  return { settings, changeSettings, reloadSettings };
}

export default useSettings;
