# Bootcamp ARENA · Semillero de Inteligencia Artificial

Sitio del bootcamp interno basado en el material de [ARENA](https://learn.arena.education): cronograma interactivo, módulos, metodología y recursos.

Es un sitio estático (HTML, CSS y JavaScript, sin dependencias ni paso de compilación).

## Estructura

```
index.html              Página
styles.css              Estilos
app.js                  Cronograma interactivo y render de contenido
data/cronograma.json    Fuente de verdad: módulos, sesiones y recursos
```

## Cómo actualizar el cronograma

Todo el contenido sale de `data/cronograma.json`. Hay dos formas de cambiarlo:

**Desde la página (recomendado)**
1. Abrir el sitio y pulsar **Editar cronograma**.
2. Seleccionar una sesión para cambiar su fecha, tipo, módulo, parte o secciones. También se pueden agregar, duplicar o eliminar sesiones.
3. Pulsar **Descargar cronograma.json**.
4. Reemplazar `data/cronograma.json` en el repositorio con el archivo descargado y hacer commit. Vercel publica el cambio automáticamente.

Los cambios hechos en modo edición se guardan solo en el navegador de quien edita hasta que se publique el archivo. **Descartar cambios** vuelve a la versión publicada.

**Editando el JSON directamente**
Cada sesión tiene esta forma:

```json
{ "id": "s01", "fecha": "2026-12-28", "tipo": "teoria", "modulo": "M0", "parte": "", "secciones": ["0.0", "0.1"] }
```

- `tipo`: `teoria` o `practica`.
- `modulo`: `M0` a `M4`.
- `secciones`: códigos definidos en el módulo correspondiente.

## Ver en local

```bash
npx serve .
# o
python3 -m http.server 8000
```

Abrir el `index.html` directamente desde el sistema de archivos no funciona, porque el navegador bloquea la carga del JSON.

## Despliegue en Vercel

1. Importar el repositorio en Vercel.
2. Framework preset: **Other**. Sin comando de build. Directorio de salida: la raíz del repositorio.
3. Desplegar.
