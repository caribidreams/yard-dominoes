export type Domino = [number, number];

export interface Player {
    id: string;
    name: string;
    hand: Domino[];
    score: number;
    isBot: boolean;
    team: 1 | 2; // For 2v2
}

export interface BoardNode {
    domino: Domino;
    left: BoardNode | null;
    right: BoardNode | null;
    // We might need more complex structure for the visual board, 
    // but for logic, we mainly need to know the open ends.
}

export interface GameState {
    players: Player[];
    currentPlayerIndex: number;
    board: Domino[];
    openEnds: { left: number; right: number };
    deck: Domino[];
    winner: string | null; // Match winner
    roundWinner: string | null; // Round winner
    gameMode: '1v1' | '2v2';
    isGameOver: boolean; // Match over
    isRoundOver: boolean;
    targetScore: number;
    consecutivePasses: number;
    log: string[];
    roundNumber: number;
    lastPassedPlayer?: number; // Track which player just passed (for UI indicator)
}
