import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  base: process.env.PUBLIC_BASE||'./',
  plugins: [react()],
  server: { watch: { ignored: ['**/output/**','**/.playwright-cli/**','**/public/mediapipe/**'] } },
})
