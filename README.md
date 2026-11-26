# Dinerico

App web instalable (PWA) para llevar tus finanzas con un método sencillo:

1. **Cobras** → Dinerico te pregunta cuánto ha entrado.
2. **Apartas** la inversión y los **gastos fijos** del mes.
3. **Vives con un presupuesto semanal** que se repone cada lunes (repones lo que gastaste).
4. **Lo que queda** se reparte entre colchón, objetivos y una **hucha libre** para caprichos u ofertas. Lo que sobra de las semanas va al ahorro al cerrar el mes.

## Pantallas

- **Inicio**: lo que te queda esta semana (y cuánto al día), el desglose del mes y tu dinero apartado.
- **Gastos**: gastos por semana con lo que sobró o te pasaste; filtro por categoría (comida, súper, ocio, transporte, compras, otros). Cada gasto sale de la semana o de la hucha.
- **Ahorro**: colchón (meses de vida cubiertos), hucha libre, objetivos con plazo e inversiones (lo metido, lo que vale y la ganancia).
- **Informe**: ahorrado e invertido del mes, semanas frente al presupuesto, en qué se va el dinero, consejos y comparación con meses anteriores.
- **Ajustes** (⚙️): sueldo, día de cobro, presupuesto semanal, inversión mensual, gastos fijos, cuenta en la nube, copias.

Reparto recomendado de lo que queda: la mitad al colchón mientras no cubra los meses elegidos; después, lo que necesitan los objetivos para llegar a su fecha (hasta el 60 % del resto); y lo demás, a la hucha libre. Todo editable antes de aceptarlo.

## Publicarla en GitHub Pages

1. Crea un repositorio nuevo en GitHub, por ejemplo `dinerico` (público, o privado si tienes un plan que permita Pages en privados).
2. Sube el contenido de esta carpeta a la raíz del repositorio:
   ```bash
   cd dinerico
   git init
   git add .
   git commit -m "Dinerico"
   git branch -M main
   git remote add origin https://github.com/TU_USUARIO/dinerico.git
   git push -u origin main
   ```
3. En el repositorio, ve a **Settings → Pages**, en *Build and deployment* elige **Deploy from a branch**, rama `main` y carpeta `/ (root)`. Guarda.
4. En uno o dos minutos estará en `https://TU_USUARIO.github.io/dinerico/`.
5. En el móvil, ábrela y usa **Añadir a pantalla de inicio** (Chrome: menú ⋮ → *Instalar aplicación*; Safari: Compartir → *Añadir a pantalla de inicio*).

No hace falta compilar nada: son archivos estáticos (HTML, CSS y módulos JavaScript sin dependencias).

### Actualizar

Cuando cambies archivos, sube la versión en `sw.js` (`const VERSION = 'dinerico-v2'`) para que los móviles descarguen la nueva versión, y haz `git push`.

### Probar en local

```bash
python3 -m http.server 8000
# abre http://localhost:8000
```

## Cuenta en la nube (opcional, gratis)

Sin configurar nada, Dinerico guarda los datos solo en el dispositivo. Para que cada usuario pueda crear una cuenta (con Google o con email) y sus datos se guarden siempre y se sincronicen entre dispositivos, conecta un proyecto de Firebase (plan gratuito Spark, sin tarjeta):

1. Entra en <https://console.firebase.google.com>, pulsa **Crear un proyecto**, llámalo `dinerico` (Google Analytics no hace falta).
2. **Compilación › Authentication › Comenzar**. En *Método de inicio de sesión* activa **Google** (elige tu email de asistencia) y **Correo electrónico/contraseña**.
3. En **Authentication › Configuración › Dominios autorizados**, añade `yokki21.github.io` (o tu dominio).
4. **Compilación › Firestore Database › Crear base de datos**, ubicación en Europa (por ejemplo `eur3`), en **modo producción**.
5. En **Firestore › Reglas**, pega esto y pulsa **Publicar** (cada usuario solo puede leer y escribir sus propios datos):
   ```
   rules_version = '2';
   service cloud.firestore {
     match /databases/{database}/documents {
       match /users/{uid}/{document=**} {
         allow read, write: if request.auth != null && request.auth.uid == uid;
       }
     }
   }
   ```
6. **⚙ Configuración del proyecto › Tus apps › Web (`</>`)**, regístrala como `Dinerico` (sin Hosting) y copia el objeto `firebaseConfig`.
7. Pégalo en `js/cloud-config.js` (`export const firebaseConfig = { ... };`), sube `VERSION` en `sw.js` y haz `git push`.

La `apiKey` de Firebase no es secreta: identifica el proyecto, y la seguridad la dan las reglas del paso 5. Si el usuario tiene PIN, los datos se suben cifrados con él (AES-256) y ni el administrador del proyecto puede leerlos.

## Datos y privacidad

- Sin cuenta, cada navegador guarda sus propios datos; para pasar a otro móvil se usa una copia (**Ajustes → Copias de seguridad**). Con cuenta se sincronizan solos.
- Borrar los datos del navegador borra los de la app. Dinerico recuerda hacer copia cada 14 días (configurable).
- Si activas el PIN y lo olvidas, los datos cifrados no se pueden recuperar.
- Lo que escribes en el asistente se guarda al momento como borrador: si sales de la app y vuelves, sigue ahí.
- Las conexiones externas son Firebase (solo si hay cuenta) y las de tipos de cambio y precios: `api.frankfurter.dev`, `api.coingecko.com` y `www.alphavantage.co` (solo si pones tu clave).

## Estructura

```
index.html            marco de la app
manifest.webmanifest  datos de instalación (PWA)
sw.js                 caché para funcionar sin conexión
css/app.css           estilos
js/app.js             arranque, bloqueo y enrutado (#/ruta)
js/store.js           guardado local y copias
js/model.js           modelo de datos y categorías
js/calc.js            semanas, meses, bolsas, reparto e informe
js/actions.js         apuntar gasto, nómina y reparto, bolsas, fijos
js/cloud.js           cuenta (Firebase) y sincronización
js/views/*.js         pantallas
```

