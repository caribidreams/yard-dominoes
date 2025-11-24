import React, { useMemo } from 'react';
import type { Domino } from '../game/types';
import { Tile } from './Tile';

interface BoardProps {
    board: Domino[];
    pendingMove?: { index: number } | null;
    onSelectSide?: (side: 'left' | 'right') => void;
}

export const Board: React.FC<BoardProps> = ({ board, pendingMove, onSelectSide }) => {
    // Calculate positions for snaking layout
    // We assume a fixed container width or just center it.
    // For a responsive snake, we need to know the width.
    // Let's assume a "row" fits about 6-8 tiles.

    // Container ref to measure actual available space
    const containerRef = React.useRef<HTMLDivElement>(null);
    const [containerSize, setContainerSize] = React.useState({ width: 0, height: 0 });

    React.useEffect(() => {
        if (!containerRef.current) return;

        const resizeObserver = new ResizeObserver((entries) => {
            for (const entry of entries) {
                setContainerSize({
                    width: entry.contentRect.width,
                    height: entry.contentRect.height
                });
            }
        });

        resizeObserver.observe(containerRef.current);
        return () => resizeObserver.disconnect();
    }, []);

    const positions = useMemo(() => {
        // ... (existing positions logic remains the same, but use containerSize.width if needed for row wrapping)
        // Actually, row wrapping logic depends on window width or container width.
        // Let's use containerSize.width if available, else fallback to window.

        const calculatedPositions: { x: number; y: number; width: number; height: number; flip: boolean }[] = [];
        let direction = 1;

        // Smart Aspect Ratio Layout
        // We want the board's aspect ratio (width/height) to match the container's aspect ratio.
        // Let N be total tiles.
        // Let C be columns (tiles per row).
        // Let R be rows.
        // N = C * R  => R = N / C
        // Board Width ~ C * 120
        // Board Height ~ R * 120
        // Board Aspect = C / R = C / (N / C) = C^2 / N
        // Target Aspect = Container Width / Container Height
        // C^2 / N = Target Aspect => C = sqrt(N * Target Aspect)

        const widthToUse = containerSize.width || window.innerWidth;
        const heightToUse = containerSize.height || window.innerHeight;

        // Default to a reasonable aspect ratio if container size is 0 (initial render)
        const targetAspectRatio = (widthToUse && heightToUse) ? (widthToUse / heightToUse) : 1.77;

        // Calculate optimal tiles per row
        // Use mobile tile sizes when on mobile
        const isMobile = widthToUse < 768;
        const isDesktop = widthToUse >= 1024;

        // Tile dimensions based on device type
        // Reduced sizes for mobile to accommodate smaller screens
        const horizontalTileWidth = isMobile ? 60 : 120;
        const verticalTileWidth = isMobile ? 30 : 60;
        const verticalTileHeight = isMobile ? 60 : 120;
        const horizontalTileHeight = isMobile ? 30 : 60;
        const gap = isMobile ? 2 : 4;
        const tileSpacing = horizontalTileWidth + gap;
        const availableWidth = widthToUse * (isMobile ? 0.8 : 0.9); // Use 80% on mobile, 90% on desktop
        const maxPossibleTiles = Math.max(4, Math.floor(availableWidth / tileSpacing));

        // For desktop, be more aggressive about using width
        // Calculate optimal based on aspect ratio but favor wider layouts on desktop
        const optimalTilesPerRow = isDesktop
            ? Math.ceil(Math.sqrt(board.length * targetAspectRatio) * 1.2) // 20% more tiles on desktop
            : isMobile
                ? Math.max(3, Math.ceil(Math.sqrt(board.length * targetAspectRatio) * 0.8)) // Fewer tiles on mobile
                : Math.ceil(Math.sqrt(board.length * targetAspectRatio));

        // Use the optimal count, but don't exceed the physical width limit
        // On desktop, use more tiles per row (minimum 6-8), on mobile use 3-4
        const minTilesPerRow = isDesktop ? 6 : isMobile ? 3 : 4;
        const tilesPerRow = Math.min(maxPossibleTiles, Math.max(minTilesPerRow, optimalTilesPerRow));

        // Interface point (where the previous tile ended)
        let interfaceX = 0;
        let interfaceY = 0;

        let currentRowCount = 0;
        let turnState = 0; // 0: Horizontal, 1: Vertical 1, 2: Vertical 2
        let prevIsVertical = false;

        board.forEach((domino, index) => {
            const isDouble = domino[0] === domino[1];

            // Determine Orientation based on Branch Direction
            // If turnState > 0, we are in Vertical Branch (going down)
            // If turnState == 0, we are in Horizontal Branch (going left/right)

            const isVerticalBranch = turnState > 0;

            // Orientation logic: Double is always perpendicular to branch direction
            // Vertical Branch -> Double is Horizontal, Non-Double is Vertical
            // Horizontal Branch -> Double is Vertical, Non-Double is Horizontal

            let isVerticalOrientation = false;
            if (isVerticalBranch) {
                isVerticalOrientation = !isDouble;
            } else {
                isVerticalOrientation = isDouble;
            }

            // Use mobile tile sizes when on mobile
            const width = isVerticalOrientation ? verticalTileWidth : horizontalTileWidth;
            const height = isVerticalOrientation ? verticalTileHeight : horizontalTileHeight;

            let centerX = 0;
            let centerY = 0;

            // Determine if we need to visually flip the tile
            const flip = !isVerticalOrientation && direction === -1;

            // Calculate Position to connect Input face to Interface
            // Overlap values based on tile size (reduced for smaller mobile tiles)
            const overlapVertical = isMobile ? 15 : 30;
            const overlapHorizontal = isMobile ? 8 : 15;

            if (index === 0) {
                // First tile, place at origin (or relative to it)
                centerX = width / 2;
                centerY = 0;
            } else {
                if (isVerticalBranch) {
                    if (!prevIsVertical) {
                        // Just started vertical branch.
                        centerX = interfaceX;
                        centerY = interfaceY + height / 2 - overlapVertical; // Overlap slightly?
                    } else {
                        // Continuing Vertical branch.
                        centerX = interfaceX;
                        centerY = interfaceY + gap + height / 2;
                    }
                } else {
                    // Horizontal Branch
                    if (prevIsVertical) {
                        // Just finished vertical branch.
                        centerY = interfaceY + height / 2 - overlapVertical;
                        centerX = interfaceX + direction * (width / 2 - overlapHorizontal);
                    } else {
                        // Normal Horizontal
                        if (direction === 1) {
                            centerX = interfaceX + gap + width / 2;
                        } else {
                            centerX = interfaceX - gap - width / 2;
                        }
                        centerY = interfaceY;
                    }
                }
            }

            calculatedPositions.push({
                x: centerX,
                y: centerY,
                width,
                height,
                flip
            });

            // Update Interface for next tile (Output face)
            if (isVerticalBranch) {
                // Output is Bottom
                interfaceX = centerX;
                interfaceY = centerY + height / 2;
            } else {
                // Output is Side
                if (direction === 1) {
                    interfaceX = centerX + width / 2;
                } else {
                    interfaceX = centerX - width / 2;
                }
                interfaceY = centerY;
            }

            prevIsVertical = isVerticalBranch;

            // Update State
            if (turnState === 0) {
                currentRowCount++;
                if (currentRowCount >= tilesPerRow) {
                    turnState = 1;
                }
            } else if (turnState === 1) {
                turnState = 2;
            } else if (turnState === 2) {
                turnState = 0;
                direction *= -1;
                currentRowCount = 0;
            }
        });

        if (calculatedPositions.length === 0) return { positions: [], width: 0, height: 0, startX: 0, startY: 0, endX: 0, endY: 0 };

        // Calculate bounding box and center
        const minX = Math.min(...calculatedPositions.map(p => p.x - p.width / 2));
        const maxX = Math.max(...calculatedPositions.map(p => p.x + p.width / 2));
        const minY = Math.min(...calculatedPositions.map(p => p.y - p.height / 2));
        const maxY = Math.max(...calculatedPositions.map(p => p.y + p.height / 2));

        const centerX = (minX + maxX) / 2;
        const centerY = (minY + maxY) / 2;

        // Calculate bounding box dimensions
        const width = maxX - minX + 80; // Reduced padding
        const height = maxY - minY + 80; // Reduced padding

        const startPos = calculatedPositions[0];

        return {
            positions: calculatedPositions.map(p => ({
                ...p,
                x: p.x - centerX,
                y: p.y - centerY
            })),
            width,
            height,
            startX: (startPos.x - startPos.width / 2) - centerX - 40,
            startY: (startPos.y) - centerY,
            endX: interfaceX - centerX + (direction === 1 ? 40 : -40),
            endY: interfaceY - centerY
        };

    }, [board, containerSize.width]); // Re-calculate when container width changes

    const scale = useMemo(() => {
        if (positions.positions.length === 0 || containerSize.width === 0 || containerSize.height === 0) return 1;

        // Calculate the bounding box of the board content
        const contentWidth = positions.width;
        const contentHeight = positions.height;

        // Use actual container size with a safety margin
        // On mobile use 80%, on desktop use 95%
        const isDesktop = containerSize.width >= 1024;
        const isMobile = containerSize.width < 768;
        const widthMargin = isDesktop ? 0.95 : (isMobile ? 0.8 : 0.9);
        const heightMargin = isDesktop ? 0.95 : (isMobile ? 0.8 : 0.9);
        const availableWidth = containerSize.width * widthMargin;
        const availableHeight = containerSize.height * heightMargin;

        // Calculate scale to fit content within available space
        const scaleX = availableWidth / contentWidth;
        const scaleY = availableHeight / contentHeight;

        // Use the smaller scale to ensure it fits both dimensions
        // Cap at 1.0 to prevent upscaling small boards too much, but allow zooming out
        // Minimum scale to prevent it becoming microscopic
        return Math.min(1.0, Math.max(0.2, Math.min(scaleX, scaleY)));
    }, [positions.width, positions.height, containerSize]);

    return (
        <div ref={containerRef} className="game-board" style={{ overflow: 'hidden', position: 'relative', width: '100%', height: '100%' }}>
            {/* Container centered in the screen */}
            <div style={{
                position: 'absolute',
                left: '50%',
                top: '50%',
                width: 0,
                height: 0,
                overflow: 'visible',
                transform: `scale(${scale})`,
                transition: 'transform 0.5s ease'
            }}>
                {board.map((domino, index) => {
                    const pos = positions.positions[index];
                    // We need to know if it was forced vertical (corner)
                    // The position object has width/height.
                    // If width < height, it's vertical.
                    const isVertical = pos.width < pos.height;

                    // Flip domino values if needed (for reverse horizontal flow)
                    const displayDomino: Domino = pos.flip ? [domino[1], domino[0]] : domino;

                    return (
                        <div
                            key={index}
                            style={{
                                position: 'absolute',
                                left: pos.x,
                                top: pos.y,
                                width: pos.width,
                                height: pos.height,
                                transform: 'translate(-50%, -50%)', // Center the tile div on its coordinate
                                transition: 'all 0.5s ease',
                                animation: 'popInTile 0.5s cubic-bezier(0.175, 0.885, 0.32, 1.275) forwards'
                            }}
                        >
                            <Tile
                                domino={displayDomino}
                                orientation={isVertical ? 'vertical' : 'horizontal'}
                                disabled
                            />
                        </div>
                    );
                })}

                {/* Visual Indicators for Ambiguous Moves */}
                {pendingMove && onSelectSide && (
                    <>
                        {/* Left Indicator (Start of Chain) */}
                        <div
                            className="indicator"
                            style={{
                                position: 'absolute',
                                left: positions.startX,
                                top: positions.startY,
                                transform: 'translate(-50%, -50%)',
                                cursor: 'pointer',
                                zIndex: 100
                            }}
                            onClick={() => onSelectSide('left')}
                        >
                            <div className="indicator-pulse">Left</div>
                        </div>

                        {/* Right Indicator (End of Chain) */}
                        <div
                            className="indicator"
                            style={{
                                position: 'absolute',
                                left: positions.endX,
                                top: positions.endY,
                                transform: 'translate(-50%, -50%)',
                                cursor: 'pointer',
                                zIndex: 100
                            }}
                            onClick={() => onSelectSide('right')}
                        >
                            <div className="indicator-pulse">Right</div>
                        </div>
                    </>
                )}
            </div>
        </div>
    );
};
