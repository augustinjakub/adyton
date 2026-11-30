import { useState } from "react";
import TitleBar from "../components/TitleBar";
import NavRail from "../components/NavRail";
import VaultList from "../components/VaultList";
import ItemInspector from "../components/inspector/ItemInspector";
import type {
  ActiveView,
  VaultSelection,
  VaultSortBy,
} from "../types/navigation";
import useVault from "../hooks/useVault";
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

  const { items, refresh } = useVault();
  const hasAuditIssues = filterItemsForView(items, "audit").length > 0;

  const viewItems = filterItemsForView(items, activeView);
  const visibleItems = sortItemsForView(viewItems, activeView, sortBy);
  const selectedId = getSelectedId(selection);

  //* details load only after a click
  function handleSelectView(view: ActiveView) {
    setActiveView(view);
    setSelection({ mode: "none" });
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

  // Show the saved item
  function handleSaved(id: string) {
    setSelection({ mode: "view", id });
    refresh();
  }

  return (
    <div className="h-full grid grid-rows-[50px_1fr] grid-cols-[60px_260px_1fr] animate-fade-in motion-reduce:animate-none">
      <TitleBar />
      <NavRail
        activeView={activeView}
        onSelectView={handleSelectView}
        onLock={onLocked}
        hasAuditIssues={hasAuditIssues}
        onNewItem={handleNewItem}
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
    </div>
  );
}

export default Workspace;
