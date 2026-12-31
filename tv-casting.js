import { randomBytes, randomInt } from 'node:crypto';
import express from 'express';

const SESSION_TIMEOUT = 60_000;
const MAX_SESSIONS = 2_000;

// The TV code is for pairing. Only the TV's private token can receive commands.
export function createTvCastingRouter() {
  const router = express.Router();
  const sessions = new Map();
  const failedAttempts = new Map();
  const newToken = () => randomBytes(24).toString('hex');

  router.use((req, res, next) => {
    res.set('Cache-Control', 'no-store');
    next();
  });

  router.post('/register', (req, res) => {
    const now = Date.now();
    for (const [code, session] of sessions) {
      if (now - session.lastSeen >= SESSION_TIMEOUT) sessions.delete(code);
    }
    if (sessions.size >= MAX_SESSIONS) {
      return res.status(503).json({ error: 'TV pairing is busy. Try again shortly.' });
    }
    let code;
    do {
      code = String(randomInt(100000, 1000000));
    } while (sessions.has(code));

    const receiverToken = newToken();
    sessions.set(code, { lastSeen: now, receiverToken, controllerToken: null, command: null });
    res.json({ code, receiverToken });
  });

  router.post('/poll', (req, res) => {
    const { code, receiverToken } = req.body || {};
    const session = sessions.get(code);
    if (!session || session.receiverToken !== receiverToken || Date.now() - session.lastSeen >= SESSION_TIMEOUT) {
      return res.status(404).json({ error: 'TV session expired.' });
    }
    session.lastSeen = Date.now();
    const command = session.command;
    session.command = null;
    res.json({ command });
  });

  router.post('/play', (req, res) => {
    const { code, media } = req.body || {};
    if (typeof code !== 'string' || !/^\d{6}$/.test(code)) {
      return res.status(400).json({ error: 'Enter the six-digit code shown on your TV.' });
    }
    if (!media || !/^\d{1,12}$/.test(String(media.id)) || !['movie', 'tv'].includes(media.type)) {
      return res.status(400).json({ error: 'This title could not be sent.' });
    }
    const now = Date.now();
    for (const [sender, attempts] of failedAttempts) {
      if (now >= attempts.expires) failedAttempts.delete(sender);
    }
    const attempts = failedAttempts.get(req.ip);
    if (attempts?.count >= 15) {
      return res.status(429).json({ error: 'Too many pairing attempts. Try again in a minute.' });
    }
    const session = sessions.get(code);
    if (!session || now - session.lastSeen >= SESSION_TIMEOUT) {
      failedAttempts.set(req.ip, { count: (attempts?.count || 0) + 1, expires: attempts?.expires || now + SESSION_TIMEOUT });
      return res.status(404).json({ error: 'TV not found. Check the code and keep the TV page open.' });
    }

    const positiveInteger = value => Number.isSafeInteger(value) && value > 0 ? value : 1;
    const controllerToken = newToken();
    session.controllerToken = controllerToken;
    session.command = {
      type: 'PLAY',
      media: {
        id: String(media.id),
        type: media.type,
        title: typeof media.title === 'string' ? media.title.slice(0, 200) : 'Mediastream',
        season: positiveInteger(media.season),
        episode: positiveInteger(media.episode),
        serverKey: typeof media.serverKey === 'string' && /^[a-z0-9]{1,32}$/.test(media.serverKey) ? media.serverKey : undefined,
        imdbId: typeof media.imdbId === 'string' && /^tt\d{1,12}$/.test(media.imdbId) ? media.imdbId : undefined,
        time: Number.isFinite(media.time) && media.time > 0 && media.time <= 86400 ? Math.floor(media.time) : 0,
      },
    };
    res.json({ controllerToken });
  });

  router.post('/stop', (req, res) => {
    const { code, controllerToken } = req.body || {};
    const session = sessions.get(code);
    if (!session || !controllerToken || session.controllerToken !== controllerToken || Date.now() - session.lastSeen >= SESSION_TIMEOUT) {
      return res.status(404).json({ error: 'The TV session is no longer connected.' });
    }
    session.controllerToken = null;
    session.command = { type: 'STOP' };
    res.json({ success: true });
  });

  return router;
}
