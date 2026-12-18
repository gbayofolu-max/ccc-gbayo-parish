export const SERMON_CATEGORIES = [
  "Faith and Spiritual Growth",
  "Prayer and Worship",
  "Christian Living and Conduct",
  "Salvation, Repentance and Restoration",
  "Holy Spirit and Spiritual Gifts",
  "Bible Teaching and Doctrine",
  "Family and Relationships",
  "Deliverance and Spiritual Warfare",
  "Church, Ministry and Service",
  "Prophecy and End Times",
  "Thanksgiving and Testimonies",
  "General",
] as const;

export type SermonCategory = (typeof SERMON_CATEGORIES)[number];

export function isSermonCategory(value: unknown): value is SermonCategory {
  return typeof value === "string" &&
    SERMON_CATEGORIES.includes(value as SermonCategory);
}
