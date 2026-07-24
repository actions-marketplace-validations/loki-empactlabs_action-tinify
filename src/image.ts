import {debug, info} from '@actions/core'
import {closeSync, openSync, readSync, statSync} from 'fs'
import tinify from 'tinify'
import {format} from 'bytes'
import {getCompressionSummary} from './image-utils'
import Exif, {Tag} from './exif'

/** Software Exif value used to maintain state */
const SOFTWARE_TAG = 'tinify.com'

/**
 * Detect animated WebP via the VP8X extended header. Tinify cannot decode
 * animated WebP and returns HTTP 400, failing the whole run — so skip them.
 * @see https://developers.google.com/speed/webp/docs/riff_container#extended_file_format
 */
function isAnimatedWebp(filename: string): boolean {
  const fd = openSync(filename, 'r')
  try {
    const header = Buffer.alloc(21)
    if (readSync(fd, header, 0, 21, 0) < 21) return false

    return (
      header.toString('ascii', 0, 4) === 'RIFF' &&
      header.toString('ascii', 8, 12) === 'WEBP' &&
      header.toString('ascii', 12, 16) === 'VP8X' &&
      // VP8X flags byte @20; animation is bit 0x02
      (header[20] & 0x02) !== 0
    )
  } finally {
    closeSync(fd)
  }
}

export default class Image {
  private readonly exif: Exif
  private readonly sizes: number[] = []

  constructor(private readonly filename: string) {
    this.exif = new Exif(filename)
  }

  async compress(): Promise<boolean> {
    info(`[${this.filename}] Checking Exif state`)

    if (SOFTWARE_TAG === (await this.exif.get([Tag.Software])).trim()) {
      info(`[${this.filename}] Skipping already compressed image`)
      return false
    }

    if (isAnimatedWebp(this.filename)) {
      info(`[${this.filename}] Skipping animated WebP (unsupported by Tinify)`)
      return false
    }

    this.setSize()

    info(`[${this.filename}] Compressing image`)
    const source = tinify.fromFile(this.filename)
    await source.toFile(this.filename)

    info(`[${this.filename}] Setting Exif state`)
    await this.exif.set([
      [Tag.Software, SOFTWARE_TAG],
      [Tag.XMPToolkit, '']
    ])

    this.setSize()

    return true
  }

  getFilename(): string {
    return this.filename
  }

  getCompressionSummary(): string {
    return getCompressionSummary(this.sizes)
  }

  private setSize(): void {
    const size = statSync(this.filename).size

    this.sizes.push(size)

    debug(`[${this.filename}] ${format(size)}`)
  }
}
