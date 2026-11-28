const { app, BrowserWindow } = require('electron');
app.whenReady().then(() => { const w = new BrowserWindow({ width: 1100, height: 900 }); w.loadURL(process.env.URL); });
