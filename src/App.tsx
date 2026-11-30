import { getVaultStatus } from "./services/vaultService";
import type { VaultStatus } from "./types/vault";
import type { AppPhase } from "./types/navigation";
import { useEffect, useState } from "react";
import Workspace from "./screens/Workspace";
import LockScreen from "./screens/LockScreen";
import Onboarding from "./screens/Onboarding";

function phaseFromStatus(status: VaultStatus): AppPhase {
  if (!status.exists) return "no-vault";
  if (!status.isUnlocked) return "locked";
  return "unlocked";
}

function App() {
  const [phase, setPhase] = useState<AppPhase>("loading");

  useEffect(() => {
    let ignore = false;
    async function loadPhase() {
      const status = await getVaultStatus();
      if (!ignore) setPhase(phaseFromStatus(status));
    }
    loadPhase();

    return () => {
      ignore = true;
    };
  }, []);

  if (phase === "loading")
    return <div data-tauri-drag-region className="bg-surface-base h-full" />;
  if (phase === "no-vault")
    return <Onboarding onCreated={() => setPhase("unlocked")} />;
  if (phase === "locked")
    return <LockScreen onUnlocked={() => setPhase("unlocked")} />;
  return <Workspace onLocked={() => setPhase("locked")} />;
}

export default App;
