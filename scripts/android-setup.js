/* Ajusta el proyecto de Android que crea Capacitor (se ejecuta solo en GitHub, ver .github/workflows/android.yml):
   pantalla completa y horizontal, icono de HELLFRONT, firma fija (para poder actualizar la app sin desinstalarla)
   y número de versión que sube en cada compilación. */
const fs = require('fs');
const path = require('path');
const A = p => path.join(__dirname, '..', 'android', p);
const X = p => path.join(__dirname, '..', 'android-extra', p);

/* 1) horizontal */
let man = fs.readFileSync(A('app/src/main/AndroidManifest.xml'), 'utf8');
if (!man.includes('screenOrientation')) man = man.replace('android:name=".MainActivity"', 'android:name=".MainActivity"\n            android:screenOrientation="sensorLandscape"');
fs.writeFileSync(A('app/src/main/AndroidManifest.xml'), man);

/* 2) pantalla completa y pantalla siempre encendida */
fs.copyFileSync(X('MainActivity.java'), A('app/src/main/java/com/hellfront/juego/MainActivity.java'));

/* 3) iconos */
const copyDir = (src, dst) => { fs.mkdirSync(dst, { recursive: true }); for (const f of fs.readdirSync(src)) { const s = path.join(src, f), d = path.join(dst, f); if (fs.statSync(s).isDirectory()) copyDir(s, d); else fs.copyFileSync(s, d); } };
copyDir(X('res'), A('app/src/main/res'));

/* 4) firma fija y versión */
fs.copyFileSync(X('hellfront.keystore'), A('app/hellfront.keystore'));
let g = fs.readFileSync(A('app/build.gradle'), 'utf8');
const run = parseInt(process.env.GITHUB_RUN_NUMBER || '1', 10);
g = g.replace(/versionCode \d+/, 'versionCode ' + run).replace(/versionName "[^"]*"/, 'versionName "1.' + run + '"');
if (!g.includes('signingConfigs')) {
  g = g.replace('    buildTypes {', `    signingConfigs {
        familia {
            storeFile file('hellfront.keystore')
            storePassword 'hellfront123'
            keyAlias 'hellfront'
            keyPassword 'hellfront123'
        }
    }
    buildTypes {
        debug {
            signingConfig signingConfigs.familia
        }`);
}
fs.writeFileSync(A('app/build.gradle'), g);
console.log('Proyecto de Android listo (versión 1.' + run + ')');
