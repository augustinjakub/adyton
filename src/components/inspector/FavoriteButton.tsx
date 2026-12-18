import { StarIcon } from "@phosphor-icons/react";

type FavoriteButtonProps = {
  isFavorite: boolean;
  onToggle: () => void;
};

// The star in the inspector header, the same in view and edit mode
function FavoriteButton({ isFavorite, onToggle }: FavoriteButtonProps) {
  return (
    <button
      type="button"
      onClick={onToggle}
      title="Favorite"
      aria-label="Favorite"
      aria-pressed={isFavorite}
      className={`icon-btn size-8 ${isFavorite ? "text-signal-warning-fill" : ""}`}
    >
      <StarIcon size={18} weight={isFavorite ? "fill" : "regular"} />
    </button>
  );
}

export default FavoriteButton;
