import {
  ArrowsClockwiseIcon,
  CardsThreeIcon,
  GearSixIcon,
  PlusIcon,
  ShieldCheckIcon,
  StarIcon,
  TrashIcon,
  LockIcon,
} from "@phosphor-icons/react";
import type { ActiveView } from "../types/navigation";
import { formatShortcut } from "../utils/vaultHelpers";
import NavRailItem from "./NavRailItem";
import { lockVault } from "../services/vaultService";

type NavRailProps = {
  activeView: ActiveView;
  onSelectView: (view: ActiveView) => void;
  onNewItem: () => void;
  onLock: () => void;
  onOpenSettings: () => void;
  hasAuditIssues: boolean;
};

const NAV_TABS: {
  id: ActiveView;
  label: string;
  Icon: typeof CardsThreeIcon;
}[] = [
  { id: "all", label: "All Items", Icon: CardsThreeIcon },
  { id: "favorites", label: "Favorites", Icon: StarIcon },
  { id: "audit", label: "Security Audit", Icon: ShieldCheckIcon },
  { id: "trash", label: "Trash", Icon: TrashIcon },
];

function NavRail({
  activeView,
  onSelectView,
  onNewItem,
  onLock,
  onOpenSettings,
  hasAuditIssues,
}: NavRailProps) {
  async function handleLock() {
    await lockVault();
    onLock();
  }

  return (
    <nav
      data-tauri-drag-region
      className="flex flex-col h-full items-center justify-between bg-surface-chrome py-3"
    >
      <div className="flex flex-col items-center gap-2">
        <NavRailItem
          variant="add"
          icon={<PlusIcon size={15} weight="regular" />}
          label={`New Item (${formatShortcut("N")})`}
          onClick={onNewItem}
        />
        <div className="mt-1 h-px w-4 bg-border-hairline" />
        {NAV_TABS.map(({ id, label, Icon }) => {
          const isSelected = activeView === id;
          return (
            <NavRailItem
              key={id}
              icon={
                <Icon size={22} weight={isSelected ? "duotone" : "light"} />
              }
              isSelected={isSelected}
              label={label}
              onClick={() => onSelectView(id)}
              hasAlert={id === "audit" && hasAuditIssues}
            />
          );
        })}
      </div>
      <div className="flex flex-col items-center gap-2">
        <NavRailItem
          variant="utility"
          icon={<ArrowsClockwiseIcon size={22} weight="light" />}
          label="Sync Vault"
          onClick={() => {}}
        />
        <NavRailItem
          variant="utility"
          icon={<LockIcon size={22} weight="light" />}
          label={`Lock Vault (${formatShortcut("L")})`}
          onClick={handleLock}
        />
        <NavRailItem
          variant="utility"
          icon={<GearSixIcon size={22} weight="light" />}
          label={`Settings (${formatShortcut(",")})`}
          onClick={onOpenSettings}
        />
      </div>
    </nav>
  );
}

export default NavRail;
