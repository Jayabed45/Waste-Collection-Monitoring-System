const { app, BrowserWindow } = require('electron');
const path = require('node:path');

const origin = 'http://127.0.0.1:8085';

app.whenReady().then(async () => {
  const window = new BrowserWindow({
    width: 1280,
    height: 850,
    title: 'Waste Collection and Monitoring System',
    icon: path.join(__dirname, 'assets', 'icon.ico'),
    webPreferences: { sandbox: true, contextIsolation: true, nodeIntegration: false },
  });
  window.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  window.webContents.on('will-navigate', (event, url) => {
    if (new URL(url).origin !== origin) event.preventDefault();
  });
  await window.loadURL(origin);
}).catch((error) => {
  console.error(error);
  app.exit(1);
});

app.on('window-all-closed', () => app.quit());
