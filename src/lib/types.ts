export type TrackSource = "ai" | "original" | "licensed";

export interface Track {
  id: string;
  slug: string;
  title: string;
  artist: string;
  genre: string;
  categorySlug: string;
  description: string;
  tags: string[];
  mood: string;
  instruments: string[];
  durationSec: number;
  /** Not stored for library tracks yet. */
  bpm?: number;
  downloads: number;
  plays: number;
  source: TrackSource;
  aiGenerator?: string;
  coverUrl: string;
  /** Real audio file from the backend; without it every play control stays disabled. */
  audioUrl?: string;
  /** Library track with a stored preview file; the player asks for a temporary link when it plays. */
  hasPreview?: boolean;
  /** Library track with a stored download file; the link is issued per download. */
  hasDownload?: boolean;
  featured?: boolean;
  licenseSummary?: string;
  commercialUseAllowed?: boolean;
  attributionRequired?: boolean;
  /** Sample data only: the audio is a placeholder, not this track. */
  demoAudio?: boolean;
  /** Set only once a real licensed file is stored; downloads stay disabled without it. */
  downloadUrl?: string;
  license: string;
  addedAt: string;
}

export interface Category {
  slug: string;
  name: string;
  description: string;
  trackCount: number;
  coverUrl: string;
}
