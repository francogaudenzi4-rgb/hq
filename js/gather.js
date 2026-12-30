// All records insights.js needs, collected once per change.
import { list, settings } from './store.js'; import { KINDS } from './insights.js';
let cache = null; addEventListener('hq-change', () => { cache = null; });
export const gather = () => cache ||= { settings: settings(), ...Object.fromEntries([...new Set([...KINDS, 'habit', 'moment', 'txn', 'relation', 'contact', 'person', 'book', 'stranger', 'movie', 'funlog', 'course', 'account'])].map(k => [k, list(k)])) };
