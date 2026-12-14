import { useEffect, useRef, useState } from "react";
import type { Project } from "@/model";
import type { Geometry } from "@/engine";
import type { PixelCache } from "@/photo-sampling";
import { buildArtworkGeometry } from "./artwork-geometry";

export function useArtworkGeometry(project: Project) {
  const cache = useRef<
    Awaited<ReturnType<typeof buildArtworkGeometry>>["cache"]
  >(new Map());
  const pixels = useRef<PixelCache>(new Map());
  const [result, setResult] = useState<{
    project?: Project;
    geometry: Geometry[];
    error: string;
  }>({ geometry: [], error: "" });
  useEffect(() => {
    let cancelled = false;
    buildArtworkGeometry(project, cache.current, pixels.current)
      .then((next) => {
        if (cancelled) return;
        cache.current = next.cache;
        setResult({ project, geometry: next.geometry, error: "" });
      })
      .catch((e) => {
        if (!cancelled) setResult({ project, geometry: [], error: e.message });
      });
    return () => {
      cancelled = true;
    };
  }, [project]);
  return { ...result, pending: result.project !== project };
}
