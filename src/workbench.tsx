import { PatternThumbnail } from "@/components/editor/pattern-glyph";
import { SourceComparison } from "@/components/editor/source-comparison";
import { ArtboardRulers } from "@/components/editor/artboard-rulers";
import { CircleDot, Columns2, PenLine } from "lucide-react";
import { useArtworkGeometry } from "@/components/editor/use-artwork-geometry";
import { useAutosave } from "@/components/editor/use-autosave";
import { CanvasPositionHandle } from "@/components/editor/canvas-position-handle";
import { CanvasController } from "@/components/editor/canvas-controller";
import { RowDeleteReveal } from "@/components/editor/row-delete-reveal";
import { SelectionList } from "@/components/editor/selection-list";
import { ToggleGroupItem } from "@/components/ui/toggle-group";
import { CanvasInspector } from "@/components/editor/canvas-inspector";
import { LayerInspector } from "@/components/editor/layer-inspector";
import { FieldInspector } from "@/components/editor/field-inspector";
import {
  t,
  useLocale,
  localizedName,
  hasLegacyPresetName,
  errorMessage,
  type Message,
} from "@/i18n";
import React, { useState, useRef, useEffect, useCallback } from "react";

import {
  ChevronLeft,
  Image as ImageIcon,
  Pencil,
  PanelLeftClose,
  PanelLeftOpen,
  PanelRightClose,
  PanelRightOpen,
  ArrowDown,
  ArrowUp,
  Copy,
  Dice5,
  Download,
  Eye,
  EyeOff,
  Grid2X2,
  ImagePlus,
  Layers,
  Maximize,
  Minus,
  MousePointer2,
  Plus,
  Settings2,
  Sparkles,
  Undo2,
  Redo2,
  X,
  Move,
} from "lucide-react";
import {
  type Project,
  type Layer,
  type PictureLayer,
  pictureLayer,
  fitPicture,
  validPictureTransform,
  photoHalftoneLayer,
  dotLayer,
  type Field,
  type FieldKind,
  blank,
  layer,
  field,
  preset,
  uid,
  labels,
  localController,
  gridNames,
} from "@/model";
import { clamp } from "@/engine";
import { rollRandomLayer } from "@/pattern-generation";
import { paint, exportSvg, exportPng, download } from "@/render";
import { readPicture, readAsset, cropAsset } from "@/assets";
import {
  checkAssetBudget,
  MAX_PROJECT_BYTES,
  projectFile,
  removeUnusedPictures,
  validateProject,
} from "@/storage";

import { FileMenu, LanguageMenu } from "@/components/editor/navigation";
import { ThemeMenu } from "@/components/editor/theme-menu";
import { useMediaQuery } from "@/components/editor/use-media-query";
import {
  fieldIcons,
  EditContext,
  ToolButton,
} from "@/components/editor/controls";
import { PictureInspector } from "@/components/editor/picture-inspector";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Separator } from "@/components/ui/separator";
import { Badge } from "@/components/ui/badge";
import { EditorNotice, type Notice } from "@/components/editor/notice";
import {
  replacementScale,
  type ReplacementSizing,
  resizeHandles,
  resizePicture,
  resizeCursor,
  type ResizeHandle,
} from "@/picture-transform";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  NativeSelect,
  NativeSelectOption,
} from "@/components/ui/native-select";

const ArtworkDialog = React.lazy(
  () => import("./components/editor/artwork-dialog"),
);

const PatternDialog = React.lazy(
  () => import("./components/editor/pattern-dialog"),
);

type CanvasTool =
  | "select"
  | "pan"
  | {
      layerId: string;
      field: Field;
      started: boolean;
    };

export function Workbench() {
  const locale = useLocale();
  useEffect(() => {
    document.documentElement.lang = locale;
  }, [locale]);
  const compact = useMediaQuery("(max-width: 1100px)");
  const diceInMenu = useMediaQuery(
    "(max-width: 380px), (min-width: 560px) and (max-width: 650px) and (max-height: 560px)",
  );
  const [leftOpen, setLeftOpen] = useState(true),
    [rightOpen, setRightOpen] = useState(true);
  const [compactPanel, setCompactPanel] = useState<
    "layers" | "inspector" | null
  >(null);
  const [inspectorTab, setInspectorTab] = useState<"selection" | "canvas">(
    "selection",
  );
  const showLayers = compact ? compactPanel === "layers" : leftOpen;
  const showInspector = compact ? compactPanel === "inspector" : rightOpen;
  function openCompactPanel(next: typeof compactPanel) {
    setCompactPanel(next);
    requestAnimationFrame(() => {
      const destination =
        next === "layers"
          ? '#layers-panel:not([hidden]) :is(.row-select[aria-checked="true"], select:not(:disabled))'
          : next === "inspector"
            ? '#inspector-panel:not([hidden]) [role="tab"][aria-selected="true"]'
            : "#artwork";
      document.querySelector<HTMLElement>(destination)?.focus();
    });
  }
  function returnToPanelSwitcher(e: React.KeyboardEvent<HTMLElement>) {
    if (
      !compact ||
      e.key !== "Escape" ||
      e.defaultPrevented ||
      !e.currentTarget.contains(e.target as Node)
    )
      return;
    e.preventDefault();
    setCompactPanel(null);
    document
      .querySelector<HTMLElement>(
        `.panel-switcher [aria-controls="${e.currentTarget.id}"]`,
      )
      ?.focus();
  }
  const revealInspector = () => {
    setInspectorTab("selection");
    if (compact) openCompactPanel("inspector");
    else setRightOpen(true);
  };
  const toggleLayers = () =>
    compact
      ? openCompactPanel(showLayers ? null : "layers")
      : setLeftOpen((v) => !v);
  const toggleInspector = () =>
    compact
      ? openCompactPanel(showInspector ? null : "inspector")
      : setRightOpen((v) => !v);

  const [project, setProject] = useState<Project>(() => preset(0)),
    projectRef = useRef(project);
  const [selected, setSelected] = useState(project.layers[0]?.id || ""),
    [fieldId, setFieldId] = useState<string | null>(null);
  const restore = useCallback((valid: Project) => {
    projectRef.current = valid;
    setProject(valid);
    setSelected(valid.layers[0]?.id || "");
  }, []);
  const {
    ready,
    status: saveStatus,
    issue,
    changed,
    flush,
    reload,
    resume,
  } = useAutosave(project, restore);
  const [notice, setNotice] = useState<
      (Notice & { artboard?: boolean }) | null
    >(null),
    [modal, setModal] = useState<"presets" | "export" | "pattern" | null>(null),
    [busy, setBusy] = useState(false);
  // Only an uninterrupted run may replace a pattern without confirmation.
  const lastRoll = useRef<Layer | null>(null);
  const randomLayer = project.layers.find(
    (l): l is Layer => l.kind === "dots" && l.randomLayer === true,
  );
  useEffect(() => {
    const prior = lastRoll.current;
    if (
      prior &&
      (selected !== prior.id ||
        (prior !== randomLayer &&
          JSON.stringify(prior) !== JSON.stringify(randomLayer)))
    ) {
      lastRoll.current = null;
    }
  }, [randomLayer, selected]);
  const layerNameInput = useRef<HTMLInputElement>(null);
  const dialogOpener = useRef<HTMLElement | null>(null);
  const openDialog = (
    which: NonNullable<typeof modal>,
    opener: HTMLElement,
  ) => {
    dialogOpener.current = opener;
    setModal(which);
  };
  const [zoom, setZoom] = useState(1),
    [pan, setPan] = useState({ x: 0, y: 0 }),
    [viewport, setViewport] = useState({ width: 800, height: 800 }),
    [tool, setTool] = useState<CanvasTool>("select");
  const [compareField, setCompareField] = useState<string | null>(null);
  const [pngScale, setPngScale] = useState(1),
    [historyVersion, setHistoryVersion] = useState(0),
    [ms, setMs] = useState(0),
    [renderError, setRenderError] = useState("");
  const undoStack = useRef<Project[]>([]),
    redoStack = useRef<Project[]>([]),
    transaction = useRef<Project | null>(null),
    canvas = useRef<HTMLCanvasElement>(null),
    stage = useRef<HTMLDivElement>(null),
    workspace = useRef<HTMLDivElement>(null),
    assetInput = useRef<HTMLInputElement>(null),
    projectInput = useRef<HTMLInputElement>(null),
    pictureInput = useRef<HTMLInputElement>(null),
    newPhotoInput = useRef<HTMLInputElement>(null),
    pictureReplace = useRef<{
      layerId: string;
      sizing: ReplacementSizing;
    } | null>(null);
  const updateProject = useCallback(
    (next: Project) => {
      projectRef.current = next;
      setProject(next);
      changed(next, transaction.current !== null);
    },
    [changed],
  );
  const begin = () => {
    if (!transaction.current) transaction.current = projectRef.current;
  };
  const end = () => {
    if (transaction.current && transaction.current !== projectRef.current) {
      undoStack.current.push(transaction.current);
      undoStack.current = undoStack.current.slice(-60);
      redoStack.current = [];
      setHistoryVersion((v) => v + 1);
    }
    transaction.current = null;
    void flush();
  };
  const cancelEdit = useCallback(() => {
    const previous = transaction.current;
    transaction.current = null;
    if (previous && previous !== projectRef.current) {
      updateProject(previous);
    }
  }, [updateProject]);
  const apply = useCallback(
    (mutate: (p: Project) => void) => {
      const before = projectRef.current,
        next: Project = {
          ...structuredClone({ ...before, assets: [] }),
          // Image payloads are immutable strings. Clone mutable metadata only,
          // so dragging a full-resolution picture does not copy/stringify MBs.
          assets: before.assets.map((a) => ({
            ...a,
            ...(a.crop ? { crop: { ...a.crop } } : {}),
          })),
        };
      mutate(next);
      for (const layer of next.layers) {
        if (layer.kind === "image" && !validPictureTransform(layer)) {
          setNotice({
            kind: "error",
            key: "Image transform is out of range. Adjust the size or position.",
          });
          return;
        }
      }
      const samePayloads =
        before.assets.length === next.assets.length &&
        before.assets.every((a, i) => a.data === next.assets[i].data);
      const metadata = (p: Project) => ({
        ...p,
        assets: p.assets.map(({ data, ...a }) => a),
      });
      if (
        samePayloads &&
        JSON.stringify(metadata(before)) === JSON.stringify(metadata(next))
      )
        return;
      if (!transaction.current) {
        undoStack.current.push(before);
        undoStack.current = undoStack.current.slice(-60);
        redoStack.current = [];
        setHistoryVersion((v) => v + 1);
      }
      updateProject(next);
    },
    [updateProject],
  );
  const resetWorkspace = () => {
    setZoom(1);
    setPan({ x: 0, y: 0 });
    setTool("select");
    setCompareField(null);
    setInspectorTab("selection");
    setFieldId(null);
  };
  const replace = (next: Project) => {
    apply((p) => {
      lastRoll.current = null;
      delete p.customName;
      Object.assign(p, next);
    });
    resetWorkspace();
    setSelected(next.layers[0]?.id || "");
  };
  const undo = () => {
    lastRoll.current = null;
    setNotice((message) => (message?.artboard ? null : message));
    end();
    const prev = undoStack.current.pop();
    if (prev) {
      redoStack.current.push(projectRef.current);
      updateProject(prev);
      setHistoryVersion((v) => v + 1);
    }
  };
  const redo = () => {
    lastRoll.current = null;
    setNotice((message) => (message?.artboard ? null : message));
    end();
    const next = redoStack.current.pop();
    if (next) {
      undoStack.current.push(projectRef.current);
      updateProject(next);
      setHistoryVersion((v) => v + 1);
    }
  };
  const notify = (key: string, values?: Message["values"]) =>
    setNotice({ key, values, kind: "success" });
  const reportFailure = (message: Message) =>
    setNotice({ ...message, kind: "error" });
  useEffect(() => {
    if (modal) setNotice(null);
  }, [modal]);
  const current =
    project.layers.find((l) => l.id === selected) || project.layers[0];
  const active = current?.kind === "dots" ? current : undefined;
  const activePicture = current?.kind === "image" ? current : undefined;
  const pictureAsset = project.assets.find(
    (a) => a.id === activePicture?.assetId,
  );
  const setPicture = (patch: Partial<PictureLayer>) => {
    if (activePicture)
      apply((p) =>
        Object.assign(
          p.layers.find((l) => l.id === activePicture.id)!,
          patch,
        ),
      );
  };
  const activeField = active?.fields.find((f) => f.id === fieldId);
  const placement =
    typeof tool === "object" && tool.layerId === active?.id ? tool : undefined;
  const canvasField = placement?.field ?? activeField;
  useEffect(() => {
    setTool((previous) => (typeof previous === "object" ? "select" : previous));
  }, [current?.id, fieldId, modal, project]);
  function fieldName(f: Field) {
    if (!localController(f) || !active) return t(labels[f.kind]);
    const peers = active.fields.filter(
      (other) => other.kind === f.kind && localController(other),
    );
    return t(f.kind === "point" ? "Point {number}" : "Line {number}", {
      number: peers.findIndex((other) => other.id === f.id) + 1,
    });
  }
  const fields = active?.fields ?? [];
  const fieldStack = [
    ...fields.filter(localController).reverse(),
    ...fields.filter((f) => !localController(f)).reverse(),
  ];
  function fieldSummary(f: Field, base: boolean) {
    const control = localController(f);
    const strength = Math.round(f.strength * 100) + "%";
    if (control) {
      const target = t(
        control.target === "size" ? "Dot size" : "Pattern rotation",
      );
      return f.strength === 1 ? target : target + " · " + strength;
    }
    const blendLabels = {
      replace: "Replace",
      add: "Add",
      multiply: "Multiply",
      max: "Maximum",
      min: "Minimum",
    };
    const label =
      f.line?.target === "rotation"
        ? "Pattern rotation"
        : base
          ? "Base field"
          : blendLabels[f.blend];
    return t(label) + " · " + strength;
  }
  const availablePhotoFields = active?.fields.filter(
    (f) =>
      f.kind === "photo" &&
      project.layers.some(
        (l) => l.kind === "image" && l.id === f.photo?.pictureId,
      ),
  );
  const photoField =
    activeField?.kind === "photo"
      ? activeField
      : (availablePhotoFields?.find((f) => f.id === compareField) ??
        availablePhotoFields?.find((f) => f.enabled));
  const compareSource = project.layers.find(
    (l): l is PictureLayer =>
      l.kind === "image" && l.id === photoField?.photo?.pictureId,
  );
  const compareAsset = project.assets.find(
    (a) => a.id === compareSource?.assetId,
  );
  const comparing =
    !!photoField &&
    compareField === photoField.id &&
    !!compareSource &&
    !!compareAsset;

  const asset = project.assets.find((a) => a.id === active?.assetId);
  const setLayer = (patch: Partial<Layer>) => {
    if (active) apply((p) => Object.assign(dotLayer(p, active!.id), patch));
  };
  const setField = (patch: Partial<Field>) => {
    if (activeField)
      apply((p) =>
        Object.assign(
          dotLayer(p, active!.id).fields.find((f) => f.id === activeField.id)!,
          patch,
        ),
      );
  };
  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(null), 6500);
    return () => clearTimeout(timer);
  }, [notice]);
  React.useLayoutEffect(() => {
    const el = workspace.current;
    if (!el) return;
    setViewport({ width: el.clientWidth, height: el.clientHeight });
    const obs = new ResizeObserver(([entry]) =>
      setViewport({
        width: entry.contentRect.width,
        height: entry.contentRect.height,
      }),
    );
    obs.observe(el);
    return () => obs.disconnect();
  }, [ready]);
  useEffect(() => {
    const listener = (e: KeyboardEvent) => {
      if (modal || e.defaultPrevented) return;
      const target = e.target as HTMLElement;
      if (["INPUT", "SELECT", "TEXTAREA"].includes(target.tagName)) return;
      if (e.key === "Escape" && typeof tool === "object") {
        setTool("select");
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z") {
        e.preventDefault();
        e.shiftKey ? redo() : undo();
      }
    };
    window.addEventListener("keydown", listener);
    return () => window.removeEventListener("keydown", listener);
  }, [historyVersion, modal, tool]);
  const previewProject = React.useMemo(() => {
    if (!placement?.started) return project;
    return {
      ...project,
      layers: project.layers.map((l) =>
        l.kind === "dots" && l.id === placement.layerId
          ? { ...l, fields: [...l.fields, placement.field] }
          : l,
      ),
    };
  }, [project, placement]);
  const geometryResult = useArtworkGeometry(previewProject);
  const count = geometryResult.geometry.reduce(
    (n, g) => n + g.points.length,
    0,
  );
  const fit = Math.min(
      (viewport.width - (compact ? 32 : 72)) / project.width,
      (viewport.height - (compact ? 100 : 120)) / project.height,
      1,
    ),
    displayScale = Math.max(0.03, fit) * zoom;
  const displayWidth = project.width * displayScale,
    displayHeight = project.height * displayScale;
  useEffect(() => {
    let cancelled = false;
    if (!ready || geometryResult.pending) return;
    const timer = requestAnimationFrame(() => {
      (async () => {
        const start = performance.now(),
          off = document.createElement("canvas"),
          ratio = Math.min(window.devicePixelRatio || 1, 2),
          scale = Math.min(
            1,
            2000 / Math.max(displayWidth * ratio, displayHeight * ratio),
          );
        try {
          await paint(
            off,
            previewProject,
            geometryResult.geometry,
            Math.max(1, Math.round(displayWidth * ratio * scale)),
            Math.max(1, Math.round(displayHeight * ratio * scale)),
          );
          if (!cancelled && canvas.current) {
            const c = canvas.current;
            c.width = off.width;
            c.height = off.height;
            c.getContext("2d")!.drawImage(off, 0, 0);
            setMs(performance.now() - start);
            setRenderError("");
          }
        } catch (e) {
          if (!cancelled) setRenderError((e as Error).message);
        }
      })();
    });
    return () => {
      cancelled = true;
      cancelAnimationFrame(timer);
    };
  }, [
    ready,
    previewProject,
    geometryResult.geometry,
    geometryResult.pending,
    displayWidth,
    displayHeight,
  ]);
  function applyPreset(i: number) {
    const p = preset(i);
    apply((draft) => {
      Object.assign(draft, p, {
        name: hasLegacyPresetName(draft) ? p.name : draft.name,
      });
    });
    setSelected(p.layers[0].id);
    setModal(null);
    resetWorkspace();
  }
  const randomLabel = randomLayer
    ? t("Reroll pattern in “{name}”", { name: localizedName(randomLayer) })
    : t("Add random pattern layer");
  const randomDisabled =
    busy || !ready || (!randomLayer && project.layers.length >= 8);

  function commitRoll() {
    setModal(null);
    try {
      const candidate = rollRandomLayer(
        project,
        randomLayer,
        crypto.getRandomValues(new Uint32Array(1))[0],
      );
      end();
      apply((draft) => {
        if (randomLayer) {
          const index = draft.layers.findIndex((l) => l.id === randomLayer.id);
          draft.layers[index] = candidate;
        } else draft.layers.push(candidate);
      });
      lastRoll.current = candidate;
      setSelected(candidate.id);
      setFieldId(null);
      setInspectorTab("selection");
      setTool("select");
      setCompareField(null);
      if (compact) setCompactPanel(null);
      setNotice({
        kind: "success",
        artboard: true,
        key: randomLayer
          ? "Updated random layer “{name}”"
          : "Added random layer “{name}”",
        values: { name: localizedName(candidate) },
      });
    } catch (error) {
      reportFailure(errorMessage(error));
    }
  }
  function requestRoll(opener: HTMLElement) {
    if (randomDisabled) return;
    if (randomLayer && (selected !== randomLayer.id || !lastRoll.current)) {
      openDialog("pattern", opener);
    } else commitRoll();
  }

  const addLayer = () => {
    if (project.layers.length >= 8) return;
    const l = layer();
    l.name = "Layer " + (project.layers.length + 1);
    apply((p) => p.layers.push(l));
    setSelected(l.id);
    setFieldId(null);
    revealInspector();
  };

  const duplicateLayer = () => {
    if (!current || project.layers.length >= 8) return;
    const l = structuredClone(current);
    l.id = uid();
    l.name = current.customName
      ? t("{name} copy", { name: current.name })
      : current.name + " copy";
    l.name = l.name.slice(0, 299);
    if (l.kind === "dots") {
      delete l.randomLayer;
      delete l.randomSequence;
      l.fields.forEach((f) => (f.id = uid()));
    }
    apply((p) =>
      p.layers.splice(p.layers.findIndex((x) => x.id === current.id) + 1, 0, l),
    );
    setSelected(l.id);
    setFieldId(null);
  };
  const deleteLayer = (id: string) => {
    apply((p) => {
      p.layers = p.layers.filter((layer) => layer.id !== id);
      removeUnusedPictures(p);
    });
    if (current?.id === id) setFieldId(null);
  };
  const reorderLayer = (id: string, delta: number) =>
    apply((p) => {
      const i = p.layers.findIndex((l) => l.id === id),
        j = i + delta;
      if (j >= 0 && j < p.layers.length)
        [p.layers[i], p.layers[j]] = [p.layers[j], p.layers[i]];
    });
  const addField = (kind: FieldKind) => {
    if (!active || active.fields.length >= 8) return;
    const f = field(kind);
    if (kind === "line" || kind === "point") {
      setTool({ layerId: active.id, field: f, started: false });
      if (compact) setCompactPanel(null);
      return;
    }
    if (f.photo)
      f.photo.pictureId =
        project.layers.find((l) => l.kind === "image")?.id ?? "";
    if (active.fields.length && kind !== "photo") {
      f.blend = "multiply";
      f.strength = 0.5;
    }
    apply((p) => dotLayer(p, active!.id).fields.push(f));
    setFieldId(f.id);
    revealInspector();
  };
  const placeController = (f: Field) => {
    if (!placement || !active || active.fields.length >= 8) return;
    apply((p) => dotLayer(p, active.id).fields.push(f));
    setFieldId(f.id);
    setTool("select");
    revealInspector();
  };
  const deleteField = (id: string) => {
    if (!active) return;
    apply((p) => {
      const layer = dotLayer(p, active.id);
      layer.fields = layer.fields.filter((f) => f.id !== id);
    });
    if (fieldId === id) setFieldId(null);
  };
  const reorderField = (id: string, delta: number) =>
    apply((p) => {
      const fs = dotLayer(p, active!.id).fields;
      const i = fs.findIndex((f) => f.id === id);
      const peers = fs.filter(
        (f) => !!localController(f) === !!localController(fs[i]),
      );
      const neighbor = peers[peers.indexOf(fs[i]) + delta];
      if (neighbor) {
        const j = fs.indexOf(neighbor);
        [fs[i], fs[j]] = [fs[j], fs[i]];
      }
    });
  const loadPattern = async (file: File) => {
    if (!active) return;
    const layerId = active.id;
    setBusy(true);
    try {
      const a = await readAsset(file);
      apply((p) => {
        const l = p.layers.find((l) => l.id === layerId);
        if (l?.kind !== "dots")
          throw Error("The pattern layer no longer exists.");
        p.assets.push(a);
        checkAssetBudget(p.assets);
        l.assetId = a.id;
        l.shape = "custom";
      });
      notify("Imported {name} · Uses the layer color", { name: a.name });
    } catch (e) {
      reportFailure(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };
  async function newFromPhoto(file: File) {
    setBusy(true);
    try {
      const asset = await readPicture(file);
      const next: Project = blank();
      const scale = Math.min(1, 4096 / Math.max(asset.width, asset.height));
      next.width = Math.max(64, Math.round(asset.width * scale));
      next.height = Math.max(64, Math.round(asset.height * scale));
      next.name = (file.name.replace(/\.[^.]+$/, "") || file.name).slice(
        0,
        100,
      );
      next.customName = true;
      const source = pictureLayer(asset, next);
      source.visible = false;
      const dots = photoHalftoneLayer(source);
      dots.spacing = Math.max(
        4,
        Math.round(Math.max(next.width, next.height) / 120),
      );
      dots.max = dots.spacing;
      next.assets = [asset];
      checkAssetBudget(next.assets);
      next.layers = [source, dots];
      replace(next);
      setSelected(dots.id);
      setFieldId(dots.fields[0].id);
      revealInspector();
    } catch (e) {
      reportFailure(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }
  const loadPicture = async (file: File) => {
    const replacement = pictureReplace.current;
    pictureReplace.current = null;
    setBusy(true);
    try {
      const a = await readPicture(file),
        p = projectRef.current;
      if (!replacement && p.layers.length >= 8)
        throw Error("A project can contain up to 8 layers.");
      const l = pictureLayer(a, p);
      apply((next) => {
        next.assets.push(a);
        if (replacement) {
          const old = next.layers.find((l) => l.id === replacement.layerId);
          if (old?.kind !== "image")
            throw Error("The image layer to replace no longer exists.");
          const previous = next.assets.find((a) => a.id === old.assetId)!;
          Object.assign(
            old,
            replacementScale(old, previous, a, replacement.sizing),
          );
          old.assetId = a.id;
          removeUnusedPictures(next);
        } else next.layers.push(l);
        checkAssetBudget(next.assets);
      });
      setSelected(replacement?.layerId ?? l.id);
      setFieldId(null);
      revealInspector();
      notify(
        replacement
          ? "Replaced image layer · Original color and transparency"
          : "Added image layer · Original color and transparency",
      );
    } catch (e) {
      reportFailure(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };
  const crop = async () => {
    if (!asset) return;
    setBusy(true);
    try {
      const cropped = await cropAsset(asset);
      apply((p) => {
        const index = p.assets.findIndex((a) => a.id === asset.id);
        p.assets[index] = cropped;
      });
      notify(
        "Transparent padding trimmed. All layers using this asset were updated.",
      );
    } catch (e) {
      reportFailure(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };
  const saveFile = () => {
    try {
      download(projectFile(project), project.name + ".halftone.json");
    } catch (error) {
      reportFailure(errorMessage(error));
    }
  };
  const openProject = async (file: File) => {
    setBusy(true);
    try {
      if (file.size > MAX_PROJECT_BYTES)
        throw Error("Project files must be smaller than 64 MB.");
      const next = await validateProject(JSON.parse(await file.text()));
      replace(next);
      notify("Project opened");
    } catch (e) {
      reportFailure(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };
  const exportFile = async (format: "svg" | "png") => {
    setBusy(true);
    try {
      if (geometryResult.error) throw Error(geometryResult.error);
      if (format === "svg")
        download(
          new Blob([await exportSvg(project, geometryResult.geometry)], {
            type: "image/svg+xml",
          }),
          project.name + ".svg",
        );
      else
        download(
          await exportPng(project, geometryResult.geometry, pngScale),
          project.name + ".png",
        );
      notify("Exported {format}", { format: format.toUpperCase() });
    } catch (e) {
      reportFailure(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };
  const startResize = (
    e: React.PointerEvent<HTMLButtonElement>,
    handle: ResizeHandle,
  ) => {
    if (
      !activePicture ||
      activePicture.locked ||
      !pictureAsset ||
      tool !== "select" ||
      e.button !== 0
    )
      return;
    e.preventDefault();
    e.stopPropagation();
    begin();
    const el = e.currentTarget,
      initial = activePicture,
      asset = pictureAsset,
      start = { x: e.clientX, y: e.clientY },
      viewScale = displayScale;
    el.setPointerCapture(e.pointerId);
    const move = (ev: PointerEvent) =>
      apply((p) => {
        const l = p.layers.find((l) => l.id === initial.id);
        if (l?.kind === "image")
          Object.assign(
            l,
            resizePicture(
              initial,
              asset,
              handle,
              (ev.clientX - start.x) / viewScale,
              (ev.clientY - start.y) / viewScale,
              ev.shiftKey,
            ),
          );
      });
    const cleanup = () => {
      el.removeEventListener("pointermove", move);
      el.removeEventListener("pointerup", finish);
      el.removeEventListener("pointercancel", cancel);
      el.removeEventListener("lostpointercapture", finish);
      window.removeEventListener("keydown", key);
    };
    const finish = () => {
      cleanup();
      end();
    };
    const cancel = () => {
      cleanup();
      cancelEdit();
      if (el.hasPointerCapture(e.pointerId))
        el.releasePointerCapture(e.pointerId);
    };
    const key = (ev: KeyboardEvent) => {
      if (ev.key === "Escape") {
        ev.preventDefault();
        cancel();
      }
    };
    el.addEventListener("pointermove", move);
    el.addEventListener("pointerup", finish);
    el.addEventListener("pointercancel", cancel);
    el.addEventListener("lostpointercapture", finish);
    window.addEventListener("keydown", key);
  };
  const pointerStart = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!e.isPrimary || (e.button !== 0 && e.button !== 1)) return;
    if (e.button === 0 && (e.target as HTMLElement).closest("button")) return;
    const el = e.currentTarget;
    if (
      e.button === 0 &&
      tool === "select" &&
      activePicture?.visible &&
      !activePicture.locked &&
      pictureAsset &&
      stage.current?.contains(e.target as Node)
    ) {
      const rect = stage.current!.getBoundingClientRect(),
        px = (e.clientX - rect.left) / displayScale,
        py = (e.clientY - rect.top) / displayScale;
      const angle = (activePicture.rotation * Math.PI) / 180,
        dx = px - activePicture.x,
        dy = py - activePicture.y;
      const localX = dx * Math.cos(angle) + dy * Math.sin(angle),
        localY = -dx * Math.sin(angle) + dy * Math.cos(angle);
      if (
        Math.abs(localX) <= (pictureAsset.width * activePicture.scaleX) / 2 &&
        Math.abs(localY) <= (pictureAsset.height * activePicture.scaleY) / 2
      ) {
        e.preventDefault();
        begin();
        el.setPointerCapture(e.pointerId);
        const initial = activePicture,
          start = { x: e.clientX, y: e.clientY };
        const move = (ev: PointerEvent) =>
          apply((p) => {
            const l = p.layers.find((l) => l.id === initial.id);
            if (l?.kind === "image") {
              l.x = clamp(
                initial.x + (ev.clientX - start.x) / displayScale,
                -1000000,
                1000000,
              );
              l.y = clamp(
                initial.y + (ev.clientY - start.y) / displayScale,
                -1000000,
                1000000,
              );
            }
          });
        const up = () => {
          end();
          el.removeEventListener("pointermove", move);
          el.removeEventListener("pointerup", up);
          el.removeEventListener("pointercancel", up);
        };
        el.addEventListener("pointermove", move);
        el.addEventListener("pointerup", up);
        el.addEventListener("pointercancel", up);
        return;
      }
    }
    if (tool === "pan" || e.button === 1) {
      e.preventDefault();
      el.setPointerCapture(e.pointerId);
      const start = { x: e.clientX, y: e.clientY },
        initial = pan;
      const move = (ev: PointerEvent) =>
          setPan({
            x: initial.x + ev.clientX - start.x,
            y: initial.y + ev.clientY - start.y,
          }),
        up = () => {
          el.removeEventListener("pointermove", move);
          el.removeEventListener("pointerup", up);
          el.removeEventListener("pointercancel", up);
        };
      el.addEventListener("pointermove", move);
      el.addEventListener("pointerup", up);
      el.addEventListener("pointercancel", up);
    }
  };
  if (!ready) {
    return (
      <div className="loading-overlay" role="status">
        {t("Restoring your workspace…")}
      </div>
    );
  }
  return (
    <EditContext.Provider value={{ begin, end }}>
      <div
        className="app"
        style={{ "--artwork-paper": project.background } as React.CSSProperties}
      >
        <a className="skip-link" href="#artwork">
          {t("Skip to artwork")}
        </a>
        <header className="topbar">
          <div className="document-tools">
            <div className="brand">
              <div className="brand-mark" aria-hidden="true">
                {Array.from({ length: 9 }, (_, i) => (
                  <i key={i} />
                ))}
              </div>
              <span>DotField</span>
            </div>

            <div className="project-title">
              <Input
                aria-label={t("Project name")}
                value={localizedName(project)}
                onFocus={begin}
                onBlur={end}
                maxLength={100}
                onChange={(e) =>
                  apply((p) => {
                    p.name = e.target.value;
                    p.customName = true;
                  })
                }
              />
              <span className="local-label" data-status={saveStatus}>
                <span className="status-dot" />
                {t(saveStatus)}
              </span>
            </div>
          </div>
          <div className="header-actions">
            <FileMenu
              onNew={() => replace(blank())}
              onOpen={() => projectInput.current?.click()}
              onSave={saveFile}
              randomCommand={
                diceInMenu
                  ? {
                      label: randomLabel,
                      disabled: randomDisabled,
                      run: requestRoll,
                    }
                  : undefined
              }
            />
            <Button
              variant="ghost"
              className="new-photo-button"
              title={t("New from photo")}
              aria-label={t("New from photo")}
              disabled={busy || !ready}
              onClick={() => newPhotoInput.current?.click()}
            >
              <ImagePlus size={15} />
              <span className="full-label">{t("New from photo")}</span>
              <span className="short-label" aria-hidden="true">
                {t("Photo")}
              </span>
            </Button>
            <Button
              variant="ghost"
              className="preset-command"
              onClick={(event) => openDialog("presets", event.currentTarget)}
            >
              <Grid2X2 size={15} />
              {t("Presets")}
            </Button>
            <Button
              variant="default"
              className="export-command"
              onClick={(event) => openDialog("export", event.currentTarget)}
            >
              <Download size={15} />
              {t("Export")}
            </Button>
          </div>
          <div className="workspace-tools">
            <div className="history-tools">
              {!diceInMenu && (
                <Button
                  variant="ghost"
                  size="icon"
                  title={randomLabel}
                  aria-label={randomLabel}
                  disabled={randomDisabled}
                  onClick={(e) => requestRoll(e.currentTarget)}
                >
                  <Dice5 size={17} />
                </Button>
              )}
              <ToolButton
                title={t("Undo")}
                onClick={undo}
                disabled={!undoStack.current.length}
              >
                <Undo2 size={17} />
              </ToolButton>
              <ToolButton
                title={t("Redo")}
                onClick={redo}
                disabled={!redoStack.current.length}
              >
                <Redo2 size={17} />
              </ToolButton>
            </div>
            <div className="toolbar-preferences">
              <ThemeMenu />
              <LanguageMenu />
            </div>
          </div>
        </header>
        {issue && (
          <div className="autosave-warning">
            <span role="alert">
              {issue.kind === "restore"
                ? t("Could not restore autosave: {reason}", {
                    reason: issue.reason,
                  })
                : issue.kind === "conflict"
                  ? t(
                      "Another tab saved a newer version. Autosave is paused here.",
                    )
                  : t(
                      "Local storage is unavailable. Use Save project to download a backup.",
                    )}
            </span>
            {issue.kind === "restore" && issue.original !== undefined ? (
              <>
                <Button
                  variant="outline"
                  onClick={() => {
                    download(
                      new Blob([JSON.stringify(issue.original)], {
                        type: "application/json",
                      }),
                      "autosave-recovery.halftone.json",
                    );
                  }}
                >
                  {t("Download original")}
                </Button>
                <Button variant="outline" onClick={resume}>
                  {t("Replace autosave…")}
                </Button>
              </>
            ) : (
              <Button variant="outline" onClick={saveFile}>
                {t("Save a copy")}
              </Button>
            )}
            <Button
              variant="outline"
              onClick={issue.kind === "write" ? resume : reload}
            >
              {t(issue.kind === "conflict" ? "Reload saved version" : "Retry")}
            </Button>
          </div>
        )}
        <div
          className={`main-layout ${showLayers ? "with-layers" : ""} ${showInspector ? "with-inspector" : ""}`}
        >
          {!compact && (
            <Button
              variant="ghost"
              size="icon"
              className="panel-toggle panel-toggle-left"
              title={t(showLayers ? "Hide layers panel" : "Show layers panel")}
              aria-label={t("Layers panel")}
              aria-expanded={showLayers}
              aria-controls="layers-panel"
              onClick={toggleLayers}
            >
              {showLayers ? (
                <PanelLeftClose size={18} />
              ) : (
                <PanelLeftOpen size={18} />
              )}
            </Button>
          )}
          <aside
            id="layers-panel"
            onKeyDown={returnToPanelSwitcher}
            aria-label={t("Layers and fields")}
            className="left-panel"
            hidden={!showLayers}
          >
            <div className="section-heading layers-heading">
              <h2>{t("Layers")}</h2>
              <NativeSelect
                className="add-layer-select"
                aria-label={t("Add layer")}
                value=""
                disabled={busy || project.layers.length >= 8}
                onChange={(e) => {
                  if (e.target.value === "image") {
                    pictureReplace.current = null;
                    pictureInput.current?.click();
                  } else if (e.target.value === "pattern") {
                    requestRoll(e.currentTarget);
                  } else addLayer();
                }}
              >
                <NativeSelectOption value="" disabled>
                  {t("＋ Add layer")}
                </NativeSelectOption>
                <NativeSelectOption value="dots">
                  {t("Halftone layer")}
                </NativeSelectOption>
                <NativeSelectOption value="pattern" disabled={randomDisabled}>
                  {randomLabel}
                </NativeSelectOption>
                <NativeSelectOption value="image">
                  {t("Image layer")}
                </NativeSelectOption>
              </NativeSelect>
            </div>
            <SelectionList
              className="layer-stack"
              label={t("Layers")}
              value={current?.id ?? ""}
              onSelect={(id) => {
                setSelected(id);
                setFieldId(null);
                setInspectorTab("selection");
              }}
            >
              {[...project.layers].reverse().map((l, reverseIndex) => (
                <div
                  key={l.id}
                  className={
                    "layer-card " + (current?.id === l.id ? "selected" : "")
                  }
                >
                  <RowDeleteReveal
                    deleteLabel={t("Delete layer {number}, {name}", {
                      number: reverseIndex + 1,
                      name: localizedName(l),
                    })}
                    actionsLabel={t("Actions for {name}", {
                      name: localizedName(l),
                    })}
                    onDelete={() => deleteLayer(l.id)}
                  >
                    <ToggleGroupItem
                      value={l.id}
                      data-row-id={l.id}
                      className="row-select h-auto whitespace-normal data-[state=on]:bg-transparent"
                      aria-label={t("Select layer {name}", {
                        name: localizedName(l),
                      })}
                    >
                      <div
                        className={
                          "layer-thumb" +
                          (project.transparent ? " checker" : "")
                        }
                        style={
                          {
                            "--ink": l.kind === "dots" ? l.color : undefined,
                          } as React.CSSProperties
                        }
                      >
                        {l.kind === "image" ? (
                          <img
                            alt=""
                            src={
                              project.assets.find((a) => a.id === l.assetId)
                                ?.data
                            }
                          />
                        ) : l.shape === "custom" ? (
                          <div className="dot-pattern" />
                        ) : (
                          <PatternThumbnail shape={l.shape} />
                        )}
                      </div>
                      <div className="layer-info">
                        <strong>{localizedName(l)}</strong>
                        <span>
                          {l.kind === "dots" &&
                            l.randomLayer &&
                            t("Random layer") + " · "}
                          {l.kind === "image"
                            ? t("Image") +
                              " · " +
                              (l.locked ? t("Locked") + " · " : "") +
                              (!l.visible
                                ? t("Hidden · Excluded from export")
                                : l.exportEnabled
                                  ? t("Include in export")
                                  : t("Preview only"))
                            : t(
                                l.fields.length === 1
                                  ? "{count} field · {grid}"
                                  : "{count} fields · {grid}",
                                {
                                  count: l.fields.length,
                                  grid: t(gridNames[l.grid]),
                                },
                              )}
                        </span>
                      </div>
                    </ToggleGroupItem>
                  </RowDeleteReveal>
                  <ToolButton
                    title={t(
                      l.visible
                        ? "Hide layer {number}, {name}"
                        : "Show layer {number}, {name}",
                      { number: reverseIndex + 1, name: localizedName(l) },
                    )}
                    onClick={() =>
                      apply((p) => {
                        p.layers.find((a) => a.id === l.id)!.visible =
                          !l.visible;
                      })
                    }
                  >
                    {l.visible ? <Eye size={14} /> : <EyeOff size={14} />}
                  </ToolButton>
                  <div className="layer-order">
                    <ToolButton
                      title={t("Move layer up")}
                      disabled={reverseIndex === 0}
                      onClick={() => reorderLayer(l.id, 1)}
                    >
                      <ArrowUp size={11} />
                    </ToolButton>
                    <ToolButton
                      title={t("Move layer down")}
                      disabled={reverseIndex === project.layers.length - 1}
                      onClick={() => reorderLayer(l.id, -1)}
                    >
                      <ArrowDown size={11} />
                    </ToolButton>
                  </div>
                </div>
              ))}
            </SelectionList>
            <div className="layer-bottom">
              <span>
                {t("{count} / 8 layers", { count: project.layers.length })}
              </span>
              <div>
                <ToolButton
                  title={t("Duplicate layer")}
                  onClick={duplicateLayer}
                  disabled={!current || project.layers.length >= 8}
                >
                  <Copy size={14} />
                </ToolButton>
              </div>
            </div>
            {active && (
              <section
                className="owned-fields"
                aria-label={t("Fields for {name}", {
                  name: localizedName(active),
                })}
              >
                <div className="section-heading">
                  <h2>{t("Fields")}</h2>
                  <Badge variant="secondary">{active.fields.length} / 8</Badge>
                </div>
                <p className="field-owner">
                  {t("In")} <strong>{localizedName(active)}</strong>
                </p>
                <SelectionList
                  className="field-stack"
                  label={t("Fields")}
                  value={activeField?.id ?? ""}
                  onSelect={(id) => {
                    setTool("select");
                    setFieldId(id);
                    revealInspector();
                  }}
                >
                  {fieldStack.map((f, i) => {
                    const name = fieldName(f);
                    return (
                      <div
                        key={f.id}
                        className={
                          "field-card " +
                          (activeField?.id === f.id ? "selected" : "")
                        }
                      >
                        <RowDeleteReveal
                          deleteLabel={t(
                            "Delete field {number}, {name} in {layer}",
                            {
                              number: i + 1,
                              name,
                              layer: localizedName(active),
                            },
                          )}
                          actionsLabel={t("Actions for {name}", {
                            name,
                          })}
                          onDelete={() => deleteField(f.id)}
                        >
                          <ToggleGroupItem
                            value={f.id}
                            data-row-id={f.id}
                            className="row-select h-auto whitespace-normal data-[state=on]:bg-transparent"
                            aria-label={t("Edit {name}", {
                              name,
                            })}
                          >
                            <div className={"field-glyph " + f.kind}>
                              {fieldIcons[f.kind]}
                            </div>
                            <div className="field-info">
                              <strong>{name}</strong>
                              <span>
                                {fieldSummary(f, i === fieldStack.length - 1)}
                              </span>
                            </div>
                          </ToggleGroupItem>
                        </RowDeleteReveal>
                        <ToolButton
                          title={t(
                            f.enabled
                              ? "Disable field {number}, {name} in {layer}"
                              : "Enable field {number}, {name} in {layer}",
                            {
                              number: i + 1,
                              name,
                              layer: localizedName(active),
                            },
                          )}
                          onClick={() =>
                            apply((p) => {
                              dotLayer(p, active!.id).fields.find(
                                (a) => a.id === f.id,
                              )!.enabled = !f.enabled;
                            })
                          }
                        >
                          {f.enabled ? <Eye size={13} /> : <EyeOff size={13} />}
                        </ToolButton>
                      </div>
                    );
                  })}
                </SelectionList>
                {active && (
                  <div className="add-field">
                    <Plus size={14} />
                    <NativeSelect
                      aria-label={t("Add field")}
                      value=""
                      disabled={active.fields.length >= 8}
                      onChange={(e) => addField(e.target.value as FieldKind)}
                    >
                      <NativeSelectOption value="" disabled>
                        {t("Add field")}
                      </NativeSelectOption>
                      {Object.entries(labels).map(([key, v]) => (
                        <NativeSelectOption key={key} value={key}>
                          {t(v)}
                        </NativeSelectOption>
                      ))}
                    </NativeSelect>
                  </div>
                )}
              </section>
            )}
          </aside>
          <main
            id="artwork"
            tabIndex={-1}
            aria-label={t("Artwork")}
            className={"workspace " + (tool === "pan" ? "pan-tool" : "")}
            ref={workspace}
            onPointerDown={pointerStart}
          >
            <div
              className="canvas-centered"
              style={{
                transform: "translate(" + pan.x + "px," + pan.y + "px)",
              }}
            >
              <div className="artboard-meta">
                {placement ? (
                  <span role="status">
                    {t(
                      placement.field.kind === "point"
                        ? "Click to place a point · Esc to cancel"
                        : "Drag to draw a line · Esc to cancel",
                    )}
                  </span>
                ) : notice?.artboard ? (
                  <span
                    role="status"
                    className="block max-w-[min(70vw,24rem)] truncate"
                  >
                    {t(notice.key, notice.values)}
                  </span>
                ) : (
                  <>
                    {project.width} × {project.height} px
                  </>
                )}
              </div>
              <div
                ref={stage}
                className={"artboard " + (project.transparent ? "checker" : "")}
                style={{ width: displayWidth, height: displayHeight }}
              >
                <canvas ref={canvas} aria-label={t("Live artwork preview")} />
                {!compact && (
                  <ArtboardRulers
                    width={project.width}
                    height={project.height}
                    scale={displayScale}
                  />
                )}
                {comparing && (
                  <SourceComparison
                    key={photoField.id}
                    source={compareSource}
                    asset={compareAsset}
                    project={project}
                    scale={displayScale}
                  />
                )}
                {activePicture?.visible && pictureAsset && (
                  <div className="image-selection-clip">
                    <div
                      className={
                        "image-selection " +
                        (activePicture.locked ? "locked" : "")
                      }
                      style={{
                        left: activePicture.x * displayScale,
                        top: activePicture.y * displayScale,
                        width:
                          pictureAsset.width *
                          activePicture.scaleX *
                          displayScale,
                        height:
                          pictureAsset.height *
                          activePicture.scaleY *
                          displayScale,
                        transform: `translate(-50%,-50%) rotate(${activePicture.rotation}deg)`,
                      }}
                    >
                      {!activePicture.locked &&
                        tool === "select" &&
                        resizeHandles.map((h) => (
                          <Button
                            variant="ghost"
                            size="content"
                            key={h.id}
                            className="image-resize-handle"
                            aria-label={t("Resize image: {handle}", {
                              handle: t(h.label),
                            })}
                            title={
                              h.x && h.y
                                ? t(
                                    "Drag to resize proportionally · Esc to cancel",
                                  )
                                : t(
                                    h.x
                                      ? "Drag to adjust width · Shift to keep proportions · Esc to cancel"
                                      : "Drag to adjust height · Shift to keep proportions · Esc to cancel",
                                  )
                            }
                            style={{
                              left: (h.x + 1) * 50 + "%",
                              top: (h.y + 1) * 50 + "%",
                              cursor: resizeCursor(h, activePicture.rotation),
                            }}
                            onPointerDown={(e) => startResize(e, h)}
                            onKeyDown={(e) => {
                              const directions: Record<
                                string,
                                [number, number]
                              > = {
                                ArrowLeft: [-1, 0],
                                ArrowRight: [1, 0],
                                ArrowUp: [0, -1],
                                ArrowDown: [0, 1],
                              };
                              const d = directions[e.key];
                              if (!d) return;
                              e.preventDefault();
                              e.stopPropagation();
                              begin();
                              setPicture(
                                resizePicture(
                                  activePicture,
                                  pictureAsset,
                                  h,
                                  d[0] * (e.shiftKey ? 10 : 1),
                                  d[1] * (e.shiftKey ? 10 : 1),
                                  e.shiftKey,
                                ),
                              );
                            }}
                            onKeyUp={end}
                            onBlur={end}
                          />
                        ))}
                    </div>
                  </div>
                )}
                {canvasField &&
                  (canvasField.kind === "line" ||
                    canvasField.kind === "point") &&
                  tool !== "pan" && (
                    <CanvasController
                      key={canvasField.id}
                      place={placement ? placeController : undefined}
                      field={canvasField}
                      width={project.width}
                      height={project.height}
                      displayScale={displayScale}
                      change={
                        placement
                          ? (patch) =>
                              setTool({
                                ...placement,
                                started: true,
                                field: { ...placement.field, ...patch },
                              })
                          : setField
                      }
                      begin={begin}
                      end={end}
                      cancel={() => {
                        if (placement) {
                          setTool("select");
                          return;
                        }
                        cancelEdit();
                      }}
                    />
                  )}
                {active &&
                  tool === "select" &&
                  (activeField
                    ? ["radial", "rings"].includes(activeField.kind)
                    : active.visible && !comparing) && (
                    <CanvasPositionHandle
                      key={activeField?.id ?? active.id}
                      layer={active}
                      field={activeField}
                      width={project.width}
                      height={project.height}
                      displayScale={displayScale}
                      setLayer={setLayer}
                      setField={setField}
                      cancel={cancelEdit}
                    />
                  )}
                {(geometryResult.error || renderError) && (
                  <div className="canvas-error">
                    <strong>{t("Preview unavailable")}</strong>
                    <p>
                      {t(
                        errorMessage(geometryResult.error || renderError).key,
                        errorMessage(geometryResult.error || renderError)
                          .values,
                      )}
                    </p>
                  </div>
                )}
              </div>
            </div>
            {project.layers.length === 0 && (
              <section
                className="canvas-empty-state"
                aria-labelledby="empty-composition-title"
                onPointerDown={(e) => e.stopPropagation()}
              >
                <Layers size={32} aria-hidden="true" />
                <h2 id="empty-composition-title">{t("No layers yet")}</h2>
                <p>{t("Add a layer or open Presets in the toolbar.")}</p>
                <div className="canvas-empty-actions">
                  <Button variant="default" onClick={addLayer}>
                    <Plus size={15} aria-hidden="true" />
                    {t("Add layer")}
                  </Button>
                </div>
                <span>
                  {t("Deleted a layer by accident? Use Undo to bring it back.")}
                </span>
              </section>
            )}
            <div
              className="canvas-toolbar"
              role="group"
              aria-label={t("Canvas tools")}
              onPointerDown={(e) => e.stopPropagation()}
            >
              <ToolButton
                title={t("Select or move field center")}

                pressed={tool === "select"}
                onClick={() => setTool("select")}
              >
                <MousePointer2 size={17} />
              </ToolButton>
              <ToolButton
                title={t("Place point controller")}
                pressed={placement?.field.kind === "point"}
                disabled={!active || active.fields.length >= 8}
                onClick={() => addField("point")}
              >
                <CircleDot size={17} />
              </ToolButton>
              <ToolButton
                title={t("Draw line controller")}
                pressed={placement?.field.kind === "line"}
                disabled={!active || active.fields.length >= 8}
                onClick={() => addField("line")}
              >
                <PenLine size={17} />
              </ToolButton>
              <ToolButton
                title={t("Pan canvas")}

                pressed={tool === "pan"}
                onClick={() => setTool("pan")}
              >
                <Move size={17} />
              </ToolButton>
              <Separator
                orientation="vertical"
                className="mx-1 data-[orientation=vertical]:h-[18px]"
              />
              {photoField && compareSource && compareAsset && (
                <ToolButton
                  className="compare-tool"
                  title={t("Compare source")}
                  pressed={comparing}
                  onClick={() =>
                    setCompareField(comparing ? null : photoField.id)
                  }
                >
                  <Columns2 size={17} />
                </ToolButton>
              )}
              <ToolButton
                title={t("Zoom out")}
                onClick={() => setZoom((z) => Math.max(0.25, z / 1.25))}
              >
                <Minus size={16} />
              </ToolButton>
              <span className="zoom-value">
                {Math.round(displayScale * 100)}%
              </span>
              <ToolButton
                title={t("Zoom in")}
                onClick={() => setZoom((z) => Math.min(5, z * 1.25))}
              >
                <Plus size={16} />
              </ToolButton>
              <Separator
                orientation="vertical"
                className="mx-1 data-[orientation=vertical]:h-[18px]"
              />
              <ToolButton
                title={t("Fit to window")}
                onClick={() => {
                  setZoom(1);
                  setPan({ x: 0, y: 0 });
                }}
              >
                <Maximize size={16} />
              </ToolButton>
            </div>
          </main>
          {!compact && (
            <Button
              variant="ghost"
              size="icon"
              className="panel-toggle panel-toggle-right"
              title={t(
                showInspector ? "Hide inspector panel" : "Show inspector panel",
              )}
              aria-label={t("Inspector panel")}
              aria-expanded={showInspector}
              aria-controls="inspector-panel"
              onClick={toggleInspector}
            >
              {showInspector ? (
                <PanelRightClose size={18} />
              ) : (
                <PanelRightOpen size={18} />
              )}
            </Button>
          )}
          <Tabs
            asChild
            value={inspectorTab}
            onValueChange={(value) =>
              setInspectorTab(value as "selection" | "canvas")
            }
          >
            <aside
              id="inspector-panel"
              onKeyDown={returnToPanelSwitcher}
              aria-label={t("Inspector")}
              className="right-panel"
              hidden={!showInspector}
            >
              <TabsList
                className="inspector-navigation"
                aria-label={t("Inspector view")}
              >
                <TabsTrigger value="selection">{t("Selection")}</TabsTrigger>
                <TabsTrigger value="canvas">{t("Canvas")}</TabsTrigger>
              </TabsList>
              {inspectorTab === "selection" && current && (
                <div className="inspector-title">
                  <div className="inspector-context">
                    <h2 className="sr-only">
                      {t(
                        activePicture
                          ? "Image properties"
                          : activeField
                            ? "Field properties"
                            : "Layer properties",
                      )}
                    </h2>
                    {activeField ? (
                      <>
                        <Button
                          className="parent-layer"
                          variant="ghost"
                          size="content"
                          aria-label={t("Back to layer")}
                          title={localizedName(current)}
                          onClick={() => {
                            setFieldId(null);
                            requestAnimationFrame(() =>
                              layerNameInput.current?.focus(),
                            );
                          }}
                        >
                          <ChevronLeft size={14} />
                          <span>{localizedName(current)}</span>
                        </Button>
                        <div className="selection-name">
                          {fieldIcons[activeField.kind]}
                          <strong>{fieldName(activeField)}</strong>
                        </div>
                      </>
                    ) : (
                      <label className="selection-name editable-name">
                        {activePicture ? (
                          <ImageIcon size={17} />
                        ) : (
                          <Layers size={17} />
                        )}
                        <Input
                          ref={layerNameInput}
                          aria-label={t("Layer name")}
                          title={localizedName(current)}
                          value={localizedName(current)}
                          maxLength={100}
                          onFocus={begin}
                          onBlur={end}
                          onChange={(e) => {
                            const patch = {
                              name: e.target.value,
                              customName: true,
                            };
                            if (activePicture) setPicture(patch);
                            else setLayer(patch);
                          }}
                        />
                        <Pencil size={13} aria-hidden="true" />
                      </label>
                    )}
                  </div>
                </div>
              )}
              <TabsContent
                value={inspectorTab}
                className="inspector-scroll"
                key={`${current?.id}-${fieldId}-${inspectorTab}`}
              >
                {inspectorTab === "selection" && (
                  <>
                    {activePicture && pictureAsset ? (
                      <>
                        <section className="picture-actions">
                          <Button
                            variant="outline"
                            className="w-full whitespace-normal"
                            disabled={project.layers.length >= 8}
                            onClick={() => {
                              const dots = layer();
                              dots.name = (
                                "Contour / " + activePicture.name
                              ).slice(0, 299);
                              dots.spacing = Math.max(
                                10,
                                Math.ceil(
                                  Math.sqrt(
                                    (project.width * project.height) / 30000,
                                  ),
                                ),
                              );
                              dots.max = 8;
                              dots.fields = [field("uniform")];
                              dots.attachment = {
                                pictureId: activePicture.id,
                                mode: "halo",
                                spread: 12,
                                feather: 60,
                              };
                              apply((p) =>
                                p.layers.splice(
                                  p.layers.findIndex(
                                    (l) => l.id === activePicture.id,
                                  ),
                                  0,
                                  dots,
                                ),
                              );
                              setSelected(dots.id);
                              setFieldId(null);
                            }}
                          >
                            <Sparkles size={15} />
                            {t("Create contour layer")}
                          </Button>
                          <Button
                            variant="outline"
                            className="w-full"
                            disabled={project.layers.length >= 8}
                            onClick={() => {
                              const dots = photoHalftoneLayer(activePicture);
                              // Keep the source as an editable guide and show its halftone immediately.
                              apply((p) => {
                                const index = p.layers.findIndex(
                                  (l) => l.id === activePicture.id,
                                );
                                p.layers[index].visible = false;
                                p.layers.splice(index + 1, 0, dots);
                              });
                              setSelected(dots.id);
                              setFieldId(dots.fields[0].id);
                              revealInspector();
                            }}
                          >
                            <Grid2X2 size={15} />
                            {t("Create photo halftone")}
                          </Button>
                        </section>
                        <PictureInspector
                          layer={activePicture}
                          asset={pictureAsset}
                          project={project}
                          change={setPicture}
                          fit={(cover) => {
                            try {
                              setPicture(
                                fitPicture(
                                  activePicture,
                                  pictureAsset,
                                  project,
                                  cover,
                                ),
                              );
                            } catch (error) {
                              reportFailure(errorMessage(error));
                            }
                          }}
                          busy={busy}
                          replace={(sizing) => {
                            pictureReplace.current = {
                              layerId: activePicture.id,
                              sizing,
                            };
                            pictureInput.current?.click();
                          }}
                        />
                      </>
                    ) : activeField && active ? (
                      <FieldInspector
                        key={activeField.id}
                        project={project}
                        active={active}
                        activeField={activeField}
                        setField={setField}
                        setFieldId={setFieldId}
                        deleteField={deleteField}
                        reorderField={reorderField}
                        apply={apply}
                      />
                    ) : active ? (
                      <LayerInspector
                        active={active}
                        project={project}
                        asset={asset}
                        busy={busy}
                        setLayer={setLayer}
                        apply={apply}
                        crop={crop}
                        importPattern={() => assetInput.current?.click()}
                      />
                    ) : (
                      <section className="empty-state">
                        <Layers size={28} />
                        <p>{t("Add a layer to start creating.")}</p>
                        <Button variant="default" onClick={addLayer}>
                          <Plus size={14} />
                          {t("Add layer")}
                        </Button>
                      </section>
                    )}
                  </>
                )}
                {inspectorTab === "canvas" && (
                  <CanvasInspector project={project} apply={apply} />
                )}
              </TabsContent>
            </aside>
          </Tabs>
        </div>
        {compact && (
          <nav className="panel-switcher" aria-label={t("Workspace panels")}>
            <Button
              variant="ghost"
              size="content"
              aria-controls="layers-panel"
              aria-pressed={compactPanel === "layers"}
              onClick={toggleLayers}
            >
              <Layers size={17} />
              {t("Layers")}
            </Button>
            <Button
              variant="ghost"
              size="content"
              aria-controls="artwork"
              aria-pressed={compactPanel === null}
              onClick={() => openCompactPanel(null)}
            >
              <Maximize size={17} />
              {t("Artwork")}
            </Button>
            <Button
              variant="ghost"
              size="content"
              aria-controls="inspector-panel"
              aria-pressed={compactPanel === "inspector"}
              onClick={toggleInspector}
            >
              <Settings2 size={17} />
              {t("Inspector")}
            </Button>
          </nav>
        )}
        <footer className="statusbar">
          <span>
            <span
              className="status-dot"
              data-error={Boolean(geometryResult.error)}
            />
            {geometryResult.error
              ? t("Adjust settings to preview")
              : t("Live preview")}
            <span className="status-divider" />{" "}
            {t("{count} cells", { count: count.toLocaleString(locale) })}
            <span className="status-divider" />
            {t(
              project.layers.filter((l) => l.visible).length === 1
                ? "{count} visible layer"
                : "{count} visible layers",
              { count: project.layers.filter((l) => l.visible).length },
            )}
          </span>
          <span>{ms.toFixed(0)} ms</span>
        </footer>
        <Input
          ref={assetInput}
          type="file"
          accept=".svg,.png"
          hidden
          onChange={(e) => {
            if (e.target.files?.[0]) void loadPattern(e.target.files[0]);
            e.target.value = "";
          }}
        />
        <Input
          ref={projectInput}
          type="file"
          accept=".json"
          hidden
          onChange={(e) => {
            if (e.target.files?.[0]) void openProject(e.target.files[0]);
            e.target.value = "";
          }}
        />
        <Input
          ref={pictureInput}
          aria-label={t("Import image layer")}
          type="file"
          accept=".png,.jpg,.jpeg,.webp"
          hidden
          onChange={(e) => {
            if (e.target.files?.[0]) void loadPicture(e.target.files[0]);
            e.target.value = "";
          }}
        />
        <Input
          ref={newPhotoInput}
          type="file"
          accept="image/png,image/jpeg,image/webp"
          hidden
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) void newFromPhoto(file);
            e.target.value = "";
          }}
        />
        {notice && !notice.artboard && !modal && (
          <EditorNotice notice={notice} className="toast">
            <ToolButton
              title={t("Dismiss notification")}
              onClick={() => setNotice(null)}
            >
              <X size={13} />
            </ToolButton>
          </EditorNotice>
        )}
        {modal && (
          <React.Suspense>
            {modal === "pattern" ? (
              randomLayer && (
                <PatternDialog
                  name={localizedName(randomLayer)}
                  hidden={!randomLayer.visible}
                  onClose={() => setModal(null)}
                  restoreFocus={() => dialogOpener.current?.focus()}
                  onReplace={commitRoll}
                />
              )
            ) : (
              <ArtworkDialog
                modal={modal}
                onClose={() => setModal(null)}
                restoreFocus={() => dialogOpener.current?.focus()}
                onPreset={applyPreset}
                exportFile={exportFile}
                project={project}
                count={count}
                busy={busy}
                invalidGeometry={
                  geometryResult.pending || !!geometryResult.error
                }
                notice={notice}
                pngScale={pngScale}
                setPngScale={setPngScale}
              />
            )}
          </React.Suspense>
        )}
      </div>
    </EditContext.Provider>
  );
}
