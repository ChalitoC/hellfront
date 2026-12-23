/* Convierte el proyecto de Android ya preparado (HELLFRONT) en la segunda app, HELLFRONT 1918:
   otro identificador (se instalan las dos a la vez), otro nombre, otro icono y los archivos de public/1918. */
const fs = require('fs'), path = require('path');
const R = path.join(__dirname, '..'), A = p => path.join(R, 'android/app', p);
let g = fs.readFileSync(A('build.gradle'), 'utf8');
g = g.replace(/applicationId\s*(=?)\s*["'][^"']+["']/, 'applicationId $1 "com.hellfront.juego1918"');
if (!g.includes('com.hellfront.juego1918')) throw new Error('No se encontró applicationId en build.gradle');
fs.writeFileSync(A('build.gradle'), g);
const sx = A('src/main/res/values/strings.xml'); let s = fs.readFileSync(sx, 'utf8');
s = s.replace(/(<string name="(?:app_name|title_activity_main)">)[^<]*/g, '$1HELLFRONT 1918 Online').replace(/(<string name="(?:package_name|custom_url_scheme)">)[^<]*/g, '$1com.hellfront.juego1918');
fs.writeFileSync(sx, s);
fs.rmSync(A('src/main/assets/public'), { recursive: true, force: true });
fs.cpSync(path.join(R, 'public/1918'), A('src/main/assets/public'), { recursive: true });
fs.cpSync(path.join(R, 'android-extra/res1918'), A('src/main/res'), { recursive: true });
console.log('Proyecto listo para HELLFRONT 1918');
