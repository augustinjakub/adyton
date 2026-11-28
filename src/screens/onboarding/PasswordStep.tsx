import { startVaultSetup } from "../../services/vaultService";
import NewPasswordForm from "../../components/NewPasswordForm";

type PasswordStepProps = {
  onBack: () => void;
  onWordsReady: (words: string[]) => void;
};

function PasswordStep({ onBack, onWordsReady }: PasswordStepProps) {
  async function handleSubmit(password: string) {
    const words = await startVaultSetup(password);
    onWordsReady(words);
  }

  return (
    <div className="w-full max-w-90 animate-fade-in motion-reduce:animate-none">
      <p className="mb-1 text-micro text-ink-muted">Step 1 of 3</p>
      <h1 className="text-title font-semibold">Create a master password</h1>
      <p className="mt-1 text-label text-ink-secondary">
        You will use it to unlock Adyton. Pick something you will remember
      </p>

      <NewPasswordForm
        submitLabel="Continue"
        onBack={onBack}
        onSubmit={handleSubmit}
      />
    </div>
  );
}

export default PasswordStep;
