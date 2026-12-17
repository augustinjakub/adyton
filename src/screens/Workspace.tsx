import { useState } from "react";
import TitleBar from "../components/TitleBar";
import NavRail from "../components/NavRail";
import VaultList from "../components/VaultList";
import ItemInspector from "../components/inspector/ItemInspector";
import SettingsDialog from "../components/SettingsDialog";
import SyncConflictDialog from "../components/SyncConflictDialog";
import SyncButton from "../components/SyncButton";
import CommandPalette from "../components/CommandPalette";
import type {
  ActiveView,
  VaultSelection,
  VaultSortBy,
} from "../types/navigation";
import useVault from "../hooks/useVault";
import useSettings from "../hooks/useSettings";
import useIdleLock from "../hooks/useIdleLock";
import useSync from "../hooks/useSync";
import useCommandPaletteShortcut from "../hooks/useCommandPaletteShortcut";
import { lockVault } from "../services/vaultService";
import {
  filterItemsForView,
  getSelectedId,
  sortItemsForView,
} from "../utils/vaultHelpers";

type WorkspaceProps = {
  onLocked: () => void;
};

function Workspace({ onLocked }: WorkspaceProps) {
  const [activeView, setActiveView] = useState<ActiveView>("all");
  const [selection, setSelection] = useState<VaultSelection>({
    mode: "none",
  });
  const [sortBy, setSortBy] = useState<VaultSortBy>("title");
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [isPaletteOpen, setIsPaletteOpen] = useState(false);

  const { items, refresh } = useVault();
  const { settings, changeSettings, reloadSettings } = useSettings();
  const sync = useSync(() => setIsSettingsOpen(true), handleVaultDownloaded);

  useIdleLock(onLocked);
  useCommandPaletteShortcut(handleOpenPalette);
  const hasAuditIssues = filterItemsForView(items, "audit").length > 0;

  const viewItems = filterItemsForView(items, activeView);
  const visibleItems = sortItemsForView(viewItems, activeView, sortBy);
  const selectedId = getSelectedId(selection);

  //* details load only after a click
  function handleSelectView(view: ActiveView) {
    setActiveView(view);
    setSelection({ mode: "none" });
  }

  // One dialog at a time, so one Esc never has to close two
  function handleOpenPalette() {
    if (isSettingsOpen || sync.isConflict) return;
    setIsPaletteOpen(true);
  }

  // Search finds items from every view, so show them where they're always listed
  function handleOpenFromPalette(id: string) {
    setActiveView("all");
    setSelection({ mode: "view", id });
  }

  // Rust wipes the key first; only then the lock screen
  async function handleLock() {
    await lockVault();
    onLocked();
  }

  function handleSelectedItem(id: string) {
    setSelection({ mode: "view", id });
  }

  function handleNewItem() {
    setActiveView("all");
    setSelection({ mode: "new" });
  }

  function handleEdit(id: string, withNewPassword: boolean) {
    setSelection({ mode: "edit", id, withNewPassword });
  }

  function handleItemRemoved() {
    setSelection({ mode: "none" });
    refresh();
  }

  function handleCancel() {
    if (selection.mode === "edit") {
      setSelection({ mode: "view", id: selection.id });
    } else {
      setSelection({ mode: "none" });
    }
  }

  // A sync replaced vault.db: the selected item may be gone, the settings changed
  function handleVaultDownloaded() {
    setSelection({ mode: "none" });
    refresh();
    reloadSettings();
  }

  // Show the saved item
  function handleSaved(id: string) {
    setSelection({ mode: "view", id });
    refresh();
  }

  return (
    <div className="h-full grid grid-rows-[50px_1fr] grid-cols-[60px_260px_1fr] animate-fade-in motion-reduce:animate-none">
      <TitleBar
        onOpenPalette={handleOpenPalette}
        palette={
          isPaletteOpen ? (
            <CommandPalette
              items={items}
              onOpenItem={handleOpenFromPalette}
              onNewItem={handleNewItem}
              onSelectView={handleSelectView}
              onOpenSettings={() => setIsSettingsOpen(true)}
              onLock={handleLock}
              onClose={() => setIsPaletteOpen(false)}
            />
          ) : null
        }
      />
      <NavRail
        activeView={activeView}
        onSelectView={handleSelectView}
        onLock={handleLock}
        hasAuditIssues={hasAuditIssues}
        onNewItem={handleNewItem}
        onOpenSettings={() => setIsSettingsOpen(true)}
        syncButton={
          <SyncButton
            isSyncing={sync.isSyncing}
            isSpinning={sync.isSpinning}
            message={sync.message}
            onSync={sync.startSync}
            onTurnFinished={sync.finishTurn}
          />
        }
      />
      <VaultList
        activeView={activeView}
        items={visibleItems}
        selectedId={selectedId}
        onSelect={handleSelectedItem}
        sortBy={sortBy}
        onSortChange={setSortBy}
      />
      <ItemInspector
        selection={selection}
        onItemsChanged={refresh}
        onItemRemoved={handleItemRemoved}
        onSelectItem={handleSelectedItem}
        onEdit={handleEdit}
        onCancel={handleCancel}
        onSaved={handleSaved}
      />
      {/* Opens only once both are loaded, so it appears complete, without a jump */}
      {isSettingsOpen &&
        settings !== null &&
        sync.syncSettings !== "loading" && (
          <SettingsDialog
            settings={settings}
            onChange={changeSettings}
            syncSettings={sync.syncSettings}
            onSyncSettingsChange={sync.setSyncSettings}
            onClose={() => setIsSettingsOpen(false)}
          />
        )}
      {sync.isConflict && (
        <SyncConflictDialog
          onKeep={sync.resolveConflict}
          onCancel={sync.cancelConflict}
        />
      )}
    </div>
  );
}

export default Workspace;
