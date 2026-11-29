export {};

declare global {
  interface OfflineWorkerConfig {
    version: string;
    build: string;
    precache: readonly string[];
    cachePrefix: string;
    shell?: string;
    /** Path prefixes, relative to the scope, that the worker never answers. */
    passthrough?: readonly string[];
  }
  function offlineWorker(config: OfflineWorkerConfig): void;
  interface ServiceWorkerGlobalScope {
    offlineWorker: typeof offlineWorker;
  }
}
