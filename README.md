# Project Dashboard

Standalone PWA to organize local folders, workspace files, and SSH targets as cards and open them in Visual Studio Code or other configured editors.

**Project site & screenshots:** https://arcmantle.github.io/project-dashboard/

![Project Dashboard dark mode](docs/screenshots/dashboard-dark.png)

## Architecture

- `frontend/`: Lit 3 + TypeScript + Vite PWA (manifest with Window Controls Overlay, PNG/SVG icons, service worker, dark/light theme).
- `backend/`: ASP.NET Core Minimal API that serves the built PWA on `http://localhost:47291`, persists data to `~/.config/project-dashboard/dashboard.json`, browses local folders/files, reads `~/.ssh/config`, detects Git repositories, and starts editors.

## Install

### As a .NET Global Tool

```bash
dotnet tool install -g Arcmantle.ProjectDashboard
project-dashboard

# Optional: auto-start in the background at login (macOS, Windows, Linux)
project-dashboard service install
project-dashboard service status
project-dashboard service uninstall
```

Override the port with `--port <number>` or `ASPNETCORE_URLS`.

### From GitHub Releases

Download the archive for your platform (`osx-arm64`, `osx-x64`, `linux-x64`, or `win-x64`) from GitHub Releases, extract it, and run `project-dashboard`.

## Build and Run from Source

```bash
cd frontend
bun install
bun run build

cd ../backend
dotnet run
```

Open `http://localhost:47291` in Chrome, Edge, or Safari and install it as a standalone app (PWA).

## Development Mode

Run the backend and Vite dev server in two terminals:

```bash
# Terminal 1
cd backend
dotnet watch run

# Terminal 2
cd frontend
bun run dev
```
