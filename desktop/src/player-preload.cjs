// Preload for the native player window. Exposes exactly one call so the
// overlay's "Phone controller" button can ask Kitty to show the phone-pad
// dialog. No arguments cross: main identifies the window by its sender, and a
// public link is only ever created by a click inside the Kitty window.
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('kittyPlayerHost', Object.freeze({
  openPhoneController: () => ipcRenderer.send('player:phone'),
}));
