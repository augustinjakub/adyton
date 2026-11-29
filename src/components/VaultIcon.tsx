import { BRAND_ICONS } from "../utils/brandIcons";

type VaulIconProps = {
  title: string;
  website: string;
};

//? there will be only pre downloaded icons that come with the app, Loading icons from the web
//? during the app runing could leak what website the user has account on
function findBrandIcon(website: string) {
  try {
    const fullUrl = website.includes("://") ? website : `https://${website}`;
    const host = new URL(fullUrl).hostname;

    const baseDomain = host.split(".").slice(-2).join(".");
    return BRAND_ICONS[host] ?? BRAND_ICONS[baseDomain];
  } catch {
    return undefined;
  }
}

function getInitials(title: string) {
  const words = title.trim().split(/\s+/);
  const filterLetters = words.slice(0, 2).map((word) => word[0]);
  return filterLetters.join("").toUpperCase();
}

function VaultIcon({ title, website }: VaulIconProps) {
  const brandIcon = findBrandIcon(website);

  if (brandIcon) {
    return (
      <svg
        aria-hidden="true"
        viewBox="0 0 24 24"
        fill="currentColor"
        className="size-8 shrink-0 p-1"
      >
        <path d={brandIcon.path} />
      </svg>
    );
  }

  return (
    <div
      aria-hidden="true"
      className="flex size-8 shrink-0 items-center justify-center rounded-sharp bg-surface-subtle text-label font-medium text-ink-secondary"
    >
      {getInitials(title)}
    </div>
  );
}

export default VaultIcon;
