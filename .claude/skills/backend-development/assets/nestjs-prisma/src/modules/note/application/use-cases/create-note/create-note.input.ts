export type CreateNoteInput = {
  id: string;
  userId: string;
  title: string;
  body?: string | null;
};
