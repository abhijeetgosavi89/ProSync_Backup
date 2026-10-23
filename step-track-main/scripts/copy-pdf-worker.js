/**
 * Copies the pdf.js worker (used by the Material Library PDF viewer) into /public,
 * so it always matches the installed pdfjs-dist version. Runs after `npm install`.
 * Saved with a .js extension so every web server sends it with a JavaScript content type.
 */
const fs = require("fs");
const path = require("path");

try {
  const src = require.resolve("pdfjs-dist/build/pdf.worker.min.mjs", { paths: [require.resolve("react-pdf")] });
  const dest = path.join(__dirname, "..", "public", "pdf.worker.min.js");
  fs.copyFileSync(src, dest);
  console.log(`[pdf-worker] copied ${path.relative(process.cwd(), src)} → public/pdf.worker.min.js`);
} catch (e) {
  console.warn("[pdf-worker] skipped:", e.message);
}
