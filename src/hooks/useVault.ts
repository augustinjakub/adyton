import { useEffect, useState } from "react";
import { getVaultSummaries } from "../services/vaultService";
import type { VaultItemSummary } from "../types/vault";

function useVault() {
  const [items, setItems] = useState<VaultItemSummary[]>([]);

  useEffect(() => {
    let ignore = false;
    async function loadItems() {
      const summaries = await getVaultSummaries();
      if (!ignore) setItems(summaries);
    }
    loadItems();

    return () => {
      ignore = true;
    };
  }, []);

  async function refresh() {
    const summaries = await getVaultSummaries();
    setItems(summaries);
  }

  return { items, refresh };
}

export default useVault;
