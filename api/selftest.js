import handler from './comments.js';
import { list, del } from '@vercel/blob';
const run = (method, body) => new Promise(done => { const r = { code: 0, setHeader() {}, status(c) { this.code = c; return this; }, json(d) { done({ code: this.code, d }); }, end() { done({ code: this.code }); } }; handler({ method, body }, r).catch(e => done({ error: String(e) })); });
export default async function (req, res) {
  const out = {};
  out.empty = await run('POST', { name: '', text: '' });
  out.link = await run('POST', { name: 'Self test', shoot: 'Portraits', text: 'see https://example.com' });
  out.post = await run('POST', { name: 'Self test', shoot: 'Birthday party', text: 'Checking that comments save.' });
  out.read = await run('GET');
  const { blobs } = await list({ prefix: 'comments/' });
  const mine = []; for (const b of blobs) { const j = await (await fetch(b.url)).json(); if (j.name === 'Self test') mine.push(b.url); }
  if (mine.length) await del(mine);
  out.deleted = mine.length; out.left = (await list({ prefix: 'comments/' })).blobs.length;
  res.status(200).json(out);
}
