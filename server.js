const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { promisify } = require('node:util');
const { WebSocketServer, WebSocket } = require('ws');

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
const gamesFile = path.join(dataDirectory, 'games.json');
const statsFile = path.join(dataDirectory, 'stats.json');
const groupsFile = path.join(dataDirectory, 'groups.json');
const sessionCookieName = 'playground_session';
const sessionLifetimeSeconds = 7 * 24 * 60 * 60;
const sessions = new Map();
const loginAttempts = new Map();
let users = [];
let games = [];
let statsByUser = {};
const multiplayerRooms = new Map();
const groupStore = new Map();
const files = {
  '/': { path: path.join(__dirname, 'lobby.html'), type: 'text/html; charset=utf-8' },
  '/lobby.html': { path: path.join(__dirname, 'lobby.html'), type: 'text/html; charset=utf-8' },
  '/home.html': { path: path.join(__dirname, 'home.html'), type: 'text/html; charset=utf-8' },
  '/admin.html': { path: path.join(__dirname, 'admin.html'), type: 'text/html; charset=utf-8' },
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
  return { id: user.id, username: user.username, role: user.role || 'player' };
}

function requireUser(request, response) {
  const user = getCurrentUser(request);
  if (!user) {
    sendJson(response, 401, { error: 'Connexion requise.' });
    return null;
  }
  return user;
}

function requireAdmin(request, response) {
  const user = requireUser(request, response);
  if (!user) return null;
  if (user.role !== 'admin') {
    sendJson(response, 403, { error: 'Droits administrateur requis.' });
    return null;
  }
  return user;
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

async function readJsonFile(filePath, fallback) {
  try { return JSON.parse(await fs.promises.readFile(filePath, 'utf8')); }
  catch (error) { if (error.code === 'ENOENT') return fallback; throw error; }
}

async function writeJsonFile(filePath, value) {
  await fs.promises.mkdir(path.dirname(filePath), { recursive: true, mode: 0o700 });
  const temporaryFile = `${filePath}.${process.pid}.tmp`;
  await fs.promises.writeFile(temporaryFile, JSON.stringify(value, null, 2), { mode: 0o600 });
  await fs.promises.rename(temporaryFile, filePath);
}

async function initializeUsers() {
  try {
    const savedUsers = JSON.parse(await fs.promises.readFile(usersFile, 'utf8'));
    if (Array.isArray(savedUsers)) users = savedUsers;
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
  }

  for (const user of users) {
    user.role = user.role === 'admin' ? 'admin' : 'player';
    user.friends = Array.isArray(user.friends) ? user.friends : [];
    user.friendRequests = Array.isArray(user.friendRequests) ? user.friendRequests : [];
    user.sentFriendRequests = Array.isArray(user.sentFriendRequests) ? user.sentFriendRequests : [];
    user.groups = Array.isArray(user.groups) ? user.groups : [];
    user.favorites = Array.isArray(user.favorites) ? user.favorites : [];
  }

  games = await readJsonFile(gamesFile, []);
  if (!Array.isArray(games) || games.length === 0) {
    games = [
      { id: 'cloudbound', name: 'Cloudbound', description: 'Explore un univers flottant conçu pour la découverte.', category: 'Aventure', emoji: '☁️', published: true, colors: ['#69c5bd', '#6654a7'], createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() },
      { id: 'moonbase', name: 'Base lunaire 08', description: 'Prépare une expédition dans une base lunaire indépendante.', category: 'Simulation', emoji: '🌙', published: true, colors: ['#526eaa', '#4b4d80'], createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() },
    ];
    await writeJsonFile(gamesFile, games);
  }
  statsByUser = await readJsonFile(statsFile, {});
  if (!statsByUser || typeof statsByUser !== 'object' || Array.isArray(statsByUser)) statsByUser = {};
  const savedGroups = await readJsonFile(groupsFile, []);
  groupStore.clear();
  if (Array.isArray(savedGroups)) for (const group of savedGroups) groupStore.set(group.id, group);

  const configuredEmail = normalizeEmail(process.env.DEV_EMAIL);
  const configuredPassword = process.env.DEV_PASSWORD;
  if (!configuredEmail || !configuredPassword) return;

  const configuredUsername = String(process.env.DEV_USERNAME || configuredEmail.split('@')[0]).trim();
  const existingUser = users.find((user) => normalizeEmail(user.email) === configuredEmail);
  const credentials = await hashPassword(configuredPassword, existingUser?.salt);
  if (existingUser) {
    existingUser.role = 'admin';
    existingUser.username = configuredUsername || existingUser.username;
    existingUser.salt = credentials.salt;
    existingUser.passwordHash = credentials.passwordHash;
  } else {
    users.push({
      id: crypto.randomUUID(),
      username: configuredUsername || 'Joueur',
      email: configuredEmail,
      role: 'admin',
      friends: [],
      friendRequests: [],
      sentFriendRequests: [],
      groups: [],
      favorites: [],
      avatar: {},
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

function hasTrustedOrigin(request) {
  const origin = request.headers.origin;
  if (!origin) return true;
  try {
    return new URL(origin).host === (request.headers.host || '').toLowerCase();
  } catch {
    return false;
  }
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
  if (request.method === 'POST' && !hasTrustedOrigin(request)) {
    sendJson(response, 403, { error: 'Origine de requête refusée.' });
    return true;
  }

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
    const adminEmails = String(process.env.ADMIN_EMAILS || '').split(',').map(normalizeEmail).filter(Boolean);
    const user = {
      id: crypto.randomUUID(), username, email,
      role: adminEmails.includes(email) ? 'admin' : 'player',
      friends: [], friendRequests: [], sentFriendRequests: [], groups: [], favorites: [], avatar: {},
      ...credentials, createdAt: new Date().toISOString(),
    };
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

function publicProfile(user) {
  return {
    id: user.id,
    username: user.username,
    role: user.role || 'player',
    avatar: user.avatar || {},
    createdAt: user.createdAt,
  };
}

function findUserById(id) { return users.find((user) => user.id === id) || null; }
function readGroup(id) { return groupStore.get(id) || null; }
async function saveGroups() { await writeJsonFile(groupsFile, [...groupStore.values()]); }

async function handlePlatformApi(request, response, pathname) {
  const method = request.method;

  if (method === 'GET' && pathname === '/api/profile/me') {
    const user = requireUser(request, response);
    if (!user) return true;
    sendJson(response, 200, {
      user: publicProfile(user),
      friends: user.friends.map(findUserById).filter(Boolean).map(publicProfile),
      friendRequests: user.friendRequests.map(findUserById).filter(Boolean).map(publicProfile),
      sentFriendRequests: user.sentFriendRequests.map(findUserById).filter(Boolean).map(publicProfile),
      groups: user.groups,
      favorites: user.favorites,
      stats: statsByUser[user.id] || { playTimeSeconds: 0, gameStats: {}, achievements: [] },
    });
    return true;
  }

  if (method === 'POST' && pathname === '/api/profile/avatar') {
    const user = requireUser(request, response);
    if (!user) return true;
    const body = await readJsonBody(request);
    user.avatar = body && typeof body === 'object' ? body : {};
    await saveUsers();
    sendJson(response, 200, { avatar: user.avatar });
    return true;
  }

  if (method === 'GET' && pathname === '/api/users/search') {
    const user = requireUser(request, response);
    if (!user) return true;
    const url = new URL(request.url, `http://${request.headers.host || 'localhost'}`);
    const query = normalizeUsername(url.searchParams.get('q'));
    if (!query) { sendJson(response, 200, { users: [] }); return true; }
    const found = users
      .filter((candidate) => candidate.id !== user.id && normalizeUsername(candidate.username).includes(query))
      .slice(0, 20)
      .map(publicProfile);
    sendJson(response, 200, { users: found });
    return true;
  }

  if (pathname === '/api/friends') {
    const user = requireUser(request, response);
    if (!user) return true;
    if (method === 'GET') {
      sendJson(response, 200, { friends: user.friends.map(findUserById).filter(Boolean).map(publicProfile) });
      return true;
    }
    if (method === 'POST') {
      const body = await readJsonBody(request);
      const target = findUserById(body.userId);
      if (!target || target.id === user.id) { sendJson(response, 404, { error: 'Utilisateur introuvable.' }); return true; }
      if (user.friends.includes(target.id)) { sendJson(response, 409, { error: 'Vous êtes déjà amis.' }); return true; }
      if (target.friendRequests.includes(user.id) || user.sentFriendRequests.includes(target.id)) {
        sendJson(response, 409, { error: 'Une demande existe déjà.' }); return true;
      }
      target.friendRequests.push(user.id);
      user.sentFriendRequests.push(target.id);
      await saveUsers();
      sendJson(response, 201, { message: 'Demande envoyée.' });
      return true;
    }
  }

  if (method === 'POST' && pathname === '/api/friends/respond') {
    const user = requireUser(request, response);
    if (!user) return true;
    const body = await readJsonBody(request);
    const target = findUserById(body.userId);
    if (!target) { sendJson(response, 404, { error: 'Utilisateur introuvable.' }); return true; }
    if (!user.friendRequests.includes(target.id)) { sendJson(response, 404, { error: 'Demande introuvable.' }); return true; }
    user.friendRequests = user.friendRequests.filter((id) => id !== target.id);
    target.sentFriendRequests = target.sentFriendRequests.filter((id) => id !== user.id);
    if (body.accept === true) {
      if (!user.friends.includes(target.id)) user.friends.push(target.id);
      if (!target.friends.includes(user.id)) target.friends.push(user.id);
      await saveUsers();
      sendJson(response, 200, { message: 'Demande acceptée.' });
    } else {
      await saveUsers();
      sendJson(response, 200, { message: 'Demande refusée.' });
    }
    return true;
  }

  if (method === 'POST' && pathname === '/api/friends/remove') {
    const user = requireUser(request, response);
    if (!user) return true;
    const body = await readJsonBody(request);
    const target = findUserById(body.userId);
    if (!target) { sendJson(response, 404, { error: 'Utilisateur introuvable.' }); return true; }
    user.friends = user.friends.filter((id) => id !== target.id);
    target.friends = target.friends.filter((id) => id !== user.id);
    await saveUsers();
    sendJson(response, 200, { message: 'Ami supprimé.' });
    return true;
  }

  if (method === 'GET' && pathname === '/api/groups') {
    const user = requireUser(request, response);
    if (!user) return true;
    const groups = user.groups.map((id) => {
      const group = readGroup(id);
      return group ? { ...group, members: group.members.map(findUserById).filter(Boolean).map(publicProfile) } : null;
    }).filter(Boolean);
    sendJson(response, 200, { groups });
    return true;
  }

  if (method === 'POST' && pathname === '/api/groups') {
    const user = requireUser(request, response);
    if (!user) return true;
    const body = await readJsonBody(request);
    const name = String(body.name || '').trim().slice(0, 40);
    if (name.length < 2) { sendJson(response, 400, { error: 'Le nom du groupe doit contenir au moins 2 caractères.' }); return true; }
    const memberIds = Array.isArray(body.memberIds) ? body.memberIds.filter((id) => user.friends.includes(id) && findUserById(id)) : [];
    const group = { id: crypto.randomUUID(), name, ownerId: user.id, members: [user.id, ...memberIds.filter((id) => id !== user.id)], createdAt: new Date().toISOString() };
    for (const memberId of group.members) {
      const member = findUserById(memberId);
      if (member && !member.groups.includes(group.id)) member.groups.push(group.id);
    }
    groupStore.set(group.id, group);
    await Promise.all([saveUsers(), saveGroups()]);
    sendJson(response, 201, { group: { ...group, members: group.members.map(findUserById).filter(Boolean).map(publicProfile) } });
    return true;
  }

  if (method === 'POST' && pathname === '/api/groups/leave') {
    const user = requireUser(request, response);
    if (!user) return true;
    const body = await readJsonBody(request);
    const group = groupStore.get(body.groupId);
    if (!group || !group.members.includes(user.id)) { sendJson(response, 404, { error: 'Groupe introuvable.' }); return true; }
    group.members = group.members.filter((id) => id !== user.id);
    user.groups = user.groups.filter((id) => id !== group.id);
    if (group.members.length === 0) groupStore.delete(group.id);
    else if (group.ownerId === user.id) group.ownerId = group.members[0];
    await Promise.all([saveUsers(), saveGroups()]);
    sendJson(response, 200, { message: 'Tu as quitté le groupe.' });
    return true;
  }

  if (method === 'GET' && pathname === '/api/stats') {
    const user = requireUser(request, response);
    if (!user) return true;
    sendJson(response, 200, { stats: statsByUser[user.id] || { playTimeSeconds: 0, gameStats: {}, achievements: [] } });
    return true;
  }

  if (method === 'POST' && pathname === '/api/stats') {
    const user = requireUser(request, response);
    if (!user) return true;
    const body = await readJsonBody(request);
    const stats = statsByUser[user.id] || { playTimeSeconds: 0, gameStats: {}, achievements: [] };
    stats.playTimeSeconds = Math.max(0, stats.playTimeSeconds + (Number(body.seconds) || 0));
    if (body.gameId) {
      const gameStats = stats.gameStats[body.gameId] || { playTimeSeconds: 0, sessions: 0, records: {} };
      gameStats.playTimeSeconds += Number(body.seconds) || 0;
      gameStats.sessions += body.sessionCompleted ? 1 : 0;
      if (body.record && typeof body.record === 'object') Object.assign(gameStats.records, body.record);
      stats.gameStats[body.gameId] = gameStats;
    }
    if (Array.isArray(body.achievements)) {
      for (const achievement of body.achievements) if (!stats.achievements.includes(achievement)) stats.achievements.push(achievement);
    }
    statsByUser[user.id] = stats;
    await writeJsonFile(statsFile, statsByUser);
    sendJson(response, 200, { stats });
    return true;
  }

  if (method === 'GET' && pathname === '/api/games') {
    sendJson(response, 200, { games: games.filter((game) => game.published !== false) });
    return true;
  }

  if (method === 'GET' && pathname === '/api/admin/games') {
    const admin = requireAdmin(request, response);
    if (!admin) return true;
    sendJson(response, 200, { games });
    return true;
  }

  if (method === 'POST' && pathname === '/api/admin/games') {
    const admin = requireAdmin(request, response);
    if (!admin) return true;
    const body = await readJsonBody(request);
    const name = String(body.name || '').trim();
    if (name.length < 2) { sendJson(response, 400, { error: 'Le nom du jeu est requis.' }); return true; }
    const game = {
      id: String(body.id || name).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, ''),
      name, description: String(body.description || ''), category: String(body.category || 'Autre'),
      emoji: String(body.emoji || '🎮').slice(0, 8), published: body.published === true,
      colors: Array.isArray(body.colors) ? body.colors.slice(0, 2) : ['#5b4c85', '#26263f'],
      createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(),
    };
    if (!game.id) { sendJson(response, 400, { error: 'Identifiant invalide.' }); return true; }
    if (games.some((entry) => entry.id === game.id)) { sendJson(response, 409, { error: 'Cet identifiant existe déjà.' }); return true; }
    games.push(game);
    await writeJsonFile(gamesFile, games);
    sendJson(response, 201, { game });
    return true;
  }

  if (method === 'PUT' && pathname.startsWith('/api/admin/games/')) {
    const admin = requireAdmin(request, response);
    if (!admin) return true;
    const id = decodeURIComponent(pathname.slice('/api/admin/games/'.length));
    const game = games.find((entry) => entry.id === id);
    if (!game) { sendJson(response, 404, { error: 'Jeu introuvable.' }); return true; }
    const body = await readJsonBody(request);
    for (const key of ['name', 'description', 'category', 'emoji', 'published', 'colors']) {
      if (Object.prototype.hasOwnProperty.call(body, key)) game[key] = body[key];
    }
    game.updatedAt = new Date().toISOString();
    await writeJsonFile(gamesFile, games);
    sendJson(response, 200, { game });
    return true;
  }

  if (method === 'DELETE' && pathname.startsWith('/api/admin/games/')) {
    const admin = requireAdmin(request, response);
    if (!admin) return true;
    const id = decodeURIComponent(pathname.slice('/api/admin/games/'.length));
    const before = games.length;
    games = games.filter((game) => game.id !== id);
    if (games.length === before) { sendJson(response, 404, { error: 'Jeu introuvable.' }); return true; }
    await writeJsonFile(gamesFile, games);
    sendJson(response, 200, { deleted: id });
    return true;
  }

  return false;
}

const privatePages = new Set(['/lobby.html', '/home.html', '/character.html', '/admin.html']);

const server = http.createServer(async (request, response) => {
  try {
    const url = new URL(request.url, `http://${request.headers.host || 'localhost'}`);
    const pathname = url.pathname;

    if (pathname.startsWith('/api/auth/')) {
      if (request.method !== 'GET' && request.method !== 'POST') {
        response.writeHead(405, { Allow: 'GET, POST' });
        response.end('Méthode non autorisée');
        return;
      }
      if (await handleAuth(request, response, pathname)) return;
      sendJson(response, 404, { error: 'Route introuvable.' });
      return;
    }

    if (pathname.startsWith('/api/')) {
      if (await handlePlatformApi(request, response, pathname)) return;
      sendJson(response, 404, { error: 'Route introuvable.' });
      return;
    }

    if (request.method !== 'GET' && request.method !== 'HEAD') {
      response.writeHead(405, { Allow: 'GET, HEAD' });
      response.end('Méthode non autorisée');
      return;
    }

    const currentUser = getCurrentUser(request);

    if (pathname === '/' && currentUser) {
      response.writeHead(302, { Location: '/home.html', 'Cache-Control': 'no-store' });
      response.end();
      return;
    }

    if (privatePages.has(pathname) && !currentUser) {
      response.writeHead(302, { Location: '/', 'Cache-Control': 'no-store' });
      response.end();
      return;
    }

    if (pathname === '/admin.html' && (!currentUser || currentUser.role !== 'admin')) {
      response.writeHead(302, { Location: '/home.html', 'Cache-Control': 'no-store' });
      response.end();
      return;
    }

    const file = files[pathname];

    if (!file) {
      response.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8', 'X-Content-Type-Options': 'nosniff' });
      response.end('Page introuvable');
      return;
    }

    const content = await fs.promises.readFile(file.path);
    response.writeHead(200, {
      'Content-Type': file.type,
      'Cache-Control': privatePages.has(pathname) ? 'no-store' : 'no-cache',
      'X-Content-Type-Options': 'nosniff',
      'Referrer-Policy': 'same-origin',
      'X-Frame-Options': 'SAMEORIGIN',
      'Content-Security-Policy': "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; frame-src 'self'; connect-src 'self';",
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
  const wss = new WebSocketServer({ noServer: true });

  server.on('upgrade', (request, socket, head) => {
    const url = new URL(request.url, `http://${request.headers.host || 'localhost'}`);
    if (url.pathname !== '/ws/multiplayer') {
      socket.destroy();
      return;
    }
    const user = getCurrentUser(request);
    if (!user) {
      socket.destroy();
      return;
    }
    wss.handleUpgrade(request, socket, head, (ws) => {
      ws.userId = user.id;
      ws.username = user.username;
      ws.roomId = null;
      wss.emit('connection', ws, request);
    });
  });

  function broadcastRoom(roomId, payload, except) {
    const room = multiplayerRooms.get(roomId);
    if (!room) return;
    for (const client of room.clients) {
      if (client !== except && client.readyState === WebSocket.OPEN) {
        client.send(JSON.stringify(payload));
      }
    }
  }

  wss.on('connection', (ws) => {
    ws.on('message', (raw) => {
      let message;
      try { message = JSON.parse(raw.toString()); } catch { return; }
      if (message.type === 'join') {
        const roomId = String(message.roomId || `public-${message.gameId || 'lobby'}`).slice(0, 80);
        const gameId = String(message.gameId || '').slice(0, 80);
        if (!gameId) return;
        if (ws.roomId && multiplayerRooms.has(ws.roomId)) {
          multiplayerRooms.get(ws.roomId).clients.delete(ws);
        }
        if (!multiplayerRooms.has(roomId)) multiplayerRooms.set(roomId, { gameId, clients: new Set(), states: new Map() });
        const room = multiplayerRooms.get(roomId);
        if (room.gameId !== gameId) return;
        ws.roomId = roomId;
        room.clients.add(ws);
        room.states.set(ws.userId, { userId: ws.userId, username: ws.username, position: { x: 0, y: 0, z: 0 }, rotation: 0 });
        ws.send(JSON.stringify({ type: 'joined', roomId, players: [...room.states.values()].filter((player) => player.userId !== ws.userId) }));
        broadcastRoom(roomId, { type: 'playerJoined', player: room.states.get(ws.userId) }, ws);
      }
      if (message.type === 'state' && ws.roomId) {
        const room = multiplayerRooms.get(ws.roomId);
        if (!room) return;
        const position = message.position && typeof message.position === 'object' ? {
          x: Number(message.position.x) || 0,
          y: Number(message.position.y) || 0,
          z: Number(message.position.z) || 0,
        } : { x: 0, y: 0, z: 0 };
        const player = { userId: ws.userId, username: ws.username, position, rotation: Number(message.rotation) || 0 };
        room.states.set(ws.userId, player);
        broadcastRoom(ws.roomId, { type: 'playerState', player }, ws);
      }
      if (message.type === 'leave' && ws.roomId) {
        const roomId = ws.roomId;
        const room = multiplayerRooms.get(roomId);
        if (room) {
          room.clients.delete(ws);
          room.states.delete(ws.userId);
          broadcastRoom(roomId, { type: 'playerLeft', userId: ws.userId });
          if (room.clients.size === 0) multiplayerRooms.delete(roomId);
        }
        ws.roomId = null;
      }
    });

    ws.on('close', () => {
      if (!ws.roomId) return;
      const room = multiplayerRooms.get(ws.roomId);
      if (!room) return;
      room.clients.delete(ws);
      room.states.delete(ws.userId);
      broadcastRoom(ws.roomId, { type: 'playerLeft', userId: ws.userId });
      if (room.clients.size === 0) multiplayerRooms.delete(ws.roomId);
    });
  });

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