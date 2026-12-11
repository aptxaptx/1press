export interface AppRow {
  id: string;
  slug: string;
  name: string;
  url: string;
  description: string | null;
  category: string | null;
  platforms: string[];
  logo_url: string | null;
  credit_name: string;
  credit_url: string;
  status: string;
  created_at: Date;
}

export interface ScreenRow {
  id: string;
  app_id: string;
  platform: string;
  viewport: number | null;
  theme: string;
  screen_type: string | null;
  title: string | null;
  page_url: string | null;
  image_url: string;
  thumb_url: string | null;
  blur_data_url: string | null;
  width: number;
  height: number;
  ocr_text: string;
  ui_elements: string[];
  colors: string[];
  styles: string[];
  alt_text: string | null;
  summary: string | null;
  tag_confidence: number;
  taste_score: number | null;
  source: string;
  status: string;
  captured_at: Date;
}

export interface WhyPoint {
  title: string;
  body: string;
  principle: string;
}

export interface Callout {
  x: number;
  y: number;
  label: string;
}

export interface PatternRow {
  id: string;
  slug: string;
  screen_id: string;
  creator_id: string | null;
  title: string;
  summary: string | null;
  tokens: Record<string, unknown>;
  prompt: string;
  prompt_variants: Record<string, string>;
  why: WhyPoint[];
  callouts: Callout[];
  rubric: Record<string, number>;
  rubric_avg: number | null;
  status: string;
  featured_at: Date | null;
}
