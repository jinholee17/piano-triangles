// Audio playback for piano notes

// Piano note frequencies (in Hz) - A4 through G4 (scientific pitch notation)
const NOTE_FREQUENCIES = {
    'A': 440.00,  // A4
    'B': 493.88,  // B4
    'C': 523.25,  // C5
    'D': 587.33,  // D5
    'E': 659.25,  // E5
    'F': 698.46,  // F5
    'G': 783.99   // G5
};

class AudioPlayer {
    constructor() {
        this.audioContext = null;
        this.initAudioContext();
    }

    initAudioContext() {
        try {
            this.audioContext = new (window.AudioContext || window.webkitAudioContext)();
        } catch (error) {
            console.warn('Web Audio API not supported:', error);
        }
    }

    playNote(note) {
        if (!this.audioContext) {
            this.initAudioContext();
        }

        if (!this.audioContext || !NOTE_FREQUENCIES[note]) {
            console.warn(`Cannot play note: ${note}`);
            return;
        }

        // If audio context is suspended (user interaction required), resume it
        if (this.audioContext.state === 'suspended') {
            this.audioContext.resume();
        }

        const frequency = NOTE_FREQUENCIES[note];
        const oscillator = this.audioContext.createOscillator();
        const gainNode = this.audioContext.createGain();

        oscillator.connect(gainNode);
        gainNode.connect(this.audioContext.destination);

        oscillator.frequency.value = frequency;
        oscillator.type = 'sine';

        // Envelope: quick attack, sustain, then fade out
        const now = this.audioContext.currentTime;
        gainNode.gain.setValueAtTime(0, now);
        gainNode.gain.linearRampToValueAtTime(0.3, now + 0.01); // Attack
        gainNode.gain.exponentialRampToValueAtTime(0.01, now + 0.5); // Release

        oscillator.start(now);
        oscillator.stop(now + 0.5);
    }
}

