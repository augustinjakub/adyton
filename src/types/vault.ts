export type VaultItemSummary = {
  id: string;
  title: string;
  username: string;
  website: string;
  isFavorite: boolean;
  isReused: boolean;
  isWeak: boolean;
  updatedAt: number;
  deletedAt: number | null;
};

export type ReusedSibling = {
  id: string;
  title: string;
};

export type VaultRecord = VaultItemSummary & {
  password: string;
  notes: string;
  createdAt: number;
};

export type StrengthSummary = {
  score: 1 | 2 | 3 | 4;
  label: "Weak" | "Fair" | "Good" | "Strong";
};

export type VaultItemDetail = VaultItemSummary & {
  notes: string;
  createdAt: number;
  strength: StrengthSummary | null; // null = the item has no password
  reusedWith: ReusedSibling[];
};

export type VaultItemInput = {
  title: string;
  username: string;
  password: string;
  website: string;
  notes: string;
  isFavorite: boolean;
};
