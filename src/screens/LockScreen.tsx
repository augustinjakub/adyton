import { unlockVault } from "../services/vaultService";

type LockScreenProps = {
  onUnlocked: () => void;
};

function LockScreen({ onUnlocked }: LockScreenProps) {
  async function handleUnlock() {
    const result = await unlockVault("Adyton");
    if (result) onUnlocked();
  }

  return (
    <div
      data-tauri-drag-region
      className="h-full  flex flex-col items-center justify-center gap-4 bg-surface-base animate-fade-in motion-reduce:animate-none"
    >
      <h1>LockScreen</h1>
      <button type="button" onClick={handleUnlock}>
        Unlock
      </button>
    </div>
  );
}

export default LockScreen;
