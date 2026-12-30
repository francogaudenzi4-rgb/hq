// Calls to the `money` server function. Keys go straight to the server and are never kept on the device.
import { sb, demo, sync } from './store.js';

async function call(action, body = {}) {
  if (demo) throw new Error('Linking is off in the sample version');
  const { data, error } = await sb.functions.invoke('money', { body: { ...body, action } });
  if (!error) return data;
  const said = await error.context?.json?.().catch(() => null);
  throw new Error(said?.error || `The HQ server could not finish this${error.context?.status ? ` (HTTP ${error.context.status})` : ', so check your connection'}. Try again.`);
}
const thenPull = async p => { const r = await p; await sync().catch(() => {}); return r; };

/** {plaid:{hasKeys,links,used,max,waiting,error}, snaptrade:{hasKeys,links,waiting,error}, kalshi:{hasKeys,links,error}, polymarket:{hasKeys,links,error}, suggestions}; link = {id,name,error,note,updatedAt,accounts}. */
export const bankStatus = () => call('status');
/** plaid {clientId, secret}, snaptrade {clientId, consumerKey}, kalshi {keyId, privateKey}, polymarket {keyId, secretKey}. */
export const saveKeys = (provider, fields) => thenPull(call('saveKeys', { ...fields, provider }));
/** The page to open. linkId repairs an existing link. SnapTrade pages expire after 5 minutes. */
export const connect = async (provider, linkId) => (await call('connect', { provider, linkId })).url;
/** Safe to call any time, for example whenever the app comes back into view. `message` says what was linked and what went wrong. */
export const finish = provider => thenPull(call('finish', { provider }));
export const syncNow = () => thenPull(call('sync'));
export const disconnect = linkId => thenPull(call('disconnect', { linkId }));
