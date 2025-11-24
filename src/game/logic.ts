import type { Domino, GameState, Player } from './types';

export const generateDeck = (): Domino[] => {
    const deck: Domino[] = [];
    for (let i = 0; i <= 6; i++) {
        for (let j = i; j <= 6; j++) {
            deck.push([i, j]);
        }
    }
    return shuffle(deck);
};

export const shuffle = <T>(array: T[]): T[] => {
    const newArray = [...array];
    for (let i = newArray.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [newArray[i], newArray[j]] = [newArray[j], newArray[i]];
    }
    return newArray;
};

export const initializeGame = (mode: '1v1' | '2v2', playerNames: string[], targetScore: number = 100): GameState => {
    const deck = generateDeck();
    const players: Player[] = playerNames.map((name, index) => ({
        id: `player-${index}`,
        name,
        hand: [],
        score: 0,
        isBot: index > 0, // Assume p1 is human for now
        team: mode === '2v2' ? (index % 2 === 0 ? 1 : 2) : (index === 0 ? 1 : 2) as 1 | 2
    }));

    // Deal 7 tiles to each player
    players.forEach(player => {
        player.hand = deck.splice(0, 7);
    });

    // Find starting player
    let startIndex = 0;

    if (mode === '1v1') {
        // 1v1: Player with highest double starts. If no doubles, highest pip count.
        let highestDouble = -1;
        let highestPip = -1;

        players.forEach((p, i) => {
            // Check for doubles
            const doubles = p.hand.filter(d => d[0] === d[1]);
            if (doubles.length > 0) {
                // Find max double for this player
                const maxD = Math.max(...doubles.map(d => d[0]));
                if (maxD > highestDouble) {
                    highestDouble = maxD;
                    startIndex = i;
                }
            } else if (highestDouble === -1) {
                // Only check pips if no one has a double yet
                const maxP = Math.max(...p.hand.map(d => d[0] + d[1]));
                if (maxP > highestPip) {
                    highestPip = maxP;
                    startIndex = i;
                }
            }
        });
    } else {
        // 2v2: Player with Double 6 starts (Standard)
        // If no Double 6 (rare but possible if not all tiles dealt? In 2v2 all 28 are dealt), 
        // but here we deal 7 each = 28 tiles. So someone MUST have [6,6].
        players.forEach((p, i) => {
            if (p.hand.some(d => d[0] === 6 && d[1] === 6)) {
                startIndex = i;
            }
        });
    }

    return {
        players,
        currentPlayerIndex: startIndex,
        board: [],
        openEnds: { left: -1, right: -1 },
        deck,
        winner: null,
        roundWinner: null,
        gameMode: mode,
        isGameOver: false,
        isRoundOver: false,
        targetScore: targetScore,
        consecutivePasses: 0,
        log: ['Game started'],
        roundNumber: 1,
        lastPassedPlayer: undefined
    };
};

export const startNextRound = (state: GameState): GameState => {
    const deck = generateDeck();
    // Deal 7 tiles
    const newPlayers = state.players.map(p => ({ ...p, hand: [] as Domino[] }));
    newPlayers.forEach(player => {
        player.hand = deck.splice(0, 7);
    });

    // Winner of previous round starts? Or loser? Or rotate? 
    // Standard: Winner starts.
    const startIndex = state.roundWinner ? state.players.findIndex(p => p.id === state.roundWinner) : 0;

    return {
        ...state,
        players: newPlayers,
        currentPlayerIndex: startIndex !== -1 ? startIndex : 0,
        board: [],
        openEnds: { left: -1, right: -1 },
        deck,
        roundWinner: null,
        isRoundOver: false,
        consecutivePasses: 0,
        log: [...state.log, '--- New Round Started ---'],
        roundNumber: state.roundNumber + 1,
        lastPassedPlayer: undefined // Clear pass indicator on new round
    };
};

export const isValidMove = (domino: Domino, openEnds: { left: number; right: number }, _roundNumber: number = 1): boolean => {
    if (openEnds.left === -1) {
        // First move of the round
        // If roundNumber === 1, usually restricted to specific tile.
        // But since we determine the starter in initializeGame, we can just allow any move 
        // from that player (assuming they play their "best" or "required" tile).
        // To be strict: 1v1 requires Highest Double. 
        // But for simplicity and UX, we'll allow the determined player to play.
        return true;
    }
    const [a, b] = domino;
    return a === openEnds.left || a === openEnds.right || b === openEnds.left || b === openEnds.right;
};

// Helper to determine how a domino fits
export const getPlacement = (domino: Domino, openEnds: { left: number; right: number }): 'left' | 'right' | 'both' | 'none' => {
    if (openEnds.left === -1) return 'both' as const; // Can go anywhere (visually center)

    const [a, b] = domino;
    let fitsLeft = (a === openEnds.left || b === openEnds.left);
    let fitsRight = (a === openEnds.right || b === openEnds.right);

    if (fitsLeft && fitsRight && openEnds.left !== openEnds.right) return 'both';
    if (fitsLeft) return 'left';
    if (fitsRight) return 'right';
    return 'none';
};

export const playDomino = (state: GameState, playerIndex: number, dominoIndex: number, side: 'left' | 'right' = 'left'): GameState => {
    const player = state.players[playerIndex];
    const domino = player.hand[dominoIndex];
    const newHand = [...player.hand];
    newHand.splice(dominoIndex, 1);

    const newBoard = [...state.board];
    let newOpenEnds = { ...state.openEnds };

    if (state.board.length === 0) {
        newBoard.push(domino);
        newOpenEnds = { left: domino[0], right: domino[1] };
    } else {
        if (side === 'left') {
            const match = newOpenEnds.left;
            if (domino[0] === match) {
                newOpenEnds.left = domino[1];
                newBoard.unshift([domino[1], domino[0]]);
            } else if (domino[1] === match) {
                newOpenEnds.left = domino[0];
                newBoard.unshift([domino[0], domino[1]]);
            }
        } else {
            const match = newOpenEnds.right;
            if (domino[0] === match) {
                newOpenEnds.right = domino[1];
                newBoard.push([domino[0], domino[1]]);
            } else if (domino[1] === match) {
                newOpenEnds.right = domino[0];
                newBoard.push([domino[1], domino[0]]);
            }
        }
    }

    // Check win condition (Round)
    let roundWinner = state.roundWinner;
    let isRoundOver = state.isRoundOver;
    let winner = state.winner;
    let isGameOver = state.isGameOver;
    let updatedPlayers = state.players.map((p, i) => i === playerIndex ? { ...p, hand: newHand } : p);

    if (newHand.length === 0) {
        // Player emptied hand
        roundWinner = player.id;
        isRoundOver = true;

        // Calculate score: Sum of opponents' pips
        let points = 0;
        updatedPlayers.forEach(p => {
            if (p.id !== player.id) {
                points += p.hand.reduce((sum, d) => sum + d[0] + d[1], 0);
            }
        });

        if (state.gameMode === '2v2') {
            // In 2v2, both teammates share the same score
            // Determine which team won (Team 1: players 0&2, Team 2: players 1&3)
            const winningTeam = playerIndex % 2 === 0 ? 1 : 2;
            
            // Calculate current team score before adding new points
            const currentTeamScore = updatedPlayers
                .filter((_, i) => (i % 2 === 0 ? 1 : 2) === winningTeam)
                .reduce((sum, teammate) => sum + teammate.score, 0);
            
            // Award points to both players on the winning team (they share the same score)
            const newTeamScore = currentTeamScore + points;
            updatedPlayers = updatedPlayers.map((p, i) => {
                const playerTeam = i % 2 === 0 ? 1 : 2;
                if (playerTeam === winningTeam) {
                    return { ...p, score: newTeamScore };
                }
                return p;
            });
        } else {
            // In 1v1, individual scoring
            updatedPlayers = updatedPlayers.map(p => p.id === player.id ? { ...p, score: p.score + points } : p);
        }

        // Check Match Win
        if (state.gameMode === '2v2') {
            // In 2v2, check team scores (Team 1: players 0&2, Team 2: players 1&3)
            const team1Score = updatedPlayers.filter((_, i) => i % 2 === 0).reduce((sum, p) => sum + p.score, 0);
            const team2Score = updatedPlayers.filter((_, i) => i % 2 === 1).reduce((sum, p) => sum + p.score, 0);

            if (team1Score >= state.targetScore || team2Score >= state.targetScore) {
                // Determine winner as first player of winning team
                winner = team1Score >= state.targetScore ? updatedPlayers[0].id : updatedPlayers[1].id;
                isGameOver = true;
            }
        } else {
            // In 1v1, check individual player score
            const winnerPlayer = updatedPlayers.find(p => p.score >= state.targetScore);
            if (winnerPlayer) {
                winner = winnerPlayer.id;
                isGameOver = true;
            }
        }
    }

    // Next player
    let nextPlayerIndex = (state.currentPlayerIndex + 1) % state.players.length;

    return {
        ...state,
        players: updatedPlayers,
        board: newBoard,
        openEnds: newOpenEnds,
        currentPlayerIndex: nextPlayerIndex,
        winner,
        roundWinner,
        isGameOver,
        isRoundOver,
        targetScore: state.targetScore, // Set targetScore in returned state
        consecutivePasses: 0, // Reset passes on successful play
        log: [...state.log, `${player.name} played [${domino[0]}|${domino[1]}]`],
        lastPassedPlayer: undefined // Clear pass indicator on successful play
    };
};

export const passTurn = (state: GameState): GameState => {
    const consecutivePasses = state.consecutivePasses + 1;
    let isRoundOver = state.isRoundOver;
    let roundWinner = state.roundWinner;
    let winner = state.winner;
    let isGameOver = state.isGameOver;
    let updatedPlayers = [...state.players];
    let log = [...state.log, `${state.players[state.currentPlayerIndex].name} passed`];

    // Check Blocked Condition
    if (consecutivePasses >= state.players.length) {
        isRoundOver = true;
        log.push("Game Blocked!");

        // Calculate scores
        const playerScores = updatedPlayers.map(p => ({
            id: p.id,
            score: p.hand.reduce((sum, d) => sum + d[0] + d[1], 0)
        }));

        // Find lowest score
        playerScores.sort((a, b) => a.score - b.score);
        const lowest = playerScores[0];

        // Check for tie (optional, for now assume first one wins or strict lowest)
        // If tie, maybe no points? But user said "winning user receives all".
        // We'll award to the one with lowest.

        roundWinner = lowest.id;

        // Calculate total points from ALL players
        const totalPoints = playerScores.reduce((sum, p) => sum + p.score, 0);

        if (state.gameMode === '2v2') {
            // In 2v2, both teammates share the same score
            // Determine which team won (Team 1: players 0&2, Team 2: players 1&3)
            const winningPlayerIndex = updatedPlayers.findIndex(p => p.id === roundWinner);
            const winningTeam = winningPlayerIndex % 2 === 0 ? 1 : 2;
            
            // Calculate current team score before adding new points
            const currentTeamScore = updatedPlayers
                .filter((_, i) => (i % 2 === 0 ? 1 : 2) === winningTeam)
                .reduce((sum, teammate) => sum + teammate.score, 0);
            
            // Award points to both players on the winning team (they share the same score)
            const newTeamScore = currentTeamScore + totalPoints;
            updatedPlayers = updatedPlayers.map((p, i) => {
                const playerTeam = i % 2 === 0 ? 1 : 2;
                if (playerTeam === winningTeam) {
                    return { ...p, score: newTeamScore };
                }
                return p;
            });
        } else {
            // In 1v1, individual scoring
            updatedPlayers = updatedPlayers.map(p => p.id === roundWinner ? { ...p, score: p.score + totalPoints } : p);
        }

        // Check Match Win
        if (state.gameMode === '2v2') {
            // In 2v2, check team scores (Team 1: players 0&2, Team 2: players 1&3)
            const team1Score = updatedPlayers.filter((_, i) => i % 2 === 0).reduce((sum, p) => sum + p.score, 0);
            const team2Score = updatedPlayers.filter((_, i) => i % 2 === 1).reduce((sum, p) => sum + p.score, 0);

            if (team1Score >= state.targetScore || team2Score >= state.targetScore) {
                // Determine winner as first player of winning team
                winner = team1Score >= state.targetScore ? updatedPlayers[0].id : updatedPlayers[1].id;
                isGameOver = true;
            }
        } else {
            // In 1v1, check individual player score
            const winnerPlayer = updatedPlayers.find(p => p.score >= state.targetScore);
            if (winnerPlayer) {
                winner = winnerPlayer.id;
                isGameOver = true;
            }
        }
    }

    return {
        ...state,
        players: updatedPlayers,
        currentPlayerIndex: (state.currentPlayerIndex + 1) % state.players.length,
        consecutivePasses,
        isRoundOver,
        roundWinner,
        winner,
        isGameOver,
        log,
        lastPassedPlayer: state.currentPlayerIndex // Track which player passed
    };
};

export const drawTile = (state: GameState, playerIndex: number): GameState => {
    if (state.deck.length === 0) return state;

    const newDeck = [...state.deck];
    const tile = newDeck.pop();

    if (!tile) return state;

    const player = state.players[playerIndex];
    const newHand = [...player.hand, tile];

    return {
        ...state,
        deck: newDeck,
        players: state.players.map((p, i) => i === playerIndex ? { ...p, hand: newHand } : p),
        log: [...state.log, `${player.name} drew a tile`]
    };
};

export const sortHand = (hand: Domino[]): Domino[] => {
    return [...hand]
        .map(d => {
            // Ensure smaller number is at the bottom (index 1) for consistent sorting
            // User requested "bottom row pips sorted in ascending order"
            // We'll interpret this as: Group by the smaller number, placed at the bottom.
            // e.g. [0,0], [1,0], [2,0]... then [1,1], [2,1]...
            // So we want d[1] <= d[0]
            if (d[1] > d[0]) {
                return [d[1], d[0]] as Domino;
            }
            return d;
        })
        .sort((a, b) => {
            // Primary: Sort by bottom pip (index 1) ascending
            if (a[1] !== b[1]) {
                return a[1] - b[1];
            }
            // Secondary: Sort by top pip (index 0) ascending
            return a[0] - b[0];
        });
};

export const getBestMove = (gameState: GameState, hand: Domino[], difficulty: string): { index: number; side: 'left' | 'right' } | null => {
    const { openEnds } = gameState;
    const validMoves = hand.map((d, i) => ({ d, i })).filter(({ d }) => isValidMove(d, openEnds));

    if (validMoves.length === 0) return null;

    if (difficulty === 'Easy') {
        const randomMove = validMoves[Math.floor(Math.random() * validMoves.length)];
        const placement = getPlacement(randomMove.d, openEnds);
        let side: 'left' | 'right' = 'left';
        if (placement === 'right') side = 'right';
        if (placement === 'both') side = Math.random() > 0.5 ? 'left' : 'right';
        return { index: randomMove.i, side };
    }

    if (difficulty === 'Medium') {
        // Medium: Prioritize Heaviest Tile
        validMoves.sort((a, b) => {
            const sumA = a.d[0] + a.d[1];
            const sumB = b.d[0] + b.d[1];
            return sumB - sumA;
        });
        const bestMove = validMoves[0];
        const placement = getPlacement(bestMove.d, openEnds);
        let side: 'left' | 'right' = 'left';
        if (placement === 'right') side = 'right';
        if (placement === 'both') side = 'left';
        return { index: bestMove.i, side };
    }

    // --- Hard & Grand Master Logic ---

    // 1. Analyze Board & History (Counting & Blocking)
    const opponentWeaknesses = analyzeOpponentWeaknesses(gameState);

    // 2. Score each move
    const scoredMoves = validMoves.map(move => {
        let score = 0;
        const [a, b] = move.d;
        const isDouble = a === b;
        const pipValue = a + b;

        // Base Score: Pip Value (Heavier is better to shed points)
        score += pipValue;

        // Bonus: Play Doubles (Risk reduction)
        if (isDouble) score += 10;

        // Determine resulting open ends
        const placement = getPlacement(move.d, openEnds);
        // If 'both', we need to evaluate both sides. For simplicity, pick the best side.
        let bestSide: 'left' | 'right' = 'left';
        let bestSideScore = -Infinity;

        const sides: ('left' | 'right')[] = placement === 'both' ? ['left', 'right'] : [placement === 'right' ? 'right' : 'left'];

        sides.forEach(side => {
            let currentSideScore = 0;

            // Calculate new open ends after this move
            let newLeft = openEnds.left;
            let newRight = openEnds.right;

            if (gameState.board.length === 0) {
                newLeft = a; newRight = b;
            } else {
                if (side === 'left') {
                    newLeft = (openEnds.left === a) ? b : a;
                } else {
                    newRight = (openEnds.right === a) ? b : a;
                }
            }

            // HARD: Blocking Logic
            // Check if the new open ends match opponent weaknesses
            // We care about the NEXT player (opponent).
            const nextPlayerIndex = (gameState.currentPlayerIndex + 1) % gameState.players.length;
            const currentPlayerIndex = gameState.currentPlayerIndex;
            const currentPlayer = gameState.players[currentPlayerIndex];
            const nextPlayer = gameState.players[nextPlayerIndex];
            
            // In 2v2 mode, check if next player is teammate or opponent
            const is2v2 = gameState.gameMode === '2v2';
            const isNextPlayerTeammate = is2v2 && currentPlayer.team === nextPlayer.team;
            
            if (!isNextPlayerTeammate) {
                // Only block opponents, not teammates
                const nextPlayerWeaknesses = opponentWeaknesses[nextPlayerIndex] || new Set();

                if (nextPlayerWeaknesses.has(newLeft)) currentSideScore += 20; // Blocked left
                if (nextPlayerWeaknesses.has(newRight)) currentSideScore += 20; // Blocked right
            } else {
                // Help teammate: Leave good options for them
                // Check if teammate might have tiles matching these ends
                // Give bonus for leaving ends that are common (more likely teammate has them)
                const commonEnds = [0, 1, 2, 3, 4, 5, 6];
                const endFrequency = commonEnds.reduce((acc, end) => {
                    acc[end] = gameState.board.filter(d => d[0] === end || d[1] === end).length;
                    return acc;
                }, {} as Record<number, number>);
                
                // Bonus for leaving ends that are less common (teammate more likely to have)
                const leftFrequency = endFrequency[newLeft] || 0;
                const rightFrequency = endFrequency[newRight] || 0;
                currentSideScore += (7 - leftFrequency) * 2; // Less common = better for teammate
                currentSideScore += (7 - rightFrequency) * 2;
            }

            // GM: Lookahead / Chain Analysis
            if (difficulty === 'Grand Master') {
                // "Anticipating 5 moves ahead"
                // We simulate: Can I play again on these new ends?
                // Do I have tiles that match newLeft or newRight?
                const myMatchingTiles = hand.filter((d, i) => i !== move.i && (d[0] === newLeft || d[1] === newLeft || d[0] === newRight || d[1] === newRight));
                currentSideScore += myMatchingTiles.length * 5; // Connectivity bonus

                // Deep Lookahead (Simplified 1-ply max-min for performance)
                // Estimate opponent's ability to play.
                // If we block them, score is high.
                
                // In 2v2, also consider teammate's potential moves
                if (is2v2 && isNextPlayerTeammate) {
                    // Give bonus if this move sets up teammate for good plays
                    // (Simplified: prefer moves that leave common numbers)
                    const commonNumbers = [0, 1, 2, 3, 4, 5, 6];
                    const isCommonLeft = commonNumbers.includes(newLeft);
                    const isCommonRight = commonNumbers.includes(newRight);
                    if (isCommonLeft || isCommonRight) {
                        currentSideScore += 10; // Helpful for teammate
                    }
                }
            }

            if (currentSideScore > bestSideScore) {
                bestSideScore = currentSideScore;
                bestSide = side;
            }
        });

        return { ...move, side: bestSide, score: score + bestSideScore };
    });

    // Sort by Score Descending
    scoredMoves.sort((a, b) => b.score - a.score);

    const bestMove = scoredMoves[0];
    return { index: bestMove.i, side: bestMove.side };
};

// Helper: Analyze passes to find missing suits (only for opponents, not teammates)
const analyzeOpponentWeaknesses = (gameState: GameState): Record<number, Set<number>> => {
    const weaknesses: Record<number, Set<number>> = {};
    const currentPlayerIndex = gameState.currentPlayerIndex;
    const currentPlayer = gameState.players[currentPlayerIndex];
    const is2v2 = gameState.gameMode === '2v2';

    // Scan log for "passed" events isn't enough, we need the state history.
    // But we don't have full history here.
    // Approximation: We can track consecutive passes in the current state, 
    // but for a robust AI, we'd need to store "known missing suits" in the player state.
    // Since we can't easily change the Player type right now without breaking things,
    // we'll infer from the current board state if we had a history.
    // LIMITATION: Without history, we can't know what was open when they passed previously.
    // FIX: We will assume the AI remembers. But `getBestMove` is stateless.
    // WORKAROUND: We will look at the `log` strings if they contain enough info.
    // "Player X passed" -> Look at what the board ends were? We don't have that snapshot.

    // Alternative: Just check if they passed THIS round (consecutivePasses > 0).
    // If consecutivePasses > 0, the previous player passed.
    // Actually, consecutivePasses increments on pass.
    // If currentPlayer is i, and consecutivePasses=1, then (i-1) passed.
    // The open ends NOW are the ones they couldn't play on.

    if (gameState.consecutivePasses > 0) {
        // The player before me (or before them) passed.
        // Actually, consecutivePasses increments on pass.
        // If currentPlayer is i, and consecutivePasses=1, then (i-1) passed.
        // The open ends NOW are the ones they couldn't play on.

        let passerIndex = (gameState.currentPlayerIndex - 1 + gameState.players.length) % gameState.players.length;
        // We can go back `consecutivePasses` times.
        for (let k = 1; k <= gameState.consecutivePasses; k++) {
            const passer = gameState.players[passerIndex];
            // In 2v2 mode, only track weaknesses for opponents, not teammates
            const isTeammate = is2v2 && currentPlayer.team === passer.team;
            
            if (!isTeammate) {
                // Only track opponent weaknesses
                if (!weaknesses[passerIndex]) weaknesses[passerIndex] = new Set();
                weaknesses[passerIndex].add(gameState.openEnds.left);
                weaknesses[passerIndex].add(gameState.openEnds.right);
            }

            passerIndex = (passerIndex - 1 + gameState.players.length) % gameState.players.length;
        }
    }

    return weaknesses;
};
