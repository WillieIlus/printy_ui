import { defineVitestConfig } from '@nuxt/test-utils/config'

export default defineVitestConfig({
  test: {
    environment: 'nuxt',
    environmentOptions: {
      nuxt: {
        domEnvironment: 'happy-dom',
      },
    },
    globals: true,
    hookTimeout: 60000,
    testTimeout: 30000,
    exclude: [
      '**/node_modules/**',
      '**/.nuxt/**',
      '**/.output/**',
      '**/_archive/**',
      '**/new-design/**',
      '**/pushtogithub/**',
      '**/printy_ui-figma-export/**',
    ],
    passWithNoTests: true,
  },
})