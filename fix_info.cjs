const fs = require('fs');
const file = 'src/game/i18n.ts';
let code = fs.readFileSync(file, 'utf8');

// First let's remove any duplicate info keys or restore i18n if we can.
// But wait, since we can just check if each language object has infoTitle, let's write a robust script.
console.log('Script ready');
