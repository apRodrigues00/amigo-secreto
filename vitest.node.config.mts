import { defineConfig } from 'vitest/config';

// Testes que rodam em Node (fora do navegador): regras do Firestore no emulador e blindagem.
export default defineConfig({
  test: {
    environment: 'node',
    include: ['tests/**/*.spec.ts'],
    testTimeout: 30_000,
    hookTimeout: 60_000,
    fileParallelism: false,
  },
});
