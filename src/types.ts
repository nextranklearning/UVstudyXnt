export type ViewType = "home" | "courses" | "subjects" | "topics" | "lectures";

export interface NavState {
  view: ViewType;
  platform?: string;
  courseId?: number;
  courseName?: string;
  subjectId?: number;
  subjectName?: string;
  topicId?: number;
  topicName?: string;
}

export interface Platform {
  id: string;
  name: string;
  description?: string;
  available?: boolean;
  icon?: string;
  color?: string;
}

export interface Course {
  id: number;
  name: string;
  imageUrl?: string;
  price?: number;
  finalPrice?: number;
  category?: string;
  validity?: string;
  description?: string;
}

export interface Subject {
  id: number;
  name: string;
  videoCount?: number;
  description?: string;
  imageUrl?: string;
}

export interface Topic {
  id: number;
  name: string;
  videoCount?: number;
  isLeaf?: boolean;
  parentId?: number;
}

export interface Lecture {
  id: number;
  name: string;
  contentType: number; // 0 = folder, 1 = notes/doc, 2 = video, 3 = pdf
  duration?: number | string;
  originalLocked?: boolean;
  thumbnailUrl?: string;
  videoUrl?: string;
  vdcId?: string;
  isYouTube?: boolean;
  bitrateUrls?: Array<{ title: string; url: string }>;
  videoCount?: number;
}
