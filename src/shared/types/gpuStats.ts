/** A live reading of the graphics card, for the chat screen's gauge. */
export interface GpuStats {
  name: string;
  vramUsedBytes: number;
  vramTotalBytes: number;
  /** How busy the card is right now, 0-100; null when the driver does not report it. */
  loadPercent: number | null;
}

/** What this app's own helpers are holding on the card. */
export interface GpuComponents {
  /** Every model Ollama has loaded (the chat model, the memory model). */
  models: { name: string; bytes: number; onCardBytes: number }[];
  /** The Chatterbox voice server, or null when it is not running on this machine. The byte counts are null
   * where they cannot be read (anything but Windows). */
  voice: { onCardBytes: number | null; heldBytes: number | null } | null;
}
