import { useCallback, useEffect, useRef, useState } from "react";
import { errorMessage, t, type Message } from "@/i18n";
import type { Project } from "@/model";
import {
  AutosaveConflict,
  loadAutosave,
  saveLocal,
  validateProject,
} from "@/storage";

type SaveIssue =
  | { kind: "restore"; reason: Message; original?: Project }
  | { kind: "conflict" }
  | { kind: "write" };

// A page can disappear before a pending IndexedDB request gets its callback.
// Keep only metadata in this tab, never duplicate image payloads in Web Storage.
const draftKey = "dotfield-pending-edit";

function checkpoint(project: Project, saved: Project, revision: number) {
  const assets = [];
  for (const { data, ...asset } of project.assets) {
    if (!saved.assets.some((a) => a.id === asset.id && a.data === data)) return;
    assets.push(asset);
  }
  try {
    sessionStorage.setItem(
      draftKey,
      JSON.stringify({ revision, project: { ...project, assets } }),
    );
  } catch {
    // Storage may be blocked. The unsaved-changes prompt still protects exit.
  }
}

async function recoverDraft(saved: Project, revision: number) {
  try {
    const value = sessionStorage.getItem(draftKey);
    if (!value) return;
    sessionStorage.removeItem(draftKey);
    const draft = JSON.parse(value);
    if (draft.revision !== revision) return;
    const project: Project = draft.project;
    for (const asset of project.assets) {
      const source = saved.assets.find((a) => a.id === asset.id);
      if (!source) return;
      asset.data = source.data;
    }
    return await validateProject(project);
  } catch {
    // An unusable tab checkpoint must never invalidate the persisted project.
    return;
  }
}

export function useAutosave(project: Project, restore: (p: Project) => void) {
  const saved = useRef(project);
  const revision = useRef(0);
  const pending = useRef<Project | null>(null);
  const writing = useRef(false);
  const paused = useRef(false);
  const timer = useRef<number | undefined>(undefined);
  const [ready, setReady] = useState(false);
  const [issue, setIssue] = useState<SaveIssue | null>(null);
  const [status, setStatus] = useState("Restoring…");

  // One writer owns the revision. Edits during a write replace only the queued
  // snapshot, never the in-flight snapshot or another tab's revision.
  const flush = useCallback(async () => {
    window.clearTimeout(timer.current);
    timer.current = undefined;
    if (paused.current || writing.current || !pending.current) return;
    writing.current = true;
    try {
      while (pending.current && timer.current === undefined) {
        const snapshot: Project = pending.current;
        revision.current = await saveLocal(snapshot, revision.current);
        saved.current = snapshot;
        if (pending.current === snapshot) {
          pending.current = null;
          setStatus("Saved on this device");
        }
      }
    } catch (error) {
      paused.current = true;
      const conflict = error instanceof AutosaveConflict;
      setIssue({ kind: conflict ? "conflict" : "write" });
      setStatus(conflict ? "Autosave paused" : "Autosave failed");
    } finally {
      writing.current = false;
    }
  }, []);

  useEffect(() => {
    let live = true;
    async function load() {
      let original: Project | undefined;
      try {
        const snapshot = await loadAutosave(saved.current);
        if (!live) return;
        revision.current = snapshot.revision;
        original = snapshot.project;
        const valid = await validateProject(original);
        const draft = await recoverDraft(valid, snapshot.revision);
        if (!live) return;
        saved.current = valid;
        restore(draft ?? valid);
        if (draft) {
          pending.current = draft;
          setStatus("Saving…");
          void flush();
        } else {
          setStatus("Saved on this device");
        }
      } catch (error) {
        if (!live) return;
        paused.current = true;
        setIssue({ kind: "restore", reason: errorMessage(error), original });
        setStatus("Autosave paused");
      }
      setReady(true);
    }
    void load();
    return () => {
      live = false;
    };
  }, [restore, flush]);

  const changed = useCallback(
    (project: Project, editing: boolean) => {
      pending.current = project;
      if (paused.current) return;
      setStatus("Saving…");
      window.clearTimeout(timer.current);
      if (editing) {
        timer.current = window.setTimeout(flush, 300);
      } else {
        void flush();
      }
    },
    [flush],
  );

  useEffect(() => {
    function leaving(event: BeforeUnloadEvent) {
      if (!pending.current) return;
      void flush();
      event.preventDefault();
      event.returnValue = true;
    }
    function visibilityChanged() {
      if (document.hidden) void flush();
    }
    function pageHidden(event: PageTransitionEvent) {
      if (!event.persisted && pending.current && !paused.current) {
        checkpoint(pending.current, saved.current, revision.current);
      }
      void flush();
    }
    window.addEventListener("beforeunload", leaving);
    window.addEventListener("pagehide", pageHidden);
    document.addEventListener("visibilitychange", visibilityChanged);
    return () => {
      window.clearTimeout(timer.current);
      window.removeEventListener("beforeunload", leaving);
      window.removeEventListener("pagehide", pageHidden);
      document.removeEventListener("visibilitychange", visibilityChanged);
    };
  }, [flush]);

  function reload() {
    if (
      pending.current &&
      !window.confirm(
        t("Discard unsaved changes in this tab and reload the saved project?"),
      )
    )
      return;
    pending.current = null;
    window.location.reload();
  }

  function resume() {
    if (issue?.kind === "restore") {
      if (
        issue.original === undefined ||
        !window.confirm(
          t(
            "Replace the unreadable autosave with this project? This cannot be undone.",
          ),
        )
      )
        return;
      pending.current = project;
    } else if (issue?.kind !== "write") {
      return;
    }
    paused.current = false;
    setIssue(null);
    setStatus("Saving…");
    void flush();
  }

  return { ready, status, issue, changed, flush, reload, resume };
}
