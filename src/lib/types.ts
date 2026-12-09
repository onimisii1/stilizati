export type EntryKind = "image" | "text" | "link" | "sketch";
export type ImageStatus = "none" | "pending" | "ready" | "failed";

export type Profile = {
  id: string;
  username: string;
  display_name: string | null;
  bio: string | null;
  website: string | null;
  is_public: boolean;
};

export type Entry = {
  id: string;
  user_id: string;
  kind: EntryKind;
  title: string | null;
  body: string | null;
  url: string | null;
  made_on: string | null;
  medium: string | null;
  process_notes: string | null;
  tags: string[];
  is_public: boolean;
  image_path: string | null;
  display_path: string | null;
  thumb_path: string | null;
  width: number | null;
  height: number | null;
  image_status: ImageStatus;
  blur_data: string | null;
  created_at: string;
  updated_at: string;
};

export type Collection = {
  id: string;
  user_id: string;
  title: string;
  description: string | null;
  is_public: boolean;
  created_at: string;
};

/** An entry ready to render: storage paths swapped for short-lived signed URLs. */
export type EntryView = Entry & { thumbUrl: string | null; displayUrl: string | null; originalUrl: string | null };

export const ENTRY_KINDS: { value: EntryKind; label: string }[] = [
  { value: "image", label: "Image" },
  { value: "text", label: "Note" },
  { value: "link", label: "Link" },
  { value: "sketch", label: "Sketch" },
];
