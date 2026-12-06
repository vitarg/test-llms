# Горные Крепости / Mountain Towers

A browser-based 3D Tower Defense game set in 19th century Chechnya, defending mountain settlements from Russian Imperial forces.

## Quick Start

```bash
# Install dependencies (Three.js)
npm install

# Start dev server
npx serve

# Open in browser
open http://localhost:3000
```

Or use Python:
```bash
python3 -m http.server 3000
```

## Gameplay

### Campaign
- 3 levels set in the Chechen mountains
- 5 waves per level with increasing difficulty
- Unlock levels by completing previous ones

### Towers
1. **Arrow Tower** — Fast firing, anti-infantry
2. **Crossbow Tower** — Heavy damage, anti-cavalry
3. **Catapult** — Splash damage, anti-group

Towers can be upgraded twice (levels 2 and 3) for increased damage, range, and fire rate.

### Controls
- **Mouse**: Drag to rotate camera, scroll to zoom
- **Select Tower**: Click tower type in palette, then click on valid placement spot
- **Upgrade**: Select placed tower, click "Upgrade" button
- **Sell**: Select placed tower, click "Sell" button
- **Wave**: Click "Start Wave" button to spawn enemies
- **Pause**: Click pause button or press Space

### Objective
Prevent enemies from reaching the settlement. The settlement has 100 HP per level. When HP reaches 0, the level is failed.

## Project Structure

```
game/
├── index.html          # HTML structure with canvas and UI elements
├── css/
│   └── style.css       # Themed styling (Chechen color palette)
├── lib/
│   ├── three.min.js    # Three.js ES6 module
│   └── OrbitControls.js # Camera controls
├── js/
│   ├── Campaign.js     # Level data, tower configs, enemy configs
│   ├── Models.js       # 3D model factory (programmatic geometry)
│   ├── Terrain.js      # Procedural terrain, rivers, vegetation
│   ├── Game.js         # Main game class (logic, loop, mechanics)
│   ├── UI.js           # UI manager (HUD, menus, tower palette)
│   ├── Audio.js        # Sound system (Web Audio API)
│   ├── Save.js         # Save/load via localStorage
│   └── main.js         # Entry point
└── README.md
```

## Technical Details

- **No build step**: Pure ES6 modules in the browser
- **Offline**: All assets created programmatically with Three.js geometries
- **Storage**: Progress saved in browser localStorage
- **Audio**: Web Audio API with synthetic nature sounds (wind, river) and battle effects

## Keybinds

| Key | Action |
|-----|--------|
| Space | Pause/unpause |
| ESC | Back to main menu (in game) |
