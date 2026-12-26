// Vercel serverless function: stores site comments in Vercel Blob.
// Setup: in your Vercel project → Storage → create a Blob store and connect it to this project.
// That adds BLOB_READ_WRITE_TOKEN automatically. Until then this answers 503 and the site shows "Comments open soon".
// Each comment is its own small JSON file under comments/, so two people posting at once never overwrite each other.
// To remove a comment: Vercel → Storage → your Blob store → delete the file under comments/.
import { put, list } from '@vercel/blob';

const SHOOTS = ['Portraits', 'Birthday party', 'Events', 'Corporate', 'Brand shoot', 'Drone videography', 'Photo editing', 'Other'];
const clean = (v, max) => String(v ?? '').replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, max);

async function readAll() {
  const { blobs } = await list({ prefix: 'comments/', limit: 1000 });
  const newest = blobs.sort((a, b) => new Date(b.uploadedAt) - new Date(a.uploadedAt)).slice(0, 100);
  const items = await Promise.all(newest.map(async b => {
    try { const r = await fetch(b.url); return r.ok ? await r.json() : null; } catch { return null; }
  }));
  return items.filter(Boolean);
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (!process.env.BLOB_READ_WRITE_TOKEN) return res.status(503).json({ error: 'Comment storage is not connected yet.' });

  if (req.method === 'GET') return res.status(200).json(await readAll());

  if (req.method === 'POST') {
    let body = req.body;
    if (typeof body === 'string') { try { body = JSON.parse(body); } catch { body = {}; } }
    body = body || {};
    if (body.website) return res.status(204).end();              // honeypot field filled → bot
    const item = {
      name: clean(body.name, 60),
      shoot: SHOOTS.includes(body.shoot) ? body.shoot : 'Other',
      text: clean(body.text, 800),
      t: Date.now()
    };
    if (!item.name || item.text.length < 3) return res.status(400).json({ error: 'Name and comment are required.' });
    if (/(https?:\/\/|www\.)/i.test(item.text)) return res.status(400).json({ error: 'Links are not allowed in comments.' });
    const id = `${item.t}-${Math.random().toString(36).slice(2, 8)}`;
    await put(`comments/${id}.json`, JSON.stringify(item), { access: 'public', contentType: 'application/json', addRandomSuffix: false });
    return res.status(201).json(item);
  }

  res.setHeader('Allow', 'GET, POST');
  return res.status(405).end();
}
