import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";
import tsconfigPaths from "vite-tsconfig-paths";
export default defineConfig({ plugins: [react(), tsconfigPaths()], test: { environment: "jsdom", setupFiles: ["./vitest.setup.ts"], include: ["__tests__/**/*.test.ts", "__tests__/**/*.test.tsx"] } });
