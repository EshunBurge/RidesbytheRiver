import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
export default defineConfig({ base:'./', plugins:[react()], assetsInclude:['**/*.glb'], build:{ chunkSizeWarningLimit: 4000, assetsInlineLimit: 4000000 } })
