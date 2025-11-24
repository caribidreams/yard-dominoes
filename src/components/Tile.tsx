import React from 'react';
import type { Domino } from '../game/types';

interface TileProps {
    domino: Domino;
    onClick?: () => void;
    size?: 'small' | 'normal' | 'large';
    orientation?: 'vertical' | 'horizontal';
    disabled?: boolean;
    className?: string;
}

const Dot = () => <div className="dot" />;

const Face = ({ value }: { value: number }) => {
    // Dot positions for 0-6
    const getDots = (v: number) => {
        // const dots = [];
        // Logic to position dots based on standard domino patterns
        // We can use a 3x3 grid concept
        // 1: center
        // 2: top-left, bottom-right
        // 3: top-left, center, bottom-right
        // 4: corners
        // 5: corners + center
        // 6: two rows of 3 (vertical) or 3 cols of 2

        // Simplified for CSS grid:
        // We'll return an array of boolean flags or just render divs with specific classes
        // For now, let's just render N dots and let CSS grid handle it if we set up the container right.
        // Actually, explicit positioning is often better for dominoes.

        // Let's use a flex/grid approach with specific templates for each number.
        return (
            <div className={`face face-${v}`}>
                {Array.from({ length: v }).map((_, i) => <Dot key={i} />)}
            </div>
        );
    };

    return getDots(value);
};

export const Tile: React.FC<TileProps> = ({ domino, onClick, orientation = 'vertical', disabled, className = '' }) => {
    const [top, bottom] = domino;

    return (
        <div
            className={`domino-tile ${orientation} ${disabled ? 'disabled' : ''} ${className}`}
            onClick={!disabled ? onClick : undefined}
        >
            <div className="domino-half">
                <Face value={top} />
            </div>
            <div className="domino-divider" />
            <div className="domino-half">
                <Face value={bottom} />
            </div>
        </div>
    );
};
