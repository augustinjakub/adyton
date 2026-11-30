import { useState } from "react";
import { EyeIcon, EyeSlashIcon, ShuffleIcon } from "@phosphor-icons/react";
import { generatePassword } from "../../services/vaultService";
import { evaluatePasswordStrength } from "../../utils/passwordStrength";
import StrengthMeter from "../StrengthMeter";

type PasswordFieldProps = {
  value: string;
  onChange: (password: string) => void;
  startRevealed?: boolean;
};

// Shows and edits the password that ItemForm holds
function PasswordField({
  value,
  onChange,
  startRevealed = false,
}: PasswordFieldProps) {
  const [isRevealed, setIsRevealed] = useState(startRevealed);

  async function handleGenerate() {
    // Randomness comes from the backend 
    const generated = await generatePassword({
      kind: "passphrase",
      wordCount: 4,
      includeExtras: true,
    });
    onChange(generated);
    setIsRevealed(true);
  }

  return (
    <>
      <div className="relative">
        <input
          type={isRevealed ? "text" : "password"}
          aria-label="Password"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder="Enter or generate password"
          autoComplete="new-password"
          spellCheck={false}
          className="field-inline h-6.5 pr-16 font-mono text-secret leading-6 placeholder:font-sans placeholder:text-ui"
        />
        
        <div className="absolute -top-px right-1 flex h-6.5 items-center gap-0.5">
          <button
            type="button"
            onClick={() => setIsRevealed(!isRevealed)}
            title="Show password"
            aria-label="Show password"
            aria-pressed={isRevealed}
            className="icon-btn size-6"
          >
            {isRevealed ? <EyeSlashIcon size={16} /> : <EyeIcon size={16} />}
          </button>
          <button
            type="button"
            onClick={handleGenerate}
            title="Generate password"
            aria-label="Generate password"
            className="icon-btn size-6"
          >
            <ShuffleIcon size={16} />
          </button>
        </div>
      </div>
   
      <div className="mt-2 h-3.5">
        {value !== "" && (
          <StrengthMeter strength={evaluatePasswordStrength(value)} />
        )}
      </div>
    </>
  );
}

export default PasswordField;
