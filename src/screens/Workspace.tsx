import { useState } from "react";
import TitleBar from "../components/TitleBar";
import NavRail from "../components/NavRail";
import VaultList from "../components/VaultList";
import ItemInspector from "../components/inspector/ItemInspector";
import type { ActiveView, VaultSortBy } from "../types/navigation";
import useVault from "../hooks/useVault";
import { filterItemsForView, sortItemsForView } from "../utils/vaultHelpers";

type WorkspaceProps = {
  onLocked: () => void;
};

function Workspace({ onLocked }: WorkspaceProps) {
  const [activeView, setActiveView] = useState<ActiveView>("all");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [sortBy, setSortBy] = useState<VaultSortBy>("title");

  const { items, refresh } = useVault();
  const hasAuditIssues = filterItemsForView(items, "audit").length > 0;

  const viewItems = filterItemsForView(items, activeView);
  const visibleItems = sortItemsForView(viewItems, activeView, sortBy);

  //* details load only after a click
  function handleSelectView(view: ActiveView) {
    setActiveView(view);
    setSelectedId(null);
  }

  function handleItemRemoved(){
    setSelectedId(null)
    refresh()
  }

  return (
    <div className="h-full grid grid-rows-[50px_1fr] grid-cols-[60px_260px_1fr] animate-fade-in motion-reduce:animate-none">
      <TitleBar />
      <NavRail
        activeView={activeView}
        onSelectView={handleSelectView}
        onLock={onLocked}
        hasAuditIssues={hasAuditIssues}
      />
      <VaultList
        activeView={activeView}
        items={visibleItems}
        selectedId={selectedId}
        onSelect={setSelectedId}
        sortBy={sortBy}
        onSortChange={setSortBy}
      />
      <ItemInspector
        selectedId={selectedId}
        onItemsChanged={refresh}
        onItemRemoved={handleItemRemoved}
        onSelectItem={setSelectedId}
      />
    </div>
  );
}

export default Workspace;
