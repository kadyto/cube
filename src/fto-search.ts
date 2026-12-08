/// <reference types="vite/client" />

export async function searchFto(facelets: number[]): Promise<string | null> {
  // The standalone HTML imports the app from a blob. Cube's CSP requires a same-origin worker.
  const { default: FtoSearchWorker } = import.meta.url.startsWith('blob:')
    ? await import('./fto-search.worker?worker&inline')
    : await import('./fto-search.worker?worker');
  const worker = new FtoSearchWorker();
  try {
    return await new Promise<string | null>((resolve, reject) => {
      worker.onmessage = (event: MessageEvent<string | null>) => resolve(event.data);
      worker.onerror = (error) => reject(new Error(error.message));
      worker.onmessageerror = () => reject(new Error('No se pudo leer la solución del FTO.'));
      worker.postMessage(facelets);
    });
  } finally {
    worker.terminate();
  }
}
