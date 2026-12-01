import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { authServer } from "./vite.auth";
import { haravanProxy } from "./vite.haravan";
import { ocrProxy } from "./vite.ocr";
import { zaloProxy } from "./vite.zalo";

export default defineConfig({
  plugins: [react(), tailwindcss(), authServer(), haravanProxy(), ocrProxy(), zaloProxy()],
  server: { port: 5173 },
  // Ban chay tren VPS (systemd + nginx): `vite preview` chi phuc vu host trong
  // danh sach duoi day, neu khong se tra 403 "Blocked request. This host ...".
  preview: {
    port: 4173,
    allowedHosts: ["operations-center-umbomilk-boiboi.duckdns.org", ".duckdns.org"],
  },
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
