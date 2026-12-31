# Calorías: Samsung (APK) y iPhone (web instalable)

## Publicar (una sola vez)
1. Crea en GitHub un repositorio **público** y vacío. El código no lleva tus datos ni tu clave.
2. Sube todo el contenido de esta carpeta, incluida `.github`, a la rama `main`.
3. En el repositorio: **Settings → Pages → Source: GitHub Actions**.
4. **Settings → Secrets and variables → Actions → New repository secret**.
   Nombre: `FIRMA_BASE64`. Valor: el texto completo de `firma-para-github.txt`.
5. **Actions → APK y web → Run workflow**, y espera a que quede en verde.

No subas `firma-para-github.txt` al repositorio. Guárdalo: es la firma de tu app.

## Instalar en Samsung
En el teléfono, abre **Releases** del repositorio, descarga `Calorias.apk` y permite instalarlo.

## Instalar en iPhone
1. Abre en **Safari** la dirección `https://TU-USUARIO.github.io/NOMBRE-DEL-REPOSITORIO/`.
2. Toca **Compartir → Agregar a pantalla de inicio**.
3. Úsala siempre desde ese ícono, y crea tu plan ahí: Safari y el ícono guardan datos por separado.

## Activar la foto con IA (en cada teléfono)
1. Consigue una clave:
   - **Gemini (tiene plan gratis):** en https://aistudio.google.com/apikey. Con el plan gratis, Google puede usar y revisar lo que envíes.
   - **Claude (de pago):** en platform.claude.com, con créditos cargados.
2. En la app: **Perfil → Foto con IA**, pega la clave y toca "Guardar y probar".

La app reconoce sola de cuál es. La clave queda solo en ese teléfono; no la pegues en ningún archivo de este proyecto.

## Buscar alimentos y códigos de barras
En **Agregar**: la lista de alimentos comunes funciona sin internet (valores aproximados). Los productos envasados y los códigos de barras se consultan en [Open Food Facts](https://world.openfoodfacts.org) (licencia ODbL) y no necesitan clave de IA.

## Cambiar algo
La pantalla está en `web/index.html` y la conexión con la IA en `web/ia.js`.
Cada cambio subido a `main` actualiza el iPhone y genera un APK nuevo.
La app avisa sola cuando hay una versión más nueva (desde la 1.5).

## Importante
- Cada teléfono tiene su propio diario. No se sincronizan.
- Si desinstalas la app o borras los datos, el diario se pierde.
