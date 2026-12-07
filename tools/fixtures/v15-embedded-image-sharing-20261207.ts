import type {ImageBitmapLoader} from 'three';
import type {GLTFParser} from 'three/addons/loaders/GLTFLoader.js';
import {SharedImageSources} from '../../src/render/loaders/shared-image-sources';

/** Original immutable GLB bitmaps only. Register on ManagedGLTFLoader for the
 * original formal edition. Packed tiers have their own source-family identity. */
export function originalEmbeddedImageSharing(sources = new SharedImageSources()) {
  return (parser: GLTFParser) => {
    const loadImage = parser.loadImageSource.bind(parser);
    const hashes = new Map<number, Promise<string>>();
    parser.loadImageSource = async (index, loader) => {
      const definition = parser.json.images[index];
      const view = definition.bufferView;
      const bitmap = loader as ImageBitmapLoader;
      if (view === undefined || !definition.mimeType || loader !== parser.textureLoader || !bitmap.isImageBitmapLoader) {
        return loadImage(index, loader);
      }
      let hash = hashes.get(view);
      if (!hash) {
        hash = Promise.resolve(parser.getDependency('bufferView', view)).then(async (bytes: ArrayBuffer) => {
          const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
          return Array.from(digest, byte => byte.toString(16).padStart(2, '0')).join('');
        });
        hashes.set(view, hash);
      }
      let identity: string;
      try { identity = await hash; }
      catch { return loadImage(index, loader); }
      // Three's ImageBitmapLoader always overrides colorSpaceConversion to none.
      const options = {...bitmap.options, colorSpaceConversion: 'none'};
      const key = JSON.stringify([identity, definition.mimeType, options]);
      let ownsDecode = false;
      let texture;
      try {
        texture = await sources.texture(key, () => {
          ownsDecode = true;
          return loadImage(index, loader);
        });
      } catch (error) {
        if (ownsDecode) throw error;
        // Another parser's abort or loader failure must not fail this model.
        return loadImage(index, loader);
      }
      texture.userData = {...definition.extras, mimeType: definition.mimeType};
      return texture;
    };
    return {name: 'v15_original_embedded_images'};
  };
}
