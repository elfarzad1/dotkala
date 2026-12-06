let loadPromise: Promise<void> | null = null;
let loaded = false;

export function ensureModelViewer(): Promise<void> {
  if (loaded) return Promise.resolve();
  if (typeof window !== 'undefined' && typeof customElements !== 'undefined' && customElements.get('model-viewer')) {
    loaded = true;
    return Promise.resolve();
  }
  if (!loadPromise) {
    loadPromise = import('@google/model-viewer')
      .then(async () => {
        if (typeof customElements !== 'undefined' && typeof customElements.whenDefined === 'function') {
          await Promise.race([
            customElements.whenDefined('model-viewer'),
            new Promise((resolve) => setTimeout(resolve, 4000)),
          ]);
        }
        loaded = true;
      })
      .catch((err) => {
        loadPromise = null;
        throw err;
      });
  }
  return loadPromise;
}
