import { useEffect, useState } from "react";

export function useMediaQuery(query: string) {
  const [matches, setMatches] = useState(() => matchMedia(query).matches);
  useEffect(() => {
    const media = matchMedia(query);
    const update = () => setMatches(media.matches);
    media.addEventListener("change", update);
    // A resize during startup can happen before the listener is attached.
    update();
    return () => media.removeEventListener("change", update);
  }, [query]);
  return matches;
}
