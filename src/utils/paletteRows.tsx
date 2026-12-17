import type { ReactNode } from "react";
import {
  CardsThreeIcon,
  GearSixIcon,
  LockIcon,
  PlusIcon,
  ShieldCheckIcon,
  StarIcon,
  TrashIcon,
} from "@phosphor-icons/react";
import type { ActiveView } from "../types/navigation";
import type { VaultItemSummary } from "../types/vault";
import VaultIcon from "../components/VaultIcon";
import { formatShortcut } from "./vaultHelpers";

// Items and actions become the same kind of row, so the palette has one list
export type PaletteRow = {
  label: string;
  detail?: string;
  shortcut?: string;
  icon: ReactNode;
  run: () => void;
};

type ActionHandlers = {
  onNewItem: () => void;
  onSelectView: (view: ActiveView) => void;
  onOpenSettings: () => void;
  onLock: () => void;
};

// How well an item matches: 0 = not at all, higher = shown first
function scoreItem(item: VaultItemSummary, query: string): number {
  const title = item.title.toLowerCase();
  if (title.startsWith(query)) return 3;
  if (title.includes(query)) return 2;
  if (item.username.toLowerCase().includes(query)) return 1;
  if (item.website.toLowerCase().includes(query)) return 1;
  return 0;
}

// Matching items, best first, Trash left out. The query is already trimmed and
// lowercased; an empty one finds nothing, so the vault list isn't repeated
export function getItemRows(
  items: VaultItemSummary[],
  query: string,
  onOpenItem: (id: string) => void,
): PaletteRow[] {
  if (query === "") return [];

  const matches = items.filter(
    (item) => item.deletedAt === null && scoreItem(item, query) > 0,
  );
  // filter made a new array, so sorting it in place is safe
  matches.sort((a, b) => {
    const scoreDifference = scoreItem(b, query) - scoreItem(a, query);
    if (scoreDifference !== 0) return scoreDifference;
    return a.title.localeCompare(b.title);
  });

  return matches.map((item) => ({
    label: item.title,
    detail: item.username,
    icon: (
      <VaultIcon title={item.title} website={item.website} size="palette" />
    ),
    run: () => onOpenItem(item.id),
  }));
}

// The actions whose name contains the query (all of them when it's empty)
export function getActionRows(
  query: string,
  { onNewItem, onSelectView, onOpenSettings, onLock }: ActionHandlers,
): PaletteRow[] {
  const actions = [
    {
      label: "New item",
      shortcut: formatShortcut("N"),
      icon: <PlusIcon size={15} />,
      run: onNewItem,
    },
    {
      label: "All Items",
      shortcut: formatShortcut("1"),
      icon: <CardsThreeIcon size={15} />,
      run: () => onSelectView("all"),
    },
    {
      label: "Favorites",
      shortcut: formatShortcut("2"),
      icon: <StarIcon size={15} />,
      run: () => onSelectView("favorites"),
    },
    {
      label: "Security Audit",
      shortcut: formatShortcut("3"),
      icon: <ShieldCheckIcon size={15} />,
      run: () => onSelectView("audit"),
    },
    {
      label: "Trash",
      shortcut: formatShortcut("4"),
      icon: <TrashIcon size={15} />,
      run: () => onSelectView("trash"),
    },
    {
      label: "Settings",
      shortcut: formatShortcut(","),
      icon: <GearSixIcon size={15} />,
      run: onOpenSettings,
    },
    {
      label: "Lock vault",
      shortcut: formatShortcut("L"),
      icon: <LockIcon size={15} />,
      run: onLock,
    },
  ];
  return actions.filter((action) => action.label.toLowerCase().includes(query));
}
