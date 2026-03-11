const fs = require('fs');
const json = JSON.parse(fs.readFileSync('main.js.map', 'utf8'));

// The source map has `sources` array and `sourcesContent` array.
// Find the exact name of the file
const findAndWrite = (pathKeyword, diskPath) => {
    const idx = json.sources.findIndex(s => s.includes(pathKeyword));
    if(idx !== -1) {
        let content = json.sourcesContent[idx];
        fs.writeFileSync(diskPath, content);
        console.log(`Recovered: ${diskPath}`);
    } else {
        console.log(`Not found: ${pathKeyword}`);
    }
};

findAndWrite('mesas.ts', 'src/app/mesero/mesas/mesas.ts');
findAndWrite('nueva-orden.ts', 'src/app/mesero/nueva-orden/nueva-orden.ts');
findAndWrite('mis-ordenes.ts', 'src/app/mesero/mis-ordenes/mis-ordenes.ts');
