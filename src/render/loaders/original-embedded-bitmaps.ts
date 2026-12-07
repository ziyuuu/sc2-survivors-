import {DefaultLoadingManager, ImageBitmapLoader, type Loader} from 'three';
import type {GLTFParser} from 'three/addons/loaders/GLTFLoader.js';

type StockBitmapLoader = ImageBitmapLoader & {_abortController?: AbortController};
type BitmapLoad = ImageBitmapLoader['load'];

/** Original HTTP edition experiment. The stock GLTFParser still owns every
 * Texture, Source, sourceCache entry and textureCache entry. */
export function originalEmbeddedBitmapSharing() {
  const completed = new Map<string, WeakRef<ImageBitmap>>();
  const forget = new FinalizationRegistry<{key: string; ref: WeakRef<ImageBitmap>}>(({key, ref}) => {
    if (completed.get(key) === ref) completed.delete(key);
  });

  return (parser: GLTFParser) => {
    const stock = parser.loadImageSource.bind(parser);
    const hashes = new Map<number, Promise<string>>();
    parser.loadImageSource = (index, loader) => {
      const {bufferView, mimeType} = parser.json.images[index];
      if (bufferView === undefined || !mimeType || loader !== parser.textureLoader || !(loader instanceof ImageBitmapLoader) ||
          loader.load !== ImageBitmapLoader.prototype.load || loader.manager !== DefaultLoadingManager) return stock(index, loader);
      const bitmapLoader = loader as StockBitmapLoader;
      const load: BitmapLoad = (url, onLoad, onProgress, onError) => {
        const manager = bitmapLoader.manager, controller = bitmapLoader._abortController;
        if (!controller || !url.startsWith('blob:') || manager.resolveURL(url) !== url) {
          bitmapLoader.load(url, onLoad, onProgress, onError);
          return;
        }
        const signal = typeof AbortSignal.any === 'function'
          ? AbortSignal.any([controller.signal, manager.abortController.signal]) : controller.signal;
        const options = {...bitmapLoader.options, colorSpaceConversion: 'none'} as ImageBitmapOptions;
        const optionsKey = Object.entries(options).sort(([a], [b]) => a.localeCompare(b));
        // Each miss uses the stock Blob transport. Its options and per-loader
        // controller belong to this dispatch, even if abort() resets the loader.
        const transport = Object.create(bitmapLoader, {
          options: {value: options}, _abortController: {value: controller},
        }) as ImageBitmapLoader;
        const failed = (error: unknown) => {
          URL.revokeObjectURL(url);
          onError?.(error);
        };
        const decode = (key?: string) => {
          transport.load(url, bitmap => {
            if (key && bitmap.width > 0 && bitmap.height > 0) {
              const last = completed.get(key)?.deref();
              if (!last?.width || !last.height) {
                const ref = new WeakRef(bitmap);
                completed.set(key, ref);
                forget.register(bitmap, {key, ref});
              }
            }
            onLoad?.(bitmap);
          }, onProgress, failed);
        };
        const deliver = (bitmap?: ImageBitmap) => {
          manager.itemStart(url);
          try {
            if (signal.aborted) throw signal.reason;
            onLoad?.(bitmap!);
          } catch (error) {
            failed(error);
            manager.itemError(url);
          } finally {manager.itemEnd(url);}
        };
        let hash = hashes.get(bufferView);
        if (!hash) {
          hash = Promise.resolve().then(() => parser.getDependency('bufferView', bufferView) as Promise<ArrayBuffer>)
            .then(bytes => crypto.subtle.digest('SHA-256', bytes))
            .then(digest => Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, '0')).join(''));
          hashes.set(bufferView, hash);
        }
        void hash.then(identity => {
          const key = JSON.stringify([identity, mimeType, optionsKey]);
          const cached = completed.get(key)?.deref();
          if (signal.aborted || (cached?.width && cached.height)) deliver(cached);
          else decode(key);
        }, () => {
          if (signal.aborted) deliver();
          else decode();
        });
      };
      // The facade changes only the payload returned by load(). Even parser
      // cache hits and concurrent same-index clones follow Three's own path.
      return stock(index, {isImageBitmapLoader: true, load} as unknown as Loader);
    };
    return {name: 'v15_original_embedded_bitmaps'};
  };
}
