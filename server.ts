import express from 'express';
import http from 'node:http';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { WebSocketServer } from 'ws';
import type { ClientWsMessage, RoomBackdropId, RoomCategory } from './shared/types.ts';
import { AdminAuthManager } from './server/adminAuth.ts';
import { RoomManager } from './server/roomManager.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === 'production';

const VALID_CATEGORIES = new Set<RoomCategory>([
  'Hangout',
  'Karaoke',
  'Party Games',
  'Late Night',
  'Study & Chill',
]);
const VALID_BACKDROPS = new Set<RoomBackdropId>(['lounge', 'karaoke', 'games', 'chill']);

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '512kb' }));

  const roomManager = new RoomManager();
  const adminAuth = new AdminAuthManager();

  // REST endpoints
  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, rooms: roomManager.getRoomSummaries().length });
  });

  app.get('/api/rooms', (_req, res) => {
    res.json({
      rooms: roomManager.getRoomSummaries(),
      leaderboard: roomManager.getLeaderboard(),
    });
  });

  app.get('/api/rooms/by-code/:code', (req, res) => {
    const room = roomManager.findRoomSummaryByCodeOrId(req.params.code);
    if (!room) {
      res.status(404).json({ error: 'No live room matches that Room ID.' });
      return;
    }
    res.json({ room });
  });

  app.get('/api/gifts', (_req, res) => {
    res.json({ gifts: roomManager.getGifts() });
  });

  app.get('/api/leaderboard', (_req, res) => {
    res.json({ leaderboard: roomManager.getLeaderboard() });
  });

  app.get('/api/users/search', (req, res) => {
    const q = typeof req.query.q === 'string' ? req.query.q : '';
    const selfId = typeof req.query.selfId === 'string' ? req.query.selfId : undefined;
    res.json({ users: roomManager.searchUsers(q, selfId) });
  });

  app.post('/api/rooms', (req, res) => {
    const { title, topic, category, backdrop, customBackdrop, hostId } = req.body ?? {};
    const cleanTitle = typeof title === 'string' ? title.trim() : '';
    if (!cleanTitle) {
      res.status(400).json({ error: 'Room title is required.' });
      return;
    }
    const safeCategory: RoomCategory = VALID_CATEGORIES.has(category) ? category : 'Hangout';
    const safeBackdrop: RoomBackdropId = VALID_BACKDROPS.has(backdrop) ? backdrop : 'lounge';
    const summary = roomManager.createRoom({
      title: cleanTitle,
      topic: typeof topic === 'string' ? topic : '',
      category: safeCategory,
      backdrop: safeBackdrop,
      customBackdrop: typeof customBackdrop === 'string' ? customBackdrop : null,
      hostId: typeof hostId === 'string' ? hostId : null,
    });
    res.status(201).json({ room: summary });
  });

  // --- VIP Membership Public Endpoints ---
  app.get('/api/vip/plans', (_req, res) => {
    res.json(roomManager.getVipConfig());
  });

  app.get('/api/vip/orders/:userId', (req, res) => {
    res.json(roomManager.getUserVipState(req.params.userId));
  });

  app.post('/api/vip/orders', (req, res) => {
    const { userId, userName, planId, upiRef } = req.body ?? {};
    if (planId !== 'vip_7d' && planId !== 'vip_30d') {
      res.status(400).json({ error: 'Choose either 7 Days VIP (₹50) or 30 Days VIP (₹299).' });
      return;
    }
    if (typeof userId !== 'string' || !userId.trim()) {
      res.status(400).json({ error: 'User ID is required.' });
      return;
    }
    const order = roomManager.createVipOrder({
      userId,
      userName: typeof userName === 'string' ? userName : 'Guest',
      planId,
      upiRef: typeof upiRef === 'string' ? upiRef : '',
    });
    if (!order) {
      res.status(400).json({ error: 'Could not create VIP request.' });
      return;
    }
    res.status(201).json({ order });
  });

  // --- Coin Packs Public Endpoints ---
  app.get('/api/coins/packs', (_req, res) => {
    res.json(roomManager.getCoinConfig());
  });

  app.get('/api/coins/orders/:userId', (req, res) => {
    res.json(roomManager.getUserCoinState(req.params.userId));
  });

  app.post('/api/coins/orders', (req, res) => {
    const { userId, userName, packId, upiRef } = req.body ?? {};
    if (packId !== 'coins_1m' && packId !== 'coins_5m') {
      res.status(400).json({ error: 'Choose either 1,000,000 Coins (₹99) or 5,000,000 Coins (₹199).' });
      return;
    }
    if (typeof userId !== 'string' || !userId.trim()) {
      res.status(400).json({ error: 'User ID is required.' });
      return;
    }
    const order = roomManager.createCoinOrder({
      userId,
      userName: typeof userName === 'string' ? userName : 'Guest',
      packId,
      upiRef: typeof upiRef === 'string' ? upiRef : '',
    });
    if (!order) {
      res.status(400).json({ error: 'Could not create coin purchase request.' });
      return;
    }
    res.status(201).json({ order });
  });

  // --- Admin Auth & Protected Moderation Endpoints ---
  app.get('/api/admin/status', (_req, res) => {
    res.json(adminAuth.getStatus());
  });

  app.post('/api/admin/setup', (req, res) => {
    const passcode = typeof req.body?.passcode === 'string' ? req.body.passcode : '';
    const result = adminAuth.setupFirstAdmin(passcode);
    if (!result.ok) {
      res.status(result.status).json({ error: result.error });
      return;
    }
    res.status(201).json({ token: result.session.token, expiresAt: result.session.expiresAt });
  });

  app.post('/api/admin/login', (req, res) => {
    const passcode = typeof req.body?.passcode === 'string' ? req.body.passcode : '';
    const clientKey =
      (typeof req.headers['x-forwarded-for'] === 'string'
        ? req.headers['x-forwarded-for'].split(',')[0].trim()
        : req.socket.remoteAddress) || 'unknown';
    const result = adminAuth.login(passcode, clientKey);
    if (!result.ok) {
      res.status(result.status).json({ error: result.error });
      return;
    }
    res.json({ token: result.session.token, expiresAt: result.session.expiresAt });
  });

  app.post('/api/admin/logout', (req, res) => {
    const authHeader = req.headers.authorization;
    const token =
      typeof authHeader === 'string' && authHeader.startsWith('Bearer ')
        ? authHeader.slice(7).trim()
        : undefined;
    adminAuth.revokeToken(token);
    res.json({ ok: true });
  });

  app.get('/api/admin/snapshot', adminAuth.requireAdmin, (_req, res) => {
    res.json(roomManager.getAdminSnapshot());
  });

  app.patch('/api/admin/rooms/:roomId', adminAuth.requireAdmin, (req, res) => {
    const { roomId } = req.params;
    const { title, topic, category, backdrop, customBackdrop, isPinned } = req.body ?? {};
    const updates: {
      title?: string;
      topic?: string;
      category?: RoomCategory;
      backdrop?: RoomBackdropId;
      customBackdrop?: string | null;
      isPinned?: boolean;
    } = {};
    if (typeof title === 'string') updates.title = title;
    if (typeof topic === 'string') updates.topic = topic;
    if (VALID_CATEGORIES.has(category)) updates.category = category;
    if (VALID_BACKDROPS.has(backdrop)) updates.backdrop = backdrop;
    if (customBackdrop === null) updates.customBackdrop = null;
    else if (typeof customBackdrop === 'string') updates.customBackdrop = customBackdrop;
    if (typeof isPinned === 'boolean') updates.isPinned = isPinned;

    const ok = roomManager.adminUpdateRoom(roomId, updates);
    if (!ok) {
      res.status(404).json({ error: 'Room not found.' });
      return;
    }
    res.json({ ok: true, snapshot: roomManager.getAdminSnapshot() });
  });

  app.delete('/api/admin/rooms/:roomId', adminAuth.requireAdmin, (req, res) => {
    const reason = typeof req.body?.reason === 'string' ? req.body.reason : undefined;
    const ok = roomManager.adminCloseRoom(req.params.roomId, reason);
    if (!ok) {
      res.status(404).json({ error: 'Room not found.' });
      return;
    }
    res.json({ ok: true, snapshot: roomManager.getAdminSnapshot() });
  });

  app.post('/api/admin/rooms/:roomId/clear-chat', adminAuth.requireAdmin, (req, res) => {
    const ok = roomManager.adminClearChat(req.params.roomId);
    if (!ok) {
      res.status(404).json({ error: 'Room not found.' });
      return;
    }
    res.json({ ok: true, snapshot: roomManager.getAdminSnapshot() });
  });

  app.post('/api/admin/rooms/:roomId/reset-game', adminAuth.requireAdmin, (req, res) => {
    const ok = roomManager.adminResetGame(req.params.roomId);
    if (!ok) {
      res.status(404).json({ error: 'Room not found.' });
      return;
    }
    res.json({ ok: true, snapshot: roomManager.getAdminSnapshot() });
  });

  app.post('/api/admin/announce', adminAuth.requireAdmin, (req, res) => {
    const message = typeof req.body?.message === 'string' ? req.body.message.trim() : '';
    const roomId = typeof req.body?.roomId === 'string' && req.body.roomId.trim() ? req.body.roomId.trim() : undefined;
    if (!message) {
      res.status(400).json({ error: 'Announcement message is required.' });
      return;
    }
    const ok = roomManager.adminAnnounce(message, roomId);
    if (!ok) {
      res.status(404).json({ error: 'Target room not found.' });
      return;
    }
    res.json({ ok: true, snapshot: roomManager.getAdminSnapshot() });
  });

  app.post('/api/admin/users/:userId/moderate', adminAuth.requireAdmin, (req, res) => {
    const action = req.body?.action;
    if (action !== 'mute' && action !== 'unmute' && action !== 'kick_seat' && action !== 'remove') {
      res.status(400).json({ error: 'Invalid moderation action.' });
      return;
    }
    const ok = roomManager.adminModerateUser(req.params.userId, action);
    if (!ok) {
      res.status(404).json({ error: 'User is not currently in an active room.' });
      return;
    }
    res.json({ ok: true, snapshot: roomManager.getAdminSnapshot() });
  });

  app.post('/api/admin/users/:userId/ban', adminAuth.requireAdmin, (req, res) => {
    const reason = typeof req.body?.reason === 'string' ? req.body.reason : 'Restricted by administrator';
    const ok = roomManager.adminBanUser(req.params.userId, reason);
    if (!ok) {
      res.status(400).json({ error: 'Invalid user ID.' });
      return;
    }
    res.json({ ok: true, snapshot: roomManager.getAdminSnapshot() });
  });

  app.delete('/api/admin/bans/:userId', adminAuth.requireAdmin, (req, res) => {
    const ok = roomManager.adminUnbanUser(req.params.userId);
    if (!ok) {
      res.status(404).json({ error: 'Ban record not found.' });
      return;
    }
    res.json({ ok: true, snapshot: roomManager.getAdminSnapshot() });
  });

  // --- Admin Custom Gifts ---
  app.post('/api/admin/gifts', adminAuth.requireAdmin, (req, res) => {
    const { name, emoji, price, accent, tier } = req.body ?? {};
    const created = roomManager.adminAddGift({
      name: typeof name === 'string' ? name : '',
      emoji: typeof emoji === 'string' ? emoji : '',
      price: Number(price),
      accent: typeof accent === 'string' ? accent : '#F5A623',
      tier: tier === 'signature' || tier === 'premium' ? tier : 'classic',
    });
    if (!created) {
      res.status(400).json({ error: 'Enter a valid gift name, emoji, and price (1 to 1,000,000).' });
      return;
    }
    res.status(201).json({ gift: created, snapshot: roomManager.getAdminSnapshot() });
  });

  app.patch('/api/admin/gifts/:giftId', adminAuth.requireAdmin, (req, res) => {
    const { name, emoji, price, accent, tier } = req.body ?? {};
    const ok = roomManager.adminUpdateGift(req.params.giftId, {
      name: typeof name === 'string' ? name : undefined,
      emoji: typeof emoji === 'string' ? emoji : undefined,
      price: price !== undefined ? Number(price) : undefined,
      accent: typeof accent === 'string' ? accent : undefined,
      tier: tier === 'classic' || tier === 'premium' || tier === 'signature' ? tier : undefined,
    });
    if (!ok) {
      res.status(400).json({ error: 'Could not update gift. Check price and fields.' });
      return;
    }
    res.json({ ok: true, snapshot: roomManager.getAdminSnapshot() });
  });

  app.delete('/api/admin/gifts/:giftId', adminAuth.requireAdmin, (req, res) => {
    const ok = roomManager.adminDeleteGift(req.params.giftId);
    if (!ok) {
      res.status(404).json({ error: 'Gift not found.' });
      return;
    }
    res.json({ ok: true, snapshot: roomManager.getAdminSnapshot() });
  });

  // --- Admin Custom Coins & Settings ---
  app.post('/api/admin/users/:userId/coins', adminAuth.requireAdmin, (req, res) => {
    const { mode, amount, note } = req.body ?? {};
    if (mode !== 'add' && mode !== 'subtract' && mode !== 'set') {
      res.status(400).json({ error: 'Mode must be add, subtract, or set.' });
      return;
    }
    const nextBalance = roomManager.adminAdjustCoins(
      req.params.userId,
      mode,
      Number(amount),
      typeof note === 'string' ? note : undefined,
    );
    if (nextBalance === null) {
      res.status(400).json({ error: 'Amount must be a valid non-negative number (up to 9,999,999,999).' });
      return;
    }
    res.json({ ok: true, coins: nextBalance, snapshot: roomManager.getAdminSnapshot() });
  });

  app.patch('/api/admin/settings', adminAuth.requireAdmin, (req, res) => {
    const amount = Number(req.body?.defaultStartingCoins);
    if (!roomManager.adminSetDefaultCoins(amount)) {
      res.status(400).json({ error: 'Starting coins must be between 0 and 1,000,000.' });
      return;
    }
    res.json({ ok: true, snapshot: roomManager.getAdminSnapshot() });
  });

  // --- Admin Per-Seat Voice Room Controls ---
  app.post('/api/admin/rooms/:roomId/seats/:seatIndex/lock', adminAuth.requireAdmin, (req, res) => {
    const seatIndex = Number(req.params.seatIndex);
    const locked = Boolean(req.body?.locked);
    const ok = roomManager.adminSetSeatLock(req.params.roomId, seatIndex, locked);
    if (!ok) {
      res.status(404).json({ error: 'Room or seat not found.' });
      return;
    }
    res.json({ ok: true, snapshot: roomManager.getAdminSnapshot() });
  });

  app.post('/api/admin/rooms/:roomId/seats/bulk-lock', adminAuth.requireAdmin, (req, res) => {
    const locked = Boolean(req.body?.locked);
    const ok = roomManager.adminLockAllSeats(req.params.roomId, locked);
    if (!ok) {
      res.status(404).json({ error: 'Room not found.' });
      return;
    }
    res.json({ ok: true, snapshot: roomManager.getAdminSnapshot() });
  });

  app.post('/api/admin/rooms/:roomId/seats/:seatIndex/kick', adminAuth.requireAdmin, (req, res) => {
    const seatIndex = Number(req.params.seatIndex);
    const ok = roomManager.adminKickSeat(req.params.roomId, seatIndex);
    if (!ok) {
      res.status(404).json({ error: 'Room or occupied seat not found.' });
      return;
    }
    res.json({ ok: true, snapshot: roomManager.getAdminSnapshot() });
  });

  app.post('/api/admin/rooms/:roomId/bots', adminAuth.requireAdmin, (req, res) => {
    const ok = roomManager.adminAddBot(req.params.roomId);
    if (!ok) {
      res.status(400).json({ error: 'Room not found or all bots are already in this room.' });
      return;
    }
    res.json({ ok: true, snapshot: roomManager.getAdminSnapshot() });
  });

  app.delete('/api/admin/rooms/:roomId/bots/:botId', adminAuth.requireAdmin, (req, res) => {
    const ok = roomManager.adminRemoveBot(req.params.roomId, req.params.botId);
    if (!ok) {
      res.status(404).json({ error: 'Bot not found in room.' });
      return;
    }
    res.json({ ok: true, snapshot: roomManager.getAdminSnapshot() });
  });

  app.post('/api/admin/rooms/:roomId/admins/:userId', adminAuth.requireAdmin, (req, res) => {
    const ok = roomManager.adminToggleRoomAdmin(req.params.roomId, req.params.userId);
    if (!ok) {
      res.status(400).json({ error: 'Could not update Room Admin role for that participant.' });
      return;
    }
    res.json({ ok: true, snapshot: roomManager.getAdminSnapshot() });
  });

  // --- Admin VIP Management Endpoints ---
  app.post('/api/admin/vip/orders/:orderId/approve', adminAuth.requireAdmin, (req, res) => {
    const order = roomManager.adminApproveVipOrder(req.params.orderId);
    if (!order) {
      res.status(400).json({ error: 'VIP order not found or already processed.' });
      return;
    }
    res.json({ ok: true, order, snapshot: roomManager.getAdminSnapshot() });
  });

  app.post('/api/admin/vip/orders/:orderId/reject', adminAuth.requireAdmin, (req, res) => {
    const note = typeof req.body?.note === 'string' ? req.body.note : undefined;
    const order = roomManager.adminRejectVipOrder(req.params.orderId, note);
    if (!order) {
      res.status(400).json({ error: 'VIP order not found or already processed.' });
      return;
    }
    res.json({ ok: true, order, snapshot: roomManager.getAdminSnapshot() });
  });

  app.post('/api/admin/users/:userId/vip', adminAuth.requireAdmin, (req, res) => {
    const { action, days, vipLevel } = req.body ?? {};
    if (action === 'revoke') {
      const ok = roomManager.adminRevokeVip(req.params.userId);
      if (!ok) {
        res.status(404).json({ error: 'User does not have an active VIP membership.' });
        return;
      }
      res.json({ ok: true, snapshot: roomManager.getAdminSnapshot() });
      return;
    }
    const result = roomManager.adminGrantVip(
      req.params.userId,
      Number(days),
      vipLevel !== undefined ? Number(vipLevel) : undefined,
    );
    if (!result) {
      res.status(400).json({ error: 'Days must be between 1 and 365.' });
      return;
    }
    res.json({
      ok: true,
      vipExpiresAt: result.vipExpiresAt,
      vipLevel: result.vipLevel,
      snapshot: roomManager.getAdminSnapshot(),
    });
  });

  app.patch('/api/admin/vip/settings', adminAuth.requireAdmin, (req, res) => {
    const { upiId, paymentNote } = req.body ?? {};
    const settings = roomManager.adminUpdateVipSettings({
      upiId: typeof upiId === 'string' ? upiId : undefined,
      paymentNote: typeof paymentNote === 'string' ? paymentNote : undefined,
    });
    res.json({ ok: true, settings, snapshot: roomManager.getAdminSnapshot() });
  });

  // --- Admin Coin Purchase Order Management ---
  app.post('/api/admin/coins/orders/:orderId/approve', adminAuth.requireAdmin, (req, res) => {
    const order = roomManager.adminApproveCoinOrder(req.params.orderId);
    if (!order) {
      res.status(400).json({ error: 'Coin order not found or already processed.' });
      return;
    }
    res.json({ ok: true, order, snapshot: roomManager.getAdminSnapshot() });
  });

  app.post('/api/admin/coins/orders/:orderId/reject', adminAuth.requireAdmin, (req, res) => {
    const note = typeof req.body?.note === 'string' ? req.body.note : undefined;
    const order = roomManager.adminRejectCoinOrder(req.params.orderId, note);
    if (!order) {
      res.status(400).json({ error: 'Coin order not found or already processed.' });
      return;
    }
    res.json({ ok: true, order, snapshot: roomManager.getAdminSnapshot() });
  });

  const server = http.createServer(app);

  // WebSocket server attached on the same port at /ws
  const wss = new WebSocketServer({ server, path: '/ws' });

  wss.on('connection', (ws) => {
    roomManager.registerSocket(ws);

    ws.on('message', (raw) => {
      let msg: ClientWsMessage;
      try {
        msg = JSON.parse(raw.toString()) as ClientWsMessage;
      } catch {
        return;
      }
      if (!msg || typeof msg.type !== 'string') return;

      switch (msg.type) {
        case 'lobby:subscribe':
          roomManager.handleLobbySubscribe(ws);
          break;
        case 'user:update':
          roomManager.handleUserUpdate(ws, msg.profile);
          break;
        case 'social:sync':
          roomManager.handleSocialSync(ws);
          break;
        case 'friend:request':
          roomManager.sendFriendRequest(ws, msg.targetUserId);
          break;
        case 'friend:respond':
          roomManager.respondFriendRequest(ws, msg.requestId, Boolean(msg.accept));
          break;
        case 'friend:remove':
          roomManager.removeFriend(ws, msg.targetUserId);
          break;
        case 'dm:send':
          roomManager.sendDirectMessage(ws, msg.targetUserId, msg.text, msg.roomInvite);
          break;
        case 'dm:read':
          roomManager.markDirectMessagesRead(ws, msg.friendId);
          break;
        case 'room:join':
          roomManager.joinRoom(ws, msg.roomId, msg.profile);
          break;
        case 'room:leave':
          roomManager.leaveRoom(ws, msg.roomId);
          break;
        case 'room:update_info':
          roomManager.updateRoomInfo(ws, msg.roomId, {
            title: msg.title,
            topic: msg.topic,
            backdrop: msg.backdrop,
            customBackdrop: msg.customBackdrop,
          });
          break;
        case 'room:toggle_admin':
          roomManager.toggleRoomAdmin(ws, msg.roomId, msg.targetUserId);
          break;
        case 'room:add_bot':
          roomManager.addBotWs(ws, msg.roomId);
          break;
        case 'room:remove_bot':
          roomManager.removeBotWs(ws, msg.roomId, msg.botId);
          break;
        case 'seat:claim':
          roomManager.claimSeat(ws, msg.roomId, msg.seatIndex);
          break;
        case 'seat:leave':
          roomManager.leaveSeat(ws, msg.roomId);
          break;
        case 'seat:toggle_lock':
          roomManager.toggleSeatLock(ws, msg.roomId, msg.seatIndex);
          break;
        case 'seat:kick':
          roomManager.kickFromSeat(ws, msg.roomId, msg.seatIndex);
          break;
        case 'seat:force_mute':
          roomManager.forceMuteUser(ws, msg.roomId, msg.targetUserId, msg.muted);
          break;
        case 'host:transfer':
          roomManager.transferHost(ws, msg.roomId, msg.targetUserId);
          break;
        case 'mic:mute':
          roomManager.setMicMute(ws, msg.roomId, msg.muted);
          break;
        case 'mic:level':
          roomManager.setMicLevel(ws, msg.roomId, msg.level, msg.speaking);
          break;
        case 'hand:toggle':
          roomManager.toggleHandRaise(ws, msg.roomId);
          break;
        case 'hand:approve':
          roomManager.approveHandRaise(ws, msg.roomId, msg.targetUserId);
          break;
        case 'chat:send':
          roomManager.sendChat(ws, msg.roomId, msg.text);
          break;
        case 'reaction:send':
          roomManager.sendReaction(ws, msg.roomId, msg.emoji);
          break;
        case 'gift:send':
          roomManager.sendGift(ws, msg.roomId, msg.recipientId, msg.giftId, msg.combo);
          break;
        case 'music:play':
          roomManager.playYouTubeTrack(ws, msg.roomId, msg.url, msg.title);
          break;
        case 'music:toggle':
          roomManager.toggleYouTubePlayback(ws, msg.roomId, Boolean(msg.isPlaying));
          break;
        case 'music:stop':
          roomManager.stopYouTubeMusic(ws, msg.roomId);
          break;
        case 'music:next':
          roomManager.nextYouTubeTrack(ws, msg.roomId);
          break;
        case 'music:queue_add':
          roomManager.addYouTubeToQueue(ws, msg.roomId, msg.url, msg.title);
          break;
        case 'music:queue_remove':
          roomManager.removeYouTubeFromQueue(ws, msg.roomId, msg.trackId);
          break;
        case 'wallet:claim_bonus':
          roomManager.claimDailyBonus(ws);
          break;
        case 'game:select':
          roomManager.selectGame(ws, msg.roomId, msg.game);
          break;
        case 'draw:start':
          roomManager.startDrawGame(ws, msg.roomId, msg.practiceMode);
          break;
        case 'draw:pick_word':
          roomManager.pickDrawWord(ws, msg.roomId, msg.word);
          break;
        case 'draw:stroke':
          roomManager.addDrawStroke(ws, msg.roomId, msg.stroke);
          break;
        case 'draw:undo':
          roomManager.undoDrawStroke(ws, msg.roomId);
          break;
        case 'draw:clear':
          roomManager.clearDrawCanvas(ws, msg.roomId);
          break;
        case 'draw:next':
          roomManager.nextDrawRound(ws, msg.roomId);
          break;
        case 'quiz:start':
          roomManager.startEmojiQuiz(ws, msg.roomId);
          break;
        case 'quiz:hint':
          roomManager.revealEmojiHint(ws, msg.roomId);
          break;
        case 'quiz:guess':
          roomManager.guessEmojiQuiz(ws, msg.roomId, msg.guess);
          break;
        case 'quiz:next':
          roomManager.nextEmojiQuiz(ws, msg.roomId);
          break;
        case 'dice:roll':
          roomManager.rollDice(ws, msg.roomId, msg.mode);
          break;
        case 'bingo:start':
          roomManager.startBingo(ws, msg.roomId);
          break;
        case 'bingo:call':
          roomManager.callBingoWs(ws, msg.roomId);
          break;
        case 'bingo:toggle_auto':
          roomManager.toggleBingoAuto(ws, msg.roomId);
          break;
        case 'bingo:mark':
          roomManager.markBingoCell(ws, msg.roomId, msg.num);
          break;
        case 'bingo:claim':
          roomManager.claimBingo(ws, msg.roomId);
          break;
        case 'jackaroo:start':
          roomManager.startJackaroo(ws, msg.roomId, msg.fillBots);
          break;
        case 'jackaroo:play':
          roomManager.playJackarooCard(ws, msg.roomId, msg.cardId, msg.marbleIndex, msg.swapTarget);
          break;
        case 'jackaroo:pass':
          roomManager.passJackarooTurn(ws, msg.roomId);
          break;
        case 'ludo:start':
          roomManager.startLudo(ws, msg.roomId, msg.fillBots);
          break;
        case 'ludo:roll':
          roomManager.rollLudo(ws, msg.roomId);
          break;
        case 'ludo:move':
          roomManager.moveLudoToken(ws, msg.roomId, msg.tokenIndex);
          break;
        case 'rtc:offer':
          roomManager.relayRtc(ws, msg.roomId, msg.targetUserId, { type: 'rtc:offer', sdp: msg.sdp });
          break;
        case 'rtc:answer':
          roomManager.relayRtc(ws, msg.roomId, msg.targetUserId, { type: 'rtc:answer', sdp: msg.sdp });
          break;
        case 'rtc:ice':
          roomManager.relayRtc(ws, msg.roomId, msg.targetUserId, {
            type: 'rtc:ice',
            candidate: msg.candidate,
          });
          break;
      }
    });

    ws.on('close', () => {
      roomManager.unregisterSocket(ws);
    });

    ws.on('error', () => {
      roomManager.unregisterSocket(ws);
    });
  });

  if (!IS_PROD) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get('*', (_req, res) => {
        res.sendFile(path.join(distDir, 'index.html'));
      });
    }
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`Baithak server running at http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start Baithak server:', err);
  process.exit(1);
});
