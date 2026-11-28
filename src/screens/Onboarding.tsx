import { createVault } from "../services/vaultService";

type OnboardingProps = {
  onCreated: () => void;
};

function Onboarding({ onCreated }: OnboardingProps) {
  async function handleCreate() {
    await createVault("Adyton");
    onCreated();
  }
  return (
    <div
      data-tauri-drag-region
      className=" h-full  flex flex-col items-center justify-center gap-4 bg-surface-base"
    >
      <h1>Onboarding</h1>
      <button type="button" onClick={handleCreate}>
        Create Vault
      </button>
    </div>
  );
}

export default Onboarding;
