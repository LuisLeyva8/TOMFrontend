const fs = require('fs');

function removeNgZone(filePath) {
    let code = fs.readFileSync(filePath, 'utf8');

    // Remove cdr methods globally
    code = code.replace(/this\.cdr\.detectChanges\(\);\s*/g, '');
    code = code.replace(/this\.cdr\.markForCheck\(\);\s*/g, '');

    const searchStr = 'this.ngZone.run(() => {';

    let iterations = 0;
    while (code.includes(searchStr) && iterations < 500) {
        iterations++;
        const startIndex = code.indexOf(searchStr);
        // Find the matching closing bracket '}'
        let braceCount = 0;
        let startBraceIndex = startIndex + searchStr.length - 1; // '{'
        let i = startBraceIndex;
        let matched = false;

        while (i < code.length) {
            if (code[i] === '{') braceCount++;
            if (code[i] === '}') {
                braceCount--;
                if (braceCount === 0) {
                    matched = true;
                    // The closing block is "});" potentially
                    let closeStrEnd = i + 1;
                    if (code.substr(i, 3) === '});') {
                        closeStrEnd = i + 3;
                    } else if (code.substr(i, 2) === '})') {
                        closeStrEnd = i + 2;
                    }

                    // Slice out the `this.ngZone.run(() => {` and the corresponding `});`
                    code = code.substring(0, startIndex) +
                        code.substring(startIndex + searchStr.length, i) +
                        code.substring(closeStrEnd);
                    break;
                }
            }
            i++;
        }
    }

    fs.writeFileSync(filePath, code);
}

const paths = [
    'src/app/mesero/mesas/mesas.ts',
    'src/app/mesero/nueva-orden/nueva-orden.ts',
    'src/app/mesero/mis-ordenes/mis-ordenes.ts'
];

paths.forEach(p => {
    try {
        removeNgZone(p);
        console.log(`Processed ${p}`);
    } catch (e) { console.error(e) }
});
