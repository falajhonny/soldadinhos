import { defineConfig } from 'vitest/config';

/** Medindo cobertura: o codigo instrumentado roda ~4x mais devagar. */
const coverage = process.argv.some((a) => a.startsWith('--coverage'));

export default defineConfig({
  test: {
    environment: 'node',
    include: ['tests/core/**/*.test.ts', 'tests/edge/**/*.test.ts', 'tests/render/**/*.test.ts'],
    reporters: ['default'],
    env: { COVERAGE: coverage ? '1' : '' },
    // instrumentado e com tudo em paralelo, testes de poucos segundos passam de 5 s
    testTimeout: coverage ? 60_000 : 5_000,
    coverage: {
      provider: 'v8',
      include: ['src/core/**/*.ts'],
      reporter: ['text-summary', 'json', 'html'],
      // piso: a cobertura do nucleo nao pode cair (npm run coverage)
      thresholds: { statements: 98.5, branches: 96, functions: 100, lines: 99.3 },
    },
  },
});
