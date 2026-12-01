export interface OpeningEntry {
  eco: string;
  name: string;
  moves: string;
}

export const OPENING_BOOK: OpeningEntry[] = [
  { eco: 'C65', name: 'Apertura Española (Berlinesa)', moves: 'e4 e5 Nf3 Nc6 Bb5 Nf6 O-O Nxe4 d4 Nd6 Bxc6 dxc6 dxe5 Nf5 Qxd8+ Kxd8' },
  { eco: 'C65', name: 'Apertura Española (Berlinesa)', moves: 'e4 e5 Nf3 Nc6 Bb5 Nf6 O-O Nxe4' },
  { eco: 'C65', name: 'Apertura Española (Berlinesa)', moves: 'e4 e5 Nf3 Nc6 Bb5 Nf6' },
  { eco: 'C68', name: 'Apertura Española (Variante del Cambio)', moves: 'e4 e5 Nf3 Nc6 Bb5 a6 Bxc6 dxc6 O-O' },
  { eco: 'C68', name: 'Apertura Española (Variante del Cambio)', moves: 'e4 e5 Nf3 Nc6 Bb5 a6 Bxc6' },
  { eco: 'C78', name: 'Apertura Española (Defensa Morphy)', moves: 'e4 e5 Nf3 Nc6 Bb5 a6 Ba4 Nf6 O-O b5 Bb3' },
  { eco: 'C84', name: 'Apertura Española (Cerrada)', moves: 'e4 e5 Nf3 Nc6 Bb5 a6 Ba4 Nf6 O-O Be7 Re1 b5 Bb3 d6 c3 O-O' },
  { eco: 'C92', name: 'Apertura Española (Zaitsev / Chigorin)', moves: 'e4 e5 Nf3 Nc6 Bb5 a6 Ba4 Nf6 O-O Be7 Re1 b5 Bb3 d6 c3 O-O h3' },
  { eco: 'C60', name: 'Apertura Española (Ruy López)', moves: 'e4 e5 Nf3 Nc6 Bb5' },
  { eco: 'C54', name: 'Apertura Italiana (Giuoco Piano)', moves: 'e4 e5 Nf3 Nc6 Bc4 Bc5 c3 Nf6 d3 d6 O-O' },
  { eco: 'C53', name: 'Apertura Italiana (Giuoco Piano)', moves: 'e4 e5 Nf3 Nc6 Bc4 Bc5 c3' },
  { eco: 'C51', name: 'Gambito Evans', moves: 'e4 e5 Nf3 Nc6 Bc4 Bc5 b4 Bxb4 c3' },
  { eco: 'C55', name: 'Defensa de los Dos Caballos', moves: 'e4 e5 Nf3 Nc6 Bc4 Nf6 d3 Bc5' },
  { eco: 'C58', name: 'Defensa de los Dos Caballos (Polerio)', moves: 'e4 e5 Nf3 Nc6 Bc4 Nf6 Ng5 d5 exd5 Na5' },
  { eco: 'C50', name: 'Apertura Italiana', moves: 'e4 e5 Nf3 Nc6 Bc4' },
  { eco: 'C45', name: 'Apertura Escocesa', moves: 'e4 e5 Nf3 Nc6 d4 exd4 Nxd4 Bc5' },
  { eco: 'C45', name: 'Apertura Escocesa', moves: 'e4 e5 Nf3 Nc6 d4 exd4 Nxd4 Nf6' },
  { eco: 'C42', name: 'Defensa Petrov (Rusa)', moves: 'e4 e5 Nf3 Nf6 Nxe5 d6 Nf3 Nxe4 d4 d5' },
  { eco: 'C42', name: 'Defensa Petrov (Rusa)', moves: 'e4 e5 Nf3 Nf6' },
  { eco: 'C41', name: 'Defensa Philidor', moves: 'e4 e5 Nf3 d6 d4 exd4 Nxd4 Nf6 Nc3' },
  { eco: 'C41', name: 'Defensa Philidor', moves: 'e4 e5 Nf3 d6 d4' },
  { eco: 'C40', name: 'Gambito Letón / Elefante', moves: 'e4 e5 Nf3 f5' },
  { eco: 'C30', name: 'Gambito de Rey', moves: 'e4 e5 f4 exf4 Nf3' },
  { eco: 'C25', name: 'Apertura Vienesa', moves: 'e4 e5 Nc3 Nf6' },
  { eco: 'C23', name: 'Apertura del Alfil', moves: 'e4 e5 Bc4 Nf6' },
  { eco: 'B90', name: 'Defensa Siciliana (Najdorf)', moves: 'e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 a6 Be3 e5 Nb3 Be6 f3' },
  { eco: 'B96', name: 'Defensa Siciliana (Najdorf 6.Bg5)', moves: 'e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 a6 Bg5 e6 f4' },
  { eco: 'B90', name: 'Defensa Siciliana (Najdorf)', moves: 'e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 a6' },
  { eco: 'B88', name: 'Defensa Siciliana (Ataque Sozin Fischer)', moves: 'e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 Nc6 Bc4 e6 Bb3' },
  { eco: 'B80', name: 'Defensa Siciliana (Scheveningen)', moves: 'e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 e6' },
  { eco: 'B76', name: 'Defensa Siciliana (Dragón Ataque Yugoslavo)', moves: 'e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 g6 Be3 Bg7 f3 O-O Qd2 Nc6' },
  { eco: 'B70', name: 'Defensa Siciliana (Variante Dragón)', moves: 'e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 g6' },
  { eco: 'B33', name: 'Defensa Siciliana (Sveshnikov)', moves: 'e4 c5 Nf3 Nc6 d4 cxd4 Nxd4 Nf6 Nc3 e5 Ndb5 d6 Bg5 a6 Na3 b5' },
  { eco: 'B35', name: 'Defensa Siciliana (Dragón Acelerado)', moves: 'e4 c5 Nf3 Nc6 d4 cxd4 Nxd4 g6' },
  { eco: 'B30', name: 'Defensa Siciliana (Rossolimo)', moves: 'e4 c5 Nf3 Nc6 Bb5 g6' },
  { eco: 'B22', name: 'Defensa Siciliana (Alapin)', moves: 'e4 c5 c3 Nf6 e5 Nd5 d4 cxd4' },
  { eco: 'B23', name: 'Defensa Siciliana (Cerrada)', moves: 'e4 c5 Nc3 Nc6 g3 g6 Bg2 Bg7 d3 d6' },
  { eco: 'B40', name: 'Defensa Siciliana (Paulsen / Kan)', moves: 'e4 c5 Nf3 e6 d4 cxd4 Nxd4 a6' },
  { eco: 'B50', name: 'Defensa Siciliana (Abierta)', moves: 'e4 c5 Nf3 d6 d4 cxd4 Nxd4' },
  { eco: 'B20', name: 'Defensa Siciliana', moves: 'e4 c5' },
  { eco: 'B18', name: 'Defensa Caro-Kann (Clásica)', moves: 'e4 c6 d4 d5 Nc3 dxe4 Nxe4 Bf5 Ng3 Bg6' },
  { eco: 'B12', name: 'Defensa Caro-Kann (Avance)', moves: 'e4 c6 d4 d5 e5 Bf5 Nf3 e6' },
  { eco: 'B13', name: 'Defensa Caro-Kann (Cambio)', moves: 'e4 c6 d4 d5 exd5 cxd5 Bd3 Nc6 c3' },
  { eco: 'B10', name: 'Defensa Caro-Kann', moves: 'e4 c6 d4 d5' },
  { eco: 'C18', name: 'Defensa Francesa (Winawer)', moves: 'e4 e6 d4 d5 Nc3 Bb4 e5 c5 a3 Bxc3+ bxc3' },
  { eco: 'C11', name: 'Defensa Francesa (Clásica)', moves: 'e4 e6 d4 d5 Nc3 Nf6 Bg5 dxe4 Nxe4' },
  { eco: 'C03', name: 'Defensa Francesa (Tarrasch)', moves: 'e4 e6 d4 d5 Nd2 Nf6 e5 Nfd7' },
  { eco: 'C02', name: 'Defensa Francesa (Avance)', moves: 'e4 e6 d4 d5 e5 c5 c3 Nc6 Nf3' },
  { eco: 'C00', name: 'Defensa Francesa', moves: 'e4 e6 d4 d5' },
  { eco: 'B01', name: 'Defensa Escandinava', moves: 'e4 d5 exd5 Qxd5 Nc3 Qa5 d4' },
  { eco: 'B04', name: 'Defensa Alekhine (Moderna)', moves: 'e4 Nf6 e5 Nd5 d4 d6 Nf3 g6' },
  { eco: 'B02', name: 'Defensa Alekhine', moves: 'e4 Nf6 e5 Nd5' },
  { eco: 'B06', name: 'Defensa Moderna', moves: 'e4 g6 d4 Bg7 Nc3 d6' },
  { eco: 'B07', name: 'Defensa Pirc (Clásica)', moves: 'e4 d6 d4 Nf6 Nc3 g6 Nf3 Bg7 Be2 O-O' },
  { eco: 'B07', name: 'Defensa Pirc (Ataque 150)', moves: 'e4 d6 d4 Nf6 Nc3 g6 Be3 Bg7 Qd2 c6 f3' },
  { eco: 'B07', name: 'Defensa Pirc', moves: 'e4 d6 d4 Nf6 Nc3' },
  { eco: 'D02', name: 'Sistema Londres', moves: 'd4 d5 Nf3 Nf6 Bf4 e6 e3 c5 c3 Nc6 Nbd2' },
  { eco: 'D00', name: 'Sistema Londres (Acelerado)', moves: 'd4 d5 Bf4 Nf6 e3 c5 c3' },
  { eco: 'D15', name: 'Defensa Eslava', moves: 'd4 d5 c4 c6 Nf3 Nf6 Nc3' },
  { eco: 'D20', name: 'Gambito de Dama Aceptado', moves: 'd4 d5 c4 dxc4 Nf3 Nf6 e3 e6 Bxc4' },
  { eco: 'D59', name: 'Gambito de Dama Declinado (Tartakower)', moves: 'c4 e6 Nf3 d5 d4 Nf6 Nc3 Be7 Bg5 O-O e3 h6 Bh4 b6' },
  { eco: 'D37', name: 'Gambito de Dama Declinado (Clásico)', moves: 'd4 d5 c4 e6 Nc3 Nf6 Nf3 Be7 Bg5 O-O e3' },
  { eco: 'D45', name: 'Defensa Semieslava', moves: 'd4 d5 c4 c6 Nf3 Nf6 Nc3 e6 e3 Nbd7' },
  { eco: 'D06', name: 'Gambito de Dama', moves: 'd4 d5 c4' },
  { eco: 'D00', name: 'Apertura de Peón de Dama', moves: 'd4 d5' },
  { eco: 'D85', name: 'Defensa Grünfeld (Cambio)', moves: 'd4 Nf6 c4 g6 Nc3 d5 cxd5 Nxd5 e4 Nxc3 bxc3 Bg7' },
  { eco: 'D85', name: 'Defensa Grünfeld', moves: 'd4 Nf6 c4 g6 Nc3 d5' },
  { eco: 'E04', name: 'Apertura Catalana (Abierta)', moves: 'd4 Nf6 c4 e6 g3 d5 Bg2 dxc4 Nf3' },
  { eco: 'E00', name: 'Apertura Catalana', moves: 'd4 Nf6 c4 e6 g3 d5 Bg2' },
  { eco: 'E15', name: 'Defensa India de Dama', moves: 'd4 Nf6 c4 e6 Nf3 b6 g3 Ba6' },
  { eco: 'E20', name: 'Defensa Nimzo-India', moves: 'd4 Nf6 c4 e6 Nc3 Bb4 e3 O-O Bd3' },
  { eco: 'E97', name: 'Defensa India de Rey (Mar del Plata)', moves: 'd4 Nf6 c4 g6 Nc3 Bg7 e4 d6 Nf3 O-O Be2 e5 O-O Nc6' },
  { eco: 'E60', name: 'Defensa India de Rey', moves: 'd4 Nf6 c4 g6 Nc3 Bg7 e4 d6' },
  { eco: 'A45', name: 'Ataque Trompowsky', moves: 'd4 Nf6 Bg5 Ne4' },
  { eco: 'A57', name: 'Gambito Benko / Volga', moves: 'd4 Nf6 c4 c5 d5 b5 cxb5 a6' },
  { eco: 'A60', name: 'Defensa Benoni Moderna', moves: 'd4 Nf6 c4 c5 d5 e6 Nc3 exd5 cxd5 d6' },
  { eco: 'A80', name: 'Defensa Holandesa', moves: 'd4 f5 g3 Nf6 Bg2' },
  { eco: 'A20', name: 'Apertura Inglesa (Siciliana Invertida)', moves: 'c4 e5 Nc3 Nf6 Nf3 Nc6' },
  { eco: 'A10', name: 'Apertura Inglesa', moves: 'c4' },
  { eco: 'A06', name: 'Apertura Réti', moves: 'Nf3 d5 c4 d4' },
  { eco: 'A04', name: 'Apertura Zukertort / Réti', moves: 'Nf3' },
  { eco: 'A01', name: 'Ataque Nimzo-Larsen', moves: 'b3 e5 Bb2 Nc6' },
];

export interface SampleGame {
  id: string;
  title: string;
  subtitle: string;
  pgn: string;
}

export const SAMPLE_GAMES: SampleGame[] = [
  {
    id: 'kasparov-topalov',
    title: 'Kasparov vs. Topalov (1999)',
    subtitle: 'Wijk aan Zee · Defensa Pirc · La Inmortal de Kasparov',
    pgn: `[Event "Hoogovens"]
[Site "Wijk aan Zee NED"]
[Date "1999.01.20"]
[Round "4"]
[White "Garry Kasparov"]
[Black "Veselin Topalov"]
[Result "1-0"]
[WhiteElo "2812"]
[BlackElo "2700"]
[ECO "B07"]
[Opening "Defensa Pirc (Ataque 150)"]

1. e4 d6 2. d4 Nf6 3. Nc3 g6 4. Be3 Bg7 5. Qd2 c6 6. f3 b5 7. Nge2 Nbd7 8. Bh6 Bxh6 9. Qxh6 Bb7 10. a3 e5 11. O-O-O Qe7 12. Kb1 a6 13. Nc1 O-O-O 14. Nb3 exd4 15. Rxd4 c5 16. Rd1 Nb6 17. g3 Kb8 18. Na5 Ba8 19. Bh3 d5 20. Qf4+ Ka7 21. Rhe1 d4 22. Nd5 Nbxd5 23. exd5 Qd6 24. Rxd4 cxd4 25. Re7+ Kb6 26. Qxd4+ Kxa5 27. b4+ Ka4 28. Qc3 Qxd5 29. Ra7 Bb7 30. Rxb7 Qc4 31. Qxf6 Kxa3 32. Qxa6+ Kxb4 33. c3+ Kxc3 34. Qa1+ Kd2 35. Qb2+ Kd1 36. Bf1 Rd2 37. Rd7 Rxd7 38. Bxc4 bxc4 39. Qxh8 Rd3 40. Qa8 c3 41. Qa4+ Ke1 42. f4 f5 43. Kc1 Rd2 44. Qa7 1-0`
  },
  {
    id: 'morphy-opera',
    title: 'Morphy vs. Duque de Brunswick (1858)',
    subtitle: 'París · Defensa Philidor · La Partida de la Ópera',
    pgn: `[Event "Paris Opera"]
[Site "Paris FRA"]
[Date "1858.11.02"]
[White "Paul Morphy"]
[Black "Duque Karl / Conde Isouard"]
[Result "1-0"]
[WhiteElo "2690"]
[BlackElo "2150"]
[ECO "C41"]
[Opening "Defensa Philidor"]

1. e4 e5 2. Nf3 d6 3. d4 Bg4 4. dxe5 Bxf3 5. Qxf3 dxe5 6. Bc4 Nf6 7. Qb3 Qe7 8. Nc3 c6 9. Bg5 b5 10. Nxb5 cxb5 11. Bxb5+ Nbd7 12. O-O-O Rd8 13. Rxd7 Rxd7 14. Rd1 Qe6 15. Bxd7+ Nxd7 16. Qb8+ Nxb8 17. Rd8# 1-0`
  },
  {
    id: 'fischer-spassky',
    title: 'Fischer vs. Spassky (1972 · P6)',
    subtitle: 'Reikiavik · Gambito de Dama Declinado · Obra posicional',
    pgn: `[Event "World Championship 28th"]
[Site "Reykjavik ISL"]
[Date "1972.07.23"]
[Round "6"]
[White "Bobby Fischer"]
[Black "Boris Spassky"]
[Result "1-0"]
[WhiteElo "2785"]
[BlackElo "2660"]
[ECO "D59"]
[Opening "Gambito de Dama Declinado (Tartakower)"]

1. c4 e6 2. Nf3 d5 3. d4 Nf6 4. Nc3 Be7 5. Bg5 O-O 6. e3 h6 7. Bh4 b6 8. cxd5 Nxd5 9. Bxe7 Qxe7 10. Nxd5 exd5 11. Rc1 Be6 12. Qa4 c5 13. Qa3 Rc8 14. Bb5 a6 15. dxc5 bxc5 16. O-O Ra7 17. Be2 Nd7 18. Nd4 Qf8 19. Nxe6 fxe6 20. e4 d4 21. f4 Qe7 22. e5 Rb8 23. Bc4 Kh8 24. Qh3 Nf8 25. b3 a5 26. f5 exf5 27. Rxf5 Nh7 28. Rcf1 Qd8 29. Qg3 Re7 30. h4 Rbb7 31. e6 Rbc7 32. Qe5 Qe8 33. a4 Qd8 34. R1f2 Qe8 35. R2f3 Qd8 36. Bd3 Qe8 37. Qe4 Nf6 38. Rxf6 gxf6 39. Rxf6 Kg8 40. Bc4 Kh8 41. Qf4 1-0`
  },
  {
    id: 'short-timman',
    title: 'Short vs. Timman (1991)',
    subtitle: 'Tilburg · Defensa Alekhine · El paseo del Rey',
    pgn: `[Event "Tilburg"]
[Site "Tilburg NED"]
[Date "1991.10.25"]
[White "Nigel Short"]
[Black "Jan Timman"]
[Result "1-0"]
[WhiteElo "2660"]
[BlackElo "2630"]
[ECO "B04"]
[Opening "Defensa Alekhine (Moderna)"]

1. e4 Nf6 2. e5 Nd5 3. d4 d6 4. Nf3 g6 5. Bc4 Nb6 6. Bb3 Bg7 7. Qe2 Nc6 8. O-O O-O 9. h3 a5 10. a4 dxe5 11. dxe5 Nd4 12. Nxd4 Qxd4 13. Re1 e6 14. Nd2 Nd5 15. Nf3 Qc5 16. Qe4 Qb4 17. Bc4 Nb6 18. b3 Nxc4 19. bxc4 Re8 20. Rd1 Qc5 21. Qh4 b6 22. Be3 Qc6 23. Bh6 Bh8 24. Rd8 Bb7 25. Rad1 Bg7 26. R8d7 Rf8 27. Bxg7 Kxg7 28. R1d4 Rae8 29. Qf6+ Kg8 30. h4 h5 31. Kh2 Rc8 32. Kg3 Rce8 33. Kf4 Bc8 34. Kg5 1-0`
  }
];
