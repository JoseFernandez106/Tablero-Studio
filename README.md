# Tablero Studio — Analizador de Ajedrez con Stockfish 19

Aplicación web estática de análisis táctico y posicional de partidas de ajedrez impulsada por **Stockfish 19 WASM** (ejecutado 100% en el navegador mediante Web Workers), compatible con despliegue directo en **Vercel** y **Netlify** desde **GitHub**.

## Características Principales

- **Analizador PGN Completo**: Pega cualquier partida PGN, carga archivos `.pgn`, o selecciona partidas clásicas de ejemplo.
- **Motor Stockfish 19 WASM**: Evaluación en tiempo real MultiPV (3 mejores líneas), barra de ventaja y análisis completo jugada por jugada.
- **Métricas de Revisión Avanzadas**:
  - Precisión (%) para Blancas y Negras basada en Win% y pérdida de centipeones.
  - Elo estimado de rendimiento en la partida.
  - Clasificación táctica de cada jugada: **Brillante (`!!`)**, **Genial (`!`)**, **Mejor**, **Excelente**, **Bueno**, **Libro**, **Imprecisión (`?!`)**, **Error (`?`)** y **Grave (`??`)**.
  - Desglose por fases de juego (**Apertura**, **Medio Juego**, **Final**).
  - Gráfica interactiva de evaluación y modo **"Reintentar Errores"** para entrenar las jugadas falladas.
- **Conexión Directa con Chess.com y Lichess**: Busca cualquier nombre de usuario público para explorar sus estadísticas, archivos mensuales y cargar partidas directamente en el tablero.
- **Explorador de Posiciones (FEN) y Aperturas**: Analiza cualquier posición FEN con base de maestros y tablero interactivo libre.
- **Exportación a PDF Profesional**: Descarga un informe completo en PDF con resumen estadístico, gráfica de ventaja, diagramas de momentos críticos con flechas y tabla completa de jugadas.

## Desarrollo Local

```bash
npm install
npm run dev
```

La aplicación estará disponible en `http://localhost:3000`.

## Despliegue en Vercel o Netlify desde GitHub

1. Sube este repositorio a tu cuenta de **GitHub**.
2. En **Vercel** o **Netlify**, importa el repositorio.
3. Los archivos `vercel.json` y `netlify.toml` ya están preconfigurados:
   - **Build command**: `npm run build`
   - **Output directory**: `dist`
   - Los binarios `public/stockfish/stockfish-19-lite-single.js` y `.wasm` se sirven estáticamente sin requerir servidor backend ni cabeceras `Cross-Origin-Opener-Policy`.
