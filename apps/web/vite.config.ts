import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { haravanProxy } from "./vite.haravan";
import { ocrProxy } from "./vite.ocr";
import { zaloProxy } from "./vite.zalo";

export default defineConfig({
  plugins: [react(), tailwindcss(), haravanProxy(), ocrProxy(), zaloProxy()],
  server: { port: 5173 },
  build: {
    rollupOptions: {
      output: {
        manualChunks: {
          react: ["react", "react-dom", "react-router-dom"],
          motion: ["framer-motion"],
          icons: ["lucide-react"],
        },
      },
    },
  },
});
