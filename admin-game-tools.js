const powerLabels = {
  fly: 'Vol',
  invisible: 'Invisibilité',
  freeze: 'Immobiliser',
  speed: 'Vitesse',
};

const powers = Object.keys(powerLabels);

function createElement(tag, text) {
  const element = document.createElement(tag);
  if (text) element.textContent = text;
  return element;
}

export async function attachAdminGameTools(socket, { onLocalState, onTeleport } = {}) {
  const pendingMessages = [];
  let handleMessage = null;
  const players = new Map();
  let localPlayer = null;
  const buttons = new Map();
  let status = null;
  let targetSelect = null;
  let teleportButton = null;
  const queueMessage = (event) => {
    if (handleMessage) handleMessage(event);
    else pendingMessages.push(event);
  };
  socket.addEventListener('message', queueMessage);
  let response;
  try {
    response = await fetch('/api/profile/me', { credentials: 'same-origin', cache: 'no-store' });
  } catch (error) {
    socket.removeEventListener('message', queueMessage);
    throw error;
  }
  if (!response.ok) {
    socket.removeEventListener('message', queueMessage);
    return;
  }
  const profile = await response.json();
  const localUser = profile.user;
  if (!localUser?.id) {
    socket.removeEventListener('message', queueMessage);
    return;
  }
  localPlayer = {
    userId: localUser.id,
    username: localUser.username,
    powers: { fly: false, invisible: false, freeze: false, speed: false },
  };
  function send(command) {
    if (socket.readyState !== WebSocket.OPEN) {
      if (status) status.textContent = 'Connexion au jeu indisponible.';
      return;
    }
    socket.send(JSON.stringify({ type: 'adminCommand', ...command }));
  }
  function renderPlayers() {
    if (!targetSelect) return;
    const selectedId = targetSelect.value;
    targetSelect.replaceChildren(emptyOption);
    if (localPlayer) {
      const option = createElement('option', `Moi-même (@${localPlayer.username})`);
      option.value = localPlayer.userId;
      targetSelect.append(option);
    }
    for (const player of players.values()) {
      const option = createElement('option', `@${player.username}`);
      option.value = player.userId;
      targetSelect.append(option);
    }
    targetSelect.value = selectedId === localPlayer?.userId || players.has(selectedId) ? selectedId : '';
    const isSelf = targetSelect.value === localPlayer?.userId;
    const target = isSelf ? localPlayer : players.get(targetSelect.value);
    const hasTarget = Boolean(target);
    for (const [power, button] of buttons) {
      const enabled = target?.powers?.[power] === true;
      button.textContent = `${enabled ? 'Désactiver' : 'Activer'} ${powerLabels[power]}`;
      button.disabled = !hasTarget;
    }
    teleportButton.disabled = !hasTarget || isSelf;
    teleportButton.textContent = isSelf ? 'Déjà sur ma position' : 'Me téléporter vers ce joueur';
  }
  function updatePlayer(player) {
    if (!player?.userId) return;
    if (player.userId === localUser.id) {
      localPlayer = player;
      onLocalState?.(player);
      renderPlayers();
      return;
    }
    players.set(player.userId, player);
    renderPlayers();
  }

  handleMessage = (event) => {
    let message;
    try { message = JSON.parse(event.data); } catch { return; }
    if (message.type === 'joined') message.players.forEach(updatePlayer);
    if (message.type === 'playerJoined' || message.type === 'playerState') updatePlayer(message.player);
    if (message.type === 'playerLeft') {
      players.delete(message.userId);
      renderPlayers();
    }
    if (message.type === 'adminTeleport') {
      onTeleport?.(message.userId, message.position, message.rotation, localUser.id);
    }
    if (message.type === 'adminCommandResult' && status) status.textContent = message.message;
  };
  pendingMessages.forEach(handleMessage);

  if (localUser?.role !== 'admin') return { localUserId: localUser?.id || null };

  const style = createElement('style');
  style.textContent = `
    .admin-game-tools{position:fixed;z-index:10;right:16px;bottom:16px;width:min(290px,calc(100vw - 32px));padding:12px;border:1px solid #b7a0ff88;border-radius:14px;background:#171523ed;color:#f3f5fa;font:12px/1.45 Inter,system-ui,sans-serif;box-shadow:0 12px 32px #0006}
    .admin-game-tools[hidden]{display:none}
    .admin-game-tools button,.admin-game-tools select{font:inherit}
    .admin-game-tools-toggle,.admin-game-tools button{min-height:34px;padding:7px 10px;border:1px solid #51466a;border-radius:9px;background:#302740;color:#f3f5fa;font-weight:750;cursor:pointer}
    .admin-game-tools-toggle{width:100%;text-align:left}
    .admin-game-tools-content{display:grid;gap:9px;padding-top:10px}
    .admin-game-tools label{display:grid;gap:5px;color:#c6c2d8;font-size:10px;font-weight:750}
    .admin-game-tools select{width:100%;min-height:36px;padding:7px 9px;border:1px solid #454052;border-radius:8px;background:#11131c;color:#f3f5fa}
    .admin-game-tools-actions{display:grid;grid-template-columns:1fr 1fr;gap:6px}
    .admin-game-tools .admin-game-tools-status{min-height:16px;margin:0;color:#d4c8ff;font-size:10px}
    .admin-game-tools button:disabled{opacity:.55;cursor:default}
  `;
  document.head.append(style);

  const panel = createElement('aside');
  panel.className = 'admin-game-tools';
  panel.setAttribute('aria-label', 'Commandes administrateur en jeu');
  const toggle = createElement('button', 'Commandes admin');
  toggle.className = 'admin-game-tools-toggle';
  toggle.type = 'button';
  toggle.setAttribute('aria-expanded', 'false');
  const content = createElement('div');
  content.className = 'admin-game-tools-content';
  content.hidden = true;
  const targetLabel = createElement('label', 'Joueur ciblé');
  targetSelect = createElement('select');
  targetSelect.setAttribute('aria-label', 'Joueur ciblé');
  const emptyOption = createElement('option', 'Choisir un joueur');
  emptyOption.value = '';
  targetSelect.append(emptyOption);
  targetLabel.append(targetSelect);
  const actions = createElement('div');
  actions.className = 'admin-game-tools-actions';
  for (const power of powers) {
    const button = createElement('button', `Activer ${powerLabels[power]}`);
    button.type = 'button';
    button.disabled = true;
    button.addEventListener('click', () => {
      const target = targetSelect.value === localPlayer.userId ? localPlayer : players.get(targetSelect.value);
      if (!target) return;
      send({
        action: 'power',
        targetUserId: target.userId,
        power,
        enabled: target.powers?.[power] !== true,
      });
    });
    buttons.set(power, button);
    actions.append(button);
  }
  teleportButton = createElement('button', 'Me téléporter vers ce joueur');
  teleportButton.type = 'button';
  teleportButton.disabled = true;
  teleportButton.addEventListener('click', () => {
    if (targetSelect.value && targetSelect.value !== localPlayer.userId) {
      send({ action: 'teleport', targetUserId: targetSelect.value });
    }
  });
  status = createElement('p');
  status.className = 'admin-game-tools-status';
  status.setAttribute('role', 'status');
  status.setAttribute('aria-live', 'polite');
  content.append(targetLabel, actions, teleportButton, status);
  panel.append(toggle, content);
  document.body.append(panel);
  toggle.addEventListener('click', () => {
    content.hidden = !content.hidden;
    toggle.setAttribute('aria-expanded', String(!content.hidden));
  });
  targetSelect.addEventListener('change', renderPlayers);
  renderPlayers();
  return { localUserId: localUser.id };
}
