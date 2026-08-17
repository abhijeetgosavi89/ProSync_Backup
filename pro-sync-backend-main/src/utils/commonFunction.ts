
/**
 * Curated palette of 40+ distinguishable colors that work well on dark backgrounds
 * These colors are vibrant, unique, and have good contrast
 */
const EMPLOYEE_COLOR_PALETTE = [
    '#FF6B6B', '#4ECDC4', '#45B7D1', '#96CEB4', '#FFEAA7',
    '#DDA0DD', '#98D8C8', '#F7DC6F', '#BB8FCE', '#85C1E9',
    '#F8B500', '#00CED1', '#FF69B4', '#32CD32', '#FF8C00',
    '#BA55D3', '#20B2AA', '#FF6347', '#4682B4', '#9ACD32',
    '#E74C3C', '#3498DB', '#2ECC71', '#9B59B6', '#F39C12',
    '#1ABC9C', '#E91E63', '#00BCD4', '#8BC34A', '#FF5722',
    '#673AB7', '#009688', '#CDDC39', '#795548', '#607D8B',
    '#FF4081', '#536DFE', '#00E676', '#FFD740', '#FF6E40',
    '#7C4DFF', '#64FFDA', '#B388FF', '#69F0AE', '#FFAB40'
];

let colorIndex = 0;

/**
 * Generate a unique color for an employee
 * Uses a curated palette first, then generates random colors
 * Colors are checked to avoid being too light or too dark
 */
export const generateColor = (): string => {
    // First try to use palette colors (they're guaranteed to be good)
    if (colorIndex < EMPLOYEE_COLOR_PALETTE.length) {
        return EMPLOYEE_COLOR_PALETTE[colorIndex++];
    }

    // If palette exhausted, generate random but ensure good luminance
    let color: string;
    do {
        const letters = '0123456789ABCDEF';
        color = '#';
        for (let i = 0; i < 6; i++) {
            color += letters[Math.floor(Math.random() * 16)];
        }
    } while (isTooLight(color) || isTooDark(color));

    return color;
}

/**
 * Reset color index (useful for testing)
 */
export const resetColorIndex = (): void => {
    colorIndex = 0;
}

// Helper function to check if color is too light (white-ish)
const isTooLight = (hex: string): boolean => {
    const r = parseInt(hex.substr(1, 2), 16);
    const g = parseInt(hex.substr(3, 2), 16);
    const b = parseInt(hex.substr(5, 2), 16);

    // Calculate luminance (0-255)
    const luminance = (0.299 * r + 0.587 * g + 0.114 * b);

    // Too light if luminance > 200 (adjust threshold as needed)
    return luminance > 200;
}

// Helper function to check if color is too dark (black-ish)
const isTooDark = (hex: string): boolean => {
    const r = parseInt(hex.substr(1, 2), 16);
    const g = parseInt(hex.substr(3, 2), 16);
    const b = parseInt(hex.substr(5, 2), 16);

    // Calculate luminance (0-255)
    const luminance = (0.299 * r + 0.587 * g + 0.114 * b);

    // Too dark if luminance < 50 (adjust threshold as needed)
    return luminance < 50;
}

export const generateInitials = (firstName: string, middleName: string, lastName: string): string => {
    const initials = `${firstName[0].toUpperCase()}${middleName[0].toUpperCase()}${lastName[0].toUpperCase()}`;
    return initials;
}
