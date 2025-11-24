import React from 'react';
import type { Domino } from '../game/types';
import { Tile } from './Tile';

interface HandProps {
    hand: Domino[];
    onPlayTile: (index: number) => void;
    isCurrentPlayer: boolean;
    validIndices?: number[];
}

export const Hand: React.FC<HandProps> = ({ hand, onPlayTile, isCurrentPlayer, validIndices = [] }) => {
    return (
        <div 
            className={`player-hand glass-panel ${isCurrentPlayer ? 'active' : ''}`}
            style={{
                overflowX: 'auto',
                overflowY: 'hidden',
                WebkitOverflowScrolling: 'touch',
                scrollbarWidth: 'thin',
                scrollbarColor: 'rgba(255, 255, 255, 0.3) transparent'
            }}
        >
            {hand.map((domino, index) => (
                <Tile
                    key={`${domino[0]}-${domino[1]}`}
                    domino={domino}
                    onClick={() => isCurrentPlayer && onPlayTile(index)}
                    disabled={!isCurrentPlayer}
                    className={validIndices.includes(index) ? 'playable-glow' : ''}
                />
            ))}
        </div>
    );
};
