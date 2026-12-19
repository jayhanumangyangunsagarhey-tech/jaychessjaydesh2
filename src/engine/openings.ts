export interface OpeningEntry {
  eco: string;
  name: string;
  moves: string;
}

export const OPENING_BOOK: OpeningEntry[] = [
  // King's Pawn (1. e4)
  { eco: 'B00', name: 'King’s Pawn Opening', moves: 'e4' },
  { eco: 'C20', name: 'King’s Pawn Game', moves: 'e4 e5' },
  { eco: 'C21', name: 'Center Game', moves: 'e4 e5 d4 exd4' },
  { eco: 'C22', name: 'Center Game: Paulsen Attack', moves: 'e4 e5 d4 exd4 Qxd4 Nc6 Qe3' },
  { eco: 'C23', name: 'Bishop’s Opening', moves: 'e4 e5 Bc4' },
  { eco: 'C24', name: 'Bishop’s Opening: Berlin Defense', moves: 'e4 e5 Bc4 Nf6' },
  { eco: 'C24', name: 'Bishop’s Opening: Classical', moves: 'e4 e5 Bc4 Bc5' },
  { eco: 'C25', name: 'Vienna Game', moves: 'e4 e5 Nc3' },
  { eco: 'C26', name: 'Vienna Game: Falkbeer', moves: 'e4 e5 Nc3 Nf6' },
  { eco: 'C27', name: 'Vienna Game: Frankenstein-Dracula', moves: 'e4 e5 Nc3 Nf6 Bc4 Nxe4' },
  { eco: 'C28', name: 'Vienna Game: Mieses', moves: 'e4 e5 Nc3 Nc6 Bc4 Nf6' },
  { eco: 'C29', name: 'Vienna Gambit', moves: 'e4 e5 Nc3 Nf6 f4 d5' },
  { eco: 'C30', name: 'King’s Gambit', moves: 'e4 e5 f4' },
  { eco: 'C31', name: 'King’s Gambit: Falkbeer Countergambit', moves: 'e4 e5 f4 d5 exd5 e4' },
  { eco: 'C33', name: 'King’s Gambit Accepted', moves: 'e4 e5 f4 exf4 Bc4' },
  { eco: 'C36', name: 'King’s Gambit: Modern Defense', moves: 'e4 e5 f4 exf4 Nf3 d5' },
  { eco: 'C40', name: 'King’s Knight Opening', moves: 'e4 e5 Nf3' },
  { eco: 'C41', name: 'Philidor Defense', moves: 'e4 e5 Nf3 d6' },
  { eco: 'C41', name: 'Philidor Defense: Hanham', moves: 'e4 e5 Nf3 d6 d4 Nf6 Nc3 Nbd7' },
  { eco: 'C41', name: 'Philidor Defense: Exchange', moves: 'e4 e5 Nf3 d6 d4 exd4 Nxd4 Nf6 Nc3 Be7' },
  { eco: 'C42', name: 'Petrov’s Defense', moves: 'e4 e5 Nf3 Nf6' },
  { eco: 'C42', name: 'Petrov’s Defense: Classical', moves: 'e4 e5 Nf3 Nf6 Nxe5 d6 Nf3 Nxe4 d4 d5' },
  { eco: 'C43', name: 'Petrov’s Defense: Modern Attack', moves: 'e4 e5 Nf3 Nf6 d4 Nxe4 Bd3 d5 Nxe5 Nd7' },
  { eco: 'C44', name: 'Scotch Game', moves: 'e4 e5 Nf3 Nc6 d4' },
  { eco: 'C45', name: 'Scotch Game: Classical', moves: 'e4 e5 Nf3 Nc6 d4 exd4 Nxd4 Bc5' },
  { eco: 'C45', name: 'Scotch Game: Schmidt Variation', moves: 'e4 e5 Nf3 Nc6 d4 exd4 Nxd4 Nf6 Nxc6 bxc6' },
  { eco: 'C46', name: 'Three Knights Opening', moves: 'e4 e5 Nf3 Nc6 Nc3' },
  { eco: 'C47', name: 'Four Knights Game', moves: 'e4 e5 Nf3 Nc6 Nc3 Nf6' },
  { eco: 'C48', name: 'Four Knights: Spanish', moves: 'e4 e5 Nf3 Nc6 Nc3 Nf6 Bb5 Bb4 O-O O-O' },
  { eco: 'C49', name: 'Four Knights: Double Spanish', moves: 'e4 e5 Nf3 Nc6 Nc3 Nf6 Bb5 Bb4 O-O O-O d3 d6' },
  { eco: 'C50', name: 'Italian Game', moves: 'e4 e5 Nf3 Nc6 Bc4' },
  { eco: 'C50', name: 'Italian Game: Giuoco Piano', moves: 'e4 e5 Nf3 Nc6 Bc4 Bc5' },
  { eco: 'C53', name: 'Giuoco Piano: Classical', moves: 'e4 e5 Nf3 Nc6 Bc4 Bc5 c3 Nf6 d4 exd4 cxd4 Bb4+' },
  { eco: 'C54', name: 'Giuoco Pianissimo', moves: 'e4 e5 Nf3 Nc6 Bc4 Bc5 c3 Nf6 d3 d6 O-O O-O' },
  { eco: 'C54', name: 'Giuoco Pianissimo: Modern', moves: 'e4 e5 Nf3 Nc6 Bc4 Bc5 d3 Nf6 c3 a6 O-O Ba7' },
  { eco: 'C54', name: 'Giuoco Pianissimo: Main Line', moves: 'e4 e5 Nf3 Nc6 Bc4 Bc5 O-O Nf6 d3 d6 c3 a5' },
  { eco: 'C55', name: 'Italian Game: Two Knights Defense', moves: 'e4 e5 Nf3 Nc6 Bc4 Nf6' },
  { eco: 'C55', name: 'Italian Game: Two Knights Quiet', moves: 'e4 e5 Nf3 Nc6 Bc4 Nf6 d3 Bc5 c3 d6 O-O' },
  { eco: 'C55', name: 'Italian Game: Two Knights Be7', moves: 'e4 e5 Nf3 Nc6 Bc4 Nf6 d3 Be7 O-O O-O' },
  { eco: 'C57', name: 'Italian Game: Fried Liver Attack', moves: 'e4 e5 Nf3 Nc6 Bc4 Nf6 Ng5 d5 exd5 Nxd5 Nxf7' },
  { eco: 'C58', name: 'Two Knights: Polerio Defense', moves: 'e4 e5 Nf3 Nc6 Bc4 Nf6 Ng5 d5 exd5 Na5 Bb5+ c6' },
  { eco: 'C60', name: 'Ruy Lopez (Spanish Opening)', moves: 'e4 e5 Nf3 Nc6 Bb5' },
  { eco: 'C65', name: 'Ruy Lopez: Berlin Defense', moves: 'e4 e5 Nf3 Nc6 Bb5 Nf6' },
  { eco: 'C67', name: 'Ruy Lopez: Berlin Endgame', moves: 'e4 e5 Nf3 Nc6 Bb5 Nf6 O-O Nxe4 d4 Nd6 Bxc6 dxc6 dxe5 Nf5' },
  { eco: 'C68', name: 'Ruy Lopez: Exchange Variation', moves: 'e4 e5 Nf3 Nc6 Bb5 a6 Bxc6 dxc6 O-O' },
  { eco: 'C70', name: 'Ruy Lopez: Morphy Defense', moves: 'e4 e5 Nf3 Nc6 Bb5 a6' },
  { eco: 'C77', name: 'Ruy Lopez: Anderssen Variation', moves: 'e4 e5 Nf3 Nc6 Bb5 a6 Ba4 Nf6 d3 b5 Bb3 Be7' },
  { eco: 'C78', name: 'Ruy Lopez: Closed Morphy', moves: 'e4 e5 Nf3 Nc6 Bb5 a6 Ba4 Nf6 O-O Be7' },
  { eco: 'C78', name: 'Ruy Lopez: Archangel', moves: 'e4 e5 Nf3 Nc6 Bb5 a6 Ba4 Nf6 O-O b5 Bb3 Bb7' },
  { eco: 'C84', name: 'Ruy Lopez: Closed Main Line', moves: 'e4 e5 Nf3 Nc6 Bb5 a6 Ba4 Nf6 O-O Be7 Re1 b5 Bb3 O-O' },
  { eco: 'C88', name: 'Ruy Lopez: Anti-Marshall', moves: 'e4 e5 Nf3 Nc6 Bb5 a6 Ba4 Nf6 O-O Be7 Re1 b5 Bb3 O-O a4' },
  { eco: 'C89', name: 'Ruy Lopez: Marshall Attack', moves: 'e4 e5 Nf3 Nc6 Bb5 a6 Ba4 Nf6 O-O Be7 Re1 b5 Bb3 O-O c3 d5' },
  { eco: 'C92', name: 'Ruy Lopez: Zaitsev / Chigorin', moves: 'e4 e5 Nf3 Nc6 Bb5 a6 Ba4 Nf6 O-O Be7 Re1 b5 Bb3 d6 c3 O-O h3' },

  // Sicilian (1. e4 c5)
  { eco: 'B20', name: 'Sicilian Defense', moves: 'e4 c5' },
  { eco: 'B21', name: 'Sicilian: Smith-Morra Gambit', moves: 'e4 c5 d4 cxd4 c3 dxc3 Nxc3' },
  { eco: 'B22', name: 'Sicilian: Alapin Variation', moves: 'e4 c5 c3 d5 exd5 Qxd5 d4 Nf6 Nf3' },
  { eco: 'B22', name: 'Sicilian: Alapin Nf6', moves: 'e4 c5 c3 Nf6 e5 Nd5 d4 cxd4' },
  { eco: 'B23', name: 'Sicilian: Closed', moves: 'e4 c5 Nc3 Nc6 g3 g6 Bg2 Bg7 d3 d6' },
  { eco: 'B27', name: 'Sicilian: Hyperaccelerated Dragon', moves: 'e4 c5 Nf3 g6 d4 cxd4 Nxd4 Bg7' },
  { eco: 'B30', name: 'Sicilian: Rossolimo Variation', moves: 'e4 c5 Nf3 Nc6 Bb5 g6 O-O Bg7' },
  { eco: 'B30', name: 'Sicilian: Rossolimo e6', moves: 'e4 c5 Nf3 Nc6 Bb5 e6 O-O Nge7' },
  { eco: 'B32', name: 'Sicilian: Open', moves: 'e4 c5 Nf3 Nc6 d4 cxd4 Nxd4' },
  { eco: 'B33', name: 'Sicilian: Sveshnikov Variation', moves: 'e4 c5 Nf3 Nc6 d4 cxd4 Nxd4 Nf6 Nc3 e5 Ndb5 d6' },
  { eco: 'B35', name: 'Sicilian: Accelerated Dragon', moves: 'e4 c5 Nf3 Nc6 d4 cxd4 Nxd4 g6 Nc3 Bg7 Be3 Nf6' },
  { eco: 'B40', name: 'Sicilian: Kan / Taimanov', moves: 'e4 c5 Nf3 e6 d4 cxd4 Nxd4' },
  { eco: 'B42', name: 'Sicilian: Kan Variation', moves: 'e4 c5 Nf3 e6 d4 cxd4 Nxd4 a6 Bd3' },
  { eco: 'B44', name: 'Sicilian: Taimanov Variation', moves: 'e4 c5 Nf3 e6 d4 cxd4 Nxd4 Nc6 Nc3 Qc7' },
  { eco: 'B50', name: 'Sicilian Defense: Modern', moves: 'e4 c5 Nf3 d6' },
  { eco: 'B51', name: 'Sicilian: Moscow Variation', moves: 'e4 c5 Nf3 d6 Bb5+ Bd7 Bxd7+ Qxd7' },
  { eco: 'B54', name: 'Sicilian: Open', moves: 'e4 c5 Nf3 d6 d4 cxd4 Nxd4' },
  { eco: 'B60', name: 'Sicilian: Richter-Rauzer', moves: 'e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 Nc6 Bg5' },
  { eco: 'B70', name: 'Sicilian: Dragon Variation', moves: 'e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 g6' },
  { eco: 'B76', name: 'Sicilian: Yugoslav Attack', moves: 'e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 g6 Be3 Bg7 f3 O-O Qd2 Nc6' },
  { eco: 'B80', name: 'Sicilian: Scheveningen', moves: 'e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 e6 Be3' },
  { eco: 'B90', name: 'Sicilian: Najdorf Variation', moves: 'e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 a6' },
  { eco: 'B90', name: 'Sicilian Najdorf: Adams Attack', moves: 'e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 a6 h3 e5' },
  { eco: 'B92', name: 'Sicilian Najdorf: Opocensky', moves: 'e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 a6 Be2 e5 Nb3' },
  { eco: 'B96', name: 'Sicilian Najdorf: English Attack', moves: 'e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 a6 Be3 e5 Nb3 Be6 f3' },
  { eco: 'B97', name: 'Sicilian Najdorf: Bg5', moves: 'e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 a6 Bg5 e6 f4' },

  // French, Caro-Kann, Pirc, Scandinavian, Alekhine, Modern
  { eco: 'C00', name: 'French Defense', moves: 'e4 e6' },
  { eco: 'C01', name: 'French: Exchange Variation', moves: 'e4 e6 d4 d5 exd5 exd5 Bd3' },
  { eco: 'C02', name: 'French: Advance Variation', moves: 'e4 e6 d4 d5 e5 c5 c3 Nc6 Nf3' },
  { eco: 'C03', name: 'French: Tarrasch Variation', moves: 'e4 e6 d4 d5 Nd2' },
  { eco: 'C05', name: 'French: Tarrasch Closed', moves: 'e4 e6 d4 d5 Nd2 Nf6 e5 Nfd7 Bd3 c5 c3' },
  { eco: 'C07', name: 'French: Tarrasch Open', moves: 'e4 e6 d4 d5 Nd2 c5 exd5 Qxd5 Ngf3 cxd4' },
  { eco: 'C10', name: 'French: Rubinstein Variation', moves: 'e4 e6 d4 d5 Nc3 dxe4 Nxe4 Nd7' },
  { eco: 'C11', name: 'French: Classical Variation', moves: 'e4 e6 d4 d5 Nc3 Nf6 e5 Nfd7 f4 c5 Nf3 Nc6 Be3' },
  { eco: 'C14', name: 'French: Classical Bg5', moves: 'e4 e6 d4 d5 Nc3 Nf6 Bg5 Be7 e5 Nfd7 Bxe7 Qxe7' },
  { eco: 'C15', name: 'French: Winawer Variation', moves: 'e4 e6 d4 d5 Nc3 Bb4 e5 c5 a3 Bxc3+ bxc3' },
  { eco: 'B10', name: 'Caro-Kann Defense', moves: 'e4 c6' },
  { eco: 'B11', name: 'Caro-Kann: Two Knights Attack', moves: 'e4 c6 Nc3 d5 Nf3 Bg4 h3 Bxf3 Qxf3' },
  { eco: 'B12', name: 'Caro-Kann: Advance Variation', moves: 'e4 c6 d4 d5 e5 Bf5 Nf3 e6 Be2' },
  { eco: 'B12', name: 'Caro-Kann: Advance c5', moves: 'e4 c6 d4 d5 e5 c5 dxc5 Nc6' },
  { eco: 'B13', name: 'Caro-Kann: Exchange Variation', moves: 'e4 c6 d4 d5 exd5 cxd5 Bd3 Nc6 c3' },
  { eco: 'B14', name: 'Caro-Kann: Panov Attack', moves: 'e4 c6 d4 d5 exd5 cxd5 c4 Nf6 Nc3 e6' },
  { eco: 'B15', name: 'Caro-Kann: Tartakower', moves: 'e4 c6 d4 d5 Nc3 dxe4 Nxe4 Nf6 Nxf6+ exf6' },
  { eco: 'B18', name: 'Caro-Kann: Classical', moves: 'e4 c6 d4 d5 Nc3 dxe4 Nxe4 Bf5 Ng3 Bg6 h4 h6 Nf3 Nd7' },
  { eco: 'B07', name: 'Pirc Defense', moves: 'e4 d6 d4 Nf6 Nc3 g6 Nf3 Bg7' },
  { eco: 'B09', name: 'Pirc Defense: Austrian Attack', moves: 'e4 d6 d4 Nf6 Nc3 g6 f4 Bg7 Nf3 O-O' },
  { eco: 'B01', name: 'Scandinavian Defense', moves: 'e4 d5 exd5 Qxd5 Nc3 Qa5 d4 Nf6 Nf3' },
  { eco: 'B01', name: 'Scandinavian: Modern', moves: 'e4 d5 exd5 Nf6 d4 Nxd5 Nf3' },
  { eco: 'B02', name: 'Alekhine’s Defense', moves: 'e4 Nf6 e5 Nd5 d4 d6 Nf3' },
  { eco: 'B06', name: 'Modern Defense', moves: 'e4 g6 d4 Bg7 Nc3 d6' },

  // Queen's Pawn (1. d4)
  { eco: 'A40', name: 'Queen’s Pawn Opening', moves: 'd4' },
  { eco: 'D00', name: 'Queen’s Pawn Game', moves: 'd4 d5' },
  { eco: 'D02', name: 'London System', moves: 'd4 d5 Nf3 Nf6 Bf4 e6 e3 c5 c3 Nc6 Nbd2' },
  { eco: 'D02', name: 'London System: c5', moves: 'd4 d5 Bf4 Nf6 e3 c5 c3 Nc6 Nd2' },
  { eco: 'A46', name: 'London System: Indian', moves: 'd4 Nf6 Nf3 e6 Bf4 c5 e3' },
  { eco: 'D00', name: 'London System', moves: 'd4 Nf6 Bf4 d5 e3 e6 Nf3' },
  { eco: 'D00', name: 'Jobava London System', moves: 'd4 d5 Nc3 Nf6 Bf4 e6 e3' },
  { eco: 'A45', name: 'Trompowsky Attack', moves: 'd4 Nf6 Bg5 e6 e4 h6 Bxf6 Qxf6' },
  { eco: 'D06', name: 'Queen’s Gambit', moves: 'd4 d5 c4' },
  { eco: 'D07', name: 'Queen’s Gambit: Chigorin Defense', moves: 'd4 d5 c4 Nc6 Nc3 Nf6 Nf3 Bg4' },
  { eco: 'D10', name: 'Slav Defense', moves: 'd4 d5 c4 c6' },
  { eco: 'D12', name: 'Slav Defense: Quiet', moves: 'd4 d5 c4 c6 Nf3 Nf6 e3 Bf5 Nc3 e6' },
  { eco: 'D15', name: 'Slav Defense: Main Line', moves: 'd4 d5 c4 c6 Nf3 Nf6 Nc3 dxc4 a4 Bf5' },
  { eco: 'D20', name: 'Queen’s Gambit Accepted', moves: 'd4 d5 c4 dxc4 Nf3 Nf6 e3 e6 Bxc4 c5' },
  { eco: 'D24', name: 'Queen’s Gambit Accepted: Nc3', moves: 'd4 d5 c4 dxc4 Nf3 Nf6 Nc3 a6' },
  { eco: 'D30', name: 'Queen’s Gambit Declined', moves: 'd4 d5 c4 e6' },
  { eco: 'D31', name: 'QGD: Semi-Tarrasch', moves: 'd4 d5 c4 e6 Nc3 c5 cxd5 exd5 Nf3 Nc6' },
  { eco: 'D35', name: 'QGD: Exchange Variation', moves: 'd4 d5 c4 e6 Nc3 Nf6 cxd5 exd5 Bg5 c6 e3 Be7' },
  { eco: 'D37', name: 'QGD: Classical Variation', moves: 'd4 d5 c4 e6 Nc3 Nf6 Nf3 Be7 Bf4 O-O e3' },
  { eco: 'D38', name: 'QGD: Ragozin Defense', moves: 'd4 d5 c4 e6 Nc3 Nf6 Nf3 Bb4 Bg5' },
  { eco: 'D43', name: 'Semi-Slav Defense', moves: 'd4 d5 c4 c6 Nf3 Nf6 Nc3 e6 e3 Nbd7' },
  { eco: 'D53', name: 'QGD: Orthodox Defense', moves: 'd4 d5 c4 e6 Nc3 Nf6 Bg5 Be7 e3 O-O Nf3 Nbd7' },

  // Indian Defenses (1. d4 Nf6)
  { eco: 'A50', name: 'Indian Defense', moves: 'd4 Nf6' },
  { eco: 'A52', name: 'Budapest Gambit', moves: 'd4 Nf6 c4 e5 dxe5 Ng4' },
  { eco: 'A57', name: 'Benko Gambit', moves: 'd4 Nf6 c4 c5 d5 b5 cxb5 a6' },
  { eco: 'A60', name: 'Benoni Defense', moves: 'd4 Nf6 c4 c5 d5 e6 Nc3 exd5 cxd5 d6' },
  { eco: 'E00', name: 'Catalan Opening', moves: 'd4 Nf6 c4 e6 g3 d5 Bg2 Be7 Nf3 O-O' },
  { eco: 'E04', name: 'Catalan: Open Variation', moves: 'd4 Nf6 c4 e6 g3 d5 Bg2 dxc4 Nf3' },
  { eco: 'E10', name: 'Blumenfeld / Bogo-Indian Setup', moves: 'd4 Nf6 c4 e6 Nf3' },
  { eco: 'E11', name: 'Bogo-Indian Defense', moves: 'd4 Nf6 c4 e6 Nf3 Bb4+ Bd2' },
  { eco: 'E12', name: 'Queen’s Indian Defense', moves: 'd4 Nf6 c4 e6 Nf3 b6 g3 Bb7 Bg2 Be7 O-O O-O' },
  { eco: 'E15', name: 'Queen’s Indian: Fianchetto', moves: 'd4 Nf6 c4 e6 Nf3 b6 g3 Ba6 b3' },
  { eco: 'E20', name: 'Nimzo-Indian Defense', moves: 'd4 Nf6 c4 e6 Nc3 Bb4' },
  { eco: 'E32', name: 'Nimzo-Indian: Classical', moves: 'd4 Nf6 c4 e6 Nc3 Bb4 Qc2 O-O a3 Bxc3+ Qxc3' },
  { eco: 'E46', name: 'Nimzo-Indian: Rubinstein', moves: 'd4 Nf6 c4 e6 Nc3 Bb4 e3 O-O Bd3 d5 Nf3' },
  { eco: 'E60', name: 'King’s Indian Defense', moves: 'd4 Nf6 c4 g6' },
  { eco: 'E62', name: 'King’s Indian: Fianchetto', moves: 'd4 Nf6 c4 g6 Nf3 Bg7 g3 O-O Bg2 d6 O-O' },
  { eco: 'E70', name: 'King’s Indian: Classical', moves: 'd4 Nf6 c4 g6 Nc3 Bg7 e4 d6 Nf3 O-O Be2 e5' },
  { eco: 'E80', name: 'King’s Indian: Sämisch', moves: 'd4 Nf6 c4 g6 Nc3 Bg7 e4 d6 f3 O-O Be3' },
  { eco: 'E97', name: 'King’s Indian: Mar del Plata', moves: 'd4 Nf6 c4 g6 Nc3 Bg7 e4 d6 Nf3 O-O Be2 e5 O-O Nc6 d5 Ne7' },
  { eco: 'D70', name: 'Neo-Grünfeld Defense', moves: 'd4 Nf6 c4 g6 g3 d5 Bg2 Bg7' },
  { eco: 'D80', name: 'Grünfeld Defense', moves: 'd4 Nf6 c4 g6 Nc3 d5' },
  { eco: 'D85', name: 'Grünfeld: Exchange Variation', moves: 'd4 Nf6 c4 g6 Nc3 d5 cxd5 Nxd5 e4 Nxc3 bxc3 Bg7' },
  { eco: 'D90', name: 'Grünfeld: Three Knights', moves: 'd4 Nf6 c4 g6 Nc3 d5 Nf3 Bg7' },
  { eco: 'A80', name: 'Dutch Defense', moves: 'd4 f5 g3 Nf6 Bg2 e6 Nf3' },
  { eco: 'A90', name: 'Dutch: Classical / Stonewall', moves: 'd4 f5 c4 Nf6 g3 e6 Bg2 Be7 Nf3 O-O O-O d5' },

  // Flank Openings (1. c4, 1. Nf3, 1. f4, 1. b3, 1. g3)
  { eco: 'A10', name: 'English Opening', moves: 'c4' },
  { eco: 'A13', name: 'English: Agincourt Defense', moves: 'c4 e6 Nf3 d5 d4 Nf6 g3' },
  { eco: 'A15', name: 'English: Anglo-Indian', moves: 'c4 Nf6 Nc3 e6 Nf3 d5 d4' },
  { eco: 'A16', name: 'English: Anglo-Grünfeld', moves: 'c4 Nf6 Nc3 d5 cxd5 Nxd5' },
  { eco: 'A20', name: 'English: Reversed Sicilian', moves: 'c4 e5 Nc3 Nf6 Nf3 Nc6 g3' },
  { eco: 'A22', name: 'English: Bremen System', moves: 'c4 e5 Nc3 Nf6 g3 d5 cxd5 Nxd5 Bg2' },
  { eco: 'A30', name: 'English: Symmetrical', moves: 'c4 c5 Nc3 Nc6 g3 g6 Bg2 Bg7 Nf3 Nf6' },
  // Evans Gambit & Cow Opening
  { eco: 'C51', name: 'Evans Gambit', moves: 'e4 e5 Nf3 Nc6 Bc4 Bc5 b4' },
  { eco: 'C51', name: 'Evans Gambit: Accepted', moves: 'e4 e5 Nf3 Nc6 Bc4 Bc5 b4 Bxb4 c3 Ba5 d4' },
  { eco: 'A00', name: 'The Cow Opening', moves: 'e3 e5 d3 d5' },
  { eco: 'A00', name: 'The Cow Opening: Cow Horns', moves: 'e3 e5 d3 d5 Ne2 Nf6 Ng3 Nc6 Nd2 Bc5 Nb3' },
  { eco: 'A04', name: 'Réti Opening', moves: 'Nf3' },
  { eco: 'A05', name: 'Réti Opening: King’s Indian Attack', moves: 'Nf3 Nf6 g3 d5 Bg2 e6 O-O Be7' },
  { eco: 'A06', name: 'Réti Opening: Nimzo-Larsen / Classical', moves: 'Nf3 d5 c4 e6 g3 Nf6 Bg2 Be7 O-O O-O' },
  { eco: 'A09', name: 'Réti Opening: Advance', moves: 'Nf3 d5 c4 d4 e3 Nc6' },
  { eco: 'A00', name: 'Bird’s Opening', moves: 'f4 d5 Nf3 Nf6 e3' },
  { eco: 'A01', name: 'Nimzo-Larsen Attack', moves: 'b3 e5 Bb2 Nc6 e3 Nf6 Bb5' },
  { eco: 'A00', name: 'King’s Fianchetto Opening', moves: 'g3 d5 Bg2 Nf6 Nf3' },
];

const BOOK_MAP = new Map<string, OpeningEntry>();
for (const entry of OPENING_BOOK) {
  BOOK_MAP.set(entry.moves, entry);
}

export function detectOpeningFromMoves(sans: string[]): {
  eco: string;
  name: string;
  bookPlies: number;
} {
  let bestMatch: OpeningEntry = { eco: 'A00', name: 'Unclassified Opening', moves: '' };
  let bookPlies = 0;

  for (let i = 1; i <= Math.min(sans.length, 20); i++) {
    const seq = sans.slice(0, i).join(' ');
    const found = BOOK_MAP.get(seq);
    if (found) {
      bestMatch = found;
      bookPlies = i;
      continue;
    }
    for (const entry of OPENING_BOOK) {
      if (entry.moves.startsWith(seq + ' ')) {
        bestMatch = entry;
        bookPlies = i;
        break;
      }
    }
  }

  return {
    eco: bestMatch.eco,
    name: bestMatch.name,
    bookPlies,
  };
}

export function isBookMovePrefix(sansUpToMove: string[]): boolean {
  const seq = sansUpToMove.join(' ');
  if (BOOK_MAP.has(seq)) return true;
  for (const entry of OPENING_BOOK) {
    if (entry.moves.startsWith(seq + ' ') || entry.moves === seq) {
      return true;
    }
  }
  return false;
}
