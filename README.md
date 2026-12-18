# Bootcamp ARENA · Semillero de Inteligencia Artificial

Sitio del bootcamp interno basado en el material de [ARENA](https://learn.arena.education): cronograma interactivo, módulos, metodología y recursos.

Es un sitio estático (HTML, CSS y JavaScript, sin dependencias ni paso de compilación) con una función de Vercel para guardar el cronograma.

## Estructura

```
index.html              Página
styles.css              Estilos
app.js                  Cronograma interactivo y render de contenido
data/cronograma.json    Fuente de verdad: módulos, sesiones y recursos
api/guardar.js          Función de Vercel que guarda el cronograma en GitHub
```

## Cómo actualizar el cronograma

Todo el contenido sale de `data/cronograma.json`.

**Desde la página (recomendado)**
1. Abrir el sitio y pulsar **Editar cronograma**.
2. Para cambiar cuánto dura un módulo, usar **Duración por módulo**: escribir las semanas de cada módulo y pulsar **Reorganizar cronograma**. Las fechas se recalculan en orden (dos sesiones por semana, miércoles y sábado, saltando las semanas de `plan.saltar`) y las secciones se reparten entre las semanas.
3. Para agregar una sesión, pulsar **Agregar sesión**, escoger el módulo y la fecha (una de las del módulo o «Al final del módulo»). El cronograma se reacomoda solo: cada módulo empieza un miércoles con sus sesiones seguidas; si un módulo termina en miércoles, ese sábado queda libre. Lo mismo al eliminar una sesión.
4. Seleccionar una sesión para cambiar su fecha, tipo, módulo, parte o secciones.
5. Escribir la clave de edición (y, opcionalmente, el nombre) y pulsar **Guardar para todos**.

La página envía el cronograma a la función `api/guardar.js`, que valida los datos y hace commit de `data/cronograma.json` en este repositorio. Vercel publica la nueva versión en uno o dos minutos. Cada cambio queda en el historial de commits, así que se puede revisar o revertir.

Mientras se edita, los cambios quedan como borrador en el navegador de quien edita; una barra inferior indica cuántos cambios hay sin publicar. **Descartar cambios** vuelve a la versión publicada y **Descargar copia** baja el JSON.

**Editando el JSON directamente**

```json
{ "id": "s01", "fecha": "2026-12-28", "tipo": "teoria", "modulo": "M0", "parte": "", "secciones": ["0.0", "0.1"] }
```

- `tipo`: `teoria` o `practica`.
- `modulo`: `M0` a `M4`.
- `secciones`: códigos definidos en el módulo correspondiente.

## Configuración del guardado compartido

En Vercel, *Settings › Environment Variables*:

| Variable | Valor |
|---|---|
| `GITHUB_TOKEN` | Token *fine-grained* de GitHub con acceso solo a este repositorio y permiso **Contents: Read and write**. |
| `EDIT_PASSWORD` | La clave de edición que se comparte con los monitores. |
| `GITHUB_REPO` | Opcional. Por defecto `Juanxo17/bootcamp-arena`. |
| `GITHUB_BRANCH` | Opcional. Por defecto `main`. |

Después de agregar o cambiar variables hay que volver a desplegar. El token nunca va en el código.

## Ver en local

```bash
npx serve .
# o
python3 -m http.server 8000
```

Abrir el `index.html` directamente desde el sistema de archivos no funciona, porque el navegador bloquea la carga del JSON. En local, el guardado compartido solo funciona con `vercel dev`.

## Despliegue en Vercel

1. Importar el repositorio en Vercel.
2. Framework preset: **Other**. Sin comando de build. Directorio de salida: la raíz del repositorio.
3. Configurar las variables de entorno de la sección anterior.
4. Desplegar. Vercel detecta la función de `api/` automáticamente.
