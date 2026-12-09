import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// GitHub Pages serves this repo as a project page at https://<user>.github.io/disparities-map/,
// so built files (and `vite preview`) live under that path. `npm run dev` stays at /.
// Override with BASE_PATH=/ for a custom domain or BASE_PATH=/other-name/ for a renamed fork.
const PAGES_BASE = process.env.BASE_PATH ?? '/disparities-map/'

// https://vite.dev/config/
export default defineConfig(({ command, isPreview }) => ({
  base: command === 'build' || isPreview ? PAGES_BASE : '/',
  plugins: [react()],
}))
