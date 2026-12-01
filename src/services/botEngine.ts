import { Chess, type Square } from 'chess.js';
import type { BotMood, EngineLine, MoveClassification, PieceColor } from '../types/chess';
import { normalizeScoreToWhiteCp } from '../utils/chessHelpers';
import { stockfishEngine } from './stockfishEngine';

export type BotId =
  | 'amenadiel'
  | 'tal'
  | 'stockfish_max'
  | 'fischer'
  | 'capablanca'
  | 'morphy'
  | 'carlsen'
  | 'kasparov'
  | 'karpov'
  | 'kramnik'
  | 'anand'
  | 'alekhine'
  | 'botvinnik'
  | 'petrosian'
  | 'spassky'
  | 'smyslov'
  | 'lasker'
  | 'steinitz'
  | 'euwe';

export interface BotProfile {
  id: BotId;
  name: string;
  elo: string;
  era: string;
  subtitle: string;
  styleSummary: string;
  avatar: string;
  greeting: string;
  famousQuotes: string[];
  isCoach?: boolean;
  isProOnly?: boolean;
  personalityArchetype: 'coach' | 'attacker' | 'classical' | 'prophylaxis' | 'universal' | 'endgame' | 'engine';
}

export const BOT_MOOD_LABELS: Record<BotMood, { label: string; color: string }> = {
  calm: { label: 'Sereno', color: '#B4B0A8' },
  confident: { label: 'Confiado', color: '#95C662' },
  intense: { label: 'Al ataque', color: '#E58F2A' },
  happy: { label: 'Entusiasmado', color: '#D9A441' },
  impressed: { label: 'Admirado', color: '#26C2A3' },
  concerned: { label: 'Alerta', color: '#E46A66' },
};

function makeChampionBadgeSvg(initials: string, bgTop: string, bgBottom: string, accent: string): string {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 128">
    <defs>
      <linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="${bgTop}"/>
        <stop offset="100%" stop-color="${bgBottom}"/>
      </linearGradient>
    </defs>
    <rect width="128" height="128" rx="28" fill="url(#g)"/>
    <circle cx="64" cy="64" r="52" fill="none" stroke="${accent}" stroke-opacity="0.35" stroke-width="2"/>
    <path d="M44 40l8-11 12 8 12-8 8 11-5 11H49l-5-11z" fill="${accent}" fill-opacity="0.9"/>
    <text x="64" y="88" text-anchor="middle" font-family="Georgia,serif" font-weight="700" font-size="36" fill="#F6F3EC">${initials}</text>
  </svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

export const BOT_PROFILES: Record<BotId, BotProfile> = {
  amenadiel: {
    id: 'amenadiel',
    name: 'Amenadiel',
    elo: '2250 Elo',
    era: 'Entrenador Principal',
    subtitle: 'Entrenador de Aperturas y Planes Ganadores',
    styleSummary:
      'Guía paso a paso cualquier apertura ECO y en PRO usa IA real para enseñarte planes ofensivos para ganar, no solo igualar.',
    avatar: '/src/assets/images/bot_amenadiel_1796120360147.jpg',
    greeting:
      '«El dominio nace de comprender cómo ganar la posición, no de memorizar jugadas frías». ¡Vamos a entrenar!',
    famousQuotes: [
      'Cada peón que avanzas crea una nueva debilidad o abre una puerta hacia el rey rival.',
      'No busques empatar una posición cómoda: busca qué pieza rival está mal ubicada y castígala.',
      'Conecta tus torres, mejora tu peor pieza y prepara la ruptura central.',
    ],
    isCoach: true,
    personalityArchetype: 'coach',
  },
  tal: {
    id: 'tal',
    name: 'Mikhail Tal',
    elo: '2705 Elo',
    era: '8.º Campeón Mundial',
    subtitle: 'El Mago de Riga · Sacrificios e Imaginación',
    styleSummary:
      'Ama la Siciliana abierta, Benoni, India de Rey y Gambito de Rey. Sacrifica material por iniciativa feroz y ataque directo al rey.',
    avatar: '/src/assets/images/bot_tal_1796120361948.jpg',
    greeting:
      '«Debes llevar a tu rival a un bosque oscuro y profundo donde 2+2=5». ¡A ver qué tan seguro está tu rey!',
    famousQuotes: [
      '«Hay dos tipos de sacrificios: los correctos y los míos».',
      '«Debes llevar a tu oponente a un bosque profundo y oscuro donde la salida solo alcanza para uno».',
      '«Un jugador que teme sacrificar un peón jamás descubrirá la magia del tablero».',
    ],
    personalityArchetype: 'attacker',
  },
  stockfish_max: {
    id: 'stockfish_max',
    name: 'Stockfish 19',
    elo: '3200+ Elo',
    era: 'Motor Neuronal',
    subtitle: 'Motor NNUE al Máximo',
    styleSummary:
      'Cálculo táctico y posicional puro sin concesiones humanas. Ideal para testar aperturas, defensas críticas y finales exactos.',
    avatar: '/src/assets/images/bot_stockfish_1796120362119.jpg',
    greeting: 'Stockfish 19 NNUE listo al 100%. Demuestra tu mejor precisión en cada jugada.',
    famousQuotes: [
      'Evaluación neuronal NNUE activa en todas las líneas tácticas.',
      'Cálculo exacto sin margen de error humano.',
    ],
    personalityArchetype: 'engine',
  },
  carlsen: {
    id: 'carlsen',
    name: 'Magnus Carlsen',
    elo: '2882 Elo',
    era: '16.º Campeón Mundial',
    subtitle: 'Presión Infinita y Finales Inagotables',
    styleSummary:
      'Juega Catalana, Española, Inglesa y Siciliana. Evita errores forzados, plantea problemas prácticos en cada jugada y exprime micro-ventajas hasta ganar.',
    avatar: makeChampionBadgeSvg('MC', '#1F3A52', '#0E1924', '#D9A441'),
    greeting:
      '«Algunos sacrifican piezas; yo prefiero exprimir cada pequeña ventaja hasta que el rival no pueda respirar».',
    famousQuotes: [
      '«No creo en la psicología; creo en las buenas jugadas».',
      '«Cuando mi rival busca tablas rápidas, es cuando más disfruto alargar la lucha».',
      '«Incluso un final igualado tiene veneno si sabes dónde colocar el rey».',
    ],
    isProOnly: true,
    personalityArchetype: 'endgame',
  },
  kasparov: {
    id: 'kasparov',
    name: 'Garry Kasparov',
    elo: '2851 Elo',
    era: '13.º Campeón Mundial',
    subtitle: 'Dinamismo Explosivo e Iniciativa Total',
    styleSummary:
      'Especialista en Siciliana Najdorf, India de Rey, Grünfeld y Escocesa. Sacrifica peones por actividad y lanza tormentas imparables sobre el rey.',
    avatar: makeChampionBadgeSvg('GK', '#5A1B19', '#250B0A', '#F39C3D'),
    greeting:
      '«El ajedrez es tortura mental y lucha por la iniciativa». ¡Prepárate para calcular desde la apertura!',
    famousQuotes: [
      '«La táctica nace cuando tus piezas están más activas que las de tu rival».',
      '«Si entregas un peón, exige dos tiempos y una columna abierta a cambio».',
      '«Nunca cedas la iniciativa si puedes crear amenazas directas contra el enroque».',
    ],
    isProOnly: true,
    personalityArchetype: 'attacker',
  },
  kramnik: {
    id: 'kramnik',
    name: 'Vladimir Kramnik',
    elo: '2817 Elo',
    era: '14.º Campeón Mundial',
    subtitle: 'Catalana, Muro de Berlín y Técnica Profunda',
    styleSummary:
      'Maestro de la Apertura Catalana, 1.d4 sólido y Defensa Berlinesa. Controla las casillas centrales y neutraliza cualquier ataque antes de contraatacar.',
    avatar: makeChampionBadgeSvg('VK', '#263829', '#111A13', '#95C662'),
    greeting:
      '«Si quitas al rival todo contrajuego en el centro, la partida cae por su propio peso».',
    famousQuotes: [
      '«El secreto de la Catalana está en la presión silenciosa por la gran diagonal».',
      '«No hace falta atacar a ciegas cuando puedes dejar sin jugadas al rival».',
    ],
    isProOnly: true,
    personalityArchetype: 'prophylaxis',
  },
  anand: {
    id: 'anand',
    name: 'Viswanathan Anand',
    elo: '2817 Elo',
    era: '15.º Campeón Mundial',
    subtitle: 'El Tigre de Madrás · Cálculo Relámpago',
    styleSummary:
      'Juego veloz, activo y universal con 1.e4, 1.d4, Siciliana Najdorf y Semieslava. Golpea tácticamente apenas dejas una pieza suelta.',
    avatar: makeChampionBadgeSvg('VA', '#5E3B16', '#261708', '#FBD24D'),
    greeting:
      '«La intuición te muestra el camino y el cálculo rápido lo confirma en segundos». ¡A jugar!',
    famousQuotes: [
      '«Si ves una ruptura central limpia, ¡ejecútala antes de que tu rival respire!».',
      '«La velocidad de cálculo decide las posiciones donde ambos reyes están expuestos».',
    ],
    isProOnly: true,
    personalityArchetype: 'universal',
  },
  fischer: {
    id: 'fischer',
    name: 'Bobby Fischer',
    elo: '2785 Elo',
    era: '11.º Campeón Mundial',
    subtitle: 'Precisión Clásica e Iniciativa Implacable',
    styleSummary:
      'Juega 1.e4, Española, Ataque Sozin, Siciliana Najdorf, India de Rey y Grünfeld. Explota la pareja de alfiles y columnas abiertas sin piedad.',
    avatar: '/src/assets/images/bot_fischer_1796120360302.jpg',
    greeting:
      '«1. e4 — la mejor por experiencia». Aquí no se regala ni un solo tiempo en el tablero.',
    famousQuotes: [
      '«1. e4 — la mejor por experiencia».',
      '«La táctica fluye naturalmente de una posición estratégicamente superior».',
      '«No creo en la suerte; creo en las jugadas exactas».',
    ],
    isProOnly: true,
    personalityArchetype: 'classical',
  },
  karpov: {
    id: 'karpov',
    name: 'Anatoly Karpov',
    elo: '2780 Elo',
    era: '12.º Campeón Mundial',
    subtitle: 'La Boa Constrictora · Profilaxis Total',
    styleSummary:
      'Especialista en Caro-Kann, Gambito de Dama, Zaitsev y Defensa Erizo. Anticipa cada plan rival y asfixia lentamente el tablero.',
    avatar: makeChampionBadgeSvg('AK', '#293545', '#131922', '#6BA7D6'),
    greeting:
      '«Primero impide que tu rival ejecute su idea; después, ejecuta la tuya sin prisa».',
    famousQuotes: [
      '«El ajedrez es todo: arte, ciencia y dominio absoluto del espacio».',
      '«Cada jugada profiláctica quita oxígeno al ataque del adversario».',
    ],
    isProOnly: true,
    personalityArchetype: 'prophylaxis',
  },
  alekhine: {
    id: 'alekhine',
    name: 'Alexander Alekhine',
    elo: '2740 Elo',
    era: '4.º Campeón Mundial',
    subtitle: 'Ataque Combinativo y Profundidad Dinámica',
    styleSummary:
      'Maestro de ataques complejos sobre ambos flancos, Defensa Alekhine y Gambito de Dama. Encuentra recursos tácticos ocultos en posiciones cerradas.',
    avatar: makeChampionBadgeSvg('AA', '#4A2038', '#1F0C17', '#E88C88'),
    greeting:
      '«Para ganar contra mí tendrás que derrotarme tres veces: en la apertura, el medio juego y el final».',
    famousQuotes: [
      '«Durante una partida de ajedrez un jugador debe combinar la lógica fría con la fantasía creadora».',
      '«El ataque no termina hasta que todas las piezas pesadas doblan sobre la columna».',
    ],
    isProOnly: true,
    personalityArchetype: 'attacker',
  },
  botvinnik: {
    id: 'botvinnik',
    name: 'Mikhail Botvinnik',
    elo: '2730 Elo',
    era: '6.º Campeón Mundial',
    subtitle: 'El Patriarca · Estrategia Científica',
    styleSummary:
      'Prefiere Inglesa Botvinnik, Francesa Winawer, Semieslava y Ataque Panov. Construye cadenas férreas de peones y planes profundos.',
    avatar: makeChampionBadgeSvg('MB', '#362D24', '#181410', '#C79F74'),
    greeting:
      '«El ajedrez exige método, estructura sólida de peones y comprensión profunda del centro».',
    famousQuotes: [
      '«La preparación científica empieza entendiendo las debilidades estructurales de cada apertura».',
      '«Un peón central bien apoyado vale más que un ataque apresurado sin base».',
    ],
    isProOnly: true,
    personalityArchetype: 'prophylaxis',
  },
  capablanca: {
    id: 'capablanca',
    name: 'José Raúl Capablanca',
    elo: '2725 Elo',
    era: '3.º Campeón Mundial',
    subtitle: 'Claridad Posicional y Técnica de Finales',
    styleSummary:
      'Prefiere 1.d4, Gambito de Dama Declinado, Española Ortodoxa y Caro-Kann. Busca armonía perfecta, profilaxis y finales técnicamente ganados.',
    avatar: '/src/assets/images/bot_capablanca_1796120359918.jpg',
    greeting:
      '«Para mejorar en ajedrez debes estudiar primero el final». Jugaremos con lógica limpia y armonía posicional.',
    famousQuotes: [
      '«Para mejorar tu juego debes estudiar el final antes que todo lo demás».',
      '«Un buen jugador siempre tiene suerte porque simplifica hacia posiciones claras».',
    ],
    isProOnly: true,
    personalityArchetype: 'endgame',
  },
  lasker: {
    id: 'lasker',
    name: 'Emanuel Lasker',
    elo: '2720 Elo',
    era: '2.º Campeón Mundial',
    subtitle: 'Lucha Psicológica y Recursos Prácticos',
    styleSummary:
      '27 años campeón mundial. Elige líneas incómodas para el rival, defiende posiciones difíciles con tenacidad y contraataca al primer error.',
    avatar: makeChampionBadgeSvg('EL', '#3E324F', '#1B1524', '#B9A6E8'),
    greeting:
      '«En el tablero no juegas contra las piezas: juegas contra las decisiones de otro ser humano».',
    famousQuotes: [
      '«Cuando veas una buena jugada, busca una mejor».',
      '«En el tablero manda la lucha real: plantea problemas difíciles incluso desde abajo».',
    ],
    isProOnly: true,
    personalityArchetype: 'universal',
  },
  smyslov: {
    id: 'smyslov',
    name: 'Vasily Smyslov',
    elo: '2710 Elo',
    era: '7.º Campeón Mundial',
    subtitle: 'Armonía Pura y Maestría en Finales',
    styleSummary:
      'Líneas limpias de Española, Inglesa y Grünfeld. Coordina torres y alfiles con elegancia musical.',
    avatar: makeChampionBadgeSvg('VS', '#234242', '#0E1C1C', '#26C2A3'),
    greeting:
      '«Cuando cada pieza canta en armonía con sus compañeras, las tácticas brotan solas».',
    famousQuotes: [
      '«Armonía significa que ninguna pieza estorba a otra y todas vigilan el centro».',
      '«Los finales de torres revelan la verdadera comprensión de un maestro».',
    ],
    isProOnly: true,
    personalityArchetype: 'endgame',
  },
  petrosian: {
    id: 'petrosian',
    name: 'Tigran Petrosian',
    elo: '2710 Elo',
    era: '9.º Campeón Mundial',
    subtitle: 'Tigran de Hierro · Defensa Impenetrable',
    styleSummary:
      'Maestro absoluto de la profilaxis y los sacrificios de calidad defensivos. Imposible de romper si atacas sin preparación.',
    avatar: makeChampionBadgeSvg('TP', '#2D3036', '#14161A', '#A9B6C6'),
    greeting:
      '«Puedes intentar atacarme todo el día, pero cada casilla clave ya está defendida antes de que pienses en ella».',
    famousQuotes: [
      '«La mejor forma de ganar es asegurarse primero de no poder perder nunca».',
      '«Un sacrificio posicional de calidad puede detener todo un ataque en el flanco».',
    ],
    isProOnly: true,
    personalityArchetype: 'prophylaxis',
  },
  spassky: {
    id: 'spassky',
    name: 'Boris Spassky',
    elo: '2690 Elo',
    era: '10.º Campeón Mundial',
    subtitle: 'Estilo Universal · Ataque y Defensa Clásica',
    styleSummary:
      'Capaz de jugar Gambito de Rey con fuego o defender finales posicionales con sangre fría. Se adapta a cualquier posición.',
    avatar: makeChampionBadgeSvg('BS', '#4A3820', '#1E160B', '#D9A441'),
    greeting:
      '«Un campeón universal debe sentirse cómodo tanto en el Gambito de Rey como en un final técnico».',
    famousQuotes: [
      '«La flexibilidad de estilo te permite castigar tanto la timidez como la temeridad».',
      '«Ataca cuando el centro sea tuyo; defiende con calma cuando el rival queme sus naves».',
    ],
    isProOnly: true,
    personalityArchetype: 'universal',
  },
  morphy: {
    id: 'morphy',
    name: 'Paul Morphy',
    elo: '2690 Elo',
    era: 'Leyenda Clásica',
    subtitle: 'Desarrollo Relámpago y Juego Abierto',
    styleSummary:
      'Maestro de 1.e4 e5, Gambito Evans, Italiana y Escocesa. Abre las columnas centrales al instante y castiga cualquier retraso en el desarrollo.',
    avatar: '/src/assets/images/bot_morphy_1796120361948.jpg',
    greeting:
      '«Ayuda a tus piezas para que ellas te ayuden a ti». ¡Velocidad, centro abierto y ataque directo!',
    famousQuotes: [
      '«Ayuda a tus piezas para que ellas puedan ayudarte a ti».',
      '«Cada tiempo desperdiciado con un peón en la apertura se paga con jaque mate en el centro».',
    ],
    isProOnly: true,
    personalityArchetype: 'attacker',
  },
  euwe: {
    id: 'euwe',
    name: 'Max Euwe',
    elo: '2670 Elo',
    era: '5.º Campeón Mundial',
    subtitle: 'Lógica Matemática y Precisión Teórica',
    styleSummary:
      'Juego claro basado en cálculo concreto, Gambito de Dama y Defensa Nimzo-India.',
    avatar: makeChampionBadgeSvg('ME', '#293D34', '#111B16', '#81B64C'),
    greeting:
      '«El ajedrez recompensa el cálculo claro, la estrategia coherente y la disciplina en el centro».',
    famousQuotes: [
      '«La estrategia requiere pensamiento; la táctica requiere observación».',
    ],
    isProOnly: true,
    personalityArchetype: 'classical',
  },
  steinitz: {
    id: 'steinitz',
    name: 'Wilhelm Steinitz',
    elo: '2620 Elo',
    era: '1.º Campeón Mundial',
    subtitle: 'Padre de la Estrategia Moderna',
    styleSummary:
      'Quien tiene ventaja debe atacar o la perderá; defiende con firmeza los peones aceptados en gambitos y castiga ataques sin base.',
    avatar: makeChampionBadgeSvg('WS', '#3F2D21', '#1A120C', '#C79F74'),
    greeting:
      '«El jugador con ventaja posicional está obligado a atacar; si no, sus ventajas se evaporan».',
    famousQuotes: [
      '«Solo quien posee una ventaja clara tiene derecho a lanzar un ataque decisivo».',
      '«El rey también es una pieza de combate en el final».',
    ],
    isProOnly: true,
    personalityArchetype: 'classical',
  },
};

export const ALL_CHAMPION_BOT_IDS: BotId[] = [
  'tal',
  'stockfish_max',
  'carlsen',
  'kasparov',
  'fischer',
  'capablanca',
  'karpov',
  'kramnik',
  'anand',
  'alekhine',
  'botvinnik',
  'petrosian',
  'spassky',
  'smyslov',
  'lasker',
  'morphy',
  'euwe',
  'steinitz',
];

export interface BotMoveResult {
  uci: string;
  san: string;
  from: string;
  to: string;
  promotion?: string;
  commentary: string;
  mood: BotMood;
  depth: number;
  nps?: number;
  evalWhiteCp: number;
  mateWhite: number | null;
}

interface BookLine {
  prefix: string;
  choices: Array<{ san: string; note: string }>;
}

const PIECE_VALUES: Record<string, number> = {
  p: 1,
  n: 3,
  b: 3,
  r: 5,
  q: 9,
  k: 100,
};

const REPERTOIRE_E4_SPANISH: BookLine[] = [
  { prefix: '', choices: [{ san: 'e4', note: '1. e4: control central directo y apertura de diagonales.' }] },
  { prefix: 'e4 e5', choices: [{ san: 'Nf3', note: 'Desarrollo clásico atacando el centro.' }] },
  { prefix: 'e4 e5 Nf3 Nc6', choices: [{ san: 'Bb5', note: 'Apertura Española: presión constante sobre el caballo de c6.' }] },
  { prefix: 'e4 e5 Nf3 Nc6 Bb5 a6', choices: [{ san: 'Ba4', note: 'Mantengo la tensión española clásica.' }] },
  { prefix: 'e4 e5 Nf3 Nc6 Bb5 a6 Ba4 Nf6', choices: [{ san: 'O-O', note: 'Enroque rápido asegurando al rey.' }] },
];

const REPERTOIRE_D4_CATALAN_QGD: BookLine[] = [
  { prefix: '', choices: [{ san: 'd4', note: '1. d4: busco ventaja espacial y estructura limpia.' }] },
  { prefix: 'd4', choices: [{ san: 'd5', note: 'Disputa directa por la casilla central d5.' }] },
  { prefix: 'd4 d5', choices: [{ san: 'c4', note: 'Gambito de Dama: presiono tu centro desde el inicio.' }] },
  { prefix: 'd4 d5 c4', choices: [{ san: 'e6', note: 'Gambito de Dama Declinado: solidez estructural.' }] },
  { prefix: 'd4 Nf6', choices: [{ san: 'c4', note: 'Controlo d5 con expansión natural.' }] },
  { prefix: 'd4 Nf6 c4 e6', choices: [{ san: 'g3', note: 'Apertura Catalana: la diagonal h1-a8 apretará toda la partida.' }] },
];

const LEGEND_BOOKS: Partial<Record<BotId, BookLine[]>> = {
  fischer: [
    { prefix: '', choices: [{ san: 'e4', note: '«1. e4 — la mejor por experiencia».' }] },
    { prefix: 'e4', choices: [{ san: 'c5', note: 'Siciliana: lucho por la victoria desde la jugada 1.' }] },
    { prefix: 'd4', choices: [{ san: 'Nf6', note: 'Flexibilidad hacia India de Rey o Grünfeld.' }] },
    { prefix: 'd4 Nf6 c4 g6 Nc3', choices: [{ san: 'Bg7', note: 'India de Rey.' }, { san: 'd5', note: 'Defensa Grünfeld.' }] },
    { prefix: 'e4 e5', choices: [{ san: 'Nf3', note: 'Rumbo a la Apertura Española.' }] },
    { prefix: 'e4 e5 Nf3 Nc6', choices: [{ san: 'Bb5', note: 'Española: presión duradera.' }] },
    { prefix: 'e4 e5 Nf3 Nc6 Bb5 a6', choices: [{ san: 'Ba4', note: 'Tensión clásica.' }, { san: 'Bxc6', note: 'Variante del Cambio de Fischer.' }] },
    { prefix: 'e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 a6', choices: [{ san: 'Bc4', note: 'Ataque Fischer-Sozin hacia f7.' }, { san: 'Bg5', note: 'Clavada crítica.' }] },
    { prefix: 'e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3', choices: [{ san: 'a6', note: 'Siciliana Najdorf: mi defensa favorita.' }] },
  ],
  tal: [
    { prefix: '', choices: [{ san: 'e4', note: '1. e4: ¡que comience la batalla táctica!' }] },
    { prefix: 'e4', choices: [{ san: 'c5', note: 'Siciliana: complicaciones asimétricas desde el primer lance.' }] },
    { prefix: 'd4', choices: [{ san: 'Nf6', note: 'Buscando Benoni o India de Rey.' }] },
    { prefix: 'd4 Nf6 c4', choices: [{ san: 'c5', note: 'Defensa Benoni: dinamismo puro.' }] },
    { prefix: 'e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 a6', choices: [{ san: 'Bg5', note: '¡La más feroz contra la Najdorf!' }] },
    { prefix: 'e4 c6 d4 d5', choices: [{ san: 'e5', note: 'Variante del Avance para atacar con h4-h5.' }] },
  ],
  capablanca: [
    ...REPERTOIRE_D4_CATALAN_QGD,
    { prefix: 'e4', choices: [{ san: 'c6', note: 'Defensa Caro-Kann: estructura sana pensando en el final.' }] },
    { prefix: 'e4 c6 d4 d5 Nc3 dxe4 Nxe4', choices: [{ san: 'Bf5', note: 'Desarrollo limpio del alfil antes de ...e6.' }] },
  ],
  morphy: [
    { prefix: '', choices: [{ san: 'e4', note: '1. e4: el camino más veloz para desarrollar dama y alfil.' }] },
    { prefix: 'e4', choices: [{ san: 'e5', note: 'Juego abierto clásico: centro y velocidad.' }] },
    { prefix: 'e4 e5 Nf3 Nc6', choices: [{ san: 'Bc4', note: 'Apertura Italiana apuntando directo a f7.' }] },
    { prefix: 'e4 e5 Nf3 Nc6 Bc4 Bc5', choices: [{ san: 'b4', note: '¡Gambito Evans! Entrego un peón por dos tiempos vitales.' }] },
  ],
  kasparov: [
    { prefix: '', choices: [{ san: 'e4', note: '1. e4: juego abierto por la iniciativa.' }] },
    { prefix: 'e4', choices: [{ san: 'c5', note: 'Siciliana Najdorf: lucha total por los tres resultados.' }] },
    { prefix: 'e4 e5 Nf3 Nc6', choices: [{ san: 'd4', note: 'Apertura Escocesa: popularicé esta ruptura para atacar rápido.' }] },
    { prefix: 'd4', choices: [{ san: 'Nf6', note: 'Rumbo a India de Rey o Grünfeld.' }] },
    { prefix: 'd4 Nf6 c4 g6 Nc3 Bg7 e4 d6', choices: [{ san: 'f3', note: 'Sistema Sämisch: presión directa.' }] },
  ],
  carlsen: [
    ...REPERTOIRE_E4_SPANISH,
    { prefix: 'd4 Nf6 c4 e6', choices: [{ san: 'g3', note: 'Catalana: presión silenciosa de larga duración.' }] },
    { prefix: 'e4', choices: [{ san: 'e5', note: 'Juego sólido buscando desequilibrios sutiles en el medio juego.' }] },
  ],
  karpov: [
    ...REPERTOIRE_D4_CATALAN_QGD,
    { prefix: 'e4', choices: [{ san: 'c6', note: 'Caro-Kann: control profiláctico del centro.' }] },
    { prefix: 'e4 e5 Nf3 Nc6 Bb5 a6 Ba4 Nf6 O-O Be7 Re1 b5 Bb3 d6 c3 O-O h3', choices: [{ san: 'Bb7', note: 'Sistema Zaitsev: presión sobre e4.' }] },
  ],
  kramnik: REPERTOIRE_D4_CATALAN_QGD,
  anand: REPERTOIRE_E4_SPANISH,
  alekhine: [
    { prefix: 'e4', choices: [{ san: 'Nf6', note: 'Defensa Alekhine: provoco tus peones para atacarlos después.' }] },
    ...REPERTOIRE_D4_CATALAN_QGD,
  ],
  botvinnik: [
    { prefix: '', choices: [{ san: 'c4', note: '1. c4: Apertura Inglesa Sistema Botvinnik.' }] },
    { prefix: 'e4', choices: [{ san: 'e6', note: 'Defensa Francesa: lucha estructural profunda.' }] },
  ],
  petrosian: REPERTOIRE_D4_CATALAN_QGD,
  spassky: REPERTOIRE_E4_SPANISH,
  smyslov: REPERTOIRE_E4_SPANISH,
  lasker: REPERTOIRE_E4_SPANISH,
  steinitz: REPERTOIRE_E4_SPANISH,
  euwe: REPERTOIRE_D4_CATALAN_QGD,
};

function findKingSquare(chess: Chess, color: PieceColor): Square | null {
  const board = chess.board();
  for (let r = 0; r < 8; r++) {
    for (let f = 0; f < 8; f++) {
      const p = board[r][f];
      if (p && p.color === color && p.type === 'k') {
        return `${'abcdefgh'[f]}${8 - r}` as Square;
      }
    }
  }
  return null;
}

function getLegendBookMove(botId: BotId, sanHistory: string[]): { san: string; note: string } | null {
  const book = LEGEND_BOOKS[botId];
  if (!book) return null;
  const key = sanHistory.join(' ');
  const found = book.find((line) => line.prefix === key);
  if (!found || found.choices.length === 0) return null;
  const idx = found.choices.length > 1 && Math.random() < 0.35 ? 1 : 0;
  return found.choices[idx];
}

function scoreCandidateByPersonality(
  botId: BotId,
  fenBefore: string,
  line: EngineLine,
  botColor: PieceColor
): number {
  const uci = line.pvUci[0];
  if (!uci || uci.length < 4) return -9999;

  const baseCp = normalizeScoreToWhiteCp(line.scoreCp, line.mate, botColor);
  let score = botColor === 'w' ? baseCp : -baseCp;
  const oppColor: PieceColor = botColor === 'w' ? 'b' : 'w';
  const archetype = BOT_PROFILES[botId]?.personalityArchetype || 'universal';

  try {
    const chess = new Chess(fenBefore);
    const move = chess.move({
      from: uci.slice(0, 2),
      to: uci.slice(2, 4),
      promotion: uci.length > 4 ? uci[4] : undefined,
    });
    if (!move) return score;

    const board = chess.board();
    let myBishops = 0;
    let backRankMinors = 0;
    const homeRank = botColor === 'w' ? 7 : 0;

    for (let r = 0; r < 8; r++) {
      for (let f = 0; f < 8; f++) {
        const p = board[r][f];
        if (!p || p.color !== botColor) continue;
        if (p.type === 'b') myBishops++;
        if ((p.type === 'n' || p.type === 'b') && r === homeRank) backRankMinors++;
      }
    }

    const oppKingSq = findKingSquare(chess, oppColor);
    const destFile = 'abcdefgh'.indexOf(move.to[0]);
    const destRank = parseInt(move.to[1], 10);

    if (archetype === 'attacker') {
      if (chess.isCheck()) score += 16;
      const movedVal = PIECE_VALUES[move.piece] || 0;
      const capturedVal = move.captured ? PIECE_VALUES[move.captured] || 0 : 0;
      const oppAtt = chess.attackers(move.to as Square, oppColor);
      if (oppAtt.length > 0 && movedVal - capturedVal >= 2) {
        score += botId === 'tal' ? 24 : 15;
      }
      if (oppKingSq) {
        const oppKf = 'abcdefgh'.indexOf(oppKingSq[0]);
        const oppKr = parseInt(oppKingSq[1], 10);
        const distToKing = Math.max(Math.abs(destFile - oppKf), Math.abs(destRank - oppKr));
        if (distToKing <= 2 && move.piece !== 'k') score += 12;
      }
      score += Math.max(0, 4 - backRankMinors) * 3;
    } else if (archetype === 'classical') {
      if (myBishops >= 2) score += 9;
      if (move.isKingsideCastle()) score += 10;
      if (['e4', 'd4', 'e5', 'd5', 'c4', 'f4'].includes(move.to)) score += 6;
      if (chess.isCheck()) score += 7;
    } else if (archetype === 'endgame') {
      if (move.piece === 'q' && move.captured === 'q' && score >= 25) score += 14;
      if (move.captured && score >= 60) score += 8;
      if (move.isKingsideCastle()) score += 8;
      if (['d4', 'e4', 'd5', 'e5', 'c4', 'c5'].includes(move.to)) score += 6;
    } else if (archetype === 'prophylaxis') {
      if (move.isKingsideCastle()) score += 12;
      if (move.piece === 'p' && ['g', 'h', 'f'].includes(move.from[0])) score -= 5;
      if (move.piece === 'n' && ['d4', 'e5', 'c5', 'd5', 'f5'].includes(move.to)) score += 7;
    } else if (archetype === 'coach') {
      // Amenadiel favors active winning plans (castling, center breaks, avoiding premature queen trades when equal)
      if (move.isKingsideCastle() || move.isQueensideCastle()) score += 10;
      if (['e4', 'd4', 'e5', 'd5', 'f4', 'c4'].includes(move.to)) score += 8;
      if (chess.isCheck()) score += 6;
    }
  } catch {
    // ignore
  }

  return score;
}

export async function computeBotMove(params: {
  botId: BotId;
  fen: string;
  sanHistory: string[];
  openingMoves?: string[];
  signal?: AbortSignal;
}): Promise<BotMoveResult> {
  const { botId, fen, sanHistory, openingMoves, signal } = params;
  const chess = new Chess(fen);
  const botColor = chess.turn();

  // 1. Amenadiel opening trainer
  if (botId === 'amenadiel' && openingMoves && sanHistory.length < openingMoves.length) {
    const matchesTheory = sanHistory.every((s, idx) => s === openingMoves[idx]);
    if (matchesTheory) {
      const targetSan = openingMoves[sanHistory.length];
      const legal = chess.moves({ verbose: true }).find((m) => m.san === targetSan);
      if (legal) {
        const evalRes = await stockfishEngine.evaluatePosition(legal.after, 9, 1, undefined, signal);
        return {
          uci: `${legal.from}${legal.to}${legal.promotion || ''}`,
          san: legal.san,
          from: legal.from,
          to: legal.to,
          promotion: legal.promotion,
          commentary: `¡Bien jugado! Sigo la línea con ${legal.san}. Observa cómo activa piezas y prepara el plan ganador.`,
          mood: 'happy',
          depth: 9,
          evalWhiteCp: evalRes.evalWhiteCp,
          mateWhite: evalRes.mateWhite,
        };
      }
    }
  }

  // 2. Champion opening repertoires
  if (botId !== 'amenadiel' && botId !== 'stockfish_max') {
    const bookChoice = getLegendBookMove(botId, sanHistory);
    if (bookChoice) {
      const legal = chess.moves({ verbose: true }).find((m) => m.san === bookChoice.san);
      if (legal) {
        const evalRes = await stockfishEngine.evaluatePosition(legal.after, 9, 1, undefined, signal);
        const archetype = BOT_PROFILES[botId].personalityArchetype;
        return {
          uci: `${legal.from}${legal.to}${legal.promotion || ''}`,
          san: legal.san,
          from: legal.from,
          to: legal.to,
          promotion: legal.promotion,
          commentary: bookChoice.note,
          mood: archetype === 'attacker' ? 'intense' : 'confident',
          depth: 9,
          evalWhiteCp: evalRes.evalWhiteCp,
          mateWhite: evalRes.mateWhite,
        };
      }
    }
  }

  // 3. Multi-PV personality search
  const searchDepth =
    botId === 'stockfish_max'
      ? 16
      : botId === 'carlsen' || botId === 'kasparov'
        ? 15
        : botId === 'amenadiel'
          ? 12
          : 13;
  const multiPv = botId === 'stockfish_max' ? 1 : botId === 'amenadiel' ? 3 : 4;

  const evalRes = await stockfishEngine.evaluatePosition(fen, searchDepth, multiPv, undefined, signal);

  let chosenUci = evalRes.bestMoveUci || evalRes.lines[0]?.pvUci[0] || '';
  let chosenLine = evalRes.lines[0];

  if (botId !== 'stockfish_max' && evalRes.lines.length > 1) {
    const bestLine = evalRes.lines[0];
    const bestScore = normalizeScoreToWhiteCp(bestLine.scoreCp, bestLine.mate, botColor);
    const bestMoverScore = botColor === 'w' ? bestScore : -bestScore;

    const cpTolerance =
      botId === 'tal'
        ? 45
        : botId === 'carlsen' || botId === 'kasparov' || botId === 'fischer'
          ? 14
          : botId === 'amenadiel'
            ? 45
            : 24;

    const candidates = evalRes.lines.filter((line) => {
      if (!line.pvUci[0]) return false;
      const s = normalizeScoreToWhiteCp(line.scoreCp, line.mate, botColor);
      const moverS = botColor === 'w' ? s : -s;
      return bestMoverScore - moverS <= cpTolerance;
    });

    if (candidates.length > 0) {
      let bestPersonaScore = -Infinity;
      for (const cand of candidates) {
        const ps = scoreCandidateByPersonality(botId, fen, cand, botColor);
        if (ps > bestPersonaScore) {
          bestPersonaScore = ps;
          chosenLine = cand;
          chosenUci = cand.pvUci[0];
        }
      }
    }
  }

  if (!chosenUci || chosenUci.length < 4) {
    const fallback = chess.moves({ verbose: true })[0];
    if (!fallback) throw new Error('No hay jugadas legales disponibles.');
    chosenUci = `${fallback.from}${fallback.to}${fallback.promotion || ''}`;
  }

  const from = chosenUci.slice(0, 2);
  const to = chosenUci.slice(2, 4);
  const promotion = chosenUci.length > 4 ? chosenUci[4] : undefined;

  const played = chess.move({ from, to, promotion });
  if (!played) throw new Error('Error ejecutando la jugada del bot.');

  const afterCp = chosenLine
    ? normalizeScoreToWhiteCp(chosenLine.scoreCp, chosenLine.mate, botColor)
    : evalRes.evalWhiteCp;
  const afterMate =
    chosenLine && chosenLine.mate !== null
      ? botColor === 'w'
        ? chosenLine.mate
        : -chosenLine.mate
      : evalRes.mateWhite;

  const { commentary, mood } = buildBotSpeechBubble(
    botId,
    played,
    chess,
    afterCp,
    afterMate,
    botColor,
    chosenLine?.depth || searchDepth,
    sanHistory.length
  );

  return {
    uci: chosenUci,
    san: played.san,
    from: played.from,
    to: played.to,
    promotion: played.promotion,
    commentary,
    mood,
    depth: chosenLine?.depth || searchDepth,
    nps: chosenLine?.nps,
    evalWhiteCp: afterCp,
    mateWhite: afterMate,
  };
}

function buildBotSpeechBubble(
  botId: BotId,
  played: {
    san: string;
    piece: string;
    captured?: string;
    isKingsideCastle: () => boolean;
    isQueensideCastle: () => boolean;
  },
  chessAfter: Chess,
  evalWhiteCp: number,
  afterMate: number | null,
  botColor: PieceColor,
  depth: number,
  plyCount: number
): { commentary: string; mood: BotMood } {
  const profile = BOT_PROFILES[botId];
  const botAdvantage = botColor === 'w' ? evalWhiteCp : -evalWhiteCp;

  if (chessAfter.isCheckmate()) {
    return {
      mood: 'happy',
      commentary: `¡Jaque mate con ${played.san}! ${profile.famousQuotes[0] || ''}`,
    };
  }

  if (afterMate !== null && botId === 'stockfish_max') {
    return {
      mood: 'intense',
      commentary: `${played.san}: secuencia forzada hacia mate en ${Math.abs(afterMate)} jugadas.`,
    };
  }

  // Sprinkle famous authentic champion quotes mid-game every ~6 plies
  if (plyCount > 6 && plyCount % 6 === 0 && profile.famousQuotes.length > 0) {
    const qIdx = Math.floor(plyCount / 6) % profile.famousQuotes.length;
    return {
      mood: botAdvantage >= 80 ? 'confident' : 'calm',
      commentary: `${played.san} — ${profile.famousQuotes[qIdx]}`,
    };
  }

  if (botId === 'amenadiel') {
    if (chessAfter.isCheck()) {
      return {
        mood: 'intense',
        commentary: `¡${played.san}+! Te pruebo con jaque: evalúa si puedes bloquear ganando un tiempo de desarrollo.`,
      };
    }
    return {
      mood: botAdvantage < -120 ? 'concerned' : 'happy',
      commentary:
        botAdvantage < -120
          ? `Juego ${played.san}, ¡tienes ventaja ganadora! No busques tablas: presiona el punto más débil.`
          : `Juego ${played.san}. Observa el plan de ataque para coordinar tus piezas y romper el centro.`,
    };
  }

  if (chessAfter.isCheck()) {
    return {
      mood: 'intense',
      commentary: `¡${played.san}+! Mantengo la presión directa sobre tu rey.`,
    };
  }

  if (played.isKingsideCastle() || played.isQueensideCastle()) {
    return {
      mood: 'calm',
      commentary: `${played.san}: rey a salvo y torres listas para entrar en combate.`,
    };
  }

  if (played.captured) {
    return {
      mood: 'confident',
      commentary:
        profile.personalityArchetype === 'attacker'
          ? `¡${played.san}! Abro líneas hacia tu rey cueste lo que cueste.`
          : `${played.san}: simplifico a mi favor cuidando la estructura.`,
    };
  }

  if (botId === 'stockfish_max') {
    return {
      mood: 'calm',
      commentary: `${played.san}: cálculo óptimo NNUE (Prof. ${depth}).`,
    };
  }

  return {
    mood: botAdvantage < -120 ? 'concerned' : 'confident',
    commentary:
      botAdvantage < -120
        ? `${played.san}: buena presión tuya, busco contrajuego activo al límite.`
        : `${played.san}: mejora posicional preparando la siguiente ruptura.`,
  };
}

export function reactToPlayerMove(params: {
  botId: BotId;
  san: string;
  classification?: MoveClassification;
  isCheck: boolean;
  isCapture: boolean;
  isCastle: boolean;
}): { mood: BotMood; commentary: string } | null {
  const { botId, san, classification, isCheck, isCapture, isCastle } = params;
  const profile = BOT_PROFILES[botId];

  if (classification === 'brilliant') {
    return {
      mood: 'impressed',
      commentary:
        botId === 'tal'
          ? `¡${san}!! ¡Ja! ¡Me estás robando mis propios trucos de Riga! ¡Brillante!`
          : `¡Brillante ${san}!! ${profile.name} reconoce un sacrificio digno de campeonato.`,
    };
  }

  if (classification === 'blunder') {
    return {
      mood: 'happy',
      commentary:
        botId === 'amenadiel'
          ? `¡Cuidado con ${san}! Dejaste un recurso táctico abierto. Usa Pista o Deshacer para corregirlo.`
          : `${san} es un tropiezo serio. Voy a explotar esa debilidad de inmediato.`,
    };
  }

  if (classification === 'mistake') {
    return {
      mood: 'confident',
      commentary:
        botId === 'amenadiel'
          ? `${san} cede iniciativa. Piensa en cómo activar mejor tus piezas para jugar a ganar.`
          : `${san} afloja la tensión. Ahora tomo el control del tablero.`,
    };
  }

  if ((classification === 'great' || classification === 'best') && (isCheck || isCapture)) {
    return {
      mood: 'impressed',
      commentary: `¡Fuerte ${san}! Precisión digna de maestro.`,
    };
  }

  if (isCheck) {
    return { mood: 'concerned', commentary: `¡Jaque con ${san}! Buscando la mejor réplica…` };
  }

  if (isCastle && botId === 'amenadiel') {
    return { mood: 'happy', commentary: '¡Excelente enroque! Rey seguro y ataque listo.' };
  }

  if (isCapture && profile.personalityArchetype === 'attacker') {
    return { mood: 'intense', commentary: `Aceptaste el reto con ${san}… ¡ahora arde el tablero!` };
  }

  return null;
}

export function evaluateDrawOffer(
  botId: BotId,
  evalWhiteCp: number,
  botColor: PieceColor,
  ply: number
): { accepted: boolean; mood: BotMood; reply: string } {
  const botAdvantage = botColor === 'w' ? evalWhiteCp : -evalWhiteCp;
  const profile = BOT_PROFILES[botId];

  if (ply < 14) {
    return {
      accepted: false,
      mood: 'intense',
      reply:
        botId === 'amenadiel'
          ? 'Aún es muy pronto para firmar tablas; ¡juega a ganar el medio juego!'
          : 'La partida apenas comienza. ¡Sigamos luchando!',
    };
  }

  const threshold = profile.personalityArchetype === 'attacker' ? -70 : botId === 'carlsen' ? -50 : 15;
  if (botAdvantage <= threshold) {
    return {
      accepted: true,
      mood: 'calm',
      reply: `${profile.name}: has luchado con gran solidez. Tablas aceptadas.`,
    };
  }

  return {
    accepted: false,
    mood: 'confident',
    reply: `${profile.name}: todavía hay mucha partida y ventaja para luchar. Rechazo las tablas.`,
  };
}
