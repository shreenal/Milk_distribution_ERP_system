import { ipcRenderer, contextBridge } from "electron";

// 1. Explicitly list the only channels the frontend is allowed to use
const ALLOWED_SEND_CHANNELS = ["minimize-window", "close-window", "log-action"];
const ALLOWED_INVOKE_CHANNELS = [
  "get-user-data",
  "fetch-local-config",
  "save-file",
];
const ALLOWED_RECEIVE_CHANNELS = [
  "download-progress",
  "database-status-changed",
];

contextBridge.exposeInMainWorld("electronAPI", {
  // Safe Send (One-way communication Main <- Renderer)
  send(channel: string, data: any) {
    if (ALLOWED_SEND_CHANNELS.includes(channel)) {
      ipcRenderer.send(channel, data);
    } else {
      console.warn(`Blocked unauthorized IPC send on channel: ${channel}`);
    }
  },

  // Safe Invoke (Two-way async communication Main <-> Renderer)
  invoke(channel: string, data: any) {
    if (ALLOWED_INVOKE_CHANNELS.includes(channel)) {
      return ipcRenderer.invoke(channel, data);
    }
    return Promise.reject(
      new Error(`Blocked unauthorized IPC invoke on channel: ${channel}`),
    );
  },

  // Safe Listeners (Main -> Renderer)
  on(channel: string, callback: (...args: any[]) => void) {
    if (ALLOWED_RECEIVE_CHANNELS.includes(channel)) {
      // Strip the 'event' object to prevent exposing internal Electron structures to React
      const subscription = (_event: any, ...args: any[]) => callback(...args);
      ipcRenderer.on(channel, subscription);

      // Return a cleanup function so React can easily remove the listener
      return () => {
        ipcRenderer.removeListener(channel, subscription);
      };
    }
    console.warn(`Blocked unauthorized IPC listener on channel: ${channel}`);
    return () => {};
  },
});
