import { BRAND_ICONS } from "../utils/brandIcons";

type VaultIconProps = {
  title: string;
  website: string;
  size?: "palette" | "list" | "inspector";
};

const BRAND_SIZES = {
  palette: "size-5 p-0.5",
  list: "size-8 p-1",
  inspector: "size-10 p-1",
};

const INITIALS_SIZES = {
  palette: "size-5 rounded-micro text-micro",
  list: "size-8 rounded-sharp text-label",
  inspector: "size-10 rounded-tile text-ui",
};

//? Icons ship with the app: fetching them from the web would tell a server
//? which sites the user has accounts on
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
  // Array.from splits into characters, so an emoji isn't cut in half
  const firstLetters = words.slice(0, 2).map((word) => Array.from(word)[0]);
  return firstLetters.join("").toUpperCase();
}

function VaultIcon({ title, website, size = "list" }: VaultIconProps) {
  const brandIcon = findBrandIcon(website);

  if (brandIcon) {
    return (
      <svg
        aria-hidden="true"
        viewBox="0 0 24 24"
        fill="currentColor"
        className={`shrink-0 ${BRAND_SIZES[size]}`}
      >
        <path d={brandIcon.path} />
      </svg>
    );
  }

  return (
    <div
      aria-hidden="true"
      className={`flex shrink-0 items-center justify-center bg-surface-subtle font-medium text-ink-secondary ${INITIALS_SIZES[size]}`}
    >
      {getInitials(title)}
    </div>
  );
}

export default VaultIcon;
