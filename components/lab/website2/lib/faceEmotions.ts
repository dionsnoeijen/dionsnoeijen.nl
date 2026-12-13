// @ts-nocheck
/**
 * Robot face emotion patterns for 16x16 pixel display
 * 1 = pixel on, 0 = pixel off
 */

export type Emotion = 'neutral' | 'happy' | 'sad' | 'angry' | 'surprised' | 'sleepy'

// Helper to create empty 16x16 grid
const empty = (): number[][] =>
  Array(16).fill(null).map(() => Array(16).fill(0))

// Helper to draw a pattern onto a grid
const drawPattern = (
  grid: number[][],
  pattern: number[][],
  offsetX: number,
  offsetY: number
): void => {
  for (let y = 0; y < pattern.length; y++) {
    for (let x = 0; x < pattern[y].length; x++) {
      const gx = offsetX + x
      const gy = offsetY + y
      if (gx >= 0 && gx < 16 && gy >= 0 && gy < 16) {
        grid[gy][gx] = pattern[y][x]
      }
    }
  }
}

// Eye patterns (4x4)
const eyePatterns = {
  round: [
    [0, 1, 1, 0],
    [1, 1, 1, 1],
    [1, 1, 1, 1],
    [0, 1, 1, 0],
  ],
  happy: [
    [0, 0, 0, 0],
    [1, 1, 1, 1],
    [0, 1, 1, 0],
    [0, 0, 0, 0],
  ],
  sad: [
    [0, 1, 1, 0],
    [1, 0, 0, 1],
    [1, 1, 1, 1],
    [0, 1, 1, 0],
  ],
  angry: [
    [1, 0, 0, 0],
    [0, 1, 1, 0],
    [1, 1, 1, 1],
    [0, 1, 1, 0],
  ],
  angryMirror: [
    [0, 0, 0, 1],
    [0, 1, 1, 0],
    [1, 1, 1, 1],
    [0, 1, 1, 0],
  ],
  surprised: [
    [0, 1, 1, 0],
    [1, 0, 0, 1],
    [1, 0, 0, 1],
    [0, 1, 1, 0],
  ],
  closed: [
    [0, 0, 0, 0],
    [0, 0, 0, 0],
    [1, 1, 1, 1],
    [0, 0, 0, 0],
  ],
  sleepy: [
    [0, 0, 0, 0],
    [1, 1, 1, 1],
    [0, 1, 1, 0],
    [0, 0, 0, 0],
  ],
}

// Mouth patterns (8x3)
const mouthPatterns = {
  neutral: [
    [0, 0, 0, 0, 0, 0, 0, 0],
    [0, 1, 1, 1, 1, 1, 1, 0],
    [0, 0, 0, 0, 0, 0, 0, 0],
  ],
  happy: [
    [1, 0, 0, 0, 0, 0, 0, 1],
    [0, 1, 0, 0, 0, 0, 1, 0],
    [0, 0, 1, 1, 1, 1, 0, 0],
  ],
  sad: [
    [0, 0, 1, 1, 1, 1, 0, 0],
    [0, 1, 0, 0, 0, 0, 1, 0],
    [1, 0, 0, 0, 0, 0, 0, 1],
  ],
  angry: [
    [0, 0, 1, 1, 1, 1, 0, 0],
    [0, 1, 1, 1, 1, 1, 1, 0],
    [0, 0, 0, 0, 0, 0, 0, 0],
  ],
  surprised: [
    [0, 0, 1, 1, 1, 1, 0, 0],
    [0, 1, 0, 0, 0, 0, 1, 0],
    [0, 0, 1, 1, 1, 1, 0, 0],
  ],
  sleepy: [
    [0, 0, 0, 0, 0, 0, 0, 0],
    [0, 0, 1, 1, 1, 1, 0, 0],
    [0, 0, 0, 0, 0, 0, 0, 0],
  ],
}

/**
 * Create a face pattern for a given emotion
 */
export function createFacePattern(emotion: Emotion, eyesClosed: boolean = false): number[][] {
  const grid = empty()

  // Eye positions
  const leftEyeX = 2
  const rightEyeX = 10
  const eyeY = 3

  // Mouth position
  const mouthX = 4
  const mouthY = 11

  let leftEye: number[][]
  let rightEye: number[][]
  let mouth: number[][]

  if (eyesClosed) {
    leftEye = eyePatterns.closed
    rightEye = eyePatterns.closed
    mouth = mouthPatterns[emotion] || mouthPatterns.neutral
  } else {
    switch (emotion) {
      case 'happy':
        leftEye = eyePatterns.happy
        rightEye = eyePatterns.happy
        mouth = mouthPatterns.happy
        break
      case 'sad':
        leftEye = eyePatterns.sad
        rightEye = eyePatterns.sad
        mouth = mouthPatterns.sad
        break
      case 'angry':
        leftEye = eyePatterns.angry
        rightEye = eyePatterns.angryMirror
        mouth = mouthPatterns.angry
        break
      case 'surprised':
        leftEye = eyePatterns.surprised
        rightEye = eyePatterns.surprised
        mouth = mouthPatterns.surprised
        break
      case 'sleepy':
        leftEye = eyePatterns.sleepy
        rightEye = eyePatterns.sleepy
        mouth = mouthPatterns.sleepy
        break
      case 'neutral':
      default:
        leftEye = eyePatterns.round
        rightEye = eyePatterns.round
        mouth = mouthPatterns.neutral
        break
    }
  }

  // Draw eyes
  drawPattern(grid, leftEye, leftEyeX, eyeY)
  drawPattern(grid, rightEye, rightEyeX, eyeY)

  // Draw mouth
  drawPattern(grid, mouth, mouthX, mouthY)

  return grid
}

/**
 * Interpolate between two face patterns for smooth transitions
 */
export function interpolateFacePatterns(
  from: number[][],
  to: number[][],
  t: number
): number[][] {
  const result = empty()

  for (let y = 0; y < 16; y++) {
    for (let x = 0; x < 16; x++) {
      // Use smooth threshold for transition
      const fromVal = from[y][x]
      const toVal = to[y][x]
      result[y][x] = fromVal * (1 - t) + toVal * t
    }
  }

  return result
}

/**
 * Blink state machine
 */
export interface BlinkState {
  isBlinking: boolean
  blinkProgress: number
  nextBlinkTime: number
}

export function initBlinkState(): BlinkState {
  return {
    isBlinking: false,
    blinkProgress: 0,
    nextBlinkTime: 2 + Math.random() * 3, // 2-5 seconds
  }
}

export function updateBlinkState(
  state: BlinkState,
  time: number,
  deltaTime: number
): BlinkState {
  const newState = { ...state }

  if (state.isBlinking) {
    // Blink animation: 0 -> 1 -> 0 over ~0.15 seconds
    newState.blinkProgress += deltaTime * 12 // Speed of blink

    if (newState.blinkProgress >= 2) {
      // Blink complete
      newState.isBlinking = false
      newState.blinkProgress = 0
      newState.nextBlinkTime = time + 2 + Math.random() * 4 // 2-6 seconds
    }
  } else if (time >= state.nextBlinkTime) {
    // Start blinking
    newState.isBlinking = true
    newState.blinkProgress = 0
  }

  return newState
}

export function getBlinkClosed(state: BlinkState): boolean {
  // Eyes are closed when progress is between 0.4 and 1.6
  return state.blinkProgress > 0.4 && state.blinkProgress < 1.6
}
