import type { ReactNode } from "react";
import {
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

type NavRailProps = {
  activeView: ActiveView;
  onSelectView: (view: ActiveView) => void;
  onNewItem: () => void;
  onLock: () => void;
  onOpenSettings: () => void;
  syncButton: ReactNode;
  hasAuditIssues: boolean;
};

const NAV_TABS: {
  id: ActiveView;
  label: string;
  shortcut: string;
  Icon: typeof CardsThreeIcon;
}[] = [
  { id: "all", label: "All Items", shortcut: "1", Icon: CardsThreeIcon },
  { id: "favorites", label: "Favorites", shortcut: "2", Icon: StarIcon },
  {
    id: "audit",
    label: "Security Audit",
    shortcut: "3",
    Icon: ShieldCheckIcon,
  },
  { id: "trash", label: "Trash", shortcut: "4", Icon: TrashIcon },
];

function NavRail({
  activeView,
  onSelectView,
  onNewItem,
  onLock,
  onOpenSettings,
  syncButton,
  hasAuditIssues,
}: NavRailProps) {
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
        {NAV_TABS.map(({ id, label, shortcut, Icon }) => {
          const isSelected = activeView === id;
          return (
            <NavRailItem
              key={id}
              icon={
                <Icon size={22} weight={isSelected ? "duotone" : "light"} />
              }
              isSelected={isSelected}
              label={`${label} (${formatShortcut(shortcut)})`}
              onClick={() => onSelectView(id)}
              hasAlert={id === "audit" && hasAuditIssues}
            />
          );
        })}
      </div>
      <div className="flex flex-col items-center gap-2">
        {syncButton}
        <NavRailItem
          variant="utility"
          icon={<LockIcon size={22} weight="light" />}
          label={`Lock Vault (${formatShortcut("L")})`}
          onClick={onLock}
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
