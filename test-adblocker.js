const adblockerElectron = require('@cliqz/adblocker-electron');
const adblockerBase = require('@cliqz/adblocker');

console.log('--- Electron Package ---');
console.log('Exports:', Object.keys(adblockerElectron));
console.log('ElectronBlocker Static Methods:', Object.getOwnPropertyNames(adblockerElectron.ElectronBlocker));
console.log('ElectronBlocker Prototype Methods:', Object.getOwnPropertyNames(adblockerElectron.ElectronBlocker.prototype));

console.log('\n--- Base Package ---');
console.log('Exports:', Object.keys(adblockerBase));
if (adblockerBase.FiltersEngine) {
    console.log('FiltersEngine Static Methods:', Object.getOwnPropertyNames(adblockerBase.FiltersEngine));
    console.log('FiltersEngine Prototype Methods:', Object.getOwnPropertyNames(adblockerBase.FiltersEngine.prototype));
}

console.log('\n--- Direct Check ---');
try {
    const instance = new adblockerElectron.ElectronBlocker({ enableCompression: false });
    console.log('Instance created successfully');
} catch (e) {
    console.log('Instance creation failed:', e.message);
}
