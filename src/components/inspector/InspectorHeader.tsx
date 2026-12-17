import type { ReactNode } from "react";

type InspectorHeaderProps = {
  icon: ReactNode;
  title: ReactNode;
  subtitle: string;
  actions?: ReactNode; // ItemForm leaves it out and places its buttons itself
};

function InspectorHeader({
  icon,
  title,
  subtitle,
  actions,
}: InspectorHeaderProps) {
  return (
    <header className="mb-6 flex items-center gap-4">
      {icon}
      <div className="min-w-0 flex-1">
        <div className="h-7">{title}</div>
        <p className="text-label text-ink-muted">{subtitle}</p>
      </div>
      {actions !== undefined && (
        <div className="flex shrink-0 items-center gap-1.5">{actions}</div>
      )}
    </header>
  );
}

export default InspectorHeader;
