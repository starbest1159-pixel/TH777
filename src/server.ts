/* eslint-disable @typescript-eslint/no-explicit-any */
import {
  AngularNodeAppEngine,
  createNodeRequestHandler,
  isMainModule,
  writeResponseToNodeResponse,
} from '@angular/ssr/node';
import express from 'express';
import {join} from 'node:path';
import {existsSync, readFileSync, writeFileSync} from 'node:fs';
import { GoogleGenAI, Type } from '@google/genai';

const browserDistFolder = join(import.meta.dirname, '../browser');

const app = express();
app.use(express.json({ limit: '50mb' })); // support larger image base64 payloads
app.use(express.urlencoded({ limit: '50mb', extended: true }));

// ============================================================
// SUPABASE REST DATA LAYER
// ============================================================
const SUPABASE_URL =
  process.env['SUPABASE_URL'] || 'https://fyiiriohcsdazrmqmzjv.supabase.co';
// service_role key (ถ้ามี) จะข้าม RLS ได้ ปลอดภัยกว่าเมื่อใช้งานจริง
// หากไม่มี จะ fallback ไปใช้ anon/publishable key ซึ่งได้รับสิทธิ์ผ่าน RLS policy แล้ว
const SUPABASE_KEY =
  process.env['SUPABASE_SERVICE_ROLE_KEY'] ||
  process.env['SUPABASE_KEY'] ||
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImZ5aWlyaW9oY3NkYXpybXFtemp2Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODA0MDI1NDcsImV4cCI6MjA5NTk3ODU0N30.keT1s5IrdKcyC_S-QnRkVLxZcwVTNyoSDSN_afNwv14';

const REST = `${SUPABASE_URL}/rest/v1`;

function sbHeaders(extra: Record<string, string> = {}): Record<string, string> {
  return {
    apikey: SUPABASE_KEY,
    Authorization: `Bearer ${SUPABASE_KEY}`,
    'Content-Type': 'application/json',
    ...extra,
  };
}

/** GET rows from a table. queryString = PostgREST query (e.g. "select=*&order=id.desc") */
async function sbSelect(table: string, queryString = 'select=*'): Promise<any[]> {
  const res = await fetch(`${REST}/${table}?${queryString}`, {
    headers: sbHeaders(),
  });
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`Supabase select ${table} failed: ${res.status} ${text}`);
  }
  return res.json();
}

/** INSERT a row and return the created record. */
async function sbInsert(table: string, body: any): Promise<any> {
  const res = await fetch(`${REST}/${table}`, {
    method: 'POST',
    headers: sbHeaders({ Prefer: 'return=representation' }),
    body: JSON.stringify(body),
  });
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`Supabase insert ${table} failed: ${res.status} ${text}`);
  }
  const data = await res.json();
  return Array.isArray(data) ? data[0] : data;
}

/** PATCH rows matching filter. */
async function sbUpdate(table: string, filter: string, body: any): Promise<any[]> {
  const res = await fetch(`${REST}/${table}?${filter}`, {
    method: 'PATCH',
    headers: sbHeaders({ Prefer: 'return=representation' }),
    body: JSON.stringify(body),
  });
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`Supabase update ${table} failed: ${res.status} ${text}`);
  }
  return res.json();
}

/** DELETE rows matching filter. */
async function sbDelete(table: string, filter: string): Promise<void> {
  const res = await fetch(`${REST}/${table}?${filter}`, {
    method: 'DELETE',
    headers: sbHeaders(),
  });
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`Supabase delete ${table} failed: ${res.status} ${text}`);
  }
}

// ============================================================
// GEMINI CLIENT (OCR parser)
// ============================================================
let aiClient: GoogleGenAI | null = null;
function getGeminiClient(): GoogleGenAI {
  if (!aiClient) {
    const key = process.env['GEMINI_API_KEY'];
    if (!key) {
      throw new Error('GEMINI_API_KEY environment variable is required');
    }
    aiClient = new GoogleGenAI({
      apiKey: key,
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    });
  }
  return aiClient;
}

// helper: error responder
function fail(res: any, err: any, code = 500) {
  console.error('[API ERROR]', err?.message || err);
  res.status(code).json({ message: err?.message || 'เกิดข้อผิดพลาดภายในระบบ' });
}

function nowTime(): string {
  return new Date().toLocaleDateString('th-TH', {
    hour: '2-digit',
    minute: '2-digit',
  });
}

// ============================================================
// AUTH API
// ============================================================
app.post('/api/v1/auth/login', async (req, res) => {
  try {
    const { username, password } = req.body;
    const uname = (username || '').toLowerCase();

    const rows = await sbSelect(
      'app_users',
      `select=*&username=eq.${encodeURIComponent(uname)}`
    );
    const foundUser = rows[0];

    // ยอมรับ: ผู้ใช้ที่มีในระบบ + รหัสตรงกับ field password
    // (ของเดิมรองรับ admin/demo — ยังคงไว้เป็น fallback dev)
    const passOk =
      (foundUser && password === foundUser.password) ||
      (uname === 'admin' && password === 'demo');

    if (!passOk) {
      return res
        .status(401)
        .json({ message: 'ชื่อผู้ใช้งานหรือรหัสผ่านไม่ถูกต้อง' });
    }

    // ถ้า login เป็น admin/demo แต่ไม่มี user record ให้ใช้ admin คนแรก
    let userObj = foundUser;
    if (!userObj) {
      const admins = await sbSelect(
        'app_users',
        'select=*&role=eq.Admin&order=id.asc&limit=1'
      );
      userObj = admins[0];
    }
    if (!userObj) {
      return res.status(401).json({ message: 'ไม่พบบัญชีผู้ใช้ในระบบ' });
    }
    if (!userObj.active) {
      return res.status(403).json({ message: 'บัญชีนี้ถูกระงับการใช้งาน' });
    }

    return res.status(200).json({
      access_token: 'sb-session-' + userObj.id + '-' + Date.now(),
      refresh_token: 'sb-refresh-' + userObj.id + '-' + Date.now(),
      user: {
        id: String(userObj.id),
        username: userObj.username,
        email: `${userObj.username}@lotto.com`,
        role: String(userObj.role || 'member').toLowerCase(),
        balance: Number(userObj.credit),
        createdAt: userObj.created_at || new Date().toISOString(),
      },
      expiresIn: 3600,
    });
  } catch (err) {
    return fail(res, err);
  }
});

app.post('/api/v1/auth/refresh', async (req, res) => {
  try {
    const admins = await sbSelect(
      'app_users',
      'select=*&order=id.asc&limit=1'
    );
    const userObj = admins[0];
    res.status(200).json({
      access_token: 'sb-session-refreshed-' + Date.now(),
      refresh_token: 'sb-refresh-new-' + Date.now(),
      user: userObj
        ? {
            id: String(userObj.id),
            username: userObj.username,
            email: `${userObj.username}@lotto.com`,
            role: String(userObj.role || 'member').toLowerCase(),
            balance: Number(userObj.credit),
            createdAt: userObj.created_at,
          }
        : null,
      expiresIn: 3600,
    });
  } catch (err) {
    return fail(res, err);
  }
});

// ============================================================
// USERS API
// ============================================================
app.get('/api/v1/users', async (_req, res) => {
  try {
    const rows = await sbSelect('app_users', 'select=*&order=id.asc');
    // map credit -> balance สำหรับ frontend
    res.status(200).json(
      rows.map((u) => ({
        id: String(u.id),
        username: u.username,
        name: u.name,
        role: u.role,
        credit: Number(u.credit),
        balance: Number(u.credit),
        discount: Number(u.discount),
        active: u.active,
      }))
    );
  } catch (err) {
    return fail(res, err);
  }
});

app.post('/api/v1/users', async (req, res) => {
  try {
    const credit = Number(req.body.credit) || 1000.0;
    const created = await sbInsert('app_users', {
      username:
        req.body.username || 'user_' + Math.random().toString(36).substring(7),
      name: req.body.name || 'New Member',
      password: req.body.password || 'demo',
      role: req.body.role || 'Member',
      credit,
      discount: Number(req.body.discount) || 5,
      active: true,
    });
    res.status(201).json({
      id: String(created.id),
      username: created.username,
      name: created.name,
      role: created.role,
      credit: Number(created.credit),
      balance: Number(created.credit),
      discount: Number(created.discount),
      active: created.active,
    });
  } catch (err) {
    return fail(res, err);
  }
});

app.put('/api/v1/users/:id', async (req, res) => {
  try {
    const patch: any = {};
    if (req.body.active !== undefined) patch.active = req.body.active;
    if (req.body.credit !== undefined) patch.credit = Number(req.body.credit);
    if (req.body.name !== undefined) patch.name = req.body.name;
    if (req.body.role !== undefined) patch.role = req.body.role;
    if (req.body.discount !== undefined)
      patch.discount = Number(req.body.discount);

    const rows = await sbUpdate('app_users', `id=eq.${req.params.id}`, patch);
    if (!rows.length) {
      return res.status(404).json({ message: 'User not found' });
    }
    const u = rows[0];
    return res.status(200).json({
      id: String(u.id),
      username: u.username,
      name: u.name,
      role: u.role,
      credit: Number(u.credit),
      balance: Number(u.credit),
      discount: Number(u.discount),
      active: u.active,
    });
  } catch (err) {
    return fail(res, err);
  }
});

// ============================================================
// LOTTERIES API
// ============================================================
function mapLottery(l: any) {
  return {
    id: String(l.id),
    name: l.name,
    flag: l.flag,
    flagUrl: l.flag_url,
    thumb: l.thumb,
    color: l.color,
    period: l.period,
    closeTime: l.close_time,
    status: l.status,
    totalBet: Number(l.total_bet),
    limit: Number(l.limit),
    progress: Number(l.progress),
  };
}

app.get('/api/v1/lotteries', async (_req, res) => {
  try {
    const rows = await sbSelect('lotteries', 'select=*&order=id.asc');
    res.status(200).json(rows.map(mapLottery));
  } catch (err) {
    return fail(res, err);
  }
});

app.post('/api/v1/lotteries', async (req, res) => {
  try {
    const created = await sbInsert('lotteries', {
      name: req.body.name || 'หวยใหม่',
      flag: req.body.flag || '🎲',
      flag_url: req.body.flagUrl || null,
      thumb: req.body.thumb || null,
      color: req.body.color || 'indigo',
      period: req.body.period || '30 มี.ค. 67',
      close_time: req.body.closeTime || '15:20 น.',
      status: 'open',
      total_bet: 0,
      limit: Number(req.body.limit) || 100000,
      progress: 0,
    });
    res.status(201).json(mapLottery(created));
  } catch (err) {
    return fail(res, err);
  }
});

app.put('/api/v1/lotteries/:id', async (req, res) => {
  try {
    const current = (
      await sbSelect('lotteries', `select=*&id=eq.${req.params.id}`)
    )[0];
    if (!current) {
      return res.status(404).json({ message: 'Lottery not found' });
    }
    const patch: any = {};
    if (req.body.status !== undefined) patch.status = req.body.status;
    if (req.body.totalBet !== undefined) {
      patch.total_bet = Number(req.body.totalBet);
      const lim = Number(current.limit) || 1;
      patch.progress = Number(((patch.total_bet / lim) * 100).toFixed(1));
    }
    const rows = await sbUpdate('lotteries', `id=eq.${req.params.id}`, patch);
    return res.status(200).json(mapLottery(rows[0]));
  } catch (err) {
    return fail(res, err);
  }
});

// ============================================================
// BETS / SLIPS API
// ============================================================
app.get('/api/v1/bets', async (_req, res) => {
  try {
    const rows = await sbSelect('slips', 'select=*&order=id.desc');
    res.status(200).json(
      rows.map((s) => ({
        id: String(s.id),
        time: s.time,
        user: s.user,
        lotto: s.lotto,
        details: s.details,
        amount: Number(s.amount),
        payout: Number(s.payout),
        status: s.status,
      }))
    );
  } catch (err) {
    return fail(res, err);
  }
});

app.post('/api/v1/bets', async (req, res) => {
  try {
    const { betsList, username, lottoName } = req.body;
    if (!betsList || !Array.isArray(betsList)) {
      return res.status(400).json({ message: 'Invalid bets list' });
    }

    const total = betsList.reduce((sum: number, b: any) => sum + Number(b.amount), 0);
    const netAmount = total - total * 0.05;

    // หา user ที่ active (ตาม username ที่ส่งมา หรือ admin คนแรก)
    let activeUser = (
      await sbSelect(
        'app_users',
        `select=*&username=eq.${encodeURIComponent(username || '')}`
      )
    )[0];
    if (!activeUser) {
      activeUser = (
        await sbSelect('app_users', 'select=*&order=id.asc&limit=1')
      )[0];
    }
    if (!activeUser) {
      return res.status(404).json({ message: 'ไม่พบบัญชีผู้ใช้' });
    }
    if (Number(activeUser.credit) < netAmount) {
      return res.status(400).json({ message: 'ยอดเครดิตคงเหลือไม่เพียงพอ' });
    }

    // ตัดเครดิต
    const newCredit = Number(activeUser.credit) - netAmount;
    await sbUpdate('app_users', `id=eq.${activeUser.id}`, { credit: newCredit });

    // หา lottery เป้าหมาย (ตามชื่อ) เพื่ออัปเดตยอดแทงสะสม
    const lname = lottoName || 'หวยรัฐบาลไทย';
    const targetLotto = (
      await sbSelect(
        'lotteries',
        `select=*&name=eq.${encodeURIComponent(lname)}`
      )
    )[0];

    // สร้างโพยทีละรายการ
    const createdSlips: any[] = [];
    for (const b of betsList) {
      const slip = await sbInsert('slips', {
        time: nowTime(),
        user: activeUser.username,
        lotto: lname,
        details: `${b.typeName || b.type} [${b.number}]`,
        amount: Number(b.amount),
        payout: 0,
        status: 'pending',
      });
      createdSlips.push(slip);

      // กิจกรรม
      await sbInsert('activities', {
        title: `แทง${lname}`,
        description: `${activeUser.username} • โพย #${slip.id}`,
        time: 'เมื่อสักครู่',
        amount: `฿${Number(b.amount).toLocaleString()}`,
        color_class: 'bg-blue-500',
        amount_class: 'text-slate-900',
      });
    }

    // อัปเดตยอดแทงสะสมของหวย
    if (targetLotto) {
      const newTotal = Number(targetLotto.total_bet) + total;
      const lim = Number(targetLotto.limit) || 1;
      await sbUpdate('lotteries', `id=eq.${targetLotto.id}`, {
        total_bet: newTotal,
        progress: Number(((newTotal / lim) * 100).toFixed(1)),
      });
    }

    return res.status(201).json({ success: true, balance: newCredit });
  } catch (err) {
    return fail(res, err);
  }
});

// ============================================================
// RISK API
// ============================================================
app.get('/api/v1/risk', async (_req, res) => {
  try {
    const blocked = await sbSelect(
      'blocked_numbers',
      'select=number&order=id.asc'
    );
    const reduced = await sbSelect(
      'reduced_numbers',
      'select=*&order=id.asc'
    );
    res.status(200).json({
      blockedNumbers: blocked.map((r) => r.number),
      reducedNumbers: reduced.map((r) => ({
        number: r.number,
        type: r.type,
        payRate: Number(r.pay_rate),
      })),
    });
  } catch (err) {
    return fail(res, err);
  }
});

app.post(['/api/v1/risk/block', '/api/v1/risk/blocked'], async (req, res) => {
  try {
    const { number } = req.body;
    if (number) {
      const existing = await sbSelect(
        'blocked_numbers',
        `select=id&number=eq.${encodeURIComponent(number)}`
      );
      if (!existing.length) {
        await sbInsert('blocked_numbers', { number });
      }
    }
    const blocked = await sbSelect(
      'blocked_numbers',
      'select=number&order=id.asc'
    );
    res.status(200).json({ blockedNumbers: blocked.map((r) => r.number) });
  } catch (err) {
    return fail(res, err);
  }
});

app.post(['/api/v1/risk/reduce', '/api/v1/risk/reduced'], async (req, res) => {
  try {
    const { number, type, payRate } = req.body;
    const existing = await sbSelect(
      'reduced_numbers',
      `select=id&number=eq.${encodeURIComponent(number)}&type=eq.${encodeURIComponent(type)}`
    );
    if (existing.length) {
      await sbUpdate(
        'reduced_numbers',
        `id=eq.${existing[0].id}`,
        { pay_rate: Number(payRate), type }
      );
    } else {
      await sbInsert('reduced_numbers', {
        number,
        type,
        pay_rate: Number(payRate),
      });
    }
    const reduced = await sbSelect('reduced_numbers', 'select=*&order=id.asc');
    res.status(200).json({
      reducedNumbers: reduced.map((r) => ({
        number: r.number,
        type: r.type,
        payRate: Number(r.pay_rate),
      })),
    });
  } catch (err) {
    return fail(res, err);
  }
});

app.delete(
  ['/api/v1/risk/block/:num', '/api/v1/risk/blocked/:num'],
  async (req, res) => {
    try {
      const num = req.params['num'] as string;
      await sbDelete('blocked_numbers', `number=eq.${encodeURIComponent(num)}`);
      const blocked = await sbSelect(
        'blocked_numbers',
        'select=number&order=id.asc'
      );
      res.status(200).json({ blockedNumbers: blocked.map((r) => r.number) });
    } catch (err) {
      return fail(res, err);
    }
  }
);

app.delete(
  ['/api/v1/risk/reduce/:num', '/api/v1/risk/reduced/:num'],
  async (req, res) => {
    try {
      const num = req.params['num'] as string;
      await sbDelete('reduced_numbers', `number=eq.${encodeURIComponent(num)}`);
      const reduced = await sbSelect('reduced_numbers', 'select=*&order=id.asc');
      res.status(200).json({
        reducedNumbers: reduced.map((r) => ({
          number: r.number,
          type: r.type,
          payRate: Number(r.pay_rate),
        })),
      });
    } catch (err) {
      return fail(res, err);
    }
  }
);

// ============================================================
// RESULTS API
// ============================================================
app.get('/api/v1/results', async (_req, res) => {
  try {
    const rows = await sbSelect('results', 'select=*&order=id.desc');
    res.status(200).json(
      rows.map((r) => ({
        id: String(r.id),
        lotteryId: r.lottery_id,
        period: r.period,
        time: r.time,
        prize1: r.prize1,
        top3: r.top3,
        top2: r.top2,
        bottom2: r.bottom2,
      }))
    );
  } catch (err) {
    return fail(res, err);
  }
});

app.post('/api/v1/results', async (req, res) => {
  try {
    const { lotteryId, period, prize1, top3, top2, bottom2 } = req.body;
    const p1 = prize1 || '000000';
    const created = await sbInsert('results', {
      lottery_id: lotteryId || 'หวยรัฐบาลไทย',
      period: period || '',
      time: new Date().toLocaleTimeString('th-TH', {
        hour: '2-digit',
        minute: '2-digit',
      }),
      prize1: p1,
      top3: top3 || p1.slice(-3),
      top2: top2 || p1.slice(-2),
      bottom2: bottom2 || '00',
    });
    res.status(201).json({
      id: String(created.id),
      lotteryId: created.lottery_id,
      period: created.period,
      time: created.time,
      prize1: created.prize1,
      top3: created.top3,
      top2: created.top2,
      bottom2: created.bottom2,
    });
  } catch (err) {
    return fail(res, err);
  }
});

// ============================================================
// LINKS API
// ============================================================
function mapLink(l: any) {
  return {
    id: String(l.id),
    name: l.name,
    code: l.code,
    url: l.url,
    expires: l.expires,
    active: l.active,
    totalBet: Number(l.total_bet),
  };
}

app.get('/api/v1/links', async (_req, res) => {
  try {
    const rows = await sbSelect('links', 'select=*&order=id.asc');
    res.status(200).json(rows.map(mapLink));
  } catch (err) {
    return fail(res, err);
  }
});

app.get('/api/v1/links/:code', async (req, res) => {
  try {
    const link = (
      await sbSelect(
        'links',
        `select=*&code=eq.${encodeURIComponent(req.params.code)}`
      )
    )[0];
    if (!link) {
      return res.status(404).json({ message: 'ไม่พบลิงก์นี้ในระบบ' });
    }
    const openLotteries = await sbSelect(
      'lotteries',
      'select=*&status=eq.open&order=id.asc'
    );
    return res.status(200).json({
      link: mapLink(link),
      lotteries: openLotteries.map(mapLottery),
    });
  } catch (err) {
    return fail(res, err);
  }
});

app.post('/api/v1/links', async (req, res) => {
  try {
    const code = 'ref_' + Math.random().toString(36).substring(4, 10);
    const created = await sbInsert('links', {
      name: req.body.name || 'ลิงก์ลูกค้าใหม่',
      code,
      url: '/bet/' + code,
      expires: req.body.duration || 'ไม่มีวันหมดอายุ',
      active: true,
      total_bet: 0,
    });
    res.status(201).json(mapLink(created));
  } catch (err) {
    return fail(res, err);
  }
});

app.delete('/api/v1/links/:id', async (req, res) => {
  try {
    await sbDelete('links', `id=eq.${req.params.id}`);
    const rows = await sbSelect('links', 'select=*&order=id.asc');
    res.status(200).json(rows.map(mapLink));
  } catch (err) {
    return fail(res, err);
  }
});

// ============================================================
// NOTIFICATIONS API
// ============================================================
app.get('/api/v1/notifications', async (_req, res) => {
  try {
    const rows = await sbSelect('notifications', 'select=*&order=id.desc');
    res.status(200).json(
      rows.map((n) => ({
        id: String(n.id),
        title: n.title,
        message: n.message,
        time: n.time,
        read: n.read,
      }))
    );
  } catch (err) {
    return fail(res, err);
  }
});

app.post('/api/v1/notifications/read-all', async (_req, res) => {
  try {
    await sbUpdate('notifications', 'read=eq.false', { read: true });
    const rows = await sbSelect('notifications', 'select=*&order=id.desc');
    res.status(200).json({
      success: true,
      notifications: rows.map((n) => ({
        id: String(n.id),
        title: n.title,
        message: n.message,
        time: n.time,
        read: n.read,
      })),
    });
  } catch (err) {
    return fail(res, err);
  }
});

// ============================================================
// PUBLIC BET VIA LINK API
// ============================================================
app.post('/api/v1/bet-via-link', async (req, res) => {
  try {
    const { linkCode, playerName, betsList } = req.body;
    const link = (
      await sbSelect(
        'links',
        `select=*&code=eq.${encodeURIComponent(linkCode || '')}`
      )
    )[0];

    if (!link) {
      return res
        .status(404)
        .json({ message: 'ไม่พบลิงก์รับแทงนี้ หรือลิงก์อาจถูกลบไปแล้ว' });
    }
    if (!link.active) {
      return res.status(400).json({ message: 'ลิงก์รับแทงนี้ปิดการใช้งานแล้ว' });
    }
    if (!betsList || !Array.isArray(betsList) || betsList.length === 0) {
      return res.status(400).json({ message: 'รายการแทงไม่ถูกต้อง' });
    }

    const totalAmount = betsList.reduce(
      (sum: number, b: any) => sum + Number(b.amount || 0),
      0
    );

    // อัปเดตยอดสะสมของลิงก์
    await sbUpdate('links', `id=eq.${link.id}`, {
      total_bet: Number(link.total_bet) + totalAmount,
    });

    // บันทึกโพย + อัปเดตยอดหวย + กิจกรรม
    for (const b of betsList) {
      const lname = b.lottoName || 'หวยรัฐบาลไทย';
      const slip = await sbInsert('slips', {
        time: nowTime(),
        user: `ลิงก์: ${link.name} (${playerName || 'ลูกค้าทั่วไป'})`,
        lotto: lname,
        details: `${b.typeName || b.type} [${b.number}]`,
        amount: Number(b.amount),
        payout: 0,
        status: 'pending',
      });

      const targetLotto = (
        await sbSelect(
          'lotteries',
          `select=*&name=eq.${encodeURIComponent(lname)}`
        )
      )[0];
      if (targetLotto) {
        const newTotal = Number(targetLotto.total_bet) + Number(b.amount);
        const lim = Number(targetLotto.limit) || 1;
        await sbUpdate('lotteries', `id=eq.${targetLotto.id}`, {
          total_bet: newTotal,
          progress: Number(((newTotal / lim) * 100).toFixed(1)),
        });
      }

      await sbInsert('activities', {
        title: `แทงผ่านลิงก์: ${link.name}`,
        description: `${playerName || 'ลูกค้าทั่วไป'} • โพย #${slip.id}`,
        time: 'เมื่อสักครู่',
        amount: `฿${Number(b.amount).toLocaleString()}`,
        color_class: 'bg-indigo-500',
        amount_class: 'text-indigo-600 font-bold',
      });
    }

    // แจ้งเตือน
    await sbInsert('notifications', {
      title: `แทงผ่านลิงก์ [${link.name}]`,
      message: `มีผู้แทงจากลิงก์เข้ามาใหม่โดยคุณ ${playerName || 'ทั่วไป'} ยอดแทงรวม ฿${totalAmount.toLocaleString()}`,
      time: 'เมื่อสักครู่',
      read: false,
    });

    return res.status(201).json({
      success: true,
      totalAmount,
      totalBet: Number(link.total_bet) + totalAmount,
    });
  } catch (err) {
    return fail(res, err);
  }
});

// ============================================================
// OCR & SMART LOTTERY PARSER API
// ============================================================
app.post('/api/v1/betting/ocr-parse', async (req, res) => {
  try {
    const { imageBase64, mimeType, textInput } = req.body;
    const ai = getGeminiClient();

    const contents: any[] = [];
    const systemInstruction = `You are an expert Thai lottery slip parser.
Your task is to parse Thai handwritten or typed lottery slips (from images or pasted text) and extract the list of bets.
Translate colloquial terms to standard types:
- 3 ตัวบน -> '3up'
- 3 ตัวโต๊ด -> '3tod'
- 2 ตัวบน -> '2up'
- 2 ตัวล่าง -> '2down'
- วิ่งบน / วิ่ง บ -> 'runup'
- วิ่งล่าง / วิ่ง ล -> 'rundown'

If a line has a 3-digit number and specifies "=100" or similar without a type, assume '3up' (3 ตัวบน). If it says "=100x100" or similar, the first is '3up' with amount 100, and the second is '3tod' with secondaryAmount 100.
If a line has a 2-digit number, assume '2up' and '2down' if both are mentioned, or map 'บ' to '2up' and 'ล' to '2down'. If both are mentioned (e.g. บ-ล or บนล่าง), set type as '2up' and amount, and set secondaryAmount or flag so it can be handled.
If '19 ประตู' or 'รูด' is mentioned for a number, set is19Doors to true.
If 'กลับ' or 'ก' or 'x6' is mentioned, set isReverse to true.

Always return a valid JSON array of bets. Keep numbers as strings (since they can have leading zeros like '05' or '003').`;

    if (imageBase64) {
      contents.push({
        inlineData: { mimeType: mimeType || 'image/jpeg', data: imageBase64 },
      });
      contents.push({
        text: 'Please perform OCR on this lottery slip image and extract all bets in JSON format according to the schema.',
      });
    } else if (textInput) {
      contents.push({
        text: `Please parse this lottery slip text and extract all bets in JSON format according to the schema:\n\n${textInput}`,
      });
    } else {
      return res
        .status(400)
        .json({ message: 'กรุณาระบุรูปภาพหรือข้อความเพื่อประมวลผล' });
    }

    const response = await ai.models.generateContent({
      model: 'gemini-3.5-flash',
      contents,
      config: {
        systemInstruction,
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            rawText: {
              type: Type.STRING,
              description: 'Transcribed raw text from the image.',
            },
            bets: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  number: { type: Type.STRING },
                  type: {
                    type: Type.STRING,
                    description:
                      "strictly '3up', '3tod', '2up', '2down', 'runup', or 'rundown'",
                  },
                  amount: { type: Type.NUMBER },
                  secondaryAmount: { type: Type.NUMBER },
                  isReverse: { type: Type.BOOLEAN },
                  is19Doors: { type: Type.BOOLEAN },
                },
                required: ['number', 'type', 'amount'],
              },
            },
          },
          required: ['bets'],
        },
      },
    });

    const parsedData = JSON.parse(response.text || '{"bets":[]}');
    return res.status(200).json(parsedData);
  } catch (error: any) {
    console.error('OCR Parse error:', error);
    return res.status(500).json({
      message: 'เกิดข้อผิดพลาดในการประมวลผลด้วย AI',
      details: error.message,
    });
  }
});

// ============================================================
// DASHBOARD API
// ============================================================
app.get('/api/v1/dashboard/stats', async (_req, res) => {
  try {
    const users = await sbSelect('app_users', 'select=id');
    const slips = await sbSelect(
      'slips',
      'select=amount,payout,status'
    );
    const lotteries = await sbSelect('lotteries', 'select=*&order=id.asc');
    const activities = await sbSelect(
      'activities',
      'select=*&order=id.desc&limit=5'
    );

    const totalUsers = users.length;
    const todayBets = slips
      .filter((s) => s.status === 'pending')
      .reduce((sum, s) => sum + Number(s.amount), 0);
    const totalRevenue = slips.reduce((sum, s) => sum + Number(s.amount), 0);
    const totalPayout = slips.reduce((sum, s) => sum + Number(s.payout), 0);
    const netProfit = totalRevenue - totalPayout;

    res.status(200).json({
      totalUsers,
      todayBets,
      totalRevenue,
      totalPayout,
      netProfit,
      activeLotteries: lotteries.map(mapLottery),
      recentActivities: activities.map((a) => ({
        id: String(a.id),
        title: a.title,
        description: a.description,
        time: a.time,
        amount: a.amount,
        colorClass: a.color_class,
        amountClass: a.amount_class,
      })),
    });
  } catch (err) {
    return fail(res, err);
  }
});

// ============================================================
// SMLOT ADVENTURE GAME & ACHIEVEMENTS API
// ============================================================

const ACHIEVEMENTS_LIST = [
  {
    id: 'master_negotiator',
    title: 'นักเจรจามืออาชีพ',
    description: 'เจรจาชนะผู้คุมวิหารหินโดยไม่ต้องเผชิญหน้าต่อสู้ผ่านสูตรคำนวณ SMLOT',
    icon: 'bi-chat-quote-fill',
    type: 'การตัดสินใจที่สำคัญ'
  },
  {
    id: 'secret_finder',
    title: 'นักสืบแห่งความลับ',
    description: 'ค้นพบดาบทองคำโบราณที่สลักชื่อ SMLOT ซ่อนอยู่ในป่าลึกสำเร็จ',
    icon: 'bi-search',
    type: 'การค้นหาไอเท็มลับ'
  },
  {
    id: 'guardian_of_smlot',
    title: 'ผู้พิทักษ์ SMLOT',
    description: 'ชนะผู้คุมวิหารหินด้วยความกล้าหาญและความแกร่งในการประจัญบาน',
    icon: 'bi-shield-shaded',
    type: 'การเอาชนะศัตรู'
  },
  {
    id: 'the_martyr',
    title: 'ผู้เสียสละ',
    description: 'ยอมสละขวดโพชั่นฟื้นฟู SMLOT แสนมีค่าเพื่อช่วยเหลือนักเดินทางบาดเจ็บ',
    icon: 'bi-heart-fill',
    type: 'การตัดสินใจช่วยเหลือผู้อื่น'
  },
  {
    id: 'cosmic_gem_collector',
    title: 'ผู้ครอบครองมณีดารา',
    description: 'ได้รับมณีดาราสีฟ้าระยิบระยับชิ้นประวัติศาสตร์จากมิตรภาพของเพื่อนร่วมทาง',
    icon: 'bi-gem',
    type: 'การสะสมไอเท็มลับ'
  }
];

const GAME_STORY: Record<string, any> = {
  START: {
    text: "ยินดีต้อนรับนักเดินทางเข้าสู่ SMLOT Quest! คุณยืนเด่นอยู่หน้า 'ป่าหมอกโลหิต' ที่ปกคลุมด้วยหมอกทึบและไอเวทย์มนตร์ มีสองเส้นทางเบื้องหน้าเพื่อเริ่มต้นภารกิจท้าทายในการตามหาผลึกแก้วอัญมณีอนันต์เพื่อปกป้องระบบความมั่นคงของ SMLOT",
    choices: [
      { text: "เดินตามเส้นทางสายหลักที่มีไฟนำทางสว่างสลัว", nextState: "PATH_MAIN" },
      { text: "ก้าวลัดเข้าสู่ป่าลึกทิศตะวันตกตามเบาะแสและแผนที่ลายแทง SMLOT", nextState: "PATH_DEEP" }
    ]
  },
  PATH_MAIN: {
    text: "คุณก้าวตามเส้นทางหลักไปอย่างมั่นใจจนถึงลำธารใส ทันใดนั้นมี 'อสูรหมาป่าเงา' ปรากฏตัวขัดขวางและคำรามพร้อมเข้าโจมตีคุณทันที!",
    choices: [
      { text: "ชักอาวุธเข้าต่อสู้ป้องกันตัวอย่างกล้าหาญ", nextState: "FIGHT_WOLF" },
      { text: "เป่าขลุ่ยพฤกษาบรรเลงทำนองโบราณเพื่อขัดเกลาเจรจาอย่างประนีประนอม", nextState: "NEGOTIATE_WOLF" }
    ]
  },
  PATH_DEEP: {
    text: "คุณก้าวฝ่าป่าทึบจนกระทั่งหมอกลงหนาแน่น ทันใดนั้นเท้าของคุณไปสะดุดกับโลหะส่องแสงระยิบระยับในโพรงหญ้าโบราณ มันคือ 'ดาบทองคำโบราณสลักตรา SMLOT' ที่เปล่งพลังงานออกมาอย่างอบอุ่น",
    choices: [
      { text: "หยิบดาบทองคำ SMLOT มาเป็นอาวุธข้างกาย", nextState: "GET_SWORD" },
      { text: "ละทิ้งมันไว้ที่เดิมเพื่อความมั่นใจว่าจะไม่มีคำสาปผูกมัด", nextState: "LEAVE_SWORD" }
    ]
  },
  GET_SWORD: {
    text: "ดาบทองคำ SMLOT ตอบรับพลังในตัวคุณอย่างอ่อนโยน คุณได้รับไอเท็มและรู้สึกแกร่งขึ้นมาก ก่อนจะเดินทางมาจนถึงหน้า 'วิหารแห่งสายลม SMLOT'",
    choices: [
      { text: "เปิดประตูบานยักษ์บุกเข้าสู่ห้องวิหารโดยตรง", nextState: "TEMPLE_ENTRANCE" },
      { text: "ปีนระเบียงด้านหน้าต่างโบราณหลังคาเพื่อลอบสำรวจภายใน", nextState: "TEMPLE_ROOF" }
    ]
  },
  LEAVE_SWORD: {
    text: "คุณเลี่ยงดาบโบราณและเดินทางต่อไปด้วยความระมัดระวังจนมาถึงหน้า 'วิหารแห่งสายลม SMLOT' โดยปราศจากอาวุธเสริมพลังใดๆ",
    choices: [
      { text: "เปิดประตูบานยักษ์บุกเข้าสู่ห้องวิหารโดยตรง", nextState: "TEMPLE_ENTRANCE" },
      { text: "ปีนระเบียงด้านหน้าต่างโบราณหลังคาเพื่อลอบสำรวจภายใน", nextState: "TEMPLE_ROOF" }
    ]
  },
  TEMPLE_ENTRANCE: {
    text: "เมื่อก้าวเท้าเข้าสู่วิหาร ประตูหินก็ถล่มปิดกั้นทางออกทันที! ผู้คุมวิหารสวมชุดเกราะศิลาขนาดใหญ่ยืนขวางทางพร้อมประกาศลั่น: 'ผู้ปรารถนาผ่านไปยังห้องแห่งโชคชะตา ต้องผ่านการประลองพละกำลังกับข้าสถานเดียว!'",
    choices: [
      { text: "กระโจนเข้าร่วมประจัญบานด้วยกำลังทั้งหมดที่มี", nextState: "FIGHT_GUARDIAN" },
      { text: "อธิบายสูตรคำนวณและข้อคิดอันชาญฉลาดในระบบ SMLOT เพื่อเจรจาสันติวิธี", nextState: "NEGOTIATE_GUARDIAN" }
    ]
  },
  TEMPLE_ROOF: {
    text: "คุณโรยตัวผ่านช่องระเบียงลงสู่พื้นห้องวิหารอย่างเงียบกริบ ทว่าคุณพบกับเพื่อนร่วมทางบาดเจ็บสาหัสและเขากำลังต้องการ 'ยาฟื้นฟู SMLOT' ที่เป็นของพกพาชิ้นสำคัญชิ้นเดียวของคุณเพื่อเอาชีวิตรอด",
    choices: [
      { text: "สละยาฟื้นฟู SMLOT มอบให้แก่เพื่อนร่วมทางเพื่อต่อชีวิต", nextState: "HELP_TRAVELER" },
      { text: "ปฏิเสธและเก็บรักษาขวดยาไว้เพื่อความปลอดภัยของตนเอง", nextState: "KEEP_POTION" }
    ]
  },
  FIGHT_WOLF: {
    text: "คุณฟาดฟันเอาชนะ อสูรหมาป่าเงา สำเร็จ แม้จะได้แผลรอยข่วนจางๆ แต่ก็ทำให้คุณเก่งขึ้น จากนั้นคุณเดินทางมาถึงหน้า 'วิหารแห่งสายลม SMLOT'",
    choices: [
      { text: "เปิดประตูบานยักษ์บุกเข้าสู่ห้องวิหารโดยตรง", nextState: "TEMPLE_ENTRANCE" }
    ]
  },
  NEGOTIATE_WOLF: {
    text: "ทำนองเพลงกล่อมวิญญาณอันสงบทำให้ อสูรหมาป่าเงา สงบลงอย่างน่าทึ่ง มันโค้งหัวและเยื้องย่างหายไปในเงาไม้ คุณเดินต่อมาถึง 'วิหารแห่งสายลม SMLOT'",
    choices: [
      { text: "เปิดประตูบานยักษ์บุกเข้าสู่ห้องวิหารโดยตรง", nextState: "TEMPLE_ENTRANCE" }
    ]
  },
  FIGHT_GUARDIAN: {
    text: "การต่อสู้เป็นไปอย่างตื่นเต้น! ด้วยความกล้าหาญของคุณ (และอำนาจดาบทองคำ SMLOT หากคุณพบมัน) คุณฟาดฟันทำลายชุดเกราะศิลาสำเร็จและปราบผู้คุมวิหารได้สำเร็จลุล่วง!",
    choices: [
      { text: "เดินผ่านอุโมงค์หลังวิหารตรงเข้าสู่ห้องแห่งโชคชะตา SMLOT", nextState: "CHAMBER_DESTINY" }
    ]
  },
  NEGOTIATE_GUARDIAN: {
    text: "ผู้คุมวิหารศิลาทึ่งในหลักการคณิตศาสตร์และสูตรวิเคราะห์ระบบ SMLOT ที่ชาญฉลาด เขาอุทานด้วยความนับถือพร้อมไขกุญแจทองคำเปิดประตูทางผ่านให้คุณและอวยพรให้คุณโชคดี",
    choices: [
      { text: "เดินผ่านอุโมงค์หลังวิหารตรงเข้าสู่ห้องแห่งโชคชะตา SMLOT", nextState: "CHAMBER_DESTINY" }
    ]
  },
  HELP_TRAVELER: {
    text: "นักเดินทางบาดเจ็บกลับมาฟื้นตัวแข็งแรงด้วยยา SMLOT ด้วยความซาบซึ้งใจยิ่งยวด เขาหยิบ 'มณีดาราสีฟ้าระยิบระยับ' มอบให้คุณเป็นที่ระลึกแทนมิตรภาพ และแนะนำประตูช่องลับที่ปลอดภัยที่สุดเข้าสู่จุดหมายปลายทาง",
    choices: [
      { text: "เดินผ่านประตูช่องลับดิ่งเข้าสู่ห้องแห่งโชคชะตา SMLOT", nextState: "CHAMBER_DESTINY" }
    ]
  },
  KEEP_POTION: {
    text: "คุณประคองพลังชีวิตของตนเองและก้าวเดินเลี่ยงนักเดินทางบาดเจ็บไปอย่างมุ่งมั่น ทะลุเข้าสู่แนวโถงวิหารชั้นในสุด",
    choices: [
      { text: "เดินเข้าสู่ห้องแห่งโชคชะตา SMLOT", nextState: "CHAMBER_DESTINY" }
    ]
  },
  CHAMBER_DESTINY: {
    text: "คุณก้าวเข้าสู่ห้องแห่งโชคชะตา SMLOT อันศักดิ์สิทธิ์และเงียบสงบ! เบื้องบนแท่นบูชาหิน มี 'ผลึกแก้วอัญมณีอนันต์ SMLOT' เปล่งแสงส่องสว่างสะท้อนคลื่นเวทย์มนตร์อันยิ่งใหญ่ พลังแห่งศรัทธาและความอุตสาหะของคุณนำทางให้คุณเป็นผู้พิชิตและสร้างชื่อเสียงประดับทำเนียบผู้พิทักษ์ SMLOT ตราบชั่วกาลนาน!",
    choices: [
      { text: "เริ่มต้นก้าวแรกของการผจญภัยในตำนานครั้งใหม่", nextState: "START" }
    ]
  }
};

const GAME_SAVES_FILE = join(import.meta.dirname, '../game_saves.json');

function readGameSaves(): Record<string, any> {
  try {
    if (existsSync(GAME_SAVES_FILE)) {
      return JSON.parse(readFileSync(GAME_SAVES_FILE, 'utf8'));
    }
  } catch (err) {
    console.error('Error reading game saves:', err);
  }
  return {};
}

function writeGameSaves(saves: Record<string, any>) {
  try {
    writeFileSync(GAME_SAVES_FILE, JSON.stringify(saves, null, 2), 'utf8');
  } catch (err) {
    console.error('Error writing game saves:', err);
  }
}

function getUserIdFromRequest(req: any): string {
  const authHeader = req.headers['authorization'] || req.headers['Authorization'];
  if (authHeader && authHeader.startsWith('Bearer ')) {
    const token = authHeader.substring(7); // "sb-session-ID-timestamp"
    const parts = token.split('-');
    if (parts.length >= 3) {
      return parts[2]; // ID is the third part
    }
  }
  return 'default_user';
}

// 1. GET current game state and unlocked achievements for the logged-in user
app.get('/api/v1/game/state', async (req, res) => {
  try {
    const userId = getUserIdFromRequest(req);
    const userObj = await getUserDetailsById(userId);
    const username = userObj ? userObj.username : 'นักเดินทางไร้นาม';

    const saves = readGameSaves();
    if (!saves[userId]) {
      saves[userId] = {
        currentState: 'START',
        history: ['เริ่มออกผจญภัยครั้งประวัติศาสตร์ในระบบ SMLOT'],
        inventory: ['ขวดยาฟื้นฟู SMLOT'],
        unlockedAchievements: []
      };
      writeGameSaves(saves);
    }

    const stateData = saves[userId];
    const currentStory = GAME_STORY[stateData.currentState] || GAME_STORY['START'];

    res.status(200).json({
      username,
      currentState: stateData.currentState,
      storyText: currentStory.text,
      choices: currentStory.choices,
      history: stateData.history,
      inventory: stateData.inventory,
      unlockedAchievements: stateData.unlockedAchievements,
      allAchievements: ACHIEVEMENTS_LIST
    });
  } catch (err) {
    return fail(res, err);
  }
});

// 2. POST an action to update game state and check for unlocked achievements
app.post('/api/v1/game/action', async (req, res) => {
  try {
    const userId = getUserIdFromRequest(req);
    const userObj = await getUserDetailsById(userId);
    const username = userObj ? userObj.username : 'นักเดินทางไร้นาม';

    const { nextState, choiceText } = req.body;
    if (!nextState || !GAME_STORY[nextState]) {
      return res.status(400).json({ message: 'ไม่มีพิกัดเส้นทางผจญภัยนี้อยู่จริง' });
    }

    const saves = readGameSaves();
    if (!saves[userId]) {
      saves[userId] = {
        currentState: 'START',
        history: ['เริ่มออกผจญภัยครั้งประวัติศาสตร์ในระบบ SMLOT'],
        inventory: ['ขวดยาฟื้นฟู SMLOT'],
        unlockedAchievements: []
      };
    }

    const stateData = saves[userId];
    
    // Reset state if restarting from destiny
    if (stateData.currentState === 'CHAMBER_DESTINY' && nextState === 'START') {
      stateData.currentState = 'START';
      stateData.history = ['เริ่มออกผจญภัยใหม่อีกครั้งในประวัติศาสตร์ SMLOT'];
      stateData.inventory = ['ขวดยาฟื้นฟู SMLOT'];
    } else {
      stateData.currentState = nextState;
      stateData.history.push(`เลือก: ${choiceText}`);
      const stepText = GAME_STORY[nextState].text;
      stateData.history.push(stepText);
    }

    // Check inventory updates
    if (nextState === 'GET_SWORD' && !stateData.inventory.includes('ดาบทองคำโบราณ SMLOT')) {
      stateData.inventory.push('ดาบทองคำโบราณ SMLOT');
    }
    if (nextState === 'HELP_TRAVELER') {
      stateData.inventory = stateData.inventory.filter((item: string) => item !== 'ขวดยาฟื้นฟู SMLOT');
      if (!stateData.inventory.includes('มณีดาราสีฟ้าระยิบระยับ')) {
        stateData.inventory.push('มณีดาราสีฟ้าระยิบระยับ');
      }
    }

    // Check newly unlocked achievements
    const newlyUnlocked: string[] = [];
    const triggerAchievement = async (achId: string) => {
      if (!stateData.unlockedAchievements.includes(achId)) {
        stateData.unlockedAchievements.push(achId);
        newlyUnlocked.push(achId);

        const achInfo = ACHIEVEMENTS_LIST.find(a => a.id === achId);
        if (achInfo) {
          // Send Real-time system notifications to Supabase!
          await sbInsert('notifications', {
            title: `ปลดล็อกความสำเร็จใหม่สำเร็จ`,
            message: `ผู้ใช้ ${username} ได้รับความสำเร็จ: ${achInfo.title} (${achInfo.description})`,
            time: nowTime(),
            read: false
          });
        }
      }
    };

    if (nextState === 'GET_SWORD') {
      await triggerAchievement('secret_finder');
    }
    if (nextState === 'NEGOTIATE_GUARDIAN') {
      await triggerAchievement('master_negotiator');
    }
    if (nextState === 'FIGHT_GUARDIAN') {
      await triggerAchievement('guardian_of_smlot');
    }
    if (nextState === 'HELP_TRAVELER') {
      await triggerAchievement('the_martyr');
      await triggerAchievement('cosmic_gem_collector');
    }

    writeGameSaves(saves);

    const currentStory = GAME_STORY[stateData.currentState];
    res.status(200).json({
      currentState: stateData.currentState,
      storyText: currentStory.text,
      choices: currentStory.choices,
      history: stateData.history,
      inventory: stateData.inventory,
      unlockedAchievements: stateData.unlockedAchievements,
      newlyUnlocked: newlyUnlocked.map(id => ACHIEVEMENTS_LIST.find(a => a.id === id)),
      allAchievements: ACHIEVEMENTS_LIST
    });
  } catch (err) {
    return fail(res, err);
  }
});

// 3. POST to reset game progress
app.post('/api/v1/game/reset', async (req, res) => {
  try {
    const userId = getUserIdFromRequest(req);
    const saves = readGameSaves();
    saves[userId] = {
      currentState: 'START',
      history: ['เริ่มออกผจญภัยครั้งประวัติศาสตร์ในระบบ SMLOT อีกครั้ง'],
      inventory: ['ขวดยาฟื้นฟู SMLOT'],
      unlockedAchievements: saves[userId] ? saves[userId].unlockedAchievements : [] // Keep unlocked achievements!
    };
    writeGameSaves(saves);

    const stateData = saves[userId];
    const currentStory = GAME_STORY[stateData.currentState];

    res.status(200).json({
      currentState: stateData.currentState,
      storyText: currentStory.text,
      choices: currentStory.choices,
      history: stateData.history,
      inventory: stateData.inventory,
      unlockedAchievements: stateData.unlockedAchievements,
      allAchievements: ACHIEVEMENTS_LIST
    });
  } catch (err) {
    return fail(res, err);
  }
});

async function getUserDetailsById(userId: string): Promise<any> {
  try {
    const users = await sbSelect('app_users', `select=*&id=eq.${userId}`);
    return users[0] || null;
  } catch (err) {
    console.error('Error fetching user by ID:', err);
    return null;
  }
}

const angularApp = new AngularNodeAppEngine();

/**
 * Serve static files from /browser
 */
app.use(
  express.static(browserDistFolder, {
    maxAge: '1y',
    index: false,
    redirect: false,
  }),
);

/**
 * Handle all other requests by rendering the Angular application.
 */
app.use((req, res, next) => {
  angularApp
    .handle(req)
    .then((response) =>
      response ? writeResponseToNodeResponse(response, res) : next(),
    )
    .catch(next);
});

/**
 * Start the server if this module is the main entry point, or it is ran via PM2.
 */
if (isMainModule(import.meta.url) || process.env['pm_id']) {
  const port = process.env['PORT'] || 4000;
  app.listen(port, (error) => {
    if (error) {
      throw error;
    }
    console.log(`Node Express server listening on http://localhost:${port}`);
  });
}

/**
 * Request handler used by the Angular CLI (for dev-server and during build).
 */
export const reqHandler = createNodeRequestHandler(app);
