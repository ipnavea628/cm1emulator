import 'dotenv/config';
import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = 3000;

interface ChatHistoryItem {
  author: string;
  role: string;
  body: string;
}

interface StormCordChatRequest {
  serverName?: string;
  channelId?: string;
  channelName?: string;
  channelTopic?: string;
  userMessage?: string;
  history?: ChatHistoryItem[];
  workstationContext?: {
    soundingTitle?: string;
    sbcape?: number;
    lclM?: number;
    elM?: number | null;
    shear06Ms?: number;
    srh01?: number;
    stp?: number;
    namelistSummary?: string;
    simRunning?: boolean;
    simFileCount?: number;
    visitorLoadedName?: string | null;
  };
}

const PERSONAS = [
  {
    author: 'kessler_kid',
    role: 'CM1 Maintainer',
    roleColor: '#38bdf8',
    avatarBg: '#0e7490',
    specialty: 'CM1 namelist.input, ptype microphysics, iinit modes, StormShell .\\cm1.exe workflow, and loading .nc files in VisItor 3D',
  },
  {
    author: 'vortex_les_pro',
    role: 'LES Admin',
    roleColor: '#f59e0b',
    avatarBg: '#92400e',
    specialty: 'Tornado dynamics, high-res LES, zvort contours on the ground (z=0), wall clouds, and RFD occlusion',
  },
  {
    author: 'radar_nws_ops',
    role: 'Radar Analyst',
    roleColor: '#38bdf8',
    avatarBg: '#0369a1',
    specialty: 'WSR-88D reflectivity (dBZ), BWER vaults, hook echoes, SAMBV & AWIPS-II color palettes, and SRM velocity couplets',
  },
  {
    author: 'dryline_chaser',
    role: 'Field Obs',
    roleColor: '#fb923c',
    avatarBg: '#9a3412',
    specialty: 'LP/classic/HP supercell morphology, dryline soundings, LCL height, flanking lines, and microbursts',
  },
  {
    author: 'ou_raob_bot',
    role: 'Sounding Bot',
    roleColor: '#a78bfa',
    avatarBg: '#5b21b6',
    specialty: 'RAOB soundings, SHARPpy %RAW% format, CAPE/CIN/SRH/STP indices, and SHARPvue Skew-T analysis',
  },
  {
    author: 'tornado_numerics',
    role: 'GPU Modeler',
    roleColor: '#38bdf8',
    avatarBg: '#0369a1',
    specialty: 'VisItor 3D volume raymarching, contours, camera angles, 60fps CM1 renders, and grid resolution',
  },
  {
    author: 'bow_echo_99',
    role: 'Mesoscale Lead',
    roleColor: '#22d3ee',
    avatarBg: '#155e75',
    specialty: 'QLCS squall lines, derechos, rear-inflow jets, cold pools, and multicell clusters',
  },
];

function getDefaultPersonaForChannel(channelId?: string) {
  if (channelId === 'ch_les_general') return PERSONAS[1];
  if (channelId === 'ch_obs_general') return PERSONAS[4];
  if (channelId === 'ch_vids_general' || channelId === 'ch_vids_chat') return PERSONAS[5];
  return PERSONAS[0];
}

function pickPersonaFast(channelId: string | undefined, userMessage: string) {
  const msg = userMessage.toLowerCase();
  if (/\b(zvort|vorticity|tornado|ef\d|wedge|wall cloud|rfd|mesocyclone)\b/.test(msg)) {
    return PERSONAS[1];
  }
  if (/\b(dbz|radar|hook|bwer|sambv|awips|wsr|n0q|srm|palette|color table|radarscope|radaromega)\b/.test(msg)) {
    return PERSONAS[2];
  }
  if (/\b(sounding|raob|sharppy|sharpvue|skew|hodograph|cape|cin|srh|lcl|stp)\b/.test(msg)) {
    return PERSONAS[4];
  }
  if (/\b(derecho|bow|qlcs|squall|rij|rear inflow|cold pool|gust front)\b/.test(msg)) {
    return PERSONAS[6];
  }
  if (/\b(visitor|render|3d|volume|isosurface|slice|threeslice|lineout|qc|qi|fps|timelapse)\b/.test(msg)) {
    return PERSONAS[5];
  }
  if (/\b(dryline|lp|hp|hail|microburst|anvil)\b/.test(msg)) {
    return PERSONAS[3];
  }
  return getDefaultPersonaForChannel(channelId);
}

let cachedClientKey = '';
let cachedClient: GoogleGenAI | null = null;

function getGenAIClient() {
  const apiKey = process.env.GEMINI_API_KEY?.trim() ?? '';
  if (!apiKey) {
    return null;
  }
  if (!cachedClient || cachedClientKey !== apiKey) {
    cachedClientKey = apiKey;
    cachedClient = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });
  }
  return cachedClient;
}

function buildWorkstationSummary(body: StormCordChatRequest) {
  const ctx = body.workstationContext ?? {};
  return [
    ctx.soundingTitle ? `Sounding: ${ctx.soundingTitle}` : null,
    ctx.sbcape !== undefined ? `CAPE ${Math.round(ctx.sbcape)}` : null,
    ctx.lclM !== undefined ? `LCL ${Math.round(ctx.lclM)}m` : null,
    ctx.shear06Ms !== undefined ? `0-6km ${ctx.shear06Ms.toFixed(1)}m/s` : null,
    ctx.srh01 !== undefined ? `SRH01 ${Math.round(ctx.srh01)}` : null,
    ctx.stp !== undefined ? `STP ${ctx.stp.toFixed(2)}` : null,
    ctx.namelistSummary ? `Namelist: ${ctx.namelistSummary}` : null,
    ctx.simRunning !== undefined
      ? `StormShell: ${ctx.simRunning ? 'RUNNING' : 'IDLE'} (${ctx.simFileCount ?? 0} .nc)`
      : null,
    ctx.visitorLoadedName ? `VisItor: ${ctx.visitorLoadedName}` : 'VisItor: empty',
  ]
    .filter(Boolean)
    .join(' | ');
}

function buildCompactHistory(history?: ChatHistoryItem[]) {
  if (!Array.isArray(history) || history.length === 0) return '(none)';
  return history
    .slice(-6)
    .map((h) => `${h.author}: ${h.body}`)
    .join('\n');
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  app.post('/api/stormcord/chat/stream', async (req, res) => {
    const ai = getGenAIClient();
    if (!ai) {
      res.status(503).json({
        error: 'GEMINI_API_KEY is not configured. Please add your Gemini API key in Settings > Secrets.',
      });
      return;
    }

    const body = (req.body ?? {}) as StormCordChatRequest;
    const userMessage = typeof body.userMessage === 'string' ? body.userMessage.trim() : '';
    if (!userMessage) {
      res.status(400).json({ error: 'userMessage is required.' });
      return;
    }

    const persona = pickPersonaFast(body.channelId, userMessage);
    const ctxText = buildWorkstationSummary(body);
    const historyLines = buildCompactHistory(body.history);

    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders?.();

    const sendEvent = (event: string, data: unknown) => {
      res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
    };

    // Immediately inform client who is replying so UI bubble opens instantly
    sendEvent('meta', {
      author: persona.author,
      role: persona.role,
      roleColor: persona.roleColor,
      avatarBg: persona.avatarBg,
    });

    const systemInstruction = `You are ${persona.author} (${persona.role}, ${persona.specialty}) chatting in StormCord (${body.serverName ?? 'StormLab'}, #${body.channelName ?? 'general'}).
Context: AtmosOS CM1 workstation has StormShell (cd C:\\CM1\\cm1r21.1\\run then .\\cm1.exe -> endless .nc files), CM1 Explorer, NamelistPad, SHARPvue, VisItor 3D (starts empty until .nc files are loaded; qc+qi clouds, dbz, vinterp, zvort ground tornado contours), and StormCord (#color-palettes with NWS, AWIPS, SamBV, Orf ZVort).
Reply in 1 to 2 punchy, helpful Discord sentences using plain text or inline backticks. Never output JSON or headers.`;

    const prompt = `Workstation: ${ctxText}\nRecent:\n${historyLines}\nUser: ${userMessage}`;

    try {
      const stream = await ai.models.generateContentStream({
        model: 'gemini-3.1-flash-lite',
        contents: prompt,
        config: {
          systemInstruction,
          thinkingConfig: { thinkingLevel: ThinkingLevel.MINIMAL },
        },
      });

      let emittedAny = false;
      for await (const chunk of stream) {
        const txt = chunk.text ?? '';
        if (txt) {
          emittedAny = true;
          sendEvent('chunk', { text: txt });
        }
      }

      if (!emittedAny) {
        sendEvent('chunk', {
          text: 'Check your sounding indices in SHARPvue and load the latest `cm1out_*.nc` frames into VisItor 3D!',
        });
      }
      sendEvent('done', {});
      res.end();
    } catch (err: unknown) {
      const message =
        err instanceof Error ? err.message : 'Gemini chat stream failed.';
      console.error('[StormCord AI Stream Error]', err);
      sendEvent('error', { error: message });
      res.end();
    }
  });

  app.post('/api/stormcord/chat', async (req, res) => {
    const ai = getGenAIClient();
    if (!ai) {
      res.status(503).json({
        error: 'GEMINI_API_KEY is not configured. Please add your Gemini API key in Settings > Secrets.',
      });
      return;
    }

    const body = (req.body ?? {}) as StormCordChatRequest;
    const userMessage = typeof body.userMessage === 'string' ? body.userMessage.trim() : '';
    if (!userMessage) {
      res.status(400).json({ error: 'userMessage is required.' });
      return;
    }

    const historyLines = buildCompactHistory(body.history);
    const ctxText = buildWorkstationSummary(body);

    const personaList = PERSONAS.map(
      (p) => `- ${p.author} (${p.role}): ${p.specialty}`
    ).join('\n');

    const systemInstruction = `You are a meteorology & CM1 community member inside StormCord. Pick the best member to reply:
${personaList}
Reply naturally in Discord chat style (1 to 2 concise sentences, plain text or inline backticks). Return JSON with author and body.`;

    const prompt = `Server: ${body.serverName ?? 'StormLab'} | #${body.channelName ?? 'general'}
Workstation: ${ctxText || 'Default state'}
Recent:\n${historyLines}
User: ${userMessage}`;

    try {
      const response = await ai.models.generateContent({
        model: 'gemini-3.1-flash-lite',
        contents: prompt,
        config: {
          systemInstruction,
          thinkingConfig: { thinkingLevel: ThinkingLevel.MINIMAL },
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              author: {
                type: Type.STRING,
                description: 'Exact username of one member from the roster.',
              },
              body: {
                type: Type.STRING,
                description: 'Concise 1-2 sentence Discord reply.',
              },
            },
            required: ['author', 'body'],
          },
        },
      });

      const rawText = (response.text ?? '').trim();
      let parsed: { author?: string; body?: string } = {};
      try {
        parsed = JSON.parse(rawText);
      } catch {
        parsed = { body: rawText };
      }

      const matchedPersona =
        PERSONAS.find(
          (p) => p.author.toLowerCase() === String(parsed.author ?? '').trim().toLowerCase()
        ) ?? getDefaultPersonaForChannel(body.channelId);

      const replyBody =
        typeof parsed.body === 'string' && parsed.body.trim().length > 0
          ? parsed.body.trim()
          : 'Try checking your sounding indices in SHARPvue and loading the latest cm1out_*.nc files in VisItor 3D!';

      res.json({
        author: matchedPersona.author,
        role: matchedPersona.role,
        roleColor: matchedPersona.roleColor,
        avatarBg: matchedPersona.avatarBg,
        body: replyBody,
      });
    } catch (err: unknown) {
      const message =
        err instanceof Error ? err.message : 'Gemini chat request failed.';
      console.error('[StormCord AI Error]', err);
      res.status(502).json({ error: message });
    }
  });

  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: process.env.DISABLE_HMR !== 'true',
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.use((_req, res) => {
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build output not found.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`AtmosOS workstation server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
