export interface BookChapter {
  number: number;
  title: string;
  subtitle: string;
  fen: string;
  diagramCaption: string;
  paragraphs: string[];
  coachTakeaway: string;
}

export type BookShelfCategory =
  | 'Foundations & Strategy'
  | 'Middlegame & Tactics'
  | 'Openings & Classics';

export interface FreeChessBook {
  id: string;
  title: string;
  author: string;
  year: string;
  pageCount: number;
  pages: string;
  level: string;
  category: string;
  shelf: BookShelfCategory;
  coverGradient: string;
  spineColor: string;
  foilColor: string;
  coverMotif?: string;
  editionNote: string;
  description: string;
  iaId?: string;
  embedUrl?: string;
  pdfUrl: string;
  archiveUrl: string;
  fileSizeLabel: string;
  chapters: BookChapter[];
}

export interface PopularMasterGame {
  id: string;
  title: string;
  players: string;
  year: string;
  opening: string;
  theme: string;
  whyStudy: string;
  pgn: string;
}

export const POPULAR_MASTER_GAMES: PopularMasterGame[] = [
  {
    id: 'opera-1858',
    title: 'The Opera Game',
    players: 'Paul Morphy vs Duke Karl & Count Isouard',
    year: '1858 · Paris',
    opening: 'Philidor Defense (C41)',
    theme: 'Rapid Development & Queen Sacrifice',
    whyStudy:
      'The cleanest textbook lesson on punishing slow opening development with open files and sacrificial tempo.',
    pgn: `[Event "Paris Opera"]
[Site "Paris FRA"]
[Date "1858.11.02"]
[White "Paul Morphy"]
[Black "Duke Karl / Count Isouard"]
[WhiteElo "2650"]
[BlackElo "2100"]
[Result "1-0"]

1. e4 e5 2. Nf3 d6 3. d4 Bg4 4. dxe5 Bxf3 5. Qxf3 dxe5 6. Bc4 Nf6 7. Qb3 Qe7 8. Nc3 c6 9. Bg5 b5 10. Nxb5 cxb5 11. Bxb5+ Nbd7 12. O-O-O Rd8 13. Rxd7 Rxd7 14. Rd1 Qe6 15. Bxd7+ Nxd7 16. Qb8+ Nxb8 17. Rd8# 1-0`,
  },
  {
    id: 'kasparov-topalov-1999',
    title: 'Kasparov’s Immortal',
    players: 'Garry Kasparov vs Veselin Topalov',
    year: '1999 · Wijk aan Zee',
    opening: 'Pirc Defense (B07)',
    theme: 'King Hunt & Double Rook Sacrifice',
    whyStudy:
      'Learn how a central breakthrough (24. Rxd4!!) drags an uncastled or exposed king across the entire board.',
    pgn: `[Event "Hoogovens"]
[Site "Wijk aan Zee NED"]
[Date "1999.01.20"]
[White "Garry Kasparov"]
[Black "Veselin Topalov"]
[WhiteElo "2812"]
[BlackElo "2700"]
[Result "1-0"]

1. e4 d6 2. d4 Nf6 3. Nc3 g6 4. Be3 Bg7 5. Qd2 c6 6. f3 b5 7. Nge2 Nbd7 8. Bh6 Bxh6 9. Qxh6 Bb7 10. a3 e5 11. O-O-O Qe7 12. Kb1 a6 13. Nc1 O-O-O 14. Nb3 exd4 15. Rxd4 c5 16. Rd1 Nb6 17. g3 Kb8 18. Na5 Ba8 19. Bh3 d5 20. Qf4+ Ka7 21. Rhe1 d4 22. Nd5 Nbxd5 23. exd5 Qd6 24. Rxd4 cxd4 25. Re7+ Kb6 26. Qxd4+ Kxa5 27. b4+ Ka4 28. Qc3 Qxd5 29. Ra7 Bb7 30. Rxb7 Qc4 31. Qxf6 Kxa3 32. Qxa6+ Kxb4 33. c3+ Kxc3 34. Qa1+ Kd2 35. Qb2+ Kd1 36. Bf1 Rd2 37. Rd7 Rxd7 38. Bxc4 bxc4 39. Qxh8 1-0`,
  },
  {
    id: 'byrne-fischer-1956',
    title: 'Game of the Century',
    players: 'Donald Byrne vs Bobby Fischer (Age 13)',
    year: '1956 · New York',
    opening: 'Grünfeld Defense (D97)',
    theme: 'Queen Sacrifice & Piece Coordination',
    whyStudy:
      'See how moving the same piece twice in the opening costs White the initiative and unleashes a devastating windmill.',
    pgn: `[Event "Rosenwald Memorial"]
[Site "New York USA"]
[Date "1956.10.17"]
[White "Donald Byrne"]
[Black "Bobby Fischer"]
[WhiteElo "2500"]
[BlackElo "2600"]
[Result "0-1"]

1. Nf3 Nf6 2. c4 g6 3. Nc3 Bg7 4. d4 O-O 5. Bf4 d5 6. Qb3 dxc4 7. Qxc4 c6 8. e4 Nbd7 9. Rd1 Nb6 10. Qc5 Bg4 11. Bg5 Na4 12. Qa3 Nxc3 13. bxc3 Nxe4 14. Bxe7 Qb6 15. Bc4 Nxc3 16. Bc5 Rfe8+ 17. Kf1 Be6 18. Bxb6 Bxc4+ 19. Kg1 Ne2+ 20. Kf1 Nxd4+ 21. Kg1 Ne2+ 22. Kf1 Nc3+ 23. Kg1 axb6 24. Qb4 Ra4 25. Qxb6 Nxd1 26. h3 Rxa2 27. Kh2 Nxf2 28. Re1 Rxe1 29. Qd8+ Bf8 30. Nxe1 Bd5 31. Nf3 Ne4 32. Qb8 b5 33. h4 h5 34. Ne5 Kg7 35. Kg1 Bc5+ 36. Kf1 Ng3+ 37. Ke1 Bb4+ 38. Kd1 Bb3+ 39. Kc1 Ne2+ 40. Kb1 Nc3+ 41. Kc1 Rc2# 0-1`,
  },
];

export const FREE_CHESS_BOOKS: FreeChessBook[] = [
  {
    id: 'chess-fundamentals',
    title: 'Chess Fundamentals',
    author: 'José Raúl Capablanca',
    year: '1921',
    pageCount: 270,
    pages: '270 pages',
    level: 'Essential Foundation',
    category: 'Endgame & Strategy',
    shelf: 'Foundations & Strategy',
    coverGradient: 'from-[#1B4332] via-[#2D6A4F] to-[#081C15]',
    spineColor: 'bg-[#122E22]',
    foilColor: 'text-[#E9C46A]',
    coverMotif: '♔',
    editionNote: 'Internet Archive Full Book · 270 Pages',
    description:
      'World Champion Capablanca’s crystal-clear manual on opposition, rook endgames, and pure strategic logic.',
    iaId: 'chessfundamental00capa',
    embedUrl: 'https://archive.org/embed/chessfundamental00capa',
    pdfUrl: 'https://archive.org/download/chessfundamental00capa/chessfundamental00capa.pdf',
    archiveUrl: 'https://archive.org/details/chessfundamental00capa',
    fileSizeLabel: '11.4 MB PDF',
    chapters: [
      {
        number: 1,
        title: 'First Principles: Force, Time, and Space',
        subtitle: 'Chapter I · Learning From Simple Endgames First',
        fen: '8/8/8/3k4/8/3K4/3P4/8 w - - 0 1',
        diagramCaption: 'Diagram 1 — King Opposition: White to play 1. Kc3! vs 1. Ke3!',
        paragraphs: [
          'Before studying deep opening variations, the student must understand the natural power of the King and Pawns when the board is nearly empty. In the endgame, the King ceases to be a passive piece hiding behind castled pawns and becomes the strongest fighting unit on the board.',
          'Observe Diagram 1. White has an extra pawn, yet careless play allows Black to seize the square directly in front of the pawn and force a stalemate draw. The golden rule is simple: bring your King ahead of your pawn, never behind it.',
          'When the two Kings face each other separated by a single square, the side NOT to move holds the Opposition. By forcing the enemy King to step aside, your own King outflanks the defense and clears a path to promotion.',
        ],
        coachTakeaway:
          'Coach Mark: Master King-and-Pawn opposition before memorizing opening traps — most 1200–1800 games are thrown away in simple endgames.',
      },
      {
        number: 2,
        title: 'Quick Development & Center Control',
        subtitle: 'Chapter II · Every Tempo Counts',
        fen: 'r1bqk2r/pppp1ppp/2n2n2/2b1p3/2B1P3/2NP1N2/PPP2PPP/R1BQK2R w KQkq - 4 5',
        diagramCaption:
          'Diagram 2 — Classical Development: Knights out, Bishops active, King ready to castle.',
        paragraphs: [
          'The main object in the opening is rapid development of your pieces toward the center. Do not move the same piece twice in the opening without an urgent tactical reason, and bring out your Knights before your Bishops because Knights have fewer natural squares.',
          'Control of the four central squares—d4, e4, d5, and e5—gives your pieces maximum mobility. A piece posted in the center strikes both flanks simultaneously, while a piece trapped on the edge loses half its strength.',
          'Castle early so your King is sheltered and your Rooks can join forces on central open or half-open files. Only after development is complete should you launch a flank attack.',
        ],
        coachTakeaway:
          'Coach Mark: In your opening phase, count how many pieces are developed by move 8. Avoid premature Queen sorties or repeated Knight hops.',
      },
    ],
  },
  {
    id: 'my-system',
    title: 'My System: A Chess Treatise',
    author: 'Aron Nimzowitsch',
    year: '1925',
    pageCount: 332,
    pages: '332 pages',
    level: 'Intermediate → Master',
    category: 'Positional Mastery',
    shelf: 'Foundations & Strategy',
    coverGradient: 'from-[#1E293B] via-[#334155] to-[#0F172A]',
    spineColor: 'bg-[#0B1120]',
    foilColor: 'text-[#38BDF8]',
    coverMotif: '♖',
    editionNote: 'Internet Archive Full Book · 332 Pages',
    description:
      'The foundation of modern positional chess: open files, outposts, overprotection, prophylaxis, and pawn chains.',
    iaId: 'mysystemchesstre0000aron',
    embedUrl: 'https://archive.org/embed/mysystemchesstre0000aron',
    pdfUrl: 'https://archive.org/download/mysystemchesstre0000aron/mysystemchesstre0000aron.pdf',
    archiveUrl: 'https://archive.org/details/mysystemchesstre0000aron',
    fileSizeLabel: 'Full PDF',
    chapters: [
      {
        number: 1,
        title: 'The Open File & The Seventh Rank',
        subtitle: 'Element I · Highway for the Rooks',
        fen: '2r3k1/1p3ppp/p2p4/8/3P4/1P3P2/P4RPP/6K1 w - - 0 1',
        diagramCaption:
          'Diagram 1 — Invading the Seventh Rank: Rook penetration paralyzes the enemy pawns.',
        paragraphs: [
          'An open file is a vertical highway cleared of pawns. Whoever controls an open file with doubled Rooks holds a decisive positional weapon, provided there is a viable outpost or entry point along that file.',
          'The supreme goal of occupying an open file is penetration onto the seventh rank (or second rank for Black). A Rook on the seventh rank attacks the opponent’s base pawns from the side and hems the enemy King onto the back rank.',
          'Notice how in Diagram 1, seizing the open file before the opponent can contest it forces passive defense. Speed in challenging open files often decides quiet middlegames.',
        ],
        coachTakeaway:
          'Coach Mark: Whenever a file opens after pawn exchanges, immediately look to place a Rook on it before your opponent does.',
      },
      {
        number: 2,
        title: 'Outposts & Blockading Passed Pawns',
        subtitle: 'Element II · Knights Love Holes in the Pawn Structure',
        fen: 'r2q1rk1/pp2bppp/2n1pn2/2pp4/3P1B2/2P1PN2/PP1NBPPP/R2Q1RK1 w - - 0 9',
        diagramCaption:
          'Diagram 2 — Central Outpost on e5: Supported by pawns and unassailable by enemy pawns.',
        paragraphs: [
          'An outpost is a square on or near the opponent’s territory (such as e5 or d5) that cannot be attacked by enemy pawns and is safely supported by one of your own pawns.',
          'A Knight anchored on an outpost radiates force across eight squares deep inside the enemy camp, cutting communication between the opponent’s wings.',
          'Similarly, a passed pawn is a criminal that must be kept under lock and key. The Knight is the ideal blockader: standing directly in front of the passed pawn, it halts the advance while attacking squares behind enemy lines.',
        ],
        coachTakeaway:
          'Coach Mark: Look for permanent weak squares ("holes") where opponent pawns have pushed past and can never return.',
      },
    ],
  },
  {
    id: 'common-sense-in-chess',
    title: 'Common Sense in Chess',
    author: 'Emanuel Lasker',
    year: '1910',
    pageCount: 152,
    pages: '152 pages',
    level: 'Beginner → Intermediate',
    category: 'Core Principles',
    shelf: 'Foundations & Strategy',
    coverGradient: 'from-[#3F2E21] via-[#6B4423] to-[#24180F]',
    spineColor: 'bg-[#1D120B]',
    foilColor: 'text-[#FCD34D]',
    coverMotif: '♘',
    editionNote: 'Internet Archive Full Book · 152 Pages',
    description:
      'Twelve classic lectures by the 2nd World Chess Champion distilling opening logic, attack, defense, and endgame calculation.',
    iaId: 'commonsenseinche00laskrich',
    embedUrl: 'https://archive.org/embed/commonsenseinche00laskrich',
    pdfUrl: 'https://archive.org/download/commonsenseinche00laskrich/commonsenseinche00laskrich.pdf',
    archiveUrl: 'https://archive.org/details/commonsenseinche00laskrich',
    fileSizeLabel: '6.4 MB PDF',
    chapters: [
      {
        number: 1,
        title: 'Twelve Practical Rules of Sound Play',
        subtitle: 'Lecture I · Why Sound Principles Beat Tricks',
        fen: 'r1bqkbnr/pppp1ppp/2n5/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R w KQkq - 2 3',
        diagramCaption:
          'Diagram 1 — Develop Knights Before Bishops and Challenge the Center Early.',
        paragraphs: [
          'Emanuel Lasker held the World Championship for 27 years through clear, practical thinking rather than rote memorization. His lectures begin with one simple truth: you cannot attack successfully until your pieces control central avenues.',
          'Every pawn move creates permanent structural changes that cannot be undone. Keep flank pawns untouched unless they serve development or king safety.',
          'When an opponent neglects development to hunt pawns, open central lines and turn time into decisive force.',
        ],
        coachTakeaway:
          'Coach Mark: Lasker’s golden rule — never launch an attack until you hold superior force in the sector where the battle occurs.',
      },
    ],
  },
  {
    id: 'chess-strategy-edward-lasker',
    title: 'Chess Strategy',
    author: 'Edward Lasker',
    year: '1921',
    pageCount: 310,
    pages: '310 pages',
    level: 'Intermediate',
    category: 'Strategic Planning',
    shelf: 'Foundations & Strategy',
    coverGradient: 'from-[#1E3A8A] via-[#1D4ED8] to-[#172554]',
    spineColor: 'bg-[#0F1E4A]',
    foilColor: 'text-[#FDE68A]',
    coverMotif: '♗',
    editionNote: 'Internet Archive Full Book · 310 Pages',
    description:
      'Systematic guide to pawn skeletons, piece coordination, endgame planning, and annotated master games.',
    iaId: 'chessstrategy00lask',
    embedUrl: 'https://archive.org/embed/chessstrategy00lask',
    pdfUrl: 'https://archive.org/download/chessstrategy00lask/chessstrategy00lask.pdf',
    archiveUrl: 'https://archive.org/details/chessstrategy00lask',
    fileSizeLabel: '13.3 MB PDF',
    chapters: [
      {
        number: 1,
        title: 'Pawn Skeletons Dictate Piece Plans',
        subtitle: 'Chapter I · Reading the Pawn Structure',
        fen: 'rnbq1rk1/pp2ppbp/3p1np1/2p5/2PPP3/2N2N2/PP2BPPP/R1BQ1RK1 w - - 0 7',
        diagramCaption:
          'Diagram 1 — Maroczy / Central Structure: Pawns define which diagonals and files matter.',
        paragraphs: [
          'Strategy in chess is nothing more than aligning your pieces with the natural breaks offered by the pawn skeleton. Look at the pawns first: where can you push to open a file, and where must you restrain the opponent’s break?',
          'Good Bishops live outside pawn chains; bad Bishops sit behind pawns fixed on their own color. Whenever you trade, inspect whether you are leaving yourself with a trapped Bishop.',
        ],
        coachTakeaway:
          'Coach Mark: Before picking a middlegame move, trace the pawn arrows — push toward the flank where your pawns point.',
      },
    ],
  },
  {
    id: 'simple-chess-stean',
    title: 'Simple Chess (New Algebraic Edition)',
    author: 'Michael Stean',
    year: '2002',
    pageCount: 168,
    pages: '168 pages',
    level: 'Club → Master',
    category: 'Positional Elements',
    shelf: 'Foundations & Strategy',
    coverGradient: 'from-[#065F46] via-[#047857] to-[#022C22]',
    spineColor: 'bg-[#022C22]',
    foilColor: 'text-[#A7F3D0]',
    coverMotif: '♙',
    editionNote: 'Internet Archive Full Book · 168 Pages',
    description:
      'Grandmaster Michael Stean explains outposts, weak pawns, open files, and space in plain algebraic notation.',
    iaId: 'Simple_Chess_New_Algebraic_Edition',
    embedUrl: 'https://archive.org/embed/Simple_Chess_New_Algebraic_Edition',
    pdfUrl:
      'https://archive.org/download/Simple_Chess_New_Algebraic_Edition/Simple_Chess_New_Algebraic_Edition.pdf',
    archiveUrl: 'https://archive.org/details/Simple_Chess_New_Algebraic_Edition',
    fileSizeLabel: '6.9 MB PDF',
    chapters: [
      {
        number: 1,
        title: 'Outposts and Weak Squares',
        subtitle: 'Chapter I · Creating Permanent Anchors',
        fen: 'r2q1rk1/pp1nbppp/2p1pn2/3p2B1/3P4/2NBPN2/PP3PPP/R2Q1RK1 w - - 0 9',
        diagramCaption: 'Diagram 1 — Targeting the e5 square and minority attacks on the queenside.',
        paragraphs: [
          'Grandmaster strategy looks mysterious only until you break it into five concrete elements: outposts, weak pawns, open files, half-open files, and space.',
          'A Knight perched on an unassailable central square can dominate an entire Rook in closed or semi-open positions.',
        ],
        coachTakeaway:
          'Coach Mark: Ask yourself every 5 moves: which square in my opponent’s camp can no pawn ever defend again?',
      },
    ],
  },
  {
    id: 'the-art-of-chess-mason',
    title: 'The Art of Chess',
    author: 'James Mason',
    year: '1913',
    pageCount: 520,
    pages: '520 pages',
    level: 'All Levels',
    category: 'Complete Treatise',
    shelf: 'Foundations & Strategy',
    coverGradient: 'from-[#4C1D95] via-[#5B21B6] to-[#2E1065]',
    spineColor: 'bg-[#1E0A45]',
    foilColor: 'text-[#FDE047]',
    coverMotif: '♕',
    editionNote: 'Internet Archive Full Book · 520 Pages',
    description:
      'A comprehensive 520-page manual spanning endgames, middle-game combinations, and opening structures.',
    iaId: 'artofchess00maso',
    embedUrl: 'https://archive.org/embed/artofchess00maso',
    pdfUrl: 'https://archive.org/download/artofchess00maso/artofchess00maso.pdf',
    archiveUrl: 'https://archive.org/details/artofchess00maso',
    fileSizeLabel: 'Full PDF',
    chapters: [
      {
        number: 1,
        title: 'Force in Action: Combinations & Endgames',
        subtitle: 'Part I · Economy of Material',
        fen: '8/5pk1/6p1/8/3R4/5K2/6P1/8 w - - 0 1',
        diagramCaption: 'Diagram 1 — Active Rooks belong behind passed pawns or cutting off the King.',
        paragraphs: [
          'Mason starts where every strong player finishes: the endgame. Understanding how a Rook, Bishop, or Knight cooperates with the King transforms how you evaluate trades in the middlegame.',
        ],
        coachTakeaway:
          'Coach Mark: Never evaluate a middlegame trade without picturing the endgame 15 moves later.',
      },
    ],
  },
  {
    id: 'middle-game-znosko',
    title: 'The Middle Game in Chess',
    author: 'Eugene Znosko-Borovsky',
    year: '1922',
    pageCount: 252,
    pages: '252 pages',
    level: 'Intermediate → Advanced',
    category: 'Middlegame Planning',
    shelf: 'Middlegame & Tactics',
    coverGradient: 'from-[#7F1D1D] via-[#991B1B] to-[#450A0A]',
    spineColor: 'bg-[#3B0808]',
    foilColor: 'text-[#FCD34D]',
    coverMotif: '♕',
    editionNote: 'Internet Archive Full Book · 252 Pages',
    description:
      'Classic 252-page study on Space, Time, and Force — how to form winning plans once the opening ends.',
    iaId: 'middlegameinches00znos',
    embedUrl: 'https://archive.org/embed/middlegameinches00znos',
    pdfUrl: 'https://archive.org/download/middlegameinches00znos/middlegameinches00znos.pdf',
    archiveUrl: 'https://archive.org/details/middlegameinches00znos',
    fileSizeLabel: '12.2 MB PDF',
    chapters: [
      {
        number: 1,
        title: 'Space, Time, and Force in Balance',
        subtitle: 'Book I · Converting One Advantage Into Another',
        fen: 'r1bq1rk1/ppp2ppp/2n1pn2/3p4/1bPP4/2NBPN2/PP3PPP/R1BQK2R w KQ - 4 7',
        diagramCaption: 'Diagram 1 — Evaluating Space vs Development before opening central lines.',
        paragraphs: [
          'Every chess position balances three elements: Force (material), Space (territory), and Time (tempi/development). When you lead in Time, strike before the defender consolidates.',
          'When you hold a permanent Space advantage, avoid unnecessary piece trades so the cramped opponent runs out of squares.',
        ],
        coachTakeaway:
          'Coach Mark: Identify which of the 3 elements (Force, Space, Time) you lead in — then play to maximize that exact edge.',
      },
    ],
  },
  {
    id: '1000-mate-in-2',
    title: '1000 Chess Exercises: Mate in 2 Moves',
    author: 'Warisse',
    year: '2018',
    pageCount: 214,
    pages: '214 pages',
    level: 'Tactical Drill Book',
    category: 'Tactics & Mates',
    shelf: 'Middlegame & Tactics',
    coverGradient: 'from-[#9A3412] via-[#C2410C] to-[#431407]',
    spineColor: 'bg-[#361005]',
    foilColor: 'text-[#FEF08A]',
    coverMotif: '♞',
    editionNote: 'Internet Archive Full Book · 214 Pages',
    description:
      'One thousand structured mate-in-two tactical drills across 214 pages to sharpen pattern speed and calculation.',
    iaId: '1000-chess-exercises-mate-in-2-moves',
    embedUrl: 'https://archive.org/embed/1000-chess-exercises-mate-in-2-moves',
    pdfUrl:
      'https://archive.org/download/1000-chess-exercises-mate-in-2-moves/1000-chess-exercises-mate-in-2-moves.pdf',
    archiveUrl: 'https://archive.org/details/1000-chess-exercises-mate-in-2-moves',
    fileSizeLabel: '16.1 MB PDF',
    chapters: [
      {
        number: 1,
        title: 'Checks, Captures, and Quiet Mating Nets',
        subtitle: 'Pattern Drill I · Visualizing Force',
        fen: '6k1/5ppp/8/8/8/8/5PPP/3R2K1 w - - 0 1',
        diagramCaption: 'Diagram 1 — Classic Back-Rank Mate Pattern.',
        paragraphs: [
          'Solving mate-in-two exercises daily trains your eye to spot forcing moves instantly. Always inspect every check, capture, and direct mating threat in your candidate list before calculating quiet moves.',
        ],
        coachTakeaway:
          'Coach Mark: Solve 10 mate-in-2 positions without moving the pieces to build board visualization.',
      },
    ],
  },
  {
    id: 'chess-blueprints-middlegame',
    title: 'Chess Blueprints: Planning in the Middlegame',
    author: 'Nikolay Yakovlev',
    year: '2010',
    pageCount: 282,
    pages: '282 pages',
    level: 'Club → Expert',
    category: 'Middlegame Strategy',
    shelf: 'Middlegame & Tactics',
    coverGradient: 'from-[#0F766E] via-[#0D9488] to-[#042F2E]',
    spineColor: 'bg-[#032423]',
    foilColor: 'text-[#CCFBF1]',
    coverMotif: '♗',
    editionNote: 'Internet Archive Full Book · 282 Pages',
    description:
      '282 pages of clear strategic blueprints covering minority attacks, opposite-colored bishops, and rook lifts.',
    iaId: 'Chess_Blueprints_Planning_in_the_Middlegame',
    embedUrl: 'https://archive.org/embed/Chess_Blueprints_Planning_in_the_Middlegame',
    pdfUrl:
      'https://archive.org/download/Chess_Blueprints_Planning_in_the_Middlegame/Chess_Blueprints_Planning_in_the_Middlegame_text.pdf',
    archiveUrl: 'https://archive.org/details/Chess_Blueprints_Planning_in_the_Middlegame',
    fileSizeLabel: '12.3 MB PDF',
    chapters: [
      {
        number: 1,
        title: 'The Minority Attack & Typical Pawn Breaks',
        subtitle: 'Blueprint I · Attacking Fixed Pawn Chains',
        fen: 'r2q1rk1/pp2ppbp/2np1np1/8/3NP3/2N1BP2/PPPQ2PP/2KR1B1R w - - 2 10',
        diagramCaption: 'Diagram 1 — Opposite-side castling race: pawn storm vs central counterattack.',
        paragraphs: [
          'When Kings castle on opposite wings, tempo is everything. Launch pawns directly toward the enemy King while using central breaks to keep opponent pieces tied down.',
        ],
        coachTakeaway:
          'Coach Mark: In opposite-side castling, never waste moves defending passive flank threats — counter-attack faster!',
      },
    ],
  },
  {
    id: 'chess-generalship-young',
    title: 'Chess Generalship',
    author: 'Franklin Knowles Young',
    year: '1910',
    pageCount: 244,
    pages: '244 pages',
    level: 'Intermediate',
    category: 'Attacking Strategy',
    shelf: 'Middlegame & Tactics',
    coverGradient: 'from-[#374151] via-[#4B5563] to-[#111827]',
    spineColor: 'bg-[#0B0F19]',
    foilColor: 'text-[#FDE68A]',
    coverMotif: '♖',
    editionNote: 'Internet Archive Full Book · 244 Pages',
    description:
      'A 244-page treatise applying grand strategic maneuvering, flank concentration, and tactical encirclement to chess.',
    iaId: 'chessgeneralship00younrich',
    embedUrl: 'https://archive.org/embed/chessgeneralship00younrich',
    pdfUrl: 'https://archive.org/download/chessgeneralship00younrich/chessgeneralship00younrich.pdf',
    archiveUrl: 'https://archive.org/details/chessgeneralship00younrich',
    fileSizeLabel: 'Full PDF',
    chapters: [
      {
        number: 1,
        title: 'Concentration of Force at the Decisive Point',
        subtitle: 'Principle I · Massing Attackers',
        fen: 'r1bq1rk1/ppp2ppp/2n1pn2/3p4/2PP4/2NBPN2/PP3PPP/R1BQK2R w KQ - 0 8',
        diagramCaption: 'Diagram 1 — Aligning Bishops, Knight, and Queen on the kingside sector.',
        paragraphs: [
          'Attacks fail when pieces strike piecemeal. Align Rooks, Bishops, and Knights onto the same target before initiating pawn breaks.',
        ],
        coachTakeaway:
          'Coach Mark: Count attackers vs defenders on the target square before sacrificing.',
      },
    ],
  },
  {
    id: 'back-to-basics-openings',
    title: 'Back to Basics: Openings',
    author: 'Carsten Hansen',
    year: '2010',
    pageCount: 250,
    pages: '250 pages',
    level: 'Beginner → Club',
    category: 'Opening Principles',
    shelf: 'Openings & Classics',
    coverGradient: 'from-[#0369A1] via-[#0284C7] to-[#0C4A6E]',
    spineColor: 'bg-[#082F49]',
    foilColor: 'text-[#BAE6FD]',
    coverMotif: '♘',
    editionNote: 'Internet Archive Full Book · 250 Pages',
    description:
      '250-page practical tour of 1. e4, 1. d4, and flank openings explaining the real plans behind every major opening.',
    iaId: 'Back_to_Basics_Openings',
    embedUrl: 'https://archive.org/embed/Back_to_Basics_Openings',
    pdfUrl: 'https://archive.org/download/Back_to_Basics_Openings/Back_to_Basics_Openings.pdf',
    archiveUrl: 'https://archive.org/details/Back_to_Basics_Openings',
    fileSizeLabel: '5.9 MB PDF',
    chapters: [
      {
        number: 1,
        title: 'Opening Ideas Over Rote Memorization',
        subtitle: 'Chapter I · Why Ideas Beat Move Orders',
        fen: 'r1bqk2r/pppp1ppp/2n2n2/2b1p3/2B1P3/5N2/PPPP1PPP/RNBQK2R w KQkq - 4 4',
        diagramCaption: 'Diagram 1 — Italian Game: Rapid development and central tension.',
        paragraphs: [
          'Learning why each opening move is played lets you handle sidelines effortlessly without memorizing 20-move computer lines.',
        ],
        coachTakeaway:
          'Coach Mark: Pick one solid response to 1.e4 and one to 1.d4, and learn their 3 main middlegame pawn breaks.',
      },
    ],
  },
  {
    id: 'morphys-games-of-chess',
    title: "Morphy's Games of Chess",
    author: 'Paul Morphy (Annotated)',
    year: '1898',
    pageCount: 556,
    pages: '556 pages',
    level: 'All Levels',
    category: 'Master Game Collection',
    shelf: 'Openings & Classics',
    coverGradient: 'from-[#701A75] via-[#86198F] to-[#4A044E]',
    spineColor: 'bg-[#3B0764]',
    foilColor: 'text-[#FDE047]',
    coverMotif: '♔',
    editionNote: 'Internet Archive Full Book · 556 Pages',
    description:
      '556 pages of Paul Morphy’s sparkling masterpieces in Europe and America — the ultimate study in initiative and tempo.',
    iaId: 'morphysgamesofch00morpiala',
    embedUrl: 'https://archive.org/embed/morphysgamesofch00morpiala',
    pdfUrl: 'https://archive.org/download/morphysgamesofch00morpiala/morphysgamesofch00morpiala.pdf',
    archiveUrl: 'https://archive.org/details/morphysgamesofch00morpiala',
    fileSizeLabel: '22.7 MB PDF',
    chapters: [
      {
        number: 1,
        title: 'The Opera Game & Pure Initiative',
        subtitle: 'Paris 1858 · Speed of Development',
        fen: '4kb1r/p2rqppp/5n2/1B2p1B1/4P3/1Q6/PPP2PPP/2KR3R w k - 0 13',
        diagramCaption: 'Diagram 1 — Morphy plays 13. Rxd7! trading attackers for defenders with tempo.',
        paragraphs: [
          'Paul Morphy demonstrated a century ahead of his time that open lines, quick castling, and piece activity outweigh a pawn or even an exchange.',
        ],
        coachTakeaway:
          'Coach Mark: Replay Morphy’s games with our Game Review board to see 95%+ accuracy in classical attacks.',
      },
    ],
  },
  {
    id: 'chess-openings-marshall',
    title: 'Chess Openings',
    author: 'Frank James Marshall',
    year: '1904',
    pageCount: 206,
    pages: '206 pages',
    level: 'Intermediate → Advanced',
    category: 'Classical Openings',
    shelf: 'Openings & Classics',
    coverGradient: 'from-[#854D0E] via-[#A16207] to-[#422006]',
    spineColor: 'bg-[#361A05]',
    foilColor: 'text-[#FEF08A]',
    coverMotif: '♗',
    editionNote: 'Internet Archive Full Book · 206 Pages',
    description:
      'US Champion Frank Marshall’s 206-page handbook on sharp classical gambits, Ruy Lopez, and Queen’s Gambit lines.',
    iaId: 'cu31924029919556',
    embedUrl: 'https://archive.org/embed/cu31924029919556',
    pdfUrl: 'https://archive.org/download/cu31924029919556/cu31924029919556.pdf',
    archiveUrl: 'https://archive.org/details/cu31924029919556',
    fileSizeLabel: '3.8 MB PDF',
    chapters: [
      {
        number: 1,
        title: 'Dynamic Gambit Play & Counter-Attack',
        subtitle: 'Chapter I · Initiative in the Opening',
        fen: 'r1bq1rk1/ppp2ppp/2np1n2/2b1p3/2B1P3/2NP1N2/PPP2PPP/R1BQ1RK1 w - - 0 7',
        diagramCaption: 'Diagram 1 — Classical open-game tension where tactical alertness rules.',
        paragraphs: [
          'Frank Marshall’s aggressive approach teaches players how to fight for the initiative from move 1 rather than passively equalizing.',
        ],
        coachTakeaway:
          'Coach Mark: Gambits succeed when they accelerate your development and open files toward the enemy King.',
      },
    ],
  },
  {
    id: 'modern-chess-instructor-steinitz',
    title: 'The Modern Chess Instructor',
    author: 'Wilhelm Steinitz',
    year: '1889',
    pageCount: 250,
    pages: '250 pages',
    level: 'Classic Reference',
    category: 'Foundational Theory',
    shelf: 'Openings & Classics',
    coverGradient: 'from-[#334155] via-[#475569] to-[#1E293B]',
    spineColor: 'bg-[#0F172A]',
    foilColor: 'text-[#E2E8F0]',
    coverMotif: '♖',
    editionNote: 'Internet Archive Full Book · 250 Pages',
    description:
      'First official World Champion Wilhelm Steinitz’s 250-page classic introducing the scientific theory of positional balance.',
    iaId: 'modernchessinstr00steirich',
    embedUrl: 'https://archive.org/embed/modernchessinstr00steirich',
    pdfUrl: 'https://archive.org/download/modernchessinstr00steirich/modernchessinstr00steirich_bw.pdf',
    archiveUrl: 'https://archive.org/details/modernchessinstr00steirich',
    fileSizeLabel: '16.2 MB PDF',
    chapters: [
      {
        number: 1,
        title: 'Steinitz’s Laws of Positional Balance',
        subtitle: 'Chapter I · Why Attacks Require Weaknesses',
        fen: 'r1bqkbnr/pppp1ppp/2n5/1B2p3/4P3/5N2/PPPP1PPP/RNBQK2R b KQkq - 3 3',
        diagramCaption: 'Diagram 1 — The Ruy Lopez: Long-term positional pressure on Black’s center.',
        paragraphs: [
          'Steinitz discovered that you should only launch a decisive attack when you hold a concrete positional advantage—otherwise a sound defense will prevail.',
        ],
        coachTakeaway:
          'Coach Mark: Accumulate small structural edges before going all-in on a kingside storm.',
      },
    ],
  },
  {
    id: 'modern-chess-openings-15',
    title: 'Modern Chess Openings (15th Edition)',
    author: 'GM Nick de Firmian',
    year: '2008',
    pageCount: 767,
    pages: '767 pages',
    level: 'Club → Grandmaster',
    category: 'Opening Encyclopedia',
    shelf: 'Openings & Classics',
    coverGradient: 'from-[#0F172A] via-[#1E3A8A] to-[#020617]',
    spineColor: 'bg-[#0B1433]',
    foilColor: 'text-[#FDE047]',
    coverMotif: '♔',
    editionNote: 'Internet Archive Full Book · 767 Pages',
    description:
      'The iconic 767-page MCO-15 encyclopedia covering Sicilian, Ruy Lopez, Queen’s Gambit, King’s Indian, and modern theoretical continuations.',
    iaId: 'kupdf.net_modern-chess-openings-15th-edition',
    embedUrl: 'https://archive.org/embed/kupdf.net_modern-chess-openings-15th-edition',
    pdfUrl:
      'https://archive.org/download/kupdf.net_modern-chess-openings-15th-edition/kupdf.net_modern-chess-openings-15th-edition.pdf',
    archiveUrl: 'https://archive.org/details/kupdf.net_modern-chess-openings-15th-edition',
    fileSizeLabel: '5.8 MB PDF',
    chapters: [
      {
        number: 1,
        title: 'Mastering Mainline Opening Architecture',
        subtitle: 'MCO-15 Guide · From 1. e4 & 1. d4 to Asymmetric Counterplay',
        fen: 'r1bq1rk1/pp1pbppp/2n1pn2/8/2BNP3/2N5/PPPQ1PPP/R3K2R w KQ - 3 8',
        diagramCaption: 'Diagram 1 — Sicilian Scheveningen / Najdorf central dynamic tension.',
        paragraphs: [
          'Modern Chess Openings organizes decades of grandmaster opening theory into structured analytical tables so you can study ideas alongside exact move orders.',
        ],
        coachTakeaway:
          'Coach Mark: Use MCO-15 after every tournament game to repair your opening deviations at the exact move you left theory.',
      },
    ],
  },
  {
    id: 'python-strategy-petrosian',
    title: 'Python Strategy',
    author: 'GM Tigran Petrosian',
    year: '1983',
    pageCount: 394,
    pages: '394 pages',
    level: 'Advanced → Master',
    category: 'Prophylaxis & Defense',
    shelf: 'Foundations & Strategy',
    coverGradient: 'from-[#14532D] via-[#15803D] to-[#052E16]',
    spineColor: 'bg-[#072E17]',
    foilColor: 'text-[#FEF08A]',
    coverMotif: '♜',
    editionNote: 'Internet Archive Full Book · 394 Pages',
    description:
      '9th World Champion Tigran Petrosian’s legendary 394-page masterwork on prophylaxis, exchange sacrifices, and squeezing opponents dry.',
    iaId: 'petrosian_tigran_python_strategy',
    embedUrl: 'https://archive.org/embed/petrosian_tigran_python_strategy',
    pdfUrl:
      'https://archive.org/download/petrosian_tigran_python_strategy/petrosian_tigran_python_strategy.pdf',
    archiveUrl: 'https://archive.org/details/petrosian_tigran_python_strategy',
    fileSizeLabel: '10.0 MB PDF',
    chapters: [
      {
        number: 1,
        title: 'The Secret of Positional Exchange Sacrifices',
        subtitle: 'Iron Tigran’s Method · Suffocating Counterplay',
        fen: 'r2q1rk1/pp2bppp/2n1pn2/2pp4/3P4/2PBPN2/PP1N1PPP/R1BQ1RK1 w - - 0 9',
        diagramCaption: 'Diagram 1 — Neutralizing dynamic breaks before expanding.',
        paragraphs: [
          'Petrosian taught that true defense begins before your opponent starts attacking. Spot their only freeing pawn break and clamp down on that square first.',
        ],
        coachTakeaway:
          'Coach Mark: Before calculating your own threats, ask what your opponent wants to play next turn and quietly stop it.',
      },
    ],
  },
  {
    id: 'improve-your-chess-now-tisdall',
    title: 'Improve Your Chess Now',
    author: 'GM Jonathan Tisdall',
    year: '1997',
    pageCount: 226,
    pages: '226 pages',
    level: 'Club → International Master',
    category: 'Calculation & Visualization',
    shelf: 'Middlegame & Tactics',
    coverGradient: 'from-[#9F1239] via-[#BE123C] to-[#4C0519]',
    spineColor: 'bg-[#3D0414]',
    foilColor: 'text-[#FDE68A]',
    coverMotif: '♘',
    editionNote: 'Internet Archive Full Book · 226 Pages',
    description:
      'Grandmaster Tisdall’s acclaimed 226-page training manual on blindfold visualization, stepping-stone calculation, and practical decision making.',
    iaId: 'Improve_Your_Chess_Now',
    embedUrl: 'https://archive.org/embed/Improve_Your_Chess_Now',
    pdfUrl: 'https://archive.org/download/Improve_Your_Chess_Now/Improve_Your_Chess_Now.pdf',
    archiveUrl: 'https://archive.org/details/Improve_Your_Chess_Now',
    fileSizeLabel: '14.7 MB PDF',
    chapters: [
      {
        number: 1,
        title: 'Stepping Stones in Deep Calculation',
        subtitle: 'Chapter I · Holding Clear Mental Pictures',
        fen: 'r2qr1k1/pb1nbppp/1p2pn2/2pp4/2PP4/1PN1PN2/PB2BPPP/R2QR1K1 w - - 2 11',
        diagramCaption: 'Diagram 1 — Checking forcing variations cleanly 3–4 moves ahead.',
        paragraphs: [
          'Calculation falters when pieces blur after move 3. Tisdall shows how anchoring intermediate key squares keeps deep variations crystal clear.',
        ],
        coachTakeaway:
          'Coach Mark: Practice locking the new location of captured or moved pieces visually before looking for the next tactical shot.',
      },
    ],
  },
  {
    id: 'application-of-chess-theory-geller',
    title: 'The Application of Chess Theory',
    author: 'GM Yefim Geller',
    year: '1984',
    pageCount: 270,
    pages: '270 pages',
    level: 'Advanced → Grandmaster',
    category: 'Annotated Master Games',
    shelf: 'Middlegame & Tactics',
    coverGradient: 'from-[#115E59] via-[#0F766E] to-[#042F2E]',
    spineColor: 'bg-[#032423]',
    foilColor: 'text-[#A7F3D0]',
    coverMotif: '♕',
    editionNote: 'Internet Archive Full Book · 270 Pages',
    description:
      '100 deeply annotated classics by Soviet GM Yefim Geller demonstrating how opening theory flows straight into middlegame strategy.',
    iaId: 'The_Application_of_Chess_Theory',
    embedUrl: 'https://archive.org/embed/The_Application_of_Chess_Theory',
    pdfUrl:
      'https://archive.org/download/The_Application_of_Chess_Theory/The_Application_of_Chess_Theory.pdf',
    archiveUrl: 'https://archive.org/details/The_Application_of_Chess_Theory',
    fileSizeLabel: '12.2 MB PDF',
    chapters: [
      {
        number: 1,
        title: 'Connecting Opening Schemes to Middlegame Attacks',
        subtitle: 'Master Analysis · Turning Pawn Breaks into Initiative',
        fen: 'r1bq1rk1/pp2ppbp/2np1np1/8/2PPP3/2N1BP2/PP1QN1PP/R3KB1R w KQ - 2 9',
        diagramCaption: 'Diagram 1 — Classic King’s Indian Saemisch setup with central & kingside tension.',
        paragraphs: [
          'Yefim Geller scored positive records against World Champions through deep preparation linked to energetic middlegame plans.',
        ],
        coachTakeaway:
          'Coach Mark: Always study complete master games in your favorite opening rather than stopping at move 12.',
      },
    ],
  },
  {
    id: '64-great-chess-games',
    title: '64 Great Chess Games',
    author: 'Master Archive Collection',
    year: '2004',
    pageCount: 306,
    pages: '306 pages',
    level: 'Intermediate → Master',
    category: 'Greatest Masterpieces',
    shelf: 'Openings & Classics',
    coverGradient: 'from-[#4338CA] via-[#4F46E5] to-[#1E1B4B]',
    spineColor: 'bg-[#191642]',
    foilColor: 'text-[#E0E7FF]',
    coverMotif: '♔',
    editionNote: 'Internet Archive Full Book · 306 Pages',
    description:
      '306 pages spotlighting 64 unforgettable grandmaster battles with instructive commentary on sacrifices, endgames, and tactical brilliance.',
    iaId: '64_Great_Chess_Games',
    embedUrl: 'https://archive.org/embed/64_Great_Chess_Games',
    pdfUrl: 'https://archive.org/download/64_Great_Chess_Games/64_Great_Chess_Games.pdf',
    archiveUrl: 'https://archive.org/details/64_Great_Chess_Games',
    fileSizeLabel: '1.5 MB PDF',
    chapters: [
      {
        number: 1,
        title: 'Harmony of Attack and Defense',
        subtitle: 'Golden Masterpieces · Precision Under Pressure',
        fen: 'r1b2rk1/2q2ppp/p2p1n2/1p2p3/4P3/1NN1B3/PPPQ1PPP/2KR3R w - - 0 14',
        diagramCaption: 'Diagram 1 — Coordinating minor pieces and rooks for central domination.',
        paragraphs: [
          'Studying immortal grandmaster battles sharpens pattern intuition and shows how quiet improving moves set up dazzling tactics.',
        ],
        coachTakeaway:
          'Coach Mark: Play through one annotated master game weekly, guessing the winning side’s moves.',
      },
    ],
  },
  {
    id: 'the-unknown-bobby-fischer',
    title: 'The Unknown Bobby Fischer',
    author: 'IM John Donaldson & Eric Tangborn',
    year: '1999',
    pageCount: 206,
    pages: '206 pages',
    level: 'All Levels',
    category: 'World Champion Collection',
    shelf: 'Openings & Classics',
    coverGradient: 'from-[#B45309] via-[#D97706] to-[#451A03]',
    spineColor: 'bg-[#381402]',
    foilColor: 'text-[#FEF3C7]',
    coverMotif: '♚',
    editionNote: 'Internet Archive Full Book · 206 Pages',
    description:
      '206 pages of rare games, exhibitions, and tactical miniatures from 11th World Champion Bobby Fischer’s formative years.',
    iaId: 'The_Unknown_Bobby_Fischer',
    embedUrl: 'https://archive.org/embed/The_Unknown_Bobby_Fischer',
    pdfUrl: 'https://archive.org/download/The_Unknown_Bobby_Fischer/The_Unknown_Bobby_Fischer.pdf',
    archiveUrl: 'https://archive.org/details/The_Unknown_Bobby_Fischer',
    fileSizeLabel: '7.3 MB PDF',
    chapters: [
      {
        number: 1,
        title: 'Fischer’s Relentless Clarity & Piece Activity',
        subtitle: 'Formative Classics · Playing the Best Move Every Turn',
        fen: 'r1bq1rk1/pp2bppp/2np1n2/4p3/4P3/1NN1BP2/PPPQ2PP/2KR1B1R w - - 2 9',
        diagramCaption: 'Diagram 1 — Direct open-file play and energetic bishop diagonals.',
        paragraphs: [
          'Even in his youth, Bobby Fischer demanded crystal clarity—trading passive bishops for knights only when concrete control of key squares justified it.',
        ],
        coachTakeaway:
          'Coach Mark: Notice how Fischer never let pawns sit passively when a piece needed an open diagonal.',
      },
    ],
  },
];
