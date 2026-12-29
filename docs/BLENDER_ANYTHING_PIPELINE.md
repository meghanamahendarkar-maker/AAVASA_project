# AAVASA × `blender-anything` Real-Scale 3D Pipeline

Repository: https://github.com/TiElixir/blender-anything

`blender-anything` is an MIT-licensed agent skill that takes a **phone walkthrough video or overlapping photos** plus **one known real-world measurement** (e.g., floor tile width or door height), reconstructs the room **at true scale in Blender**, matches lighting/camera path, and explicitly labels any estimated guesses.

## How It Connects to AAVASA (Zero Heavy Python in Our Web Server)

### Requirements (from `TiElixir/blender-anything`)
- **Blender 5.x** (tested on 5.3) — https://www.blender.org/download/
- **ffmpeg** installed on `PATH`
- **Python 3.10+** with `NumPy`, `SciPy`, and `Pillow` (in a separate local `.venv`, not inside AAVASA's thin FastAPI server)
- Optional Blender Lab MCP add-on for interactive agent control — https://www.blender.org/lab/mcp-server/

### End-to-End Workflow
1. **Builder uploads photos & walkthrough video** in AAVASA Builder Portal.
   - Immediately in the browser, buyers get the **Photo → Video Room Walkthrough** (`Immersive Walk` + `3D Corridor`) with client-side image analysis (brightness, color temperature, resolution, dominant palette) that flows directly from photos into the builder's walkthrough video.
2. **Export the listing's `blender-anything` pack**:
   - Open the property page or **`/studio`** and click **`blender-anything Pack`** (downloads `aavasa-<listing_code>-blender-anything.json` with all real uploaded photo URLs, video URL, and floor plan URL).
3. **Run `blender-anything` with Blender 5** (external workstation / agent workflow):
   - Follow the pipeline: **Look → Mark → Solve → Build → Match → Compare & Iterate**.
   - Provide at least 1 known real measurement (e.g., door height = `2.1 m` or tile width = `0.6 m`).
   - Optionally supply the floor plan or phone LiDAR scan for tighter wall dimensions.
   - Every dimension is labeled as **measured**, **estimated**, or **guessed**.
4. **Export as `.glb`** (`File → Export → glTF 2.0 (.glb)` with materials/textures embedded).
5. **Import straight into AAVASA**:
   - Sign in → Open **`/studio`** → Step **`1 Upload`** → **`Import`** under **Real 3D Scan (.GLB)**.
   - Buyers can now orbit, zoom, switch lighting moods, and inspect that **exact real-scale home** right inside AAVASA before paying or buying.

## Accuracy Standard
This keeps AAVASA honest: ordinary unmeasured phone videos never pretend to be dimensionally exact in the browser — real-scale `.glb` geometry comes from a verified Blender / `blender-anything` / LiDAR pipeline, and any estimated dimensions stay clearly labelled.
