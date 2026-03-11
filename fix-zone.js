const fs = require('fs');

function processFile(filePath) {
    let content = fs.readFileSync(filePath, 'utf8');

    // Mover enviando=false, cambiandoMesa=false, etc que están en this.ngZone.run(() => { ... this.cdr.detectChanges(); });
    // Es mejor usar RegExp para reemplazar this.ngZone.run(() => { y su respectivo cierre.
    // Como parsear llaves con RegExp es complicado, es más fácil reescribir con TypeScript AST, pero lo haré simple:
    
    // Sólo quitar los ngZone.run(() => {
    //   y quitar los }); de ngZone.
    //   y quitar this.cdr.detectChanges(); y this.cdr.markForCheck();
    
    content = content.replace(/this\.ngZone\.run\(\(\) => \{/g, '');
    content = content.replace(/this\.cdr\.detectChanges\(\);/g, '');
    content = content.replace(/this\.cdr\.markForCheck\(\);/g, '');
    
    // This will leave lonely `});` where `ngZone.run` was closed. 
    // This requires a better regex.
}
