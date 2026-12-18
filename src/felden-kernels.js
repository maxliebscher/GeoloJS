/**
 * Optional zero-dependency adapter for `feldenengine/wasm` heightfield kernels
 * (compatible with both the WASM SIMD128 backend and its pure-JS twin).
 */

/**
 * Create a terrain chunk heightfield/normal generator backed by any
 * `feldenengine/wasm`-compatible `{ generateHeightfield, computeHeightfieldNormals }`
 * kernel object.
 *
 * @param {object} kernels
 * @param {Function} kernels.generateHeightfield
 * @param {Function} kernels.computeHeightfieldNormals
 */
export function createHeightfieldKernelAdapter(kernels) {
  if (
    !kernels ||
    typeof kernels.generateHeightfield !== 'function' ||
    typeof kernels.computeHeightfieldNormals !== 'function'
  ) {
    throw new TypeError(
      'createHeightfieldKernelAdapter requires an object with generateHeightfield and computeHeightfieldNormals functions'
    )
  }

  return {
    /**
     * Generate height and normal Float32Arrays for a terrain chunk.
     *
     * @param {object} [options]
     * @param {number} [options.width=64]
     * @param {number} [options.height=64]
     * @param {number} [options.cellSize=1]
     * @returns {{ heights: Float32Array, normals: Float32Array, width: number, height: number }}
     */
    generateChunk(options = {}) {
      const width = options.width ?? 64
      const height = options.height ?? 64
      const cellSize = options.cellSize ?? 1

      if (!Number.isInteger(width) || width < 2 || !Number.isInteger(height) || height < 2) {
        throw new RangeError('width and height must be integers >= 2')
      }
      if (!Number.isFinite(cellSize) || cellSize <= 0) {
        throw new RangeError('cellSize must be a positive finite number')
      }

      const rawHeights = kernels.generateHeightfield({ ...options, width, height, cellSize })
      const heights =
        rawHeights instanceof Float32Array
          ? rawHeights
          : rawHeights?.heights instanceof Float32Array
            ? rawHeights.heights
            : new Float32Array(rawHeights?.heights ?? rawHeights)

      const rawNormals = kernels.computeHeightfieldNormals(heights, width, height, cellSize)
      const normals =
        rawNormals instanceof Float32Array
          ? rawNormals
          : rawNormals?.normals instanceof Float32Array
            ? rawNormals.normals
            : new Float32Array(rawNormals?.normals ?? rawNormals)

      return { heights, normals, width, height }
    }
  }
}
