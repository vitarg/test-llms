# Caucasus Defense: 19th Century

A 3D Tower Defense game set in the mountains of Chechnya during the 19th century.

## How to Run

### Prerequisites
- [Node.js](https://nodejs.org/) installed on your machine.

### Installation & Running
1. Open your terminal in the project folder.
2. Install dependencies:
   ```bash
   npm install
   ```
3. Start the development server:
   ```bash
   npm run dev
   ```
4. Open the URL provided by Vite (usually `http://localhost:5173`) in your browser.

### Controls
- **Left Click**: Place tower (in build mode) or Upgrade tower (on existing tower).
- **Right Click & Drag**: Rotate the camera.
- **Mouse Wheel**: Zoom in/out.
- **Space**: Pause/Resume game.
- **UI Buttons**: Start waves, pause, and navigate levels.

## Features
- **3 Levels**: Green Valley, River Crossing, and Snowy Ridge.
- **Tower Types**: Archer (fast), Musket (strong), and Cannon (heavy).
- **Procedural Graphics**: Stone, grass, and snow textures are generated on the fly.
- **Synthesized Audio**: Ambient wind and battle sounds using Web Audio API.
- **Offline Support**: Once dependencies are installed, the game requires no internet.
