import { useEffect, useState } from 'react';
import {
  ChessBookManifestEntry,
  validateChessBooksManifest,
} from '../types/books';

export type BookCoverMap = Record<string, ChessBookManifestEntry>;

let cachedManifest: BookCoverMap | null = null;
let inflightPromise: Promise<BookCoverMap> | null = null;

function loadManifestOnce(): Promise<BookCoverMap> {
  if (cachedManifest) return Promise.resolve(cachedManifest);
  if (inflightPromise) return inflightPromise;

  inflightPromise = fetch('/data/chess-books.json')
    .then(async (res) => {
      if (!res.ok) return {};
      const json: unknown = await res.json();
      const validated = validateChessBooksManifest(json);
      if (!validated.valid) return {};
      const map: BookCoverMap = {};
      for (const entry of validated.items) {
        map[entry.slug] = entry;
        map[entry.id] = entry;
      }
      cachedManifest = map;
      return map;
    })
    .catch(() => ({}))
    .finally(() => {
      inflightPromise = null;
    });

  return inflightPromise;
}

/**
 * Loads /data/chess-books.json once per session with module-level caching so
 * opening the library or reader modal never causes repeated manifest requests.
 */
export function useBookCovers(): BookCoverMap {
  const [covers, setCovers] = useState<BookCoverMap>(() => cachedManifest ?? {});

  useEffect(() => {
    if (cachedManifest) return;
    let active = true;
    void loadManifestOnce().then((map) => {
      if (active) setCovers(map);
    });
    return () => {
      active = false;
    };
  }, []);

  return covers;
}
