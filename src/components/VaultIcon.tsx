import { BRAND_ICONS } from "../utils/brandIcons";

type VaultIconProps = {
  title: string;
  website: string;
  size?: "list" | "inspector";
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
function VaultIcon({ title, website, size = "list" }: VaultIconProps) {
  const brandIcon = findBrandIcon(website);
  const isLarge = size === "inspector";

  if (brandIcon) {
    return (
      <svg
        aria-hidden="true"
        viewBox="0 0 24 24"
        fill="currentColor"
        className={`shrink-0 p-1 ${isLarge ? "size-10" : "size-8"}`}
      >
        <path d={brandIcon.path} />
      </svg>
    );
  }

  return (
    <div
      aria-hidden="true"
      className={`flex shrink-0 items-center justify-center bg-surface-subtle font-medium text-ink-secondary ${isLarge ? "size-10 rounded-tile text-ui" : "size-8 rounded-sharp text-label"}`}
    >
      {getInitials(title)}
    </div>
  );
}

export default VaultIcon;
