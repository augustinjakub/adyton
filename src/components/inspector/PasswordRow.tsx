import { useState } from "react";
import { EyeIcon, EyeSlashIcon } from "@phosphor-icons/react";
import { revealItemPassword } from "../../services/vaultService";
import type { StrengthSummary } from "../../types/vault";
import StrengthMeter from "../StrengthMeter";
import HighlightedPassword from "../HighlightedPassword";
import CopyValue from "./CopyValue";

type PasswordRowProps = {
  itemId: string;
  strength: StrengthSummary | null; // null -> the item does not have a passwword
};

const MASK_DOTS = Array.from({ length: 16 });

// The only place the frontend ever holds a plaintext password, and only after
// the user pressed the eye. ViewLedger gives it key={item id}, so every new
// item starts hidden

function PasswordRow({ itemId, strength }: PasswordRowProps) {
  //* null = hidden. Hiding drops the password from state, not just from the screen
  const [revealed, setRevealed] = useState<string | null>(null);

  async function handleToggleReveal() {
    if (revealed !== null) {
      setRevealed(null);
      return;
    }
    const password = await revealItemPassword(itemId);
    setRevealed(password);
  }

  if (strength === null) {
    return (
      <>
        <p className="leading-6 text-ink-muted">None</p>
        {/* Empty meter slot: same row height as an item with a password */}
        <div className="mt-2 h-3.5" />
      </>
    );
  }

   return (
     <>
       <div className="flex min-h-6 items-center gap-2">
         <CopyValue itemId={itemId} field="password" className="w-52">
           {revealed === null ? (
             <span
               role="img"
               aria-label="Hidden password"
               className="flex h-6 items-center gap-1.5 overflow-hidden"
             >
               {MASK_DOTS.map((_, index) => (
                 <span
                   key={index}
                   className="size-1.5 rounded-full bg-ink-primary"
                 />
               ))}
             </span>
           ) : (
             <span className="min-w-0 font-mono text-secret break-all">
               <HighlightedPassword password={revealed} />
             </span>
           )}
         </CopyValue>
         <button
           type="button"
           onClick={handleToggleReveal}
           title="Show password"
           aria-label="Show password"
           aria-pressed={revealed !== null}
           className="icon-btn size-6"
         >
           {revealed === null ? (
             <EyeIcon size={16} />
           ) : (
             <EyeSlashIcon size={16} />
           )}
         </button>
       </div>
       <div className="mt-2 h-3.5">
         <StrengthMeter strength={strength} />
       </div>
     </>
   );
}

export default PasswordRow;
