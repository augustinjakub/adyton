// What the backend stores (encrypted) for one item. Never sent to the frontend,
// so it lives with the mock and goes away with it (Rust: the record struct).
// Weak and reused aren't stored: they're computed from the passwords on every read
export type VaultRecord = {
  id: string;
  title: string;
  username: string;
  password: string;
  website: string;
  notes: string;
  isFavorite: boolean;
  createdAt: number;
  updatedAt: number;
  deletedAt: number | null;
};

const DAY = 24 * 60 * 60 * 1000;
const NOW = Date.now();

function item(
  id: string,
  title: string,
  username: string,
  password: string,
  website: string,
  notes = "",
  opts: { fav?: boolean; daysAgo?: number; deletedDaysAgo?: number } = {},
): VaultRecord {
  const days = opts.daysAgo ?? 5;
  return {
    id,
    title,
    username,
    password,
    website,
    notes,
    isFavorite: opts.fav ?? false,
    createdAt: NOW - days * 3 * DAY,
    updatedAt: NOW - days * DAY,
    deletedAt: opts.deletedDaysAgo ? NOW - opts.deletedDaysAgo * DAY : null,
  };
}

export const INITIAL_MOCK_VAULT: VaultRecord[] = [
  // --- Work & dev (strong, unique) ---
  item(
    "1",
    "NVIDIA SSO",
    "jhuang@nvidia.com",
    "Bw7$kR2#tensor!Lp9@qX4",
    "https://login.nvidia.com",
    "Hardware key required. Keynote decks live on the internal drive",
    { fav: true, daysAgo: 1 },
  ),
  item(
    "2",
    "GitHub",
    "jensen-huang",
    "gH3!vN8#cuda@mQ5$zT1",
    "https://github.com",
    "YubiKey 2FA. Still owns a fork of cuda-samples from 2007",
    { fav: true, daysAgo: 3 },
  ),
  item(
    "3",
    "Cloudflare",
    "jensen.huang.gpu@gmail.com",
    "cF6@xP9#wL2!kR7$nB4",
    "https://dash.cloudflare.com",
    "DNS for the leatherjacket.dev side project",
    { daysAgo: 6 },
  ),
  item(
    "4",
    "Claude",
    "jhuang@nvidia.com",
    "aN4#qW8!zH2@vK6$mS9",
    "https://claude.ai",
    "Max plan. Writes the keynote jokes, runs on our GPUs",
    { fav: true, daysAgo: 2 },
  ),
  item(
    "5",
    "PyTorch Forums",
    "jensenh",
    "pT9!rX3#mV7@kQ2$wL5",
    "https://discuss.pytorch.org",
    "",
    { daysAgo: 20 },
  ),

  // --- ML side accounts (strong, but the SAME password = reused) ---
  item(
    "6",
    "Hugging Face",
    "jensenh",
    "TheMoreYouBuy2024!", // reused
    "https://huggingface.co",
    "Hosts the leather-jacket-diffusion model",
    { daysAgo: 12 },
  ),

  item(
    "9",
    "Google Account",
    "jensen.huang.gpu@gmail.com",
    "gO5$kM8#pR2!xV6@nT3",
    "https://accounts.google.com",
    "Recovery email for everything",
    { fav: true, daysAgo: 4 },
  ),
  item(
    "10",
    "Apple ID",
    "jensen.huang@icloud.com",
    "iC7!wB3#zN9@qL5$hK2",
    "https://appleid.apple.com",
    "",
    { daysAgo: 9 },
  ),
  item(
    "11",
    "X",
    "@nvidia_jensen",
    "cuda1993", // weak (founding year)
    "https://x.com",
    "The comms team posts for me",
    { daysAgo: 22 },
  ),
  item(
    "12",
    "Tesla",
    "jensen.huang.gpu@gmail.com",
    "tS4@vR8#kM2!pX6$wN9",
    "https://www.tesla.com",
    "FSD runs on our chips. Mostly.",
    { daysAgo: 10 },
  ),
  item(
    "13",
    "United MileagePlus",
    "JH1963",
    "uA2#mP7!xK4@vR9$zL6",
    "https://www.united.com",
    "Taipei every quarter. Aisle seat",
    { daysAgo: 8 },
  ),

  // --- Streaming & food (weak AND reused) ---
  item(
    "14",
    "Netflix",
    "jensen.huang.gpu@gmail.com",
    "jacket123", // weak + reused
    "https://www.netflix.com",
    "Shared with the whole family",
    { daysAgo: 35 },
  ),
  item(
    "15",
    "Spotify",
    "jensen.huang.gpu@gmail.com",
    "jacket123", // weak + reused
    "https://accounts.spotify.com",
    "Keynote walk-on playlist",
    { daysAgo: 40 },
  ),
  item(
    "16",
    "Uber Eats",
    "jensen.huang.gpu@gmail.com",
    "jacket123", // weak + reused
    "https://www.ubereats.com",
    "",
    { daysAgo: 18 },
  ),

  item(
    "18",
    "TSMC Customer Portal",
    "jhuang@nvidia.com",
    "tW8$nQ3#kP7!vM2@xR5",
    "https://online.tsmc.com",
    "Wafer allocation. Call before changing orders",
    { daysAgo: 7 },
  ),

  item(
    "20",
    "Leather Jacket Tailor",
    "jensen.huang.gpu@gmail.com",
    "Moto-Black-x12",
    "https://jackets.example.com",
    "Same black jacket, twelve copies",
    { daysAgo: 50 },
  ),

  // --- Trash ---
  item(
    "22",
    "Intel Developer Zone",
    "jensen.huang.gpu@gmail.com",
    "123456", // weak + deleted
    "https://www.intel.com",
    "Why do I even have this",
    { daysAgo: 200, deletedDaysAgo: 3 },
  ),
  item(
    "23",
    "Oregon State Alumni",
    "jhuang@alumni.oregonstate.edu",
    "beavers84", // weak + deleted
    "https://osualum.com",
    "",
    { daysAgo: 300, deletedDaysAgo: 10 },
  ),
  item(
    "24",
    "Kubernetes Slack",
    "jensenh",
    "kS6#pV2!mX9@wQ4$rL7",
    "https://kubernetes.slack.com",
    "Left the channel",
    { daysAgo: 60, deletedDaysAgo: 1 },
  ),
  item(
    "25",
    "Tinder",
    "jensen.huang.gpu@gmail.com",
    "swiperight", // weak + deleted
    "https://tinder.com",
    "What have I done. -$600bn",
    { daysAgo: 45, deletedDaysAgo: 2 },
  ),
];
