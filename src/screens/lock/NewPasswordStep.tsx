import { finishRecovery } from "../../services/vaultService";
import NewPasswordForm from "../../components/NewPasswordForm";

type NewPasswordStepProps = {
  onBack: () => void;
  onUnlocked: () => void;
};

function NewPasswordStep({ onBack, onUnlocked }: NewPasswordStepProps) {
  async function handleSubmit(password: string) {
    const isDone = await finishRecovery(password);
    if (!isDone) throw new Error("No recovery in progress");
    onUnlocked();
  }
  return (
    <div className="w-full max-w-90 animate-fade-in motion-reduce:animate-none">
      <h1 className="text-title font-semibold">Choose a new master password</h1>
      <p className="mt-1 text-label text-ink-secondary">
        Your recovery phrase stays the same. Keep it somewhere safe
      </p>
      <NewPasswordForm
        submitLabel="Save and unlock"
        onBack={onBack}
        onSubmit={handleSubmit}
      />
    </div>
  );
}

export default NewPasswordStep;
