import { defineConfig } from "vite"
import react from "@vitejs/plugin-react"
import path from "node:path"
import { fileURLToPath } from "node:url"
import { execSync } from "node:child_process"

const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)

// Stamped into the bundle so a running page can say which build it is. Without
// it, "is this the new code or a cached copy?" costs a round trip every time
// something looks unchanged after a deploy.
const BUILD_ID = (() => {
  try {
    return execSync("git rev-parse --short HEAD").toString().trim()
  } catch {
    return "dev"
  }
})()

export default defineConfig({
  define: {
    __BUILD_ID__: JSON.stringify(BUILD_ID),
  },
  plugins: [react()],
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
  },
  build: {
    chunkSizeWarningLimit: 800,
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (!id.includes("node_modules")) return
          if (id.includes("firebase")) return "vendor-firebase"
          if (id.includes("recharts") || id.includes("d3-")) return "vendor-charts"
          if (id.includes("konva") || id.includes("perfect-freehand")) return "vendor-canvas"
          if (id.includes("pdfjs-dist")) return "vendor-pdf"
          if (id.includes("jspdf") || id.includes("html2canvas")) return "vendor-export"
          if (id.includes("react-quill") || id.includes("quill")) return "vendor-editor"
          if (id.includes("react-dom") || id.includes("react-router") || /node_modules[\\/]react[\\/]/.test(id)) {
            return "vendor-react"
          }
        },
      },
    },
  },
})
