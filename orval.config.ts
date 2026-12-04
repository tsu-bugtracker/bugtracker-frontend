import { defineConfig } from 'orval';

export default defineConfig({
  bugtracker: {
    input: {
      target: 'https://api.bugtracker.orexi4.ru/v3/api-docs',
    },
    output: {
      mode: 'tags-split',
      target: './src/api/generated',
      schemas: './src/api/generated/model',
      client: 'react-query',
      httpClient: 'axios',
      clean: true,
      override: {
        mutator: {
          path: './src/api/http.ts',
          name: 'customInstance',
        },
      },
    },
  },
});
