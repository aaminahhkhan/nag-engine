// Saxes 6's published generic declarations predate TypeScript 6.
// Isolate the small namespace-aware event surface we actually use, without
// disabling type checking of the app or unrelated dependencies.
import {SaxesParser} from 'saxes';
export function createWordXmlParser(){
 return new SaxesParser({xmlns:true});
}
