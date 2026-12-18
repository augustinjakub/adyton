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
import useWorkspaceShortcuts from "../hooks/useWorkspaceShortcuts";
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
  useWorkspaceShortcuts({
    onOpenPalette: () => setIsPaletteOpen(true),
    onNewItem: handleNewItem,
    onOpenSettings: () => setIsSettingsOpen(true),
    onLock: handleLock,
    onEscape: handleCancel,
    onEdit: handleEditShortcut,
    onMove: handleMove,
    onSelectView: handleSelectView,
  });
  const hasAuditIssues = filterItemsForView(items, "audit").length > 0;

  const viewItems = filterItemsForView(items, activeView);
  const visibleItems = sortItemsForView(viewItems, activeView, sortBy);
  const selectedId = getSelectedId(selection);

  //* A new view starts with nothing selected; a detail loads only after a click
  function handleSelectView(view: ActiveView) {
    setActiveView(view);
    setSelection({ mode: "none" });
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

  // Trash items are read-only until restored
  function handleEditShortcut() {
    if (selection.mode === "view" && activeView !== "trash") {
      handleEdit(selection.id, false);
    }
  }

  // Never while editing (the changes would be lost)
  function handleMove(step: number) {
    if (selection.mode === "edit" || selection.mode === "new") return;
    let moveOrder = visibleItems;
    if (activeView === "audit") {
      // The order of the two Audit sections; an item listed in both counts once
      const reusedItems = visibleItems.filter((item) => item.isReused);
      const weakOnlyItems = visibleItems.filter(
        (item) => item.isWeak && !item.isReused,
      );
      moveOrder = [...reusedItems, ...weakOnlyItems];
    }
    const index = moveOrder.findIndex((item) => item.id === selectedId);
    const next = moveOrder[index + step];
    if (!next) return;
    setSelection({ mode: "view", id: next.id });
    // The row already exists, so it can be scrolled to before the re-render
    const row = document.querySelector(`[data-row-id="${next.id}"]`);
    if (row) row.scrollIntoView({ block: "nearest" });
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
    <div className="h-full grid grid-rows-[50px_1fr] grid-cols-[60px_260px_1fr] bg-surface-chrome animate-fade-in">
      <TitleBar
        onOpenPalette={() => setIsPaletteOpen(true)}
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
