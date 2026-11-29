import type { VaultItemSummary } from "../types/vault";
import VaultRow from "./VaultRow";

type AuditSectionProps = {
  title: string;
  items: VaultItemSummary[];
  selectedId: string | null;
  onSelect: (id: string) => void;
};

function AuditSection({
  title,
  items,
  selectedId,
  onSelect,
}: AuditSectionProps) {
  if (items.length === 0) return null;

  return (
    <section className="mb-4">
      <header className="flex justify-between px-2 pb-1 text-label text-ink-muted">
        <h3>{title}</h3>
        <span className="tabular-nums">{items.length}</span>
      </header>
      {items.map((item) => (
        <VaultRow
          key={item.id}
          item={item}
          isSelected={item.id === selectedId}
          hasWarning={true}
          onSelect={() => onSelect(item.id)}
        />
      ))}
    </section>
  );
}

export default AuditSection;
