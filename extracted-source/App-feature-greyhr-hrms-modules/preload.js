const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('attendanceAPI', {
  read: () => ipcRenderer.invoke('db:read'),
  setZoom: (factor) => ipcRenderer.invoke('window:setZoom', factor),
  downloadEmployeeTemplate: () => ipcRenderer.invoke('employees:templateExcel'),
  save: (data) => ipcRenderer.invoke('db:save', data),
  backup: () => ipcRenderer.invoke('db:backup'),
  backupSnapshot: (data) => ipcRenderer.invoke('db:backupSnapshot', data),
  restore: () => ipcRenderer.invoke('db:restore'),
  exportExcel: (data) => ipcRenderer.invoke('db:exportExcel', data),
  importEmployeesExcel: () => ipcRenderer.invoke('employees:importExcel'),
  exportEmployeesExcel: (data) => ipcRenderer.invoke('employees:exportExcel', data),
  exportHrmsExcel: (data) => ipcRenderer.invoke('hrms:exportExcel', data),
  readAadhaarOcr: () => ipcRenderer.invoke('aadhaar:ocr')
});
