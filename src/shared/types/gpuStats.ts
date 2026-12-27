/** A live reading of the graphics card, for the chat screen's gauge. */
export interface GpuStats {
  name: string;
  vramUsedBytes: number;
  vramTotalBytes: number;
  /** How busy the card is right now, 0-100; null when the driver does not report it. */
  loadPercent: number | null;
}
