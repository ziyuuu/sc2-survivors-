import type {SourceEffectDefinition} from './types';

/** The M3 exporter emits one source definition per actor. The runtime loads the JSON bytes. */
declare const catalog:Record<string,SourceEffectDefinition>;
export default catalog;
