# HELLFRONT 1918 Online — enlaces

- **Es un juego privado**: para abrirlo y para entrar en salas hace falta la clave. La clave no está en este repositorio (es público); aquí solo hay una huella que no permite recuperarla. Para cambiarla: Render → el servicio → *Environment* → variable `HF_CLAVE`.
- **Jugar en el navegador** (PC, Android, iPhone): `https://hellfront.onrender.com/1918/` y escribe la clave una vez.
- **iPhone**: abre el enlace con la clave en Safari → Compartir → **Agregar a pantalla de inicio**. Desde ese icono abre a pantalla completa y el juego queda guardado en el teléfono.
- **App de Android**: `https://github.com/ChalitoC/hellfront/releases/latest/download/HELLFRONT1918.apk`. Pide la clave la primera vez que entras en línea.
- **Jugar juntos**: menú → **En línea** → **Crear sala** → **Compartir enlace**. Conviene que cree la sala el PC más potente. El enlace que se comparte ya lleva la clave: mándalo solo a quien quieras que juegue.
- **Si se corta la conexión**, el invitado vuelve solo a la partida y conserva sus bajas y puntos. Si se va el anfitrión, la partida termina.
- **Celular**: Opciones o Pausa → **Personalizar botones** (mover, tamaño, opacidad, ocultar). También hay segundo botón de disparo y autoapuntado (Apagado, Suave, Normal, Fuerte).
- El modo Operaciones es solo contra bots.
- Usa el mismo servidor que el HELLFRONT de demonios, que sigue en `https://hellfront.onrender.com/` sin clave.

---

# HELLFRONT en línea: guía paso a paso

Tú juegas en el PC y eres el **anfitrión**. Tu papá (en Estados Unidos) y tu hermana usan el **APK** en su Android.
Hay que preparar dos cosas, y **solo una vez**:

1. **El servidor** en Render (gratis): es el punto de encuentro por Internet.
2. **El APK**, que GitHub compila solo y deja en un enlace para descargarlo desde el móvil.

Todo se hace **desde el navegador**. No hace falta instalar programas ni escribir comandos. Calcula unos 20 minutos.

---

## Paso 1 · Subir la carpeta a GitHub (5 min)

1. Entra en **github.com** y crea una cuenta gratis (*Sign up*).
2. Arriba a la derecha pulsa **+** → **New repository**.
   - *Repository name*: `hellfront`
   - Déjalo en **Public**, para que tu papá pueda descargar el APK sin cuenta.
   - Pulsa **Create repository**.
3. En la página que aparece, pulsa el enlace **uploading an existing file**.
4. Descomprime el zip en tu PC, abre la carpeta y **arrastra TODO su contenido** a la página de GitHub: las carpetas `public`, `scripts`, `android-extra`, `.github` y los archivos sueltos.
5. Abajo pulsa **Commit changes** y espera a que termine de subir.
6. Comprueba que en la lista aparece la carpeta **`.github`**. Si no está:
   - Pulsa **Add file → Create new file** y escribe como nombre `.github/workflows/android.yml`.
   - Abre ese mismo archivo del zip con el Bloc de notas, copia todo y pégalo.
   - Pulsa **Commit changes**.

## Paso 2 · Crear el servidor en Render (5 min)

1. Entra en **render.com** → **Get Started** → **regístrate con tu cuenta de GitHub**. No piden tarjeta.
2. Pulsa **New +** → **Blueprint** → elige el repositorio `hellfront` → **Apply**.
3. Espera a que salga **Live** (2–4 minutos).
4. Copia la dirección que te da, algo como `https://hellfront-xxxx.onrender.com`. **Ábrela en tu PC: ya puedes jugar desde ahí.**

> El servidor gratis se duerme si nadie juega en 15 minutos. Al volver a entrar tarda **~1 minuto** en despertar; si da error, espera un poco y reintenta. Mientras jugáis no se duerme.

## Paso 3 · Poner la dirección del servidor dentro del APK (1 min)

1. En GitHub, abre tu repositorio → carpeta `public` → archivo `config.js`.
2. Pulsa el **lápiz** ✏️ (Edit).
3. Cambia la última línea para que quede con tu dirección de Render, entre comillas:
   ```
   window.HF_SERVER = 'https://hellfront-xxxx.onrender.com';
   ```
4. Pulsa **Commit changes**. Render se actualiza solo y GitHub vuelve a compilar el APK con la dirección dentro.

## Paso 4 · Descargar el APK (espera 5–10 min)

1. En tu repositorio, pestaña **Actions**: verás la tarea «APK de Android» girando. Cuando salga ✅ verde, ya está.
2. El APK queda siempre en este enlace (cambia `TU_USUARIO` por tu usuario de GitHub):
   ```
   https://github.com/TU_USUARIO/hellfront/releases/latest/download/HELLFRONT.apk
   ```
3. **Manda ese enlace por WhatsApp** a tu papá y a tu hermana. En el móvil:
   - Tocan el enlace → se descarga `HELLFRONT.apk` → lo abren.
   - Android pedirá permiso para **instalar apps de fuentes desconocidas**: lo permiten.
   - Si sale un aviso de Play Protect, tocan **Instalar de todas formas**.
4. Cuando cambies algo, el enlace descarga la versión nueva. Se instala encima de la anterior sin desinstalar nada.

---

## Cómo jugar juntos

1. **Tú (PC):** abre tu dirección de Render → **En línea** → escribe tu nombre → **Crear sala**. Sale un código de 4 letras.
2. Pulsa **Compartir código**: se copia un mensaje para pegarlo en WhatsApp.
3. **Ellos (APK):** abren HELLFRONT → **En línea** → escriben su nombre y el código → **Unirse**.
4. Cuando estén todos, pulsas **Iniciar partida**. Si alguien entra tarde, se suma a la batalla en curso.

**Para ti, como anfitrión:** no minimices el navegador mientras jugáis, o la partida se congela para todos. La pausa no detiene la batalla.

## Controles en el celular

- **Joystick (izquierda):** para caminar. Si lo mantienes hacia delante un momento, **echa a correr solo**.
- **Mirar:** arrastra el dedo por la mitad derecha.
- **✹ Disparar:** el botón grande. Con el dedo encima también puedes mirar.
- **◎ Apuntar:** se activa y desactiva con cada toque.
- **Saltar, Agachar, Tumbar:** los tres botones junto al disparo.
- **Armas (abajo):** tocas el arma, la pistola o el **sable** para cambiar. Si tocas otra vez el arma que llevas, recargas.
- **Granada y dispositivos:** en la misma barra de abajo. Tocas uno y lo usas.
- **Mapa:** tocas el minimapa para abrirlo y tocas la pantalla para cerrarlo.
- **Órdenes:** abre una rueda con Atacar, Defender, Seguirme, Mantener, Munición, Médico, Avistar y Gracias.
- **Botón de acción:** aparece solo cuando hay algo que hacer (montar a caballo, reanimar con la jeringa, reparar, rendirse…).
- **Marcador:** mantén el dedo sobre los puntos de arriba.

## Probar sin Internet (opcional, misma WiFi)

Si tienes Node.js instalado, ejecuta en esta carpeta `npm install --omit=dev` y luego `npm start`. Después abre `http://localhost:3000`. Los móviles de la misma WiFi usan la dirección que sale en pantalla; en el APK se escribe en **En línea → Servidor**.

## Lo que hay que saber

- Es **cooperativo**: los 3 en el mismo bando contra la IA.
- Solo el anfitrión recibe las ofertas de unidad especial y élite.
- De los demás se ven los disparos, las explosiones y las bolas de fuego; las granadas, solo al explotar.
- Uso de datos: unos 40–60 KB/s por móvil. Va bien con WiFi o 4G.

## Sonidos (HELLFRONT 1918 Online)
Todos son de uso libre (CC0):
- Disparos y recargas: *The Free Firearm Sound Library*, de Ben Jaszczak, Brian Nelson, Kevin Heras y Matthew Nanney.
- Pasos, golpes y tierra: Kenney (kenney.nl) y la colección CC0-Public-Domain-Sounds.
- Guerra a lo lejos: garsipal (Red Eclipse).
