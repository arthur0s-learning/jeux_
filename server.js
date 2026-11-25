const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { promisify } = require('node:util');

const scrypt = promisify(crypto.scrypt);

function loadEnvFile() {
  try {
    const contents = fs.readFileSync(path.join(__dirname, '.env'), 'utf8');
    for (const line of contents.split(/\r?\n/)) {
      const match = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*?)\s*$/);
      if (!match || process.env[match[1]] !== undefined) continue;
      let value = match[2];
      if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) {
        value = value.slice(1, -1);
      } else {
        value = value.replace(/\s+#.*$/, '').trim();
      }
      process.env[match[1]] = value;
    }
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
  }
}

loadEnvFile();

const port = process.env.PORT || 3000;
const usersFile = process.env.AUTH_USERS_FILE
  ? path.resolve(process.env.AUTH_USERS_FILE)
  : path.join(__dirname, 'data', 'users.json');
const dataDirectory = path.dirname(usersFile);
const sessionCookieName = 'playground_session';
const sessionLifetimeSeconds = 7 * 24 * 60 * 60;
const sessions = new Map();
const loginAttempts = new Map();
let users = [];
const files = {
  '/': { path: path.join(__dirname, 'lobby.html'), type: 'text/html; charset=utf-8' },
  '/character.html': { path: path.join(__dirname, 'index.html'), type: 'text/html; charset=utf-8' },
  '/three.module.js': {
    path: path.join(__dirname, 'node_modules/three/build/three.module.js'),
    type: 'text/javascript; charset=utf-8',
  },
  '/three.core.js': {
    path: path.join(__dirname, 'node_modules/three/build/three.core.js'),
    type: 'text/javascript; charset=utf-8',
  },
};

function normalizeEmail(value) {
  return String(value || '').trim().toLowerCase();
}

function normalizeUsername(value) {
  return String(value || '').trim().toLowerCase();
}

function publicUser(user) {
  return { id: user.id, username: user.username, email: user.email };
}

async function hashPassword(password, salt = crypto.randomBytes(16).toString('hex')) {
  const hash = await scrypt(password, salt, 64);
  return { salt, passwordHash: hash.toString('hex') };
}

async function verifyPassword(password, user) {
  const candidate = await scrypt(password, user.salt, 64);
  const stored = Buffer.from(user.passwordHash, 'hex');
  return stored.length === candidate.length && crypto.timingSafeEqual(stored, candidate);
}

async function saveUsers() {
  await fs.promises.mkdir(dataDirectory, { recursive: true, mode: 0o700 });
  const temporaryFile = `${usersFile}.${process.pid}.tmp`;
  await fs.promises.writeFile(temporaryFile, JSON.stringify(users, null, 2), { mode: 0o600 });
  await fs.promises.rename(temporaryFile, usersFile);
}

async function initializeUsers() {
  try {
    const savedUsers = JSON.parse(await fs.promises.readFile(usersFile, 'utf8'));
    if (Array.isArray(savedUsers)) users = savedUsers;
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
  }

  const configuredEmail = normalizeEmail(process.env.DEV_EMAIL);
  const configuredPassword = process.env.DEV_PASSWORD;
  if (!configuredEmail || !configuredPassword) return;

  const configuredUsername = String(process.env.DEV_USERNAME || configuredEmail.split('@')[0]).trim();
  const existingUser = users.find((user) => normalizeEmail(user.email) === configuredEmail);
  const credentials = await hashPassword(configuredPassword, existingUser?.salt);
  if (existingUser) {
    existingUser.username = configuredUsername || existingUser.username;
    existingUser.salt = credentials.salt;
    existingUser.passwordHash = credentials.passwordHash;
  } else {
    users.push({
      id: crypto.randomUUID(),
      username: configuredUsername || 'Joueur',
      email: configuredEmail,
      ...credentials,
      createdAt: new Date().toISOString(),
    });
  }
  await saveUsers();
}

function sendJson(response, status, payload, headers = {}) {
  response.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
    ...headers,
  });
  response.end(JSON.stringify(payload));
}

async function readJsonBody(request) {
  const chunks = [];
  let size = 0;
  for await (const chunk of request) {
    size += chunk.length;
    if (size > 16 * 1024) {
      const error = new Error('Requête trop volumineuse.');
      error.status = 413;
      throw error;
    }
    chunks.push(chunk);
  }
  try {
    const body = JSON.parse(Buffer.concat(chunks).toString('utf8'));
    if (!body || typeof body !== 'object' || Array.isArray(body)) throw new Error('Invalid JSON body');
    return body;
  } catch {
    const error = new Error('Requête invalide.');
    error.status = 400;
    throw error;
  }
}

function getClientAddress(request) {
  return request.socket.remoteAddress || 'unknown';
}

function allowAuthAttempt(request, response, action) {
  const key = `${action}:${getClientAddress(request)}`;
  const now = Date.now();
  const attempt = loginAttempts.get(key);
  if (!attempt || now - attempt.startedAt > 60_000) {
    loginAttempts.set(key, { startedAt: now, count: 1 });
    return true;
  }
  if (attempt.count >= 10) {
    const retryAfter = Math.max(1, Math.ceil((60_000 - (now - attempt.startedAt)) / 1000));
    sendJson(response, 429, { error: 'Trop de tentatives. Réessaie dans une minute.' }, { 'Retry-After': String(retryAfter) });
    return false;
  }
  attempt.count += 1;
  return true;
}

function createSession(user, response) {
  const token = crypto.randomBytes(32).toString('base64url');
  sessions.set(token, { userId: user.id, expiresAt: Date.now() + sessionLifetimeSeconds * 1000 });
  const secure = process.env.NODE_ENV === 'production' ? '; Secure' : '';
  response.setHeader('Set-Cookie', `${sessionCookieName}=${token}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${sessionLifetimeSeconds}${secure}`);
}

function getCurrentUser(request) {
  const cookieHeader = request.headers.cookie || '';
  const token = cookieHeader.split(';').map((part) => part.trim())
    .find((part) => part.startsWith(`${sessionCookieName}=`))?.slice(sessionCookieName.length + 1);
  if (!token) return null;
  const session = sessions.get(token);
  if (!session) return null;
  if (session.expiresAt <= Date.now()) {
    sessions.delete(token);
    return null;
  }
  return users.find((user) => user.id === session.userId) || null;
}

async function handleAuth(request, response, pathname) {
  if (request.method === 'GET' && pathname === '/api/auth/me') {
    const user = getCurrentUser(request);
    sendJson(response, 200, { user: user ? publicUser(user) : null });
    return true;
  }

  if (request.method === 'POST' && pathname === '/api/auth/register') {
    if (!allowAuthAttempt(request, response, 'register')) return true;
    const body = await readJsonBody(request);
    const username = String(body.username || '').trim();
    const email = normalizeEmail(body.email);
    const password = String(body.password || '');
    if (!/^[\p{L}\p{N}_-]{3,20}$/u.test(username)) {
      sendJson(response, 400, { error: 'Le pseudo doit contenir 3 à 20 caractères (lettres, chiffres, _ ou -).' });
      return true;
    }
    if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      sendJson(response, 400, { error: 'Entre une adresse e-mail valide.' });
      return true;
    }
    if (password.length < 10 || password.length > 128) {
      sendJson(response, 400, { error: 'Le mot de passe doit contenir entre 10 et 128 caractères.' });
      return true;
    }
    if (users.some((user) => normalizeEmail(user.email) === email)) {
      sendJson(response, 409, { error: 'Cette adresse e-mail est déjà utilisée.' });
      return true;
    }
    if (users.some((user) => normalizeUsername(user.username) === normalizeUsername(username))) {
      sendJson(response, 409, { error: 'Ce pseudo est déjà pris.' });
      return true;
    }

    const credentials = await hashPassword(password);
    const user = { id: crypto.randomUUID(), username, email, ...credentials, createdAt: new Date().toISOString() };
    users.push(user);
    await saveUsers();
    createSession(user, response);
    sendJson(response, 201, { user: publicUser(user) });
    return true;
  }

  if (request.method === 'POST' && pathname === '/api/auth/login') {
    if (!allowAuthAttempt(request, response, 'login')) return true;
    const body = await readJsonBody(request);
    const identity = String(body.identity || '').trim();
    const password = String(body.password || '');
    const user = users.find((entry) => normalizeEmail(entry.email) === normalizeEmail(identity)
      || normalizeUsername(entry.username) === normalizeUsername(identity));
    const valid = user && password.length <= 128 && await verifyPassword(password, user);
    if (!valid) {
      sendJson(response, 401, { error: 'Identifiants incorrects.' });
      return true;
    }
    loginAttempts.delete(`login:${getClientAddress(request)}`);
    createSession(user, response);
    sendJson(response, 200, { user: publicUser(user) });
    return true;
  }

  if (request.method === 'POST' && pathname === '/api/auth/logout') {
    const cookieHeader = request.headers.cookie || '';
    const token = cookieHeader.split(';').map((part) => part.trim())
      .find((part) => part.startsWith(`${sessionCookieName}=`))?.slice(sessionCookieName.length + 1);
    if (token) sessions.delete(token);
    const secure = process.env.NODE_ENV === 'production' ? '; Secure' : '';
    sendJson(response, 200, { user: null }, {
      'Set-Cookie': `${sessionCookieName}=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0${secure}`,
    });
    return true;
  }
  return false;
}

const server = http.createServer(async (request, response) => {
  try {
    const pathname = new URL(request.url, `http://${request.headers.host || 'localhost'}`).pathname;
    if (pathname.startsWith('/api/auth/')) {
      if (await handleAuth(request, response, pathname)) return;
      sendJson(response, 404, { error: 'Route introuvable.' });
      return;
    }

    if (request.method !== 'GET' && request.method !== 'HEAD') {
      response.writeHead(405, { Allow: 'GET, HEAD' });
      response.end('Méthode non autorisée');
      return;
    }

    const file = files[pathname];

    if (!file) {
      response.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      response.end('Page introuvable');
      return;
    }

    const content = await fs.promises.readFile(file.path);
    response.writeHead(200, {
      'Content-Type': file.type,
      'X-Content-Type-Options': 'nosniff',
      'Referrer-Policy': 'same-origin',
    });
    response.end(request.method === 'HEAD' ? undefined : content);
  } catch (error) {
    if (response.headersSent) {
      response.destroy();
      return;
    }
    sendJson(response, error.status || 500, { error: error.status ? error.message : 'Erreur interne du serveur.' });
  }
});

initializeUsers().then(() => {
  server.listen(port, () => {
    console.log(`Serveur disponible sur http://localhost:${port}`);
    if (process.env.DEV_EMAIL && process.env.DEV_PASSWORD) {
      console.log('Compte de développement chargé depuis .env.');
    }
  });
}).catch((error) => {
  console.error('Impossible de préparer les comptes :', error.message);
  process.exitCode = 1;
});