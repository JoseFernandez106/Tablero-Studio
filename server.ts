import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';
import express from 'express';
import { GoogleGenAI } from '@google/genai';

dotenv.config();

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT || 3000);

interface FirebaseClientConfig {
  projectId: string;
  apiKey: string;
  firestoreDatabaseId: string;
}

const firebaseConfigPath = path.join(__dirname, 'firebase-applet-config.json');
const firebaseConfig: FirebaseClientConfig = fs.existsSync(firebaseConfigPath)
  ? JSON.parse(fs.readFileSync(firebaseConfigPath, 'utf-8'))
  : { projectId: '', apiKey: '', firestoreDatabaseId: '(default)' };

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) return null;
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

async function verifyFirebaseUserAndPro(idToken: string): Promise<{
  uid: string;
  email: string;
  plan: string;
  banned: boolean;
}> {
  if (!firebaseConfig.apiKey || !firebaseConfig.projectId) {
    throw new Error('Firebase no está configurado en el servidor.');
  }

  const lookupRes = await fetch(
    `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(firebaseConfig.apiKey)}`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ idToken }),
    }
  );
  if (!lookupRes.ok) {
    throw new Error('Sesión inválida o expirada. Inicia sesión nuevamente.');
  }
  const lookupData = (await lookupRes.json()) as {
    users?: Array<{ localId?: string; email?: string; emailVerified?: boolean }>;
  };
  const user = lookupData.users?.[0];
  if (!user?.localId) {
    throw new Error('No se pudo verificar la identidad del jugador.');
  }

  const dbId = firebaseConfig.firestoreDatabaseId || '(default)';
  const docUrl = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
    firebaseConfig.projectId
  )}/databases/${encodeURIComponent(dbId)}/documents/usuarios/${encodeURIComponent(user.localId)}`;

  const profileRes = await fetch(docUrl, {
    headers: {
      Authorization: `Bearer ${idToken}`,
    },
  });

  if (!profileRes.ok) {
    throw new Error('Completa tu perfil en la app antes de consultar a Amenadiel IA.');
  }

  const profileDoc = (await profileRes.json()) as {
    fields?: {
      planActivo?: { stringValue?: string };
      plan?: { stringValue?: string };
      vencimientoPlan?: { stringValue?: string };
      planExpiresAt?: { stringValue?: string };
      banned?: { booleanValue?: boolean };
    };
  };

  const plan =
    profileDoc.fields?.planActivo?.stringValue ||
    profileDoc.fields?.plan?.stringValue ||
    'gratis';
  const vencimientoPlan =
    profileDoc.fields?.vencimientoPlan?.stringValue ||
    profileDoc.fields?.planExpiresAt?.stringValue ||
    '';
  const banned = Boolean(profileDoc.fields?.banned?.booleanValue);

  if (banned) {
    throw new Error('Tu cuenta está suspendida por Fair Play. Completa la apelación contra Fischer primero.');
  }

  const isProPlan = plan === 'pro_monthly' || plan === 'pro_annual';
  if (!isProPlan) {
    throw new Error('Amenadiel IA es exclusivo del plan PRO Mensual o PRO Anual.');
  }

  if (vencimientoPlan) {
    const expMs = Date.parse(vencimientoPlan);
    if (!Number.isNaN(expMs) && expMs < Date.now()) {
      throw new Error('Tu plan PRO ha expirado. Renuévalo por Nequi para seguir usando Amenadiel IA.');
    }
  }

  return {
    uid: user.localId,
    email: user.email || '',
    plan,
    banned,
  };
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  // Allow Capacitor Android & web clients
  app.use((req, res, next) => {
    const origin = req.headers.origin;
    if (origin) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Vary', 'Origin');
    }
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, X-App-Integrity');
    if (req.method === 'OPTIONS') {
      res.status(204).end();
      return;
    }
    next();
  });

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, app: 'Ajedrez', version: '1.0.0' });
  });

  app.post('/api/amenadiel-chat', async (req, res) => {
    try {
      const authHeader = req.headers.authorization || '';
      const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
      if (!token) {
        res.status(401).json({ error: 'Inicia sesión para consultar a Amenadiel IA.' });
        return;
      }

      const verified = await verifyFirebaseUserAndPro(token);
      const ai = getGeminiClient();
      if (!ai) {
        res.status(503).json({
          error: 'El servicio de Amenadiel IA no tiene clave configurada todavía en Settings > Secrets.',
        });
        return;
      }

      const body = req.body as {
        question?: string;
        fen?: string;
        pgnMoves?: string;
        evalLabel?: string;
        bestMoveSan?: string;
        playerColor?: 'w' | 'b';
        context?: 'match' | 'analyzer' | 'appeal' | 'repertoire';
        history?: Array<{ role: 'user' | 'assistant'; text: string }>;
      };

      const question = (body.question || '').trim().slice(0, 600);
      if (!question) {
        res.status(400).json({ error: 'Escribe una pregunta sobre la posición.' });
        return;
      }

      const systemInstruction = [
        'Eres Amenadiel IA, un entrenador maestro de ajedrez en español con mentalidad OFENSIVA Y GANADORA ("jugar a ganar").',
        'No recites variantes frías para empatar ni suenes robótico como un módulo.',
        'Enseña lógica ajedrecística real: desequilibrios, coordinación de piezas, ruptura de peones, debilidades del rey rival, cómo presionar y convertir ventaja en victoria.',
        'Sé conciso (máximo 4-5 frases claras o 3 viñetas cortas) para leerse sin hacer scroll largo en celular.',
        'Usa notación algebraica clara (ej. Cf3, Ab5, e5, Enroque) y basa siempre tus juicios tácticos en la posición FEN y la evaluación de Stockfish proporcionadas.',
        verified.plan === 'pro_annual'
          ? 'El alumno tiene PRO Anual: dale también un plan estratégico concreto de 2-3 jugadas hacia adelante.'
          : '',
      ]
        .filter(Boolean)
        .join('\n');

      const recentHistory = Array.isArray(body.history)
        ? body.history
            .slice(-6)
            .map((h) => `${h.role === 'user' ? 'Jugador' : 'Amenadiel'}: ${String(h.text).slice(0, 300)}`)
            .join('\n')
        : '';

      const prompt = [
        `Contexto: ${body.context || 'analyzer'} | Lado del alumno: ${body.playerColor === 'b' ? 'Negras' : 'Blancas'}`,
        `FEN actual: ${body.fen || 'Posición inicial'}`,
        `Evaluación Stockfish: ${body.evalLabel || '0.00'} | Mejor jugada táctica sugerida por módulo: ${body.bestMoveSan || 'N/D'}`,
        body.pgnMoves ? `Últimas jugadas: ${body.pgnMoves.slice(-260)}` : '',
        recentHistory ? `Conversación previa:\n${recentHistory}` : '',
        `Pregunta del jugador: ${question}`,
      ]
        .filter(Boolean)
        .join('\n');

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: prompt,
        config: {
          systemInstruction,
        },
      });

      const reply = (response.text || '').trim();
      if (!reply) {
        res.status(502).json({ error: 'Amenadiel no pudo generar respuesta en este momento.' });
        return;
      }

      res.json({ reply });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Error consultando a Amenadiel IA.';
      const status =
        msg.includes('PRO') || msg.includes('suspendida') || msg.includes('expirado')
          ? 403
          : msg.includes('Sesión') || msg.includes('Inicia sesión')
            ? 401
            : 500;
      res.status(status).json({ error: msg });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('/{*splat}', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Ajedrez server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
