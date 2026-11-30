import { useEffect, useState } from "react";
import {
  getSettings,
  updateSettings,
  type AppSettings,
} from "../services/vaultService";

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

  // Send only what changed
  async function changeSettings(changes: Partial<AppSettings>) {
    const saved = await updateSettings(changes);
    setSettings(saved);
  }

  return { settings, changeSettings };
}

export default useSettings;
