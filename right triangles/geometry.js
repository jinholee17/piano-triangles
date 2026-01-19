// Geometry model and validation logic

const COLORS = ['Red', 'Orange', 'Yellow', 'Green', 'Blue', 'Purple', 'Pink'];
const NOTES = ['A', 'B', 'C', 'D', 'E', 'F', 'G'];

// Canvas dimensions and layout constants
const CANVAS_CONFIG = {
    width: 1000,
    height: 600,
    margin: 60,
    boundaryThickness: 4,
    markerSize: 20,
    noteLabelOffset: 15,
    gridSize: 60,  // Size of each grid square (one unit)
    clickTolerance: 15  // How close to click to a valid point
};

class GeometryModel {
    constructor() {
        // Base calculations - will be adjusted per problem
        this.topY = CANVAS_CONFIG.margin;
        this.bottomY = CANVAS_CONFIG.height - CANVAS_CONFIG.margin;
        
        // Base vertical space
        const verticalSpace = this.bottomY - this.topY;
        this.baseMarkerSpacing = verticalSpace / (COLORS.length + 1);
        
        // Initialize with base spacing
        this.markerSpacing = this.baseMarkerSpacing;
        this.recalculatePositions();
    }
    
    recalculatePositions() {
        // Set grid to be exactly 10 units wide and center it horizontally
        const gridWidth = 10 * this.markerSpacing;
        this.leftX = (CANVAS_CONFIG.width - gridWidth) / 2;
        this.rightX = this.leftX + gridWidth;
        
        // Calculate note spacing - we want 2 grid units from left to A and 2 from G to right
        const leftGap = 2 * this.markerSpacing;  // 2 units from left corner to A
        this.noteSpacing = this.markerSpacing; // 1 grid unit between notes
        this.firstNoteOffset = leftGap; // 2 units from left corner
    }
    
    // Adjust grid scale to make reflection intersection align perfectly with a note position
    adjustGridForPerfectAlignment(startColorIndex, targetColorIndex, targetNoteIndex) {
        // Use base vertical spacing (vertical positions don't change)
        const baseVerticalSpace = this.bottomY - this.topY;
        const baseMarkerYSpacing = baseVerticalSpace / (COLORS.length + 1);
        
        // Calculate start and target Y positions (these don't change with grid scale)
        const startY = this.topY + (startColorIndex + 1) * baseMarkerYSpacing;
        const targetY = this.topY + (targetColorIndex + 1) * baseMarkerYSpacing;
        const reflectedStartY = 2 * this.topY - startY;
        
        const dy = targetY - reflectedStartY;
        if (Math.abs(dy) < 0.001) {
            this.markerSpacing = this.baseMarkerSpacing;
            this.recalculatePositions();
            return;
        }
        
        // The ratio t is determined by Y positions (which don't change)
        const t = (this.topY - reflectedStartY) / dy;
        
        // With markerSpacing = s:
        // leftX = (CANVAS_CONFIG.width - 10*s) / 2
        // rightX = leftX + 10*s
        // dx = 10*s
        // intersectionX = leftX + t * dx = (width - 10*s)/2 + t * 10*s
        // intersectionX = width/2 + s*(10*t - 5)
        
        // We want intersectionX to equal the note position:
        // noteX = leftX + (2 + targetNoteIndex) * s
        // noteX = (width - 10*s)/2 + (2 + targetNoteIndex) * s
        // noteX = width/2 + s*((2 + targetNoteIndex) - 5)
        // noteX = width/2 + s*(targetNoteIndex - 3)
        
        // Setting them equal: width/2 + s*(10*t - 5) = width/2 + s*(targetNoteIndex - 3)
        // This gives: 10*t - 5 = targetNoteIndex - 3
        // So: t must equal (targetNoteIndex + 2) / 10
        
        // Since t is fixed by the Y positions, we can only adjust s if t matches.
        // But we can still find an s that minimizes the error or use an iterative approach.
        
        // Instead, let's solve: we want intersectionX(s) = noteX(s)
        // width/2 + s*(10*t - 5) = width/2 + s*(targetNoteIndex - 3)
        // This means: 10*t - 5 = targetNoteIndex - 3
        
        // Actually, since t is fixed, let's use an iterative approach to find the best s
        let bestSpacing = this.baseMarkerSpacing;
        let minError = Infinity;
        
        // Try different spacing values and find the one with smallest alignment error
        for (let testSpacing = this.baseMarkerSpacing * 0.7; testSpacing <= this.baseMarkerSpacing * 1.3; testSpacing += 0.5) {
            const testLeftX = (CANVAS_CONFIG.width - 10 * testSpacing) / 2;
            const testRightX = testLeftX + 10 * testSpacing;
            const testDx = testRightX - testLeftX;
            const testIntersectionX = testLeftX + t * testDx;
            const testNoteX = testLeftX + (2 + targetNoteIndex) * testSpacing;
            const error = Math.abs(testIntersectionX - testNoteX);
            
            if (error < minError) {
                minError = error;
                bestSpacing = testSpacing;
            }
        }
        
        // Use the best spacing if error is acceptable
        if (minError < 2) {
            this.markerSpacing = bestSpacing;
        } else {
            this.markerSpacing = this.baseMarkerSpacing;
        }
        
        this.recalculatePositions();
    }

    // Get position of a color marker on left boundary
    getLeftColorPosition(colorIndex) {
        // Use vertical spacing that maintains the same ratio even when grid scales
        // Colors are spaced based on vertical space, not grid units
        const verticalSpace = this.bottomY - this.topY;
        const verticalSpacing = verticalSpace / (COLORS.length + 1);
        const y = this.topY + (colorIndex + 1) * verticalSpacing;
        return { x: this.leftX, y };
    }

    // Get position of a color marker on right boundary
    getRightColorPosition(colorIndex) {
        // Use vertical spacing that maintains the same ratio even when grid scales
        const verticalSpace = this.bottomY - this.topY;
        const verticalSpacing = verticalSpace / (COLORS.length + 1);
        const y = this.topY + (colorIndex + 1) * verticalSpacing;
        return { x: this.rightX, y };
    }

    // Get position of a note on top boundary (aligned to grid)
    getNotePosition(noteIndex) {
        // Position notes with 2 grid units from left, then evenly spaced
        // Align to grid intersections: leftX + 2 units + noteIndex * spacing
        const x = this.leftX + 2 * this.markerSpacing + noteIndex * this.noteSpacing;
        return { x, y: this.topY };
    }

    // Calculate the correct note for a given color pair
    // Returns the note index, or -1 if none exists
    findCorrectNote(startColorIndex, targetColorIndex) {
        const start = this.getLeftColorPosition(startColorIndex);
        const target = this.getRightColorPosition(targetColorIndex);
        
        // Reflect start point across horizontal line at y = topY
        // Reflection: (x, y) -> (x, 2*topY - y)
        const reflectedStart = {
            x: start.x,
            y: 2 * this.topY - start.y
        };
        
        // Find where the line from reflectedStart to target intersects the top boundary
        // Line equation: parametric form
        const dx = target.x - reflectedStart.x;
        const dy = target.y - reflectedStart.y;
        
        // If dy is zero or very small, no valid intersection
        if (Math.abs(dy) < 0.001) {
            return -1;
        }
        
        // Find t such that y = topY
        // reflectedStart.y + t * dy = topY
        const t = (this.topY - reflectedStart.y) / dy;
        
        // Calculate intersection x
        const intersectionX = reflectedStart.x + t * dx;
        
        // Check if intersection is within the note range
        if (intersectionX < this.leftX || intersectionX > this.rightX) {
            return -1;
        }
        
        // Find the nearest note
        let bestNoteIndex = -1;
        let minDistance = Infinity;
        
        for (let i = 0; i < NOTES.length; i++) {
            const notePos = this.getNotePosition(i);
            const distance = Math.abs(notePos.x - intersectionX);
            if (distance < minDistance) {
                minDistance = distance;
                bestNoteIndex = i;
            }
        }
        
        return bestNoteIndex;
    }

    // Validate if a path satisfies reflection similarity
    // Path: startColor (left) -> note (top) -> targetColor (right)
    validateReflection(startColorIndex, noteIndex, targetColorIndex) {
        const start = this.getLeftColorPosition(startColorIndex);
        const reflectionPoint = this.getNotePosition(noteIndex);
        const target = this.getRightColorPosition(targetColorIndex);

        // Use the findCorrectNote method to check if this is the correct note
        const correctNote = this.findCorrectNote(startColorIndex, targetColorIndex);
        return correctNote === noteIndex;
    }

    // Calculate the reflected point (for rendering only, not for hints)
    // This is used to draw the path, but NOT to validate or suggest answers
    getReflectedPath(startColorIndex, noteIndex, targetColorIndex) {
        const start = this.getLeftColorPosition(startColorIndex);
        const reflectionPoint = this.getNotePosition(noteIndex);
        const target = this.getRightColorPosition(targetColorIndex);
        
        return {
            start,
            reflectionPoint,
            target
        };
    }
}

