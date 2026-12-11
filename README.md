# Mermaid Lagoon

A relaxing, vibrant 3D underwater ocean adventure built with pure HTML, CSS, and vanilla JavaScript (WebGL1 & Web Audio API) — zero dependencies, zero build step, ready for GitHub Pages.

## Features
- **3D Animated Mermaid**: Iridescent scalloped fish-scale tail, translucent forked crescent fluke, flowing ribbon hair with a starfish clip, and 4 switchable mermaid color palettes (*Lagoon*, *Sunset*, *Blossom*, *Prism*).
- **Endless Tropical Reefs**: Smoothly cycles across four sunlit underwater biomes (*Sunlit Coral Lagoon*, *Emerald Kelp Meadow*, *Rainbow Pearl Cove*, and *Golden Archway Reef*) with animated water caustics, volumetric sunbeams, coral archways, swaying kelp, sea turtles, tropical fish schools, jellyfish, and manta rays.
- **Relaxing Endless Treasure Hunt**: Swim at your own pace with no timers, health bars, or game-over screens. Gather fluted scallop shells, spiral conch shells, glowing giant pearls, and five-pointed sea stars.
- **Start & End Anytime**: Tap **Start Game** to dive in, or tap **End** in the top-right corner at any time to view your seashell & sea star summary and start a fresh swim.
- **iPhone & Mobile Friendly**: Designed for Safari on iPhone and mobile browsers with a smooth bottom-left **Swim Pad** joystick, direct finger-drag steering, multi-touch **Twirl** button, portrait-adaptive 3D camera, and iOS safe-area support.
- **Gentle Procedural Audio**: Soothing Web Audio ocean swell and soft pentatonic marimba/harp chimes on every seashell, sea star, pearl, and twirl.

## Controls
- **Start / End Swim**: Click or tap **Start Game** / **Start New Swim** on the overlay, or **End** in the HUD.
- **Steer (Desktop)**: Move your mouse or use `Arrow Keys` / `WASD`.
- **Steer (iPhone / Touch)**: Use the bottom-left **Swim Pad** thumb joystick or drag your finger anywhere across the ocean.
- **Twirl & Glide Boost**: Click/tap the ocean, press `Space`, or tap the **Twirl** button (supports multi-touch while steering).
- **Sound Toggle**: Click the sound icon or press `M`.

## Running Locally
Serve the repository root with any static HTTP server:

```bash
python3 -m http.server 8765
```

Then open `http://localhost:8765/` in your browser.

## Deploying to GitHub Pages
1. Open your repository on GitHub and go to **Settings → Pages**.
2. Under **Build and deployment**, select **Deploy from a branch**, choose `main` and `/ (root)`, then click **Save**.
