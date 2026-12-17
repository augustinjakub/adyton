import type { KeyboardEvent, MouseEvent } from "react";
import { XIcon } from "@phosphor-icons/react";
import type { AppSettings, SyncSettings } from "../types/vault";
import SegmentedControl from "./SegmentedControl";
import MasterPasswordSection from "./MasterPasswordSection";
import SyncSection from "./SyncSection";

type SettingsDialogProps = {
  settings: AppSettings;
  onChange: (settings: AppSettings) => void;
  syncSettings: SyncSettings | null | "failed";
  onSyncSettingsChange: (syncSettings: SyncSettings | null) => void;
  onClose: () => void;
};

const AUTO_LOCK_OPTIONS = [
  { label: "1 min", value: "1" },
  { label: "3 min", value: "3" },
  { label: "5 min", value: "5" },
  { label: "10 min", value: "10" },
  { label: "Never", value: "0" },
];

const CLIPBOARD_OPTIONS = [
  { label: "15 s", value: "15" },
  { label: "30 s", value: "30" },
  { label: "60 s", value: "60" },
  { label: "90 s", value: "90" },
];

function SettingsDialog({
  settings,
  onChange,
  syncSettings,
  onSyncSettingsChange,
  onClose,
}: SettingsDialogProps) {
  function handleScrimClick(event: MouseEvent) {
    if (event.target === event.currentTarget) onClose();
  }

  // Esc from any focused control inside bubbles up to here
  function handleKeyDown(event: KeyboardEvent) {
    if (event.key === "Escape") onClose();
  }

  return (
    <div
      onClick={handleScrimClick}
      onKeyDown={handleKeyDown}
      className="fixed inset-0 z-50 flex items-center justify-center bg-scrim"
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="settings-title"
        className="w-104 rounded-sharp border border-border-hairline bg-surface-elevated shadow-overlay"
      >
        <header className="flex items-center justify-between border-b border-border-inner px-5 py-3.5">
          <h2 id="settings-title" className="text-title font-semibold">
            Settings
          </h2>
          <button
            type="button"
            autoFocus
            onClick={onClose}
            title="Close"
            aria-label="Close settings"
            className="icon-btn size-7"
          >
            <XIcon size={16} />
          </button>
        </header>

        <div className="divide-y divide-border-inner px-5">
          <section className="py-4">
            <h3 className="font-medium">Auto-lock</h3>
            <p className="mt-0.5 mb-3 text-label text-ink-secondary">
              Lock the vault after this long without activity.
            </p>
            <SegmentedControl
              label="Auto-lock"
              options={AUTO_LOCK_OPTIONS}
              value={String(settings.autoLockMinutes)}
              onChange={(value) =>
                onChange({ ...settings, autoLockMinutes: Number(value) })
              }
            />
          </section>
          <section className="py-4">
            <h3 className="font-medium">Clear clipboard</h3>
            <p className="mt-0.5 mb-3 text-label text-ink-secondary">
              Copied passwords and usernames are removed after this time.
            </p>
            <SegmentedControl
              label="Clear clipboard"
              options={CLIPBOARD_OPTIONS}
              value={String(settings.clipboardClearSeconds)}
              onChange={(value) =>
                onChange({ ...settings, clipboardClearSeconds: Number(value) })
              }
            />
          </section>
          <section className="py-4">
            <MasterPasswordSection />
          </section>
          <section className="py-4">
            <SyncSection
              syncSettings={syncSettings}
              onChange={onSyncSettingsChange}
            />
          </section>
        </div>
      </div>
    </div>
  );
}

export default SettingsDialog;
