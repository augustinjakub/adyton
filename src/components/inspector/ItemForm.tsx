import { useEffect, useState, type SubmitEvent } from "react";
import {
  createVaultItem,
  generatePassword,
  revealItemPassword,
  updateVaultItem,
} from "../../services/vaultService";
import type { VaultItemDetail, VaultItemInput } from "../../types/vault";
import VaultIcon from "../VaultIcon";
import InspectorHeader from "./InspectorHeader";
import InspectorCallout from "./InspectorCallout";
import LedgerRow from "./LedgerRow";
import FormActions from "./FormActions";
import PasswordField from "./PasswordField";

type ItemFormProps = {
  detail: VaultItemDetail | null; // null = a new item
  withNewPassword: boolean;
  onCancel: () => void;
  onSaved: (id: string) => void;
  onSelectItem: (id: string) => void;
};

// Everything except the password
type FormFields = {
  title: string;
  username: string;
  website: string;
  notes: string;
  isFavorite: boolean;
};

function getInitialFields(detail: VaultItemDetail | null): FormFields {
  if (detail === null) {
    return {
      title: "",
      username: "",
      website: "",
      notes: "",
      isFavorite: false,
    };
  }
  // Only the fields this form edits
  return {
    title: detail.title,
    username: detail.username,
    website: detail.website,
    notes: detail.notes,
    isFavorite: detail.isFavorite,
  };
}

// Edit and New share this form same header and rows
function ItemForm({
  detail,
  withNewPassword,
  onCancel,
  onSaved,
  onSelectItem,
}: ItemFormProps) {
  const [fields, setFields] = useState(() => getInitialFields(detail));
  // The plaintext password lives only here, and only while the form is open
  const [password, setPassword] = useState("");
  // Edit: Save waits for the real password, or it would save "" over it.
  // A new item has nothing to load
  const [isPasswordLoaded, setIsPasswordLoaded] = useState(detail === null);
  const [isSaving, setIsSaving] = useState(false);

  // Edit: fill the password field once, when the form opens
  useEffect(() => {
    if (detail === null) return;

    let ignore = false;
    async function loadPassword(id: string) {
      let next: string;
      if (withNewPassword) {
        // "Generate new": the old password is never decrypted for the webview
        next = await generatePassword(4);
      } else {
        // Edit: decrypt this one password, because the user pressed Edit
        next = await revealItemPassword(id);
      }
      if (!ignore) {
        setPassword(next);
        setIsPasswordLoaded(true);
      }
    }
    loadPassword(detail.id);

    return () => {
      ignore = true;
    };
  }, [detail, withNewPassword]);

  const isNew = detail === null;
  const canSave = fields.title.trim() !== "" && isPasswordLoaded && !isSaving;

  async function handleSubmit(event: SubmitEvent) {
    event.preventDefault();
    // Enter in a field submits too, even while Save is disabled
    if (!canSave) return;

    // Allow-list: every field named. The password is never trimmed,
    // a space can be part of it
    const input: VaultItemInput = {
      title: fields.title.trim(),
      username: fields.username.trim(),
      password,
      website: fields.website.trim(),
      notes: fields.notes,
      isFavorite: fields.isFavorite,
    };

    setIsSaving(true);
    try {
      if (detail === null) {
        const newId = await createVaultItem(input);
        onSaved(newId);
      } else {
        await updateVaultItem(detail.id, input);
        onSaved(detail.id);
      }
    } finally {
      setIsSaving(false);
    }
  }

  // maxLength: the same limits as Rust (commands/items.rs), which is the real rule.
  // Grid: the buttons come last in the DOM (Tab: title → fields → buttons)
  // but sit in the header's row, in the second column
  return (
    <form
      onSubmit={handleSubmit}
      className="grid grid-cols-[minmax(0,1fr)_auto] gap-x-4"
    >
      <InspectorHeader
        icon={
          <VaultIcon
            title={fields.title}
            website={fields.website}
            size="inspector"
          />
        }
        title={
          // pt-px: WebKit draws input text 0.5px higher than the view's <h1>
          <input
            type="text"
            aria-label="Title"
            value={fields.title}
            onChange={(e) => setFields({ ...fields, title: e.target.value })}
            placeholder="Title"
            maxLength={200}
            autoFocus
            className="field-inline h-7.5 pt-px text-title font-semibold"
          />
        }
        subtitle={isNew ? "New login" : "Login"}
      />
      <div className="col-span-2">
        {/* The reused/weak line stays while editing, so the rows don't jump */}
        {detail !== null && (
          <InspectorCallout detail={detail} onSelectItem={onSelectItem} />
        )}
        <div className="border-t border-border-inner">
          <LedgerRow label="Username">
            <input
              type="text"
              aria-label="Username"
              value={fields.username}
              onChange={(e) => setFields({ ...fields, username: e.target.value })}
              placeholder="name@email.com"
              maxLength={500}
              spellCheck={false}
              className="field-inline h-6.5 leading-6"
            />
          </LedgerRow>
          <LedgerRow label="Password">
            <PasswordField
              value={password}
              onChange={setPassword}
              startRevealed={withNewPassword}
            />
          </LedgerRow>
          <LedgerRow label="Website">
            <input
              type="text"
              aria-label="Website"
              value={fields.website}
              onChange={(e) => setFields({ ...fields, website: e.target.value })}
              placeholder="website.com"
              maxLength={2000}
              spellCheck={false}
              className="field-inline h-6.5 font-mono text-label leading-6"
            />
          </LedgerRow>
          <LedgerRow label="Notes">
            {/* As many rows as the note has lines, so it's as tall as in view mode */}
            <textarea
              rows={fields.notes.split("\n").length}
              aria-label="Notes"
              value={fields.notes}
              onChange={(e) => setFields({ ...fields, notes: e.target.value })}
              placeholder="Add a note"
              maxLength={10000}
              className="field-inline resize-none leading-6 text-ink-secondary"
            />
          </LedgerRow>
        </div>
      </div>
      {/* mb-6 like the header, so both centre on the same line */}
      <div className="col-start-2 row-start-1 mb-6 flex items-center gap-1.5 self-center">
        <FormActions
          isNew={isNew}
          canSave={canSave}
          isFavorite={fields.isFavorite}
          onToggleFavorite={() =>
            setFields({ ...fields, isFavorite: !fields.isFavorite })
          }
          onCancel={onCancel}
        />
      </div>
    </form>
  );
}

export default ItemForm;
