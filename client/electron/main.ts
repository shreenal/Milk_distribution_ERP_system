import { app, BrowserWindow } from "electron";
import { fileURLToPath } from "node:url";
import { spawn, type ChildProcess } from "node:child_process";
import path from "node:path";
import net from "node:net";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

process.env.APP_ROOT = path.join(__dirname, "..");

export const VITE_DEV_SERVER_URL = process.env["VITE_DEV_SERVER_URL"];
export const MAIN_DIST = path.join(process.env.APP_ROOT, "dist-electron");
export const RENDERER_DIST = path.join(process.env.APP_ROOT, "dist");

process.env.VITE_PUBLIC = VITE_DEV_SERVER_URL
  ? path.join(process.env.APP_ROOT, "public")
  : RENDERER_DIST;

let win: BrowserWindow | null;
let backendProcess: ChildProcess | null = null;

const BACKEND_PORT = Number(process.env.BACKEND_PORT ?? 3000);

// function getServerCommand() {
//   if (process.platform === 'win32') {
//     return {
//       command: 'npm.cmd',
//       args: ['run', 'start:dev'],
//     }
//   }

//   return {
//     command: 'npm',
//     args: ['run', 'start:dev'],
//   }
// }

function startBackend() {
  const serverDir = path.resolve(process.env.APP_ROOT!, "..", "server");

  console.log(`[backend] starting NestJS in ${serverDir}`);

  const command = process.platform === "win32" ? "cmd.exe" : "npm";

  const args =
    process.platform === "win32"
      ? ["/d", "/s", "/c", "npm run start:dev"]
      : ["run", "start:dev"];

  backendProcess = spawn(command, args, {
    cwd: serverDir,
    env: {
      ...process.env,
    },
    stdio: "inherit",
    windowsHide: false,
  });

  backendProcess.on("error", (error) => {
    console.error("[backend] failed to start:", error);
  });

  backendProcess.on("exit", (code, signal) => {
    console.log(
      `[backend] exited with code=${code ?? "null"} signal=${signal ?? "null"}`,
    );
    backendProcess = null;
  });
}

function isPortOpen(port: number, host = "127.0.0.1") {
  return new Promise<boolean>((resolve) => {
    const socket = net.createConnection({
      port,
      host,
    });

    socket.once("connect", () => {
      socket.destroy();
      resolve(true);
    });

    socket.once("error", () => {
      socket.destroy();
      resolve(false);
    });
  });
}

async function waitForBackend(
  port: number,
  timeoutMs = 30_000,
  intervalMs = 250,
) {
  const startedAt = Date.now();

  while (Date.now() - startedAt < timeoutMs) {
    if (await isPortOpen(port)) {
      console.log(`[backend] ready on http://127.0.0.1:${port}`);
      return;
    }

    await new Promise((resolve) => setTimeout(resolve, intervalMs));
  }

  throw new Error(
    `Backend did not become ready within ${timeoutMs}ms on port ${port}`,
  );
}

function stopBackend() {
  if (!backendProcess || backendProcess.killed) {
    return;
  }

  console.log("[backend] stopping...");

  if (process.platform === "win32") {
    spawn("taskkill", ["/pid", String(backendProcess.pid), "/f", "/t"], {
      stdio: "ignore",
      windowsHide: true,
    });
  } else {
    backendProcess.kill("SIGTERM");
  }

  backendProcess = null;
}

function createWindow() {
  win = new BrowserWindow({
    icon: path.join(process.env.VITE_PUBLIC, "electron-vite.svg"),
    show: false, // 1. HIDES THE INITIAL EMPTY WHITE WINDOW FRAME
    backgroundColor: "#1e1e2e", // Optional: Set to your app's main dark/light color if you prefer
    webPreferences: {
      preload: path.join(__dirname, "preload.mjs"),
    },
  });

  // Test active push message to Renderer-process.
  win.webContents.on("did-finish-load", () => {
    win?.webContents.send("main-process-message", new Date().toLocaleString());
  });

  if (VITE_DEV_SERVER_URL) {
    win.loadURL(VITE_DEV_SERVER_URL);
  } else {
    win.loadFile(path.join(RENDERER_DIST, "index.html"));
  }

  // 2. SHOWS THE WINDOW ONLY AFTER REACT HAS FINISHED PAINTING THE UI PIXELS
  win.once("ready-to-show", () => {
    win?.show();
    win?.focus();
  });
}

async function bootstrap() {
  try {
    /*
     * Only start the external NestJS process during development.
     *
     * Production builds need a different arrangement because the
     * server is not located at ../server after electron-builder
     * packages the application.
     */
    if (VITE_DEV_SERVER_URL) {
      startBackend();
      await waitForBackend(BACKEND_PORT);
    }

    createWindow();
  } catch (error) {
    console.error("[electron] startup failed:", error);
    stopBackend();
    app.quit();
  }
}

app.on("before-quit", () => {
  stopBackend();
});

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") {
    app.quit();
    win = null;
  }
});

app.on("activate", () => {
  if (BrowserWindow.getAllWindows().length === 0) {
    createWindow();
  }
});

app.whenReady().then(bootstrap);
