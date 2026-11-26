export interface BoardEntry {
  uid: string;
  name: string;
  score: number;
}

export interface Board {
  top: BoardEntry[];
  best: number;
  rank: number;
}

type Listener = () => void;

/**
 * Inert arcade backend matching the placeholder `arcade_backend.dart`
 * (`required = false` unless Firebase config is wired). Preserves the exact
 * interface for `LeaderboardPanel` and `MapsTitleCard`.
 */
export class ArcadeBackend {
  static readonly instance = new ArcadeBackend();
  static readonly topLimit = 10;

  required = false;
  busy = false;
  error: string | null = null;
  user: { uid: string; email?: string | null } | null = null;
  private listeners = new Set<Listener>();

  private constructor() {}

  static playerName(email: string): string {
    return email.split('@')[0] ?? email;
  }

  get name(): string | null {
    return this.user?.email ? ArcadeBackend.playerName(this.user.email) : null;
  }

  subscribe(fn: Listener): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  private notify(): void {
    for (const fn of this.listeners) fn();
  }

  async init(): Promise<void> {
    // Inert until real Firebase credentials are configured.
    this.required = false;
  }

  async signIn(): Promise<void> {
    this.notify();
  }

  async signOut(): Promise<void> {
    this.user = null;
    this.notify();
  }

  async finishRun(score: number): Promise<Board> {
    return {
      top: [],
      best: score,
      rank: 1,
    };
  }
}
