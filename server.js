const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');

const port = process.env.PORT || 3000;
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

const server = http.createServer((request, response) => {
  const file = files[new URL(request.url, `http://${request.headers.host}`).pathname];

  if (!file) {
    response.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    response.end('Page introuvable');
    return;
  }

  fs.readFile(file.path, (error, content) => {
    if (error) {
      response.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8' });
      response.end('Impossible de lire le fichier demandé');
      return;
    }

    response.writeHead(200, { 'Content-Type': file.type });
    response.end(content);
  });
});

server.listen(port, () => {
  console.log(`Serveur disponible sur http://localhost:${port}`);
});