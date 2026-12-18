// Tür denetimi (npm run typecheck) için genel tanımlar. Eklentiye paketlenmez.

/** Klasik service worker'da tanımlı; DOM kütüphanesinde yok. */
declare function importScripts(...urls: string[]): void;

interface Window {
  /** İçerik betiklerinin ortak ad alanı (src/content/util.js). */
  RepoLens: any;
  /** Saf yardımcılar (src/shared/core.js). */
  RepoLensCore: typeof import('../src/shared/core.js');
}
