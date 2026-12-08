export const MAX_NOTES_PER_USER = 500;

export type Note = {
  id: string;
  userId: string;
  title: string;
  body: string | null;
  createdAt: Date;
  updatedAt: Date;
};
