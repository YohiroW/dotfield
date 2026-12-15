# DotField

[English](README.md) | [简体中文](README.zh-CN.md)

DotField is a browser-based editor for procedural halftone artwork. Combine dot patterns, scalar fields, full-color images, and image contours, then export SVG or PNG artwork or save an editable project.

Image processing, rendering, exports, and project storage happen locally in the browser. There is no backend, and source images are not uploaded.

## Features

- Twelve built-in stamps including circles, dashes, crescents, leaves, and chevrons, plus custom SVG or transparent PNG patterns.
- Uniform, linear, radial, wave, ring, and noise fields, with independent strength and blending.
- Square, staggered, spiral, concentric, and sunflower layouts, with controls for spacing, rotation, size, and tone.
- Reproducible position, rotation, and size variation using a random seed.
- Full-color PNG, JPEG, and WebP image layers with on-canvas movement and resizing.
- Image contours for halftone backings and alpha-clipped overlays.
- Layer reordering, duplication, visibility, opacity, and blending; image locking and export inclusion.
- SVG and PNG export, self-contained JSON projects, autosave, undo, and redo.
- English and Simplified Chinese interfaces, with a saved language preference.
- Collapsible desktop panels, a compact layout for narrow screens, and keyboard navigation.

## Getting Started

Use Node.js 24.x (or Node.js 22.x, version 22.12 or later) and npm.

```sh
npm ci
npm run dev
```

Open the local URL shown in the terminal, normally <http://127.0.0.1:5173/>.

To create a production build:

```sh
npm run build
```

The static site is written to `dist/` with relative asset paths. Serve its contents at the site root or in a subdirectory such as `/dotfield/`. The server must serve `index.html` for directory URLs.

## Language

The editor follows the browser’s preferred languages, using Simplified Chinese or English and falling back to English. Use the language icon in the top toolbar to choose a language for this browser. Choose **Follow browser language** to switch back to automatic selection.

Menus, controls, tooltips, notifications, errors, presets, and built-in default names follow the selected language. Recognized default names from older projects also display in the selected language without rewriting the saved names. User-defined names and imported filenames retain their original text.

## Workspace and Basic Workflow

1. Open **Presets** in the top toolbar, select a preview, then choose **Apply preset**. You can undo the replacement. To start from scratch, use **File → New project**.
2. Select a layer in the left panel. Its **Fields** section lists only the fields belonging to that layer; use **Add field** to add another.
3. In the inspector's **Selection** tab, adjust **Pattern**, **Grid**, and **Appearance**. Select a field to edit its distribution, strength, and blend mode; use **Back to layer** to return.
4. Choose **Import…** beside **Pattern library** to add a custom pattern, or expand **Random variation** to vary individual cells.
5. Use **Add layer → Image layer** to import source artwork. Optionally create an image contour.
6. Open the inspector's **Canvas** tab to set dimensions, aspect ratio, background color, and transparency.
7. Choose **Export** for SVG or PNG, or **File → Save project** for an editable copy.

Desktop toolbar buttons toggle the layers and inspector panels. On narrow screens, the bottom **Layers**, **Artwork**, and **Inspector** controls switch panels while keeping the artwork above the editing area.

Use Tab to move between controls. With a layer or field selection row focused, Up/Down and Home/End navigate the list. Use **Ctrl/Cmd+Z** to undo and **Ctrl/Cmd+Shift+Z** to redo when focus is outside an input. Dialogs contain keyboard focus and return it to their trigger when closed.

Use the dice immediately to the left of **Undo** to add a random pattern layer. Click again to reroll in place. Each roll is one undo step. Editing the layer, switching layers, or reopening the project prompts for confirmation before replacement. Duplicate a version you want to keep as a regular layer. On narrow screens, find the same command in **File**.

The dice shuffle twelve compositions per round and draw each once. Each roll avoids the last three stamps and can use SVG or PNG marks from the project’s pattern library. The project saves the shuffle progress alongside the editable layer.

## Editing local detail

**Adjust a local area.** Select a halftone layer and choose **Place point controller** or **Draw line controller** in the canvas toolbar or under **Fields → Add field**. Click to place a point or drag to draw a line. Escape cancels placement. Enter places the default geometry for keyboard editing. Each placement selects the new field and returns to the selection tool.

Set **Target diameter** or switch **Control target** to **Pattern rotation**. The effect fades to the underlying artwork at the influence radius. Drag the center, line endpoints, line body or radius handle, or expand **Coordinates** for exact artboard pixels. Each drag is one undo step. Local controllers run above the base fields, with higher entries in the list applied last where they overlap. Existing projects keep their original radial gradients and line blends.

Choose **Affected side** to apply the field on the left or right as you look from start to end. Enable **Infinite extension** to continue the gradient past both endpoints. The radius still sets its width. Try the eleventh preset, Cobalt escarpment, and switch sides to flip the blue dots across the diagonal.

To start a separate composition, choose **New from photo** in the toolbar and pick a local PNG, JPEG or WebP. It opens with editable dots fitted to the image, and Undo restores the previous composition.

**Sample a photograph.** Add a PNG, JPEG or WebP image layer and click **Create photo halftone**. The editor keeps the original as a hidden source and selects a new dot layer’s photo field. Adjust contrast, invert the tones or pick a color channel. **Compare source** splits the preview at a draggable divider. Use the arrow keys on the divider for fine adjustments. SVG and PNG always export the composition.

You can also add **Photo tone** to an existing dot layer, choose a source and blend it with other fields. If there is no image layer, choose a file to add a hidden source and its field in one undo step. Canceling leaves the artwork unchanged. A field without a source is skipped until you select or import an image. Sampling follows the source image’s placement, rotation and stretch. Darkness drives size by default, with transparent samples contributing zero. The sampling raster is limited to 2048 px on its longest side. Source controls and line geometry travel with the project. The app opens master’s v1 projects; projects using the new field types require this editor.

Use **Hide guides** in the canvas toolbar to inspect the artwork without handles or selection outlines. **Show guides** restores them for the same selection. If rotating or resizing the grid moves the handle off the canvas, choose **Grid → Reset grid origin**. For numeric edits, press Enter or leave the field to commit, or press Escape to restore the previous value.

## Saving and Exporting

The editor automatically saves the current project in this browser's local storage and restores it on reopening. This is local to the browser and site address; it is not cloud synchronization. Use **File → Save project** to download a portable `.halftone.json` backup, and **File → Open project** to restore it in another browser or device. Imported assets are embedded in the project.

Wait for **Saved on this device** before closing the tab, especially after importing an image. If another tab has saved a newer version, autosave pauses. Choose **Save a copy** to keep your edits before reloading the saved version. If restoration fails, use **Download original** to keep the unreadable record before trying to replace it.

Replacing or deleting the last layer that uses a photo removes that photo from subsequent project files. Hidden source layers and reusable patterns stay in the project. You can undo the change during the current session.

**File → Manage assets** shows the remaining space and which layers use each asset. Select only the unused patterns you want to remove. The Layers panel also shows this command when at least 80% of the 32 assets or 48 MB allowance is in use.

Before downloading, check the excluded layers in **Export**. Expand **Export preview** for a scaled view using the PNG export settings.

| Format       | Result                                                                                                                          |
| ------------ | ------------------------------------------------------------------------------------------------------------------------------- |
| Project JSON | Editable layers, fields, settings, and embedded assets.                                                                         |
| SVG          | Vector dots and SVG pattern cells; PNG patterns and full-color images remain embedded raster images.                            |
| PNG          | Raster artwork at 1×, 2×, or 4× scale, within export limits. Enable **Canvas → Transparent background** to omit the background. |

Hidden layers are excluded from artwork exports. An image's **Include in export** setting can keep a reference image in the project while omitting it from SVG and PNG. SVG blending can look different in other editors.

## Image Layers

Image layers preserve the source color and alpha channel. When an unlocked image is selected with the selection tool:

- Drag the image to move it.
- Drag an edge handle to stretch its width or height.
- Drag a corner handle to resize proportionally, or hold Shift while dragging an edge.
- Press Escape while moving or resizing to cancel the gesture.
- Use the inspector for exact position, dimensions, rotation, opacity, and blending.
- Use **Reset size** to restore the original aspect ratio and canvas-fit dimensions while keeping position and rotation.
- **Replace image** fits the replacement proportionally inside the current image frame and preserves its center and rotation. To match the frame dimensions exactly, open the arrow beside the button and choose **Keep current width and height**.
- Use **Center image**, **Fit canvas**, or **Fill canvas** to adjust placement.

**Lock image** prevents placement edits. **Include in export** controls whether a visible image appears in artwork exports. Both settings remain part of the saved project.

## Custom Patterns

Select **Import…** beside **Pattern library** to apply an SVG or transparent PNG to the current layer. Expand the library on any halftone layer to reuse a project pattern. SVG cells remain vector-based in SVG exports. PNG cells use their alpha channel as a mask and are tinted with the layer color.

For SVG import, convert text to paths and avoid external images, external style sheets, filters, and unsupported masks. PNG files should have a transparent background unless the entire rectangle is intended to form the pattern.

Use **Trim transparent padding** to crop empty margins. The change applies to all layers using that asset; **Restore** removes the crop.

## Image Contours

Select an image and choose **Create contour layer** to add a pink halftone backing below it. To link an existing halftone layer, expand **Image contour** and select a **Source image**.

- **Outer halo** retains dots inside the silhouette and shrinks surrounding dots across the falloff range. Adjust **Spread** and **Falloff**, and place the image above the dots to reveal the backing. Scalar fields still modulate dot sizes.
- **Clip inside** clips the full pattern to the source image's alpha, preserving partial transparency. Place the dots above the image for an overlay.
- The silhouette follows image translation, rotation, and nonuniform scaling; the dot grid stays anchored to the canvas.
- **Contour offset X/Y** moves the silhouette independently of the image and grid, in canvas pixels. Positive X moves right; positive Y moves down. Offsets apply in both modes, are saved with the project, and default to zero in older projects. Use **Reset contour offset** to reset both axes.
- Hidden or export-excluded source images still supply their alpha. Deleting a source hides its attached dots until the image is relinked or **None** is selected; undo restores the relationship.

Use a transparent PNG or WebP for an irregular silhouette. Opaque images produce a rectangular contour; this feature does not remove backgrounds. Halo distances use a cached approximation capped at 2048 pixels on its longest side, shared by preview and export. SVG halo dots remain vectors; inside mode embeds an alpha image mask.

## Limits and Browser Support

| Item                  | Limit                                                       |
| --------------------- | ----------------------------------------------------------- |
| Canvas                | 64–4096 pixels per side                                     |
| Layers                | 8 total                                                     |
| Fields                | 8 per halftone layer                                        |
| Stored assets         | 32 per project                                              |
| Candidate grid cells  | 50,000                                                      |
| Custom pattern import | 5 MB; PNG patterns also limited to 16 megapixels            |
| Source image import   | 20 MB and 16 megapixels; decoded image size is also checked |
| Project file import   | 64 MB                                                       |
| PNG export            | 8192 pixels per side and 16 megapixels                      |

Photos and patterns share a combined encoded asset budget of 48 MB. The 64 MB project file limit applies to both saving and opening files. If a preview exceeds the cell limit, increase grid spacing or hide layers.

Playwright includes Chrome and Edge projects with compact and simulated touch layouts. Safari and iOS devices have not been verified.

## Development

The application uses React, TypeScript, Vite, Tailwind CSS and shadcn/ui components backed by Radix primitives. Chrome and Edge must be installed locally to run both browser test projects.

```sh
npm test
npm run test:e2e
npm run build
```

- `npm test` checks generation, random variation, contours, image transforms, project data, and localization.
- `npm run test:e2e` checks editing, persistence, import/export, keyboard behavior, responsive layouts, and language switching. Playwright starts or reuses the local dev server.
- `npm run build` performs TypeScript checks and creates the production bundle.

Generated output such as `dist/`, `test-results/`, Playwright reports, and TypeScript caches is excluded from version control.

## Project Structure

| Path                       | Purpose                                                                   |
| -------------------------- | ------------------------------------------------------------------------- |
| `src/model.ts`             | Project data and presets                                                  |
| `src/engine.ts`            | Halftone geometry generation                                              |
| `src/assets.ts`            | Asset import and preparation                                              |
| `src/contour.ts`           | Image alpha contours and distance calculations                            |
| `src/picture-transform.ts` | Image resizing and transform helpers                                      |
| `src/render.ts`            | Canvas rendering and SVG/PNG export                                       |
| `src/storage.ts`           | Project validation and local persistence                                  |
| `src/workbench.tsx`        | Editor state and interface                                                |
| `src/components/editor/`   | Dialogs, file menu, disclosures, and navigation helpers                   |
| `src/style.css`            | Theme, controls, and responsive layouts                                   |
| `src/components/ui/`       | shadcn/ui components                                                      |
| `src/photo-sampling.ts`    | Local image sampling and source transforms                                |
| `src/i18n.ts`              | Language preference, interpolation, errors, and default-name localization |
| `src/messages.ts`          | English message keys and Simplified Chinese translations                  |
| `src/*.test.ts`            | Unit tests                                                                |
| `tests/`                   | Browser workflow tests                                                    |
