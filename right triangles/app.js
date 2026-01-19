// Main application logic

const audioPlayer = new AudioPlayer();
const geometry = new GeometryModel();

// Current problem state
let currentProblem = {
    startColorIndex: -1,
    targetColorIndex: -1,
    selectedNote: null,
    solved: false  // Track if current problem has been solved correctly
};

// Song and note bank state
let noteBank = {
    songs: {
        twinkle: {
            name: 'Twinkle Twinkle Little Star',
            notes: ['C', 'C', 'G', 'G', 'A', 'A', 'G', 'F', 'F', 'E', 'E', 'D', 'D', 'C', 'G', 'G', 'F', 'F', 'E', 'E', 'D', 'G', 'G', 'F', 'F', 'E', 'E', 'D', 'C', 'C', 'G', 'G', 'A', 'A', 'G', 'F', 'F', 'E', 'E', 'D', 'D', 'C']
        }
    },
    currentSong: 'twinkle',
    collectedNotes: [] // Array of note indices (positions in the song sequence)
};

// Student drawing state - support multiple independent triangles
let drawingState = {
    triangles: []  // Array of triangle objects, each with: {points: [{x,y}], complete: bool, sides: [{start, end, length}]}
};

let currentTriangleIndex = -1; // Index of the triangle currently being drawn

// Preview state for drag-to-draw
let previewState = {
    startPoint: null,  // The point we're dragging from
    endPoint: null     // The current mouse position (for preview line)
};

// Color display styles
const COLOR_STYLES = {
    'Red': { bg: '#dc3545', text: 'white' },
    'Orange': { bg: '#fd7e14', text: 'white' },
    'Yellow': { bg: '#ffc107', text: 'black' },
    'Green': { bg: '#28a745', text: 'white' },
    'Blue': { bg: '#007bff', text: 'white' },
    'Purple': { bg: '#6f42c1', text: 'white' },
    'Pink': { bg: '#e83e8c', text: 'white' }
};

// Initialize canvas and rendering
const canvas = document.getElementById('geometry-canvas');
const ctx = canvas.getContext('2d');

// Scale canvas for high-DPI displays (fixes pixelation on Retina screens)
function setupHighDPICanvas() {
    const dpr = window.devicePixelRatio || 1;
    
    // Get the display size (CSS pixels)
    const displayWidth = 1000;  // Canvas CSS width from HTML
    const displayHeight = 600; // Canvas CSS height from HTML
    
    // Set the actual size in memory (scaled by device pixel ratio)
    canvas.width = displayWidth * dpr;
    canvas.height = displayHeight * dpr;
    
    // Scale the drawing context so everything draws at the correct size
    // This makes all our drawing coordinates work in CSS pixels, not device pixels
    ctx.scale(dpr, dpr);
    
    // Ensure CSS size matches display size (in case it was changed)
    canvas.style.width = displayWidth + 'px';
    canvas.style.height = displayHeight + 'px';
}

// Setup high-DPI canvas when page loads
if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => {
        setupHighDPICanvas();
        // Initial render after setup
        generateNewProblem();
    });
} else {
    setupHighDPICanvas();
}

function generateNewProblem() {
    // Get current song and determine next note to collect
    const currentSong = noteBank.songs[noteBank.currentSong];
    
    // Get all collected note indices for current song
    const collectedIndices = noteBank.collectedNotes
        .filter(n => n.song === noteBank.currentSong)
        .map(n => n.index);
    
    // Find the next note position in the song that hasn't been collected yet
    let targetNoteIndex = null;
    let targetNote = null;
    for (let i = 0; i < currentSong.notes.length; i++) {
        if (!collectedIndices.includes(i)) {
            targetNoteIndex = i;
            targetNote = currentSong.notes[i];
            break;
        }
    }
    
    // If all notes are collected, use a random note from the song
    if (!targetNote && currentSong.notes.length > 0) {
        const randomIndex = Math.floor(Math.random() * currentSong.notes.length);
        targetNote = currentSong.notes[randomIndex];
        targetNoteIndex = randomIndex;
    }
    
    // Generate a problem that results in the target note
    let startIndex, targetIndex, validNote;
    let attempts = 0;
    const maxAttempts = 1000;
    
    if (targetNote) {
        const targetNoteIndex = NOTES.indexOf(targetNote);
        
        // Try to find a color combination that produces this note
        do {
            startIndex = Math.floor(Math.random() * COLORS.length);
            do {
                targetIndex = Math.floor(Math.random() * COLORS.length);
            } while (targetIndex === startIndex);
            
            validNote = geometry.findCorrectNote(startIndex, targetIndex);
            attempts++;
        } while (validNote !== targetNoteIndex && attempts < maxAttempts);
    }
    
    // If we couldn't find a combination for the target note, generate any valid problem
    if (!targetNote || (attempts >= maxAttempts && validNote !== NOTES.indexOf(targetNote))) {
        attempts = 0;
        do {
            startIndex = Math.floor(Math.random() * COLORS.length);
            do {
                targetIndex = Math.floor(Math.random() * COLORS.length);
            } while (targetIndex === startIndex);
            
            validNote = geometry.findCorrectNote(startIndex, targetIndex);
            attempts++;
        } while (validNote === -1 && attempts < maxAttempts);
        
        // If we still couldn't find a valid combination, use a default
        if (validNote === -1) {
            startIndex = 0;
            targetIndex = 3;
            validNote = geometry.findCorrectNote(startIndex, targetIndex);
        }
    }

    currentProblem.startColorIndex = startIndex;
    currentProblem.targetColorIndex = targetIndex;
    currentProblem.selectedNote = null;
    currentProblem.solved = false;  // Reset solved state for new problem

    // Keep grid at constant size - always use base spacing
    geometry.markerSpacing = geometry.baseMarkerSpacing;
    geometry.recalculatePositions();

    // Clear student drawing
    drawingState.triangles = [];
    currentTriangleIndex = -1;
    previewState.startPoint = null;
    previewState.endPoint = null;


    // Update UI
    updateColorDisplay();
    clearFeedback();
    clearCanvas();
    renderGeometry();
    clearNoteSelection();
    
    // Reset button appearance (gray, not ready)
    const nextProblemBtn = document.getElementById('new-problem-btn');
    nextProblemBtn.classList.remove('ready');
}

function getAllValidPoints() {
    const validPoints = [];
    
    // Add all note points (top boundary)
    NOTES.forEach((note, index) => {
        const pos = geometry.getNotePosition(index);
        validPoints.push({
            x: pos.x,
            y: pos.y,
            type: 'note',
            label: note,
            index: index
        });
    });
    
    // Add all left color points
    COLORS.forEach((color, index) => {
        const pos = geometry.getLeftColorPosition(index);
        validPoints.push({
            x: pos.x,
            y: pos.y,
            type: 'color',
            side: 'left',
            label: color,
            index: index
        });
    });
    
    // Add all right color points
    COLORS.forEach((color, index) => {
        const pos = geometry.getRightColorPosition(index);
        validPoints.push({
            x: pos.x,
            y: pos.y,
            type: 'color',
            side: 'right',
            label: color,
            index: index
        });
    });
    
    return validPoints;
}

function findNearestValidPoint(x, y) {
    const validPoints = getAllValidPoints();
    const tolerance = CANVAS_CONFIG.clickTolerance;
    let nearest = null;
    let minDistance = Infinity;
    
    validPoints.forEach(point => {
        const dx = point.x - x;
        const dy = point.y - y;
        const distance = Math.sqrt(dx * dx + dy * dy);
        
        if (distance < tolerance && distance < minDistance) {
            minDistance = distance;
            nearest = point;
        }
    });
    
    return nearest;
}

function distance(p1, p2) {
    return Math.sqrt((p2.x - p1.x) ** 2 + (p2.y - p1.y) ** 2);
}

function gcd(a, b) {
    // Greatest Common Divisor using Euclidean algorithm
    a = Math.abs(Math.round(a));
    b = Math.abs(Math.round(b));
    if (a === 0) return b;
    if (b === 0) return a;
    while (b !== 0) {
        const temp = b;
        b = a % b;
        a = temp;
    }
    return a;
}

function decimalToFraction(decimal) {
    // Round to 3 decimal places to avoid floating point issues
    decimal = Math.round(decimal * 1000) / 1000;
    
    // Check if it's a whole number
    if (Math.abs(decimal - Math.round(decimal)) < 0.001) {
        return Math.round(decimal).toString();
    }
    
    // Common fraction map
    const fractionMap = {
        '1/2': '½', '1/3': '⅓', '2/3': '⅔', '1/4': '¼', '3/4': '¾',
        '1/5': '⅕', '2/5': '⅖', '3/5': '⅗', '4/5': '⅘', '1/6': '⅙',
        '5/6': '⅚', '1/8': '⅛', '3/8': '⅜', '5/8': '⅝', '7/8': '⅞'
    };
    
    // Try to find a good fraction approximation (denominators 2-16)
    let bestNumerator = Math.round(decimal);
    let bestDenominator = 1;
    let bestError = Math.abs(decimal - bestNumerator);
    
    for (let den = 2; den <= 16; den++) {
        const num = Math.round(decimal * den);
        const error = Math.abs(decimal - (num / den));
        if (error < bestError) {
            bestError = error;
            bestNumerator = num;
            bestDenominator = den;
            if (error < 0.01) break; // Good enough match
        }
    }
    
    // Simplify the fraction
    const divisor = gcd(Math.abs(bestNumerator), Math.abs(bestDenominator));
    let numerator = Math.round(bestNumerator / divisor);
    let denominator = Math.round(bestDenominator / divisor);
    
    // Ensure denominator is positive
    if (denominator < 0) {
        numerator = -numerator;
        denominator = -denominator;
    }
    
    // Format output
    const absNum = Math.abs(numerator);
    const isNegative = numerator < 0;
    const sign = isNegative ? '-' : '';
    
    if (absNum >= denominator) {
        // Mixed number
        const wholePart = Math.floor(absNum / denominator);
        const remainder = absNum % denominator;
        
        if (remainder === 0) {
            return sign + wholePart.toString();
        }
        
        const fractionKey = `${remainder}/${denominator}`;
        const fractionChar = fractionMap[fractionKey];
        
        if (fractionChar) {
            return sign + wholePart + fractionChar;
        }
        return sign + wholePart + ' ' + remainder + '/' + denominator;
    } else {
        // Pure fraction
        const fractionKey = `${absNum}/${denominator}`;
        const fractionChar = fractionMap[fractionKey];
        
        if (fractionChar) {
            return sign + fractionChar;
        }
        return sign + absNum + '/' + denominator;
    }
}

function calculateAngle(p1, vertex, p2) {
    // Calculate angle at vertex formed by p1-vertex-p2
    const v1x = p1.x - vertex.x;
    const v1y = p1.y - vertex.y;
    const v2x = p2.x - vertex.x;
    const v2y = p2.y - vertex.y;
    
    const dot = v1x * v2x + v1y * v2y;
    const mag1 = Math.sqrt(v1x * v1x + v1y * v1y);
    const mag2 = Math.sqrt(v2x * v2x + v2y * v2y);
    
    if (mag1 === 0 || mag2 === 0) return 0;
    
    const cosAngle = dot / (mag1 * mag2);
    const clamped = Math.max(-1, Math.min(1, cosAngle)); // Clamp to avoid NaN
    const angleRad = Math.acos(clamped);
    const angleDeg = angleRad * (180 / Math.PI);
    
    return angleDeg;
}

function calculateSideLengths(points) {
    const sides = [];
    for (let i = 0; i < points.length; i++) {
        const nextIndex = (i + 1) % points.length;
        const len = distance(points[i], points[nextIndex]);
        sides.push({
            start: points[i],
            end: points[nextIndex],
            length: len
        });
    }
    return sides;
}

function calculateAngles(points) {
    const angles = [];
    for (let i = 0; i < points.length; i++) {
        const prevIndex = (i - 1 + points.length) % points.length;
        const nextIndex = (i + 1) % points.length;
        const angle = calculateAngle(points[prevIndex], points[i], points[nextIndex]);
        angles.push({
            vertexIndex: i,  // Store index instead of reference
            vertex: points[i],  // Keep for compatibility
            angle: angle
        });
    }
    return angles;
}

function getCurrentTriangle() {
    if (currentTriangleIndex >= 0 && currentTriangleIndex < drawingState.triangles.length) {
        return drawingState.triangles[currentTriangleIndex];
    }
    return null;
}

function removePointFromCurrentTriangle(x, y) {
    const triangle = getCurrentTriangle();
    if (!triangle) return false;
    
    const pointIndex = triangle.points.findIndex(p => 
        Math.abs(p.x - x) < 1 && Math.abs(p.y - y) < 1
    );
    
    if (pointIndex !== -1) {
        triangle.points.splice(pointIndex, 1);
        triangle.complete = false;
        triangle.sides = [];
        if (triangle.points.length === 0) {
            // Remove empty triangle
            drawingState.triangles.splice(currentTriangleIndex, 1);
            currentTriangleIndex = -1;
        } else {
            // Recalculate sides if we have enough points
            if (triangle.points.length >= 2) {
                triangle.sides = calculateSideLengths(triangle.points);
                // Don't calculate angles until triangle is complete (3 points)
            }
        }
        return true;
    }
    return false;
}

function addPointToCurrentTriangle(x, y) {
    // Check if we need to start a new triangle
    const triangle = getCurrentTriangle();
    
    // If current triangle is complete, start a new one
    if (triangle && triangle.complete) {
        currentTriangleIndex = -1;
    }
    
    // Create new triangle if needed
    if (currentTriangleIndex === -1 || currentTriangleIndex >= drawingState.triangles.length) {
        drawingState.triangles.push({
            points: [],
            complete: false,
            sides: []
        });
        currentTriangleIndex = drawingState.triangles.length - 1;
    }
    
    const currentTriangle = drawingState.triangles[currentTriangleIndex];
    
    // Check if this point is already in the current triangle
    const pointExists = currentTriangle.points.some(p => 
        Math.abs(p.x - x) < 1 && Math.abs(p.y - y) < 1
    );
    
    if (pointExists) {
        return false;
    }
    
    // Check if this is a note point and play audio
    const validPoints = getAllValidPoints();
    const clickedPoint = validPoints.find(p => 
        Math.abs(p.x - x) < 1 && Math.abs(p.y - y) < 1
    );
    
    if (clickedPoint && clickedPoint.type === 'note') {
        // Play the note when clicked
        audioPlayer.playNote(clickedPoint.label);
    }
    
    // Add the point
    currentTriangle.points.push({ x, y });
    
    // If we have 2 points, automatically complete the triangle
    if (currentTriangle.points.length === 2) {
        // Determine which side each point is on
        // Check which point is on the left or right vertical axis
        let pointOnLeft = null;
        let pointOnRight = null;
        
        currentTriangle.points.forEach(point => {
            if (Math.abs(point.x - geometry.leftX) < 5) {
                pointOnLeft = point;
            } else if (Math.abs(point.x - geometry.rightX) < 5) {
                pointOnRight = point;
            }
        });
        
        // Add the third point based on which side has a point
        let thirdPoint;
        if (pointOnLeft) {
            // If there's a point on the left, use top-left corner
            thirdPoint = { x: geometry.leftX, y: geometry.topY };
        } else if (pointOnRight) {
            // If there's a point on the right, use top-right corner
            thirdPoint = { x: geometry.rightX, y: geometry.topY };
        } else {
            // If neither point is on an axis, determine based on which side the first point is closer to
            const firstPoint = currentTriangle.points[0];
            const distToLeft = Math.abs(firstPoint.x - geometry.leftX);
            const distToRight = Math.abs(firstPoint.x - geometry.rightX);
            
            if (distToLeft < distToRight) {
                thirdPoint = { x: geometry.leftX, y: geometry.topY };
            } else {
                thirdPoint = { x: geometry.rightX, y: geometry.topY };
            }
        }
        
        // Check if third point is already in triangle
        const thirdPointExists = currentTriangle.points.some(p => 
            Math.abs(p.x - thirdPoint.x) < 1 && Math.abs(p.y - thirdPoint.y) < 1
        );
        
        if (!thirdPointExists) {
            currentTriangle.points.push(thirdPoint);
        }
        
        // Triangle is now complete
        currentTriangle.complete = true;
        currentTriangle.sides = calculateSideLengths(currentTriangle.points);
        // Mark that a new triangle can be started
        currentTriangleIndex = -1;
    } else if (currentTriangle.points.length === 1) {
        // Just one point, no sides yet
        currentTriangle.sides = [];
    }
    
    return true;
}

function findPointInAnyTriangle(x, y) {
    for (let i = 0; i < drawingState.triangles.length; i++) {
        const triangle = drawingState.triangles[i];
        for (const point of triangle.points) {
            if (Math.abs(point.x - x) < 1 && Math.abs(point.y - y) < 1) {
                return { triangleIndex: i, point };
            }
        }
    }
    return null;
}

function redrawCanvas() {
    clearCanvas();
    renderGeometry();
    renderStudentDrawing();
    renderPreviewLine();
    renderHoverEffect();
}

function snapToGrid(x, y) {
    const gridSize = CANVAS_CONFIG.gridSize;
    return {
        x: Math.round(x / gridSize) * gridSize,
        y: Math.round(y / gridSize) * gridSize
    };
}

function updateColorDisplay() {
    const startColorElement = document.getElementById('start-color');
    const targetColorElement = document.getElementById('target-color');
    
    const startColor = COLORS[currentProblem.startColorIndex];
    const targetColor = COLORS[currentProblem.targetColorIndex];
    
    startColorElement.textContent = startColor;
    const startStyle = COLOR_STYLES[startColor];
    startColorElement.style.backgroundColor = startStyle.bg;
    startColorElement.style.color = startStyle.text;
    
    targetColorElement.textContent = targetColor;
    const targetStyle = COLOR_STYLES[targetColor];
    targetColorElement.style.backgroundColor = targetStyle.bg;
    targetColorElement.style.color = targetStyle.text;
}

function clearFeedback() {
    const feedback = document.getElementById('feedback');
    feedback.textContent = '';
    feedback.className = 'feedback empty';
}

function clearNoteSelection() {
    document.querySelectorAll('.note-btn').forEach(btn => {
        btn.classList.remove('selected');
    });
}

function renderGrid() {
    // Fill background white - use logical dimensions (not scaled buffer size)
    const rect = canvas.getBoundingClientRect();
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, rect.width, rect.height);
    
    // Draw grid lines only within the working area (between boundaries)
    ctx.strokeStyle = '#000000';
    ctx.lineWidth = 1;
    
    // Use marker spacing as 1 unit for the grid
    const gridUnit = geometry.markerSpacing;
    
    const startX = geometry.leftX;
    const endX = geometry.rightX;
    const startY = geometry.topY;
    const endY = geometry.bottomY;
    
    // Draw vertical grid lines (1 unit spacing)
    for (let x = startX; x <= endX; x += gridUnit) {
        ctx.beginPath();
        ctx.moveTo(x, startY);
        ctx.lineTo(x, endY);
        ctx.stroke();
    }
    
    // Draw horizontal grid lines (1 unit spacing)
    for (let y = startY; y <= endY; y += gridUnit) {
        ctx.beginPath();
        ctx.moveTo(startX, y);
        ctx.lineTo(endX, y);
        ctx.stroke();
    }
}

function renderGeometry() {
    // Draw grid first (background)
    renderGrid();
    
    // Draw top boundary (reflection line)
    ctx.strokeStyle = '#333';
    ctx.lineWidth = CANVAS_CONFIG.boundaryThickness;
    ctx.beginPath();
    ctx.moveTo(geometry.leftX, geometry.topY);
    ctx.lineTo(geometry.rightX, geometry.topY);
    ctx.stroke();
    
    // Draw notes on top boundary
    NOTES.forEach((note, index) => {
        const pos = geometry.getNotePosition(index);
        
        // Draw note marker
        ctx.fillStyle = '#333';
        ctx.beginPath();
        ctx.arc(pos.x, pos.y, 6, 0, 2 * Math.PI);
        ctx.fill();
        
        // Draw note label
        ctx.fillStyle = '#333';
        ctx.font = 'bold 16px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(note, pos.x, pos.y - CANVAS_CONFIG.noteLabelOffset);
    });
    
    // Draw left boundary markers
    COLORS.forEach((color, index) => {
        const pos = geometry.getLeftColorPosition(index);
        const style = COLOR_STYLES[color];
        
        ctx.fillStyle = style.bg;
        ctx.beginPath();
        ctx.arc(pos.x, pos.y, CANVAS_CONFIG.markerSize / 2, 0, 2 * Math.PI);
        ctx.fill();
        
        // Border
        ctx.strokeStyle = '#333';
        ctx.lineWidth = 2;
        ctx.stroke();
        
        // Label
        ctx.fillStyle = '#333';
        ctx.font = '12px sans-serif';
        ctx.textAlign = 'right';
        ctx.fillText(color, pos.x - 10, pos.y + 4);
    });
    
    // Draw right boundary markers
    COLORS.forEach((color, index) => {
        const pos = geometry.getRightColorPosition(index);
        const style = COLOR_STYLES[color];
        
        ctx.fillStyle = style.bg;
        ctx.beginPath();
        ctx.arc(pos.x, pos.y, CANVAS_CONFIG.markerSize / 2, 0, 2 * Math.PI);
        ctx.fill();
        
        // Border
        ctx.strokeStyle = '#333';
        ctx.lineWidth = 2;
        ctx.stroke();
        
        // Label
        ctx.fillStyle = '#333';
        ctx.font = '12px sans-serif';
        ctx.textAlign = 'left';
        ctx.fillText(color, pos.x + 10, pos.y + 4);
    });
    
    // Draw vertical boundary lines (subtle)
    ctx.strokeStyle = '#ddd';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(geometry.leftX, geometry.topY);
    ctx.lineTo(geometry.leftX, geometry.bottomY);
    ctx.stroke();
    
    ctx.beginPath();
    ctx.moveTo(geometry.rightX, geometry.topY);
    ctx.lineTo(geometry.rightX, geometry.bottomY);
    ctx.stroke();
}

function clearCanvas() {
    // Clear the entire canvas using logical dimensions
    const rect = canvas.getBoundingClientRect();
    ctx.clearRect(0, 0, rect.width, rect.height);
}

function renderStudentDrawing() {
    // Draw all triangles
    drawingState.triangles.forEach((triangle, triangleIndex) => {
        // Fill completed triangles - only shade the one with vertical side
        if (triangle.complete && triangle.points.length === 3) {
            // Check if this triangle has a vertical side (x coordinates are the same)
            let hasVerticalSide = false;
            for (let i = 0; i < triangle.points.length; i++) {
                const nextIndex = (i + 1) % triangle.points.length;
                const p1 = triangle.points[i];
                const p2 = triangle.points[nextIndex];
                // Check if this side is vertical (within tolerance)
                // Also check if it's on the left or right axis
                if (Math.abs(p1.x - p2.x) < 1 && 
                    (Math.abs(p1.x - geometry.leftX) < 5 || Math.abs(p1.x - geometry.rightX) < 5)) {
                    hasVerticalSide = true;
                    break;
                }
            }
            
            // Only shade if we found a vertical side on the axis
            if (hasVerticalSide) {
                ctx.fillStyle = 'rgba(155, 89, 182, 0.3)'; // Semi-transparent purple
                ctx.beginPath();
                ctx.moveTo(triangle.points[0].x, triangle.points[0].y);
                ctx.lineTo(triangle.points[1].x, triangle.points[1].y);
                ctx.lineTo(triangle.points[2].x, triangle.points[2].y);
                ctx.closePath();
                ctx.fill();
            }
        }
        
        // Draw triangle edges
        ctx.strokeStyle = '#9b59b6';
        ctx.lineWidth = 2;
        
        if (triangle.complete) {
            ctx.setLineDash([]); // Solid line for complete triangles
        } else {
            ctx.setLineDash([5, 5]); // Dashed line for incomplete triangles
        }
        
        // Draw segments between consecutive points
        for (let i = 0; i < triangle.points.length; i++) {
            const nextIndex = (i + 1) % triangle.points.length;
            if (nextIndex > i || triangle.complete) {
                ctx.beginPath();
                ctx.moveTo(triangle.points[i].x, triangle.points[i].y);
                ctx.lineTo(triangle.points[nextIndex].x, triangle.points[nextIndex].y);
                ctx.stroke();
            }
        }
        
        // Draw side length labels for complete triangles
        if (triangle.complete && triangle.sides.length > 0) {
            triangle.sides.forEach((side, sideIndex) => {
                const midX = (side.start.x + side.end.x) / 2;
                const midY = (side.start.y + side.end.y) / 2;
                const gridUnit = geometry.markerSpacing; // Use marker spacing as 1 unit
                const lengthInUnits = side.length / gridUnit;
                
                // Draw label text - use fraction if not whole number
                ctx.font = 'bold 16px sans-serif';
                ctx.textAlign = 'center';
                
                const lengthText = decimalToFraction(lengthInUnits);
                
                // Measure text width and draw background
                const textWidth = ctx.measureText(lengthText).width;
                ctx.fillStyle = 'rgba(255, 255, 255, 0.9)';
                ctx.fillRect(midX - textWidth/2 - 6, midY - 12, textWidth + 12, 20);
                
                // Draw label text
                ctx.fillStyle = '#9b59b6';
                ctx.fillText(lengthText, midX, midY + 5);
            });
        }
        
        // Draw points
        triangle.points.forEach((point, pointIndex) => {
            ctx.fillStyle = '#9b59b6';
            ctx.beginPath();
            ctx.arc(point.x, point.y, 6, 0, 2 * Math.PI);
            ctx.fill();
            
            // Label point (only if not complete or it's the current triangle)
            if (!triangle.complete || triangleIndex === currentTriangleIndex) {
                ctx.fillStyle = '#9b59b6';
                ctx.font = 'bold 12px sans-serif';
                ctx.textAlign = 'center';
                ctx.fillText(`${pointIndex + 1}`, point.x, point.y - 10);
            }
        });
    });
    
    ctx.setLineDash([]); // Reset line style
}

function renderPreviewLine() {
    if (previewState.startPoint && previewState.endPoint) {
        ctx.strokeStyle = '#9b59b6';
        ctx.lineWidth = 2;
        ctx.setLineDash([8, 4]); // Different dash pattern for preview
        ctx.globalAlpha = 0.6;
        
        ctx.beginPath();
        ctx.moveTo(previewState.startPoint.x, previewState.startPoint.y);
        ctx.lineTo(previewState.endPoint.x, previewState.endPoint.y);
        ctx.stroke();
        
        ctx.setLineDash([]);
        ctx.globalAlpha = 1.0;
    }
}

function renderPath(startColorIndex, noteIndex, targetColorIndex) {
    clearCanvas();
    renderGeometry();
    
    // Draw student drawing (if any)
    renderStudentDrawing();
    
    // Draw preview line if dragging
    renderPreviewLine();
    
    // Draw hover effect if applicable
    renderHoverEffect();
    
    const path = geometry.getReflectedPath(startColorIndex, noteIndex, targetColorIndex);
    
    // Draw path segments
    ctx.strokeStyle = '#3498db';
    ctx.lineWidth = 3;
    ctx.setLineDash([]);
    
    // Segment 1: start to reflection point
    ctx.beginPath();
    ctx.moveTo(path.start.x, path.start.y);
    ctx.lineTo(path.reflectionPoint.x, path.reflectionPoint.y);
    ctx.stroke();
    
    // Segment 2: reflection point to target
    ctx.beginPath();
    ctx.moveTo(path.reflectionPoint.x, path.reflectionPoint.y);
    ctx.lineTo(path.target.x, path.target.y);
    ctx.stroke();
    
    // Highlight reflection point
    ctx.fillStyle = '#e74c3c';
    ctx.beginPath();
    ctx.arc(path.reflectionPoint.x, path.reflectionPoint.y, 8, 0, 2 * Math.PI);
    ctx.fill();
}

function addNoteToBank(note) {
    // Get the current song and its notes
    const currentSong = noteBank.songs[noteBank.currentSong];
    if (!currentSong) return;
    
    // Find the next uncollected note position in the song sequence
    for (let i = 0; i < currentSong.notes.length; i++) {
        // Check if this position is already collected
        const alreadyCollected = noteBank.collectedNotes.some(ci => 
            ci.song === noteBank.currentSong && ci.index === i
        );
        
        // If this position isn't collected and the note matches, collect it
        if (!alreadyCollected && currentSong.notes[i] === note) {
            noteBank.collectedNotes.push({
                song: noteBank.currentSong,
                index: i,
                note: note
            });
            updateNoteBankDisplay();
            return;
        }
    }
}

function updateNoteBankDisplay() {
    const display = document.getElementById('note-bank-display');
    const currentSong = noteBank.songs[noteBank.currentSong];
    
    // Get all collected note indices for current song, sorted by index
    const collectedIndices = noteBank.collectedNotes
        .filter(n => n.song === noteBank.currentSong)
        .map(n => n.index)
        .sort((a, b) => a - b);
    
    if (collectedIndices.length === 0) {
        display.innerHTML = '<p class="empty-message">Solve problems to collect notes!</p>';
        return;
    }
    
    // Display notes in the order they appear in the song
    display.innerHTML = collectedIndices.map(i => {
        const note = currentSong.notes[i];
        return `<span class="note-bank-item">${note}</span>`;
    }).join('');
}

function handleSongChange() {
    const select = document.getElementById('song-select');
    noteBank.currentSong = select.value;
    updateNoteBankDisplay();
}

function handleNoteSelection(note) {
    if (currentProblem.selectedNote !== null) {
        // Allow reselection
        currentProblem.selectedNote = note;
    } else {
        currentProblem.selectedNote = note;
    }
    
    const noteIndex = NOTES.indexOf(note);
    
    // Render the path
    renderPath(
        currentProblem.startColorIndex,
        noteIndex,
        currentProblem.targetColorIndex
    );
    
    // Validate and provide feedback
    const isValid = geometry.validateReflection(
        currentProblem.startColorIndex,
        noteIndex,
        currentProblem.targetColorIndex
    );
    
    const feedback = document.getElementById('feedback');
    const nextProblemBtn = document.getElementById('new-problem-btn');
    if (isValid) {
        feedback.textContent = 'Correct. The reflected path reaches the target color.';
        feedback.className = 'feedback correct';
        // Play audio only when correct
        audioPlayer.playNote(note);
        // Add note to bank
        addNoteToBank(note);
        // Mark problem as solved and enable button visually
        currentProblem.solved = true;
        nextProblemBtn.classList.add('ready');
    } else {
        feedback.textContent = 'Incorrect. The path does not reflect correctly.';
        feedback.className = 'feedback incorrect';
        // No audio for incorrect answers
        currentProblem.solved = false;
        nextProblemBtn.classList.remove('ready');
    }
}

// Track mouse position for hover effect
let mousePos = { x: -1, y: -1 };
let hoveredPoint = null;

canvas.addEventListener('mousemove', (e) => {
    const rect = canvas.getBoundingClientRect();
    mousePos.x = e.clientX - rect.left;
    mousePos.y = e.clientY - rect.top;
    
    hoveredPoint = findNearestValidPoint(mousePos.x, mousePos.y);
    
    // If dragging from a point, update preview line
    if (previewState.startPoint) {
        previewState.endPoint = { x: mousePos.x, y: mousePos.y };
        // If hovering over a valid point, snap to it
        if (hoveredPoint) {
            previewState.endPoint = { x: hoveredPoint.x, y: hoveredPoint.y };
        }
    }
    
    // Redraw to show hover effect and preview line
    if (currentProblem.selectedNote !== null) {
        const noteIndex = NOTES.indexOf(currentProblem.selectedNote);
        renderPath(
            currentProblem.startColorIndex,
            noteIndex,
            currentProblem.targetColorIndex
        );
    } else {
        redrawCanvas();
    }
});

canvas.addEventListener('mouseleave', () => {
    mousePos = { x: -1, y: -1 };
    hoveredPoint = null;
    // Clear preview when leaving canvas
    if (previewState.startPoint) {
        previewState.startPoint = null;
        previewState.endPoint = null;
    }
    // Redraw without hover/preview
    if (currentProblem.selectedNote !== null) {
        const noteIndex = NOTES.indexOf(currentProblem.selectedNote);
        renderPath(
            currentProblem.startColorIndex,
            noteIndex,
            currentProblem.targetColorIndex
        );
    } else {
        clearCanvas();
        renderGeometry();
        renderStudentDrawing();
    }
});

function renderHoverEffect() {
    if (hoveredPoint) {
        // Draw hover indicator
        ctx.strokeStyle = '#9b59b6';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(hoveredPoint.x, hoveredPoint.y, 12, 0, 2 * Math.PI);
        ctx.stroke();
    }
}

// Canvas mouse handlers for drawing with drag preview
let isMouseDown = false;
let mouseDownPoint = null;

canvas.addEventListener('mousedown', (e) => {
    const rect = canvas.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    
    // Find nearest valid point (notes or colors)
    const validPoint = findNearestValidPoint(x, y);
    
    if (validPoint) {
        isMouseDown = true;
        mouseDownPoint = validPoint;
        
        // Check if we're already previewing from this exact point
        const isPreviewFromThisPoint = previewState.startPoint && 
            Math.abs(previewState.startPoint.x - validPoint.x) < 1 && 
            Math.abs(previewState.startPoint.y - validPoint.y) < 1;
        
        if (isPreviewFromThisPoint) {
            // If clicking on the same point we're previewing from, remove it and cancel preview
            removePointFromCurrentTriangle(validPoint.x, validPoint.y);
            previewState.startPoint = null;
            previewState.endPoint = null;
            redrawCanvas();
        } else {
            // Check if this point is in the current triangle being drawn
            const triangle = getCurrentTriangle();
            const pointInCurrentTriangle = triangle && triangle.points.some(p => 
                Math.abs(p.x - validPoint.x) < 1 && Math.abs(p.y - validPoint.y) < 1
            );
            
            if (!pointInCurrentTriangle && (!triangle || !triangle.complete)) {
                // Add the point to current triangle and start preview drag from it
                addPointToCurrentTriangle(validPoint.x, validPoint.y);
                previewState.startPoint = { x: validPoint.x, y: validPoint.y };
                previewState.endPoint = { x: validPoint.x, y: validPoint.y };
                redrawCanvas();
            } else if (triangle && !triangle.complete) {
                // Triangle exists but not complete, start preview from last point
                const lastPoint = triangle.points[triangle.points.length - 1];
                previewState.startPoint = { x: lastPoint.x, y: lastPoint.y };
                previewState.endPoint = { x: validPoint.x, y: validPoint.y };
                redrawCanvas();
            }
        }
    }
});

canvas.addEventListener('mouseup', (e) => {
    if (!isMouseDown || !mouseDownPoint) {
        isMouseDown = false;
        mouseDownPoint = null;
        return;
    }
    
    const rect = canvas.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    
    // Find nearest valid point at release
    const validPoint = findNearestValidPoint(x, y);
    
    if (validPoint && previewState.startPoint) {
        // Check if releasing on a different point
        const isDifferentPoint = Math.abs(validPoint.x - previewState.startPoint.x) > 1 || 
                                  Math.abs(validPoint.y - previewState.startPoint.y) > 1;
        
        if (isDifferentPoint) {
            // Add the end point (start point should already be added)
            const triangle = getCurrentTriangle();
            const pointAlreadyAdded = triangle && triangle.points.some(p => 
                Math.abs(p.x - validPoint.x) < 1 && Math.abs(p.y - validPoint.y) < 1
            );
            
            if (!pointAlreadyAdded) {
                addPointToCurrentTriangle(validPoint.x, validPoint.y);
            }
        }
    }
    
    // Clear preview state
    previewState.startPoint = null;
    previewState.endPoint = null;
    isMouseDown = false;
    mouseDownPoint = null;
    
    // Redraw without preview
    if (currentProblem.selectedNote !== null) {
        const noteIndex = NOTES.indexOf(currentProblem.selectedNote);
        renderPath(
            currentProblem.startColorIndex,
            noteIndex,
            currentProblem.targetColorIndex
        );
    } else {
        redrawCanvas();
    }
});

// Event listeners
document.querySelectorAll('.note-btn').forEach(btn => {
    btn.addEventListener('click', () => {
        const note = btn.getAttribute('data-note');
        
        // Clear previous selection
        document.querySelectorAll('.note-btn').forEach(b => {
            b.classList.remove('selected');
        });
        
        // Mark this button as selected
        btn.classList.add('selected');
        
        handleNoteSelection(note);
    });
});

document.getElementById('new-problem-btn').addEventListener('click', () => {
    const feedback = document.getElementById('feedback');
    
    // Check if current problem has been solved
    if (!currentProblem.solved) {
        feedback.textContent = 'Please solve the current problem correctly before moving to the next one.';
        feedback.className = 'feedback incorrect';
        
        // Clear the message after 3 seconds
        setTimeout(() => {
            // Only clear if no other feedback is set (check if it's still our message)
            if (feedback.textContent === 'Please solve the current problem correctly before moving to the next one.') {
                feedback.textContent = '';
                feedback.className = 'feedback empty';
            }
        }, 3000);
        return;
    }
    
    // Problem is solved, proceed to generate new problem
    generateNewProblem();
});

document.getElementById('song-select').addEventListener('change', handleSongChange);

// Initialize note bank display
updateNoteBankDisplay();

document.getElementById('clear-drawing-btn').addEventListener('click', () => {
    drawingState.triangles = [];
    currentTriangleIndex = -1;
    previewState.startPoint = null;
    previewState.endPoint = null;
    clearCanvas();
    renderGeometry();
    // Redraw path if note was selected
    if (currentProblem.selectedNote !== null) {
        const noteIndex = NOTES.indexOf(currentProblem.selectedNote);
        renderPath(
            currentProblem.startColorIndex,
            noteIndex,
            currentProblem.targetColorIndex
        );
    }
});

// Initialize
generateNewProblem();

